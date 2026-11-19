import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";

test("local Worker serves SSR HTML, client assets and a 404", { timeout: 90000 }, async () => {
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const preview = process.env.SMOKE_MODE === "preview";
  const pnpm = process.env.npm_execpath;
  const args = pnpm && /pnpm/i.test(pnpm)
    ? [pnpm, "run", preview ? "preview" : "dev", "--port", String(port), ...(preview ? [] : ["--strictPort"])]
    : [
        preview ? "node_modules/wrangler/bin/wrangler.js" : "node_modules/@react-router/dev/bin.cjs",
        ...(preview
          ? ["dev", "--config", "build/server/wrangler.json", "--local", "--ip", "127.0.0.1", "--port", String(port)]
          : ["dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"]),
      ];
  const child = spawn(process.execPath, args, {
    env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  child.stdout.on("data", (data) => { logs = (logs + data).slice(-12000); });
  child.stderr.on("data", (data) => { logs = (logs + data).slice(-12000); });
  const origin = `http://127.0.0.1:${port}`;
  try {
    let response;
    for (let attempt = 0; attempt < 120; attempt++) {
      if (child.exitCode !== null) throw new Error(`Server exited: ${child.exitCode}\n${logs}`);
      try {
        response = await fetch(origin, { signal: AbortSignal.timeout(2000) });
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    assert.ok(response, `Server did not become ready\n${logs}`);
    assert.equal(response.status, 200, logs);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /<html lang="es"/);
    assert.match(html, /<h1[^>]*>iVytrina<\/h1>/);
    assert.match(html, /El entorno de desarrollo local está listo\./);
    assert.match(html, /aria-label="Navegación principal"/);
    assert.match(html, /Mis comercios/);
    const module = html.match(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/);
    assert.ok(module, "SSR document must preload a client module");
    const asset = await fetch(new URL(module[1], origin));
    assert.equal(asset.status, 200);
    assert.ok((await asset.text()).length > 0);
    const missing = await fetch(`${origin}/does-not-exist`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Página no encontrada/);
    if (preview) {
      assert.equal((await fetch(`${origin}/api/local-mailbox`, { headers: { "X-Local-Mailbox": "1" } })).status, 404);
      assert.equal((await fetch(`${origin}/local-mailbox`)).status, 404);
      assert.equal((await fetch(`${origin}/auth/login`)).status, 404);
      assert.equal((await fetch(`${origin}/api/auth/get-session`)).status, 503);
      for (const path of ["/api/commerces", "/api/admin/applications", "/commerces", "/admin/applications"]) {
        assert.equal((await fetch(origin + path)).status, 404);
      }
    }
  } finally {
    if (child.exitCode === null) {
      if (process.platform === "win32") {
        const stopped = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { encoding: "utf8" });
        assert.equal(stopped.status, 0, `Could not stop test server: ${stopped.stderr}`);
      } else {
        child.kill("SIGTERM");
      }
      await new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", resolve);
      });
    }
  }
});

test("bootstrap dependency versions are exact and match the lockfile", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const lock = (await readFile(new URL("../pnpm-lock.yaml", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
  const expected = {
    dependencies: {
      "better-auth": "1.7.14",
      react: "19.3.1",
      "react-dom": "19.3.1",
      "react-router": "8.5.0",
    },
    devDependencies: {
      "@cloudflare/vite-plugin": "1.65.0",
      "@react-router/dev": "8.5.0",
      "@types/node": "22.19.0",
      "@types/react": "19.2.7",
      "@types/react-dom": "19.2.3",
      typescript: "5.9.3",
      vite: "8.3.5",
      wrangler: "4.153.0",
    },
  };
  for (const [section, packages] of Object.entries(expected)) {
    for (const [name, version] of Object.entries(packages)) {
      assert.equal(manifest[section][name], version, `${section}.${name} manifest pin`);
      const key = name.startsWith("@") ? `'${name}'` : name;
      assert.ok(lock.includes(`${key}:\n        specifier: ${version}\n        version: ${version}`), `${section}.${name} lock pin`);
    }
  }
});
