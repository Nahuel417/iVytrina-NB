import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("pnpm is pinned and installation scripts are explicitly restricted", async () => {
  const manifest = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  const config = await readFile(new URL("pnpm-workspace.yaml", root), "utf8");
  assert.equal(manifest.packageManager, "pnpm@10.18.3");
  assert.match(config, /^strictDepBuilds: true$/m);
  assert.match(config, /^packageManagerStrictVersion: true$/m);
  assert.match(config, /^onlyBuiltDependencies:\r?\n  - esbuild\r?\n  - workerd(?:\r?\n|$)/m);
  assert.doesNotMatch(config, /^dangerouslyAllowAllBuilds: true$/m);
  assert.match(config, /^overrides:\r?\n  undici: 7\.30\.1$/m);
  assert.doesNotMatch(manifest.scripts.typecheck, /\bnpm\b/);
});

test("unreviewed installation scripts fail without executing", { timeout: 30000 }, async () => {
  const pnpm = process.env.npm_execpath;
  assert.ok(pnpm && /pnpm/i.test(pnpm), "Run the package-manager tests with pnpm test");
  const directory = await mkdtemp(join(tmpdir(), "opencode", "pnpm-build-policy-"));
  try {
    for (const name of ["allowed-probe", "blocked-probe"]) {
      await mkdir(join(directory, name));
      await writeFile(join(directory, name, "package.json"), JSON.stringify({
        name,
        version: "1.0.0",
        scripts: { install: `node -e "require('node:fs').writeFileSync('../${name}-ran', 'ran')"` },
      }));
    }
    await writeFile(join(directory, "package.json"), JSON.stringify({
      name: "pnpm-policy-fixture",
      version: "1.0.0",
      private: true,
      packageManager: "pnpm@10.18.3",
      dependencies: { "allowed-probe": "file:./allowed-probe", "blocked-probe": "file:./blocked-probe" },
    }));
    await writeFile(join(directory, "pnpm-workspace.yaml"), "onlyBuiltDependencies:\n  - allowed-probe\nstrictDepBuilds: true\n");
    const result = spawnSync(process.execPath, [pnpm, "install", "--offline", "--store-dir", join(directory, "store")], {
      cwd: directory,
      env: { ...process.env, CI: "true", HOME: directory, LOCALAPPDATA: directory },
      encoding: "utf8",
      timeout: 20000,
    });
    assert.equal(result.error, undefined, result.error?.message);
    assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout + result.stderr, /ERR_PNPM_IGNORED_BUILDS/);
    const store = join(directory, "node_modules", ".pnpm");
    const installed = await readdir(store);
    const allowed = installed.find((name) => name.startsWith("allowed-probe@"));
    const blocked = installed.find((name) => name.startsWith("blocked-probe@"));
    assert.ok(allowed);
    assert.ok(blocked);
    assert.equal(await readFile(join(store, allowed, "node_modules", "allowed-probe-ran"), "utf8"), "ran");
    await assert.rejects(readFile(join(store, blocked, "node_modules", "blocked-probe-ran")), { code: "ENOENT" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("only the pnpm lockfile is used and every installed Miniflare resolves patched Undici", async () => {
  const files = await readdir(root);
  assert.ok(files.includes("pnpm-lock.yaml"));
  assert.ok(!files.includes("package-lock.json"));
  const lock = await readFile(new URL("pnpm-lock.yaml", root), "utf8");
  assert.match(lock, /^overrides:\r?\n  undici: 7\.30\.1$/m);
  const versions = [...lock.matchAll(/^  undici@([^:]+):/gm)].map((match) => match[1]);
  assert.ok(versions.length > 0);
  assert.ok(versions.every((version) => version === "7.30.1"));
  const entries = await readdir(new URL("node_modules/.pnpm/", root));
  const miniflare = entries.filter((name) => name.startsWith("miniflare@"));
  assert.ok(miniflare.length > 0, "Expected the Cloudflare local runtime dependencies");
  for (const name of miniflare) {
    const require = createRequire(new URL(`node_modules/.pnpm/${name}/node_modules/miniflare/package.json`, root));
    assert.equal(require("undici/package.json").version, "7.30.1", name);
  }
});
