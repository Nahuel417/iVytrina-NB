import assert from "node:assert/strict";
import test from "node:test";
import { open, seal } from "../workers/instagram-crypto.ts";
import { createUnifiedInstagramProvider, mockInstagram } from "../workers/instagram-provider.ts";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

test("mock Instagram provider simulates the complete provider contract without network access", async () => {
  const provider = mockInstagram("https://app.example.test/instagram/callback?keep=yes");
  const redirect = new URL(provider.authorize("one-time-state"));

  assert.equal(redirect.origin + redirect.pathname, "https://app.example.test/instagram/callback");
  assert.equal(redirect.searchParams.get("keep"), "yes");
  assert.equal(redirect.searchParams.get("code"), "mock");
  assert.equal(redirect.searchParams.get("state"), "one-time-state");
  assert.deepEqual(await provider.connect("mock"), {
    token: "mock-instagram-access-token",
    accountId: "mock-instagram-account",
    username: "mock_instagram",
    expiresIn: 5_184_000,
  });
  assert.deepEqual(await provider.refresh("mock-instagram-access-token"), {
    token: "mock-instagram-access-token",
    expiresIn: 5_184_000,
  });
  assert.equal(await provider.create("mock-token", "mock-account", "https://img.example.test/post.jpg"), "mock-instagram-container");
  assert.equal(await provider.status("mock-token", "mock-instagram-container"), "FINISHED");
  assert.equal(await provider.publish("mock-token", "mock-account", "mock-instagram-container"), "mock-instagram-media");
  await assert.rejects(provider.connect("not-mock"), /Mock Instagram provider only accepts code=mock/);
});

test("Unified Login exchanges a code and discovers assigned accounts with bearer cursor pagination", async () => {
  const requests = [];
  const responses = [
    jsonResponse({ access_token: "opaque-business-token" }),
    jsonResponse({ client_business_id: "business-1" }),
    jsonResponse({ data: [{ id: "ig-1", username: "first" }], paging: { cursors: { after: "cursor/one" }, next: "https://attacker.example/steal" } }),
    jsonResponse({ data: [{ id: "ig-2", username: "second" }], paging: { cursors: {} } }),
  ];
  const provider = createUnifiedInstagramProvider({
    appId: "123456",
    appSecret: "meta-secret",
    loginConfigId: "config-7",
    callbackUrl: "http://127.0.0.1:5173/api/instagram/callback",
    fetchImpl: async (input, init) => {
      requests.push({ url: String(input), init });
      return responses.shift();
    },
  });

  const authorize = new URL(provider.authorize("state-value"));
  assert.equal(authorize.origin + authorize.pathname, "https://www.facebook.com/dialog/oauth");
  assert.equal(authorize.searchParams.get("client_id"), "123456");
  assert.equal(authorize.searchParams.get("config_id"), "config-7");
  assert.equal(authorize.searchParams.get("redirect_uri"), "http://127.0.0.1:5173/api/instagram/callback");
  assert.equal(authorize.searchParams.get("response_type"), "code");
  assert.equal(authorize.searchParams.get("state"), "state-value");

  assert.deepEqual(await provider.connect("authorization-code"), {
    token: "opaque-business-token",
    clientBusinessId: "business-1",
    loginConfigId: "config-7",
    accounts: [{ id: "ig-1", username: "first" }, { id: "ig-2", username: "second" }],
    expiresIn: null,
  });
  assert.equal(requests.length, 4);
  const exchange = new URL(requests[0].url);
  assert.equal(exchange.origin + exchange.pathname, "https://graph.facebook.com/v27.0/oauth/access_token");
  assert.deepEqual([...exchange.searchParams.keys()].sort(), ["client_id", "client_secret", "code"]);
  assert.equal(exchange.searchParams.get("client_id"), "123456");
  assert.equal(exchange.searchParams.get("client_secret"), "meta-secret");
  assert.equal(exchange.searchParams.get("code"), "authorization-code");
  assert.equal(requests[0].init.method, "GET");

  assert.equal(requests[1].url, "https://graph.facebook.com/v27.0/me?fields=client_business_id");
  assert.equal(requests[1].init.headers.Authorization, "Bearer opaque-business-token");
  const firstPage = new URL(requests[2].url);
  assert.equal(firstPage.origin + firstPage.pathname, "https://graph.facebook.com/v27.0/me/assigned_instagram_accounts");
  assert.equal(firstPage.searchParams.get("fields"), "id,username");
  assert.equal(firstPage.searchParams.has("access_token"), false);
  assert.equal(requests[2].init.headers.Authorization, "Bearer opaque-business-token");
  const secondPage = new URL(requests[3].url);
  assert.equal(secondPage.origin + secondPage.pathname, "https://graph.facebook.com/v27.0/me/assigned_instagram_accounts");
  assert.equal(secondPage.searchParams.get("after"), "cursor/one");
  assert.equal(secondPage.searchParams.has("access_token"), false);
  assert.equal(requests[3].init.headers.Authorization, "Bearer opaque-business-token");
  assert.equal(requests.every(({ url }) => !url.includes("attacker.example")), true);
});

test("Unified Login treats malformed optional expiry as unknown and never exposes error bodies", async () => {
  const responses = [
    jsonResponse({ access_token: "opaque-business-token", expires_in: "unknown" }),
    jsonResponse({ client_business_id: "business-1" }),
    jsonResponse({ data: [{ id: "ig-1", username: "first" }] }),
  ];
  const provider = createUnifiedInstagramProvider({
    appId: "123456", appSecret: "meta-secret", loginConfigId: "config-7",
    callbackUrl: "http://127.0.0.1/api/instagram/callback",
    fetchImpl: async () => responses.shift(),
  });
  assert.equal((await provider.connect("code")).expiresIn, null);

  const failed = createUnifiedInstagramProvider({
    appId: "123456", appSecret: "meta-secret", loginConfigId: "config-7",
    callbackUrl: "http://127.0.0.1/api/instagram/callback",
    fetchImpl: async () => new Response("token-leak-detail", { status: 401 }),
  });
  await assert.rejects(failed.connect("code"), error => {
    assert.match(error.message, /Instagram API request failed \(401\)/);
    assert.equal(error.message.includes("token-leak-detail"), false);
    return true;
  });
});

test("Instagram token encryption authenticates ciphertext and associated data", async () => {
  const key = Buffer.alloc(32, 7).toString("base64");
  const ciphertext = await seal("token-value", key, "commerce:42");

  assert.match(ciphertext, /^v1\.[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]+=*$/);
  assert.equal(await open(ciphertext, key, "commerce:42"), "token-value");
  assert.notEqual(await seal("token-value", key, "commerce:42"), ciphertext);
  await assert.rejects(open(ciphertext, key, "commerce:43"));
  await assert.rejects(open(ciphertext, Buffer.alloc(32, 8).toString("base64"), "commerce:42"));
  await assert.rejects(seal("token-value", Buffer.alloc(31).toString("base64"), "commerce:42"), /AES-256-GCM key must be a base64-encoded 32-byte value/);
  await assert.rejects(open("invalid", key, "commerce:42"), /Invalid encrypted token format/);
});
