import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

test('additive schema stores one connection per commerce and single-use state', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE commerce (id TEXT PRIMARY KEY); INSERT INTO commerce VALUES (\'a\');');
  db.exec(readFileSync(new URL('../migrations/0003_instagram.sql', import.meta.url), 'utf8'));
  db.exec("INSERT INTO instagram_connection (commerce_id) VALUES ('a')");
  assert.throws(() => db.exec("INSERT INTO instagram_connection (commerce_id) VALUES ('a')"));
  db.exec("INSERT INTO instagram_state VALUES ('hash','a','owner','session','local',0,100,NULL)");
  const consume = db.prepare('UPDATE instagram_state SET consumed_at=1 WHERE digest=? AND consumed_at IS NULL RETURNING commerce_id');
  assert.equal(consume.get('hash').commerce_id, 'a');
  assert.equal(consume.get('hash'), undefined);
  db.close();
});
