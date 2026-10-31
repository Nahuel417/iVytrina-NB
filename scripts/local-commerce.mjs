import { readFile } from "node:fs/promises";
import { getPlatformProxy } from "wrangler";

if (process.argv.length !== 3 || process.argv[2] !== "setup") {
  console.error("Usage: pnpm commerce:setup (creates local commerce tables only; no remote flags supported)");
  process.exitCode = 1;
} else {
  let platform;
  try {
    platform = await getPlatformProxy({ configPath: "wrangler.jsonc", remoteBindings: false });
    if (!await platform.env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user'").first()) {
      throw new Error("Run pnpm auth:setup first.");
    }
    const sql = await readFile(new URL("commerce-schema.sql", import.meta.url), "utf8");
    await platform.env.DB.batch(sql.split(";").map((statement) => statement.trim()).filter(Boolean).map((statement) => platform.env.DB.prepare(statement)));
    console.log("Local commerce tables ready. Existing accounts and records were preserved; no remote resources created.");
  } catch {
    console.error("Commerce setup failed. Run pnpm auth:setup first and check the local schema. No remote operation attempted.");
    process.exitCode = 1;
  } finally { await platform?.dispose(); }
}
