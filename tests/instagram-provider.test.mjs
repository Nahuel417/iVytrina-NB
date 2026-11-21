import assert from "node:assert/strict";
import test from "node:test";
import { open, seal } from "../workers/instagram-crypto.ts";
import { createRealInstagramProvider, mockInstagram } from "../workers/instagram-provider.ts";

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

test("real Instagram provider builds OAuth authorization URL and exchanges a code", async () => {
  const requests = [];
  const responses = [
    jsonResponse({ data: { access_token: "short-token", user_id: "account-123", permissions: "instagram_business_basic,instagram_business_content_publish" } }),
    jsonResponse({ access_token: "long-token", expires_in: 3600 }),
    jsonResponse({ data: { user_id: "account-123", username: "brand_account" } }),
  ];
  const provider = createRealInstagramProvider({
    clientId: "client-id",
    clientSecret: "client-secret",
    callbackUrl: "https://app.example.test/instagram/callback",
    fetchImpl: async (input, init) => {
      requests.push({ url: String(input), init });
      return responses.shift();
    },
  });

  const authorize = new URL(provider.authorize("state value"));
  assert.equal(authorize.origin + authorize.pathname, "https://www.instagram.com/oauth/authorize");
  assert.equal(authorize.searchParams.get("client_id"), "client-id");
  assert.equal(authorize.searchParams.get("redirect_uri"), "https://app.example.test/instagram/callback");
  assert.equal(authorize.searchParams.get("response_type"), "code");
  assert.equal(authorize.searchParams.get("scope"), "instagram_business_basic,instagram_business_content_publish");
  assert.equal(authorize.searchParams.get("state"), "state value");

  assert.deepEqual(await provider.connect("authorization-code"), {
    token: "long-token",
    accountId: "account-123",
    username: "brand_account",
    expiresIn: 3600,
  });
  assert.equal(requests.length, 3);
  assert.equal(requests[0].url, "https://api.instagram.com/oauth/access_token");
  assert.equal(requests[0].init.method, "POST");
  assert.ok(requests[0].init.body instanceof FormData);
  assert.deepEqual(Object.fromEntries(requests[0].init.body.entries()), {
    client_id: "client-id",
    client_secret: "client-secret",
    grant_type: "authorization_code",
    redirect_uri: "https://app.example.test/instagram/callback",
    code: "authorization-code",
  });

  const exchange = new URL(requests[1].url);
  assert.equal(exchange.origin + exchange.pathname, "https://graph.instagram.com/access_token");
  assert.equal(exchange.searchParams.get("grant_type"), "ig_exchange_token");
  assert.equal(exchange.searchParams.get("client_secret"), "client-secret");
  assert.equal(exchange.searchParams.get("access_token"), "short-token");
  const profile = new URL(requests[2].url);
  assert.equal(profile.origin + profile.pathname, "https://graph.instagram.com/v27.0/me");
  assert.equal(profile.searchParams.get("fields"), "user_id,username");
  assert.equal(profile.searchParams.get("access_token"), "long-token");
});

test("real Instagram provider rejects OAuth responses missing a requested CSV permission", async () => {
  let requests = 0;
  const provider = createRealInstagramProvider({
    clientId: "client-id",
    clientSecret: "client-secret",
    callbackUrl: "https://app.example.test/callback",
    fetchImpl: async () => {
      requests += 1;
      return jsonResponse({ data: {
        access_token: "short-token",
        permissions: "instagram_business_basic",
      } });
    },
  });

  await assert.rejects(provider.connect("authorization-code"), /Instagram authorization did not grant all required permissions/);
  assert.equal(requests, 1, "a short token must not be exchanged when a required permission is absent");
});

test("real Instagram provider refreshes, creates, checks, and publishes media containers", async () => {
  const requests = [];
  const responses = [
    jsonResponse({ access_token: "refreshed-token", expires_in: 7200 }),
    jsonResponse({ id: "container-1" }),
    jsonResponse({ status_code: "FINISHED" }),
    jsonResponse({ id: "media-1" }),
  ];
  const provider = createRealInstagramProvider({
    clientId: "client-id",
    clientSecret: "client-secret",
    callbackUrl: "https://app.example.test/callback",
    fetchImpl: async (input, init) => {
      requests.push({ url: String(input), init });
      return responses.shift();
    },
  });

  assert.deepEqual(await provider.refresh("old-token"), { token: "refreshed-token", expiresIn: 7200 });
  assert.equal(await provider.create("refreshed-token", "account-1", "https://img.example.test/post.jpg"), "container-1");
  assert.equal(await provider.status("refreshed-token", "container-1"), "FINISHED");
  assert.equal(await provider.publish("refreshed-token", "account-1", "container-1"), "media-1");
  assert.equal(requests.length, 4);

  const refresh = new URL(requests[0].url);
  assert.equal(refresh.origin + refresh.pathname, "https://graph.instagram.com/refresh_access_token");
  assert.equal(refresh.searchParams.get("grant_type"), "ig_refresh_token");
  assert.equal(refresh.searchParams.get("access_token"), "old-token");

  assert.equal(requests[1].url, "https://graph.instagram.com/v27.0/account-1/media");
  assert.equal(requests[1].init.method, "POST");
  assert.deepEqual(Object.fromEntries(requests[1].init.body.entries()), {
    image_url: "https://img.example.test/post.jpg",
    access_token: "refreshed-token",
  });

  const status = new URL(requests[2].url);
  assert.equal(status.origin + status.pathname, "https://graph.instagram.com/v27.0/container-1");
  assert.equal(status.searchParams.get("fields"), "status_code");
  assert.equal(status.searchParams.get("access_token"), "refreshed-token");

  assert.equal(requests[3].url, "https://graph.instagram.com/v27.0/account-1/media_publish");
  assert.equal(requests[3].init.method, "POST");
  assert.deepEqual(Object.fromEntries(requests[3].init.body.entries()), {
    creation_id: "container-1",
    access_token: "refreshed-token",
  });
});

test("real Instagram provider reports HTTP failures without exposing response bodies", async () => {
  const provider = createRealInstagramProvider({
    clientId: "client-id",
    clientSecret: "client-secret",
    callbackUrl: "https://app.example.test/callback",
    fetchImpl: async () => new Response("sensitive-token-detail", { status: 400 }),
  });

  await assert.rejects(provider.refresh("token"), (error) => {
    assert.match(error.message, /Instagram API request failed \(400\)/);
    assert.equal(error.message.includes("sensitive-token-detail"), false);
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
