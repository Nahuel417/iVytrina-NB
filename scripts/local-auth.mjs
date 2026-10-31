import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { getPlatformProxy } from "wrangler";
import { getMigrations } from "better-auth/db/migration";
import { createLocalAuth } from "../workers/auth.ts";
import { createInitialAdmin } from "./initial-admin.mjs";

const command = process.argv[2];
const fromStdin = command === "create-admin" && process.argv[3] === "--stdin" && process.argv.length === 4;
if (!["setup", "create-admin", "clear-mail"].includes(command) || (process.argv.length !== 3 && !fromStdin)) {
  console.error("Usage: pnpm auth:setup | pnpm auth:admin [--stdin] | pnpm auth:clear-mail (local only)");
  process.exitCode = 1;
} else {
  let platform;
  try {
    // Never accepts remote flags, credentials, passwords or user data in argv.
    if (command === "setup") {
      try {
        await writeFile(".dev.vars", `AUTH_SECRET=${randomBytes(48).toString("hex")}\n`, { flag: "wx", mode: 0o600 });
      } catch (error) { if (error.code !== "EEXIST") throw error; }
    }
    const vars = await readFile(".dev.vars", "utf8");
    const secret = vars.match(/^AUTH_SECRET=([a-f0-9]{96})$/m)?.[1];
    if (!secret) throw new Error("Run pnpm auth:setup; .dev.vars must contain a generated AUTH_SECRET.");
    platform = await getPlatformProxy({ configPath: "wrangler.jsonc", remoteBindings: false });
    const db = platform.env.DB;
    const auth = createLocalAuth(db, secret, "http://127.0.0.1:5173");
    if (command === "setup") {
      const migration = await getMigrations(auth.options);
      if (migration.unsafeChanges.length || migration.schemaProblems.length) throw new Error("Schema requires manual review; no unsafe migration applied.");
      await migration.runMigrations();
      await db.prepare("CREATE TABLE IF NOT EXISTS local_mail (id TEXT PRIMARY KEY, email TEXT NOT NULL, kind TEXT NOT NULL, url TEXT NOT NULL, created_at INTEGER NOT NULL)").run();
      console.log("Local authentication database ready. No remote resources were created.");
    } else if (command === "clear-mail") {
      await db.prepare("DELETE FROM local_mail").run();
      console.log("Local test mailbox cleared.");
    } else {
      if (await db.prepare("SELECT id FROM user WHERE role = 'admin' LIMIT 1").first()) throw new Error("An administrator already exists. No changes made.");
      let name, email, password;
      if (fromStdin) {
        let input = "";
        for await (const chunk of process.stdin) {
          input += chunk.toString();
          if (Buffer.byteLength(input) > 4096) throw new Error("Input too large.");
        }
        const data = JSON.parse(input);
        if (!data || typeof data !== "object" || Object.keys(data).some((key) => !["name", "email", "password"].includes(key))) throw new Error("Invalid administrator input.");
        if (![data.name, data.email, data.password].every((value) => typeof value === "string")) throw new Error("Invalid administrator input.");
        name = data.name.trim(); email = data.email.trim(); password = data.password;
      } else {
        if (!process.stdin.isTTY) throw new Error("Use an interactive terminal or explicit --stdin input.");
        const prompt = createInterface({ input: process.stdin, output: process.stdout });
        name = (await prompt.question("Administrator name: ")).trim();
        email = (await prompt.question("Administrator email: ")).trim();
        prompt.close();
        console.log("Administrator password (hidden, at least 12 characters):");
        password = await hiddenPassword();
      }
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("A name and valid email are required.");
      await createInitialAdmin(auth, db, { name, email, password });
      console.log("Initial local administrator created and verified.");
    }
  } catch {
    console.error("Local authentication command failed. Check setup, input and database schema; no remote operation was attempted.");
    process.exitCode = 1;
  } finally { await platform?.dispose(); }
}

function hiddenPassword() {
  return new Promise((resolve, reject) => {
    let password = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    function finish() {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off("data", onData);
      process.stdout.write("\n");
    }
    function onData(data) {
      for (const char of data.toString()) {
        if (char === "\u0003") { finish(); reject(new Error("Cancelled")); return; }
        if (char === "\r" || char === "\n") { finish(); resolve(password); return; }
        if (char === "\u007f" || char === "\b") password = password.slice(0, -1);
        else if (char >= " ") password += char;
      }
    }
    process.stdin.on("data", onData);
  });
}
