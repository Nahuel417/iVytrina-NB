import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("versioned D1 migrations create an integral local schema and enforce constraints", { timeout: 120000 }, async () => {
  const persist = await mkdtemp(join(await realpath(tmpdir()), "ivytrina-d1-"));
  const d1 = (command, ...args) => execFileSync(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", ...command, "DB",
    "--config", "wrangler.jsonc", "--local", "--persist-to", persist, ...args,
  ], { encoding: "utf8", timeout: 30000, env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" } });
  const query = sql => JSON.parse(d1(["execute"], "--json", "--command", sql))[0].results;
  try {
    d1(["migrations", "apply"]);
    assert.deepEqual(query("SELECT name FROM d1_migrations ORDER BY id").map(row => row.name), ["0001_auth.sql", "0002_commerce.sql", "0003_instagram.sql"]);
    const schema = query("SELECT type, name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('_cf_KV', '_cf_METADATA', 'd1_migrations') ORDER BY name");
    assert.deepEqual(schema.filter(row => row.type === "table").map(row => row.name), ["account", "branch", "commerce", "commerce_action", "commerce_edit", "commerce_request", "commerce_request_action", "commerce_suspension", "instagram_connection", "instagram_intent", "instagram_state", "local_mail", "session", "user", "verification"]);
    assert.equal(schema.filter(row => row.type === "index").length, 14);
    assert.deepEqual(schema.filter(row => row.type === "index" && row.name.startsWith("instagram_")).map(row => row.name),
      ["instagram_intent_commerce", "instagram_intent_pending", "instagram_state_commerce", "instagram_state_expiry"]);
    assert.ok(Object.values(query("PRAGMA quick_check")[0]).includes("ok"));
    query("INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt) VALUES ('owner','Fixture','owner@example.test',1,1,1)");
    const insert = (owner, status) => `INSERT INTO commerce (id,owner_id,name,whatsapp,status,write_token,created_at) VALUES ('shop','${owner}','Fixture','123','${status}','version',1)`;
    const rejectsConstraint = (sql, pattern) => assert.throws(() => query(sql), error => {
      assert.equal(error.status, 1);
      assert.match(`${error.stdout}\n${error.stderr}`, pattern);
      return true;
    });
    rejectsConstraint(insert("missing", "pending"), /FOREIGN KEY constraint failed/i);
    rejectsConstraint(insert("owner", "invalid"), /CHECK constraint failed/i);
    assert.deepEqual(query("SELECT id FROM commerce"), []);
    query(insert("owner", "pending"));
    assert.deepEqual(query("SELECT id, owner_id, status FROM commerce"), [{ id: "shop", owner_id: "owner", status: "pending" }]);
    assert.deepEqual(query("PRAGMA foreign_key_check"), []);
  } finally {
    await rm(persist, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
  }
});
