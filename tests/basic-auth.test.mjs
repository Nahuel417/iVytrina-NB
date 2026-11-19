import assert from "node:assert/strict";
import test from "node:test";
import { checkStagingBasicAuth } from "../workers/basic-auth.ts";

const policy = { basicAuth: true };
const credentials = (value) => `Basic ${Buffer.from(value, "utf8").toString("base64")}`;

test("Basic Auth accepts ASCII and UTF-8 credentials without relaxing rejection", async () => {
  for (const [user, pass] of [["qa", "synthetic-password"], ["José", "päss🔐:contraseña"]]) {
    const env = { STAGING_BASIC_USER: user, STAGING_BASIC_PASS: pass };
    const check = (header) => checkStagingBasicAuth(new Request("https://example.test", {
      headers: header === undefined ? {} : { Authorization: header },
    }), env, policy);
    assert.equal(await check(credentials(`${user}:${pass}`)), null);
    for (const header of [undefined, "Bearer token", "Basic", "Basic !!!", "Basic Og==",
      credentials("missing-colon"), credentials(`${user}:wrong`), credentials(`wrong:${pass}`),
      "Basic /zo="]) {
      const response = await check(header);
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
    }
  }
  assert.equal((await checkStagingBasicAuth(new Request("https://example.test"), {}, policy)).status, 503);
});
