export interface InstagramProvider {
  authorize(state: string): string;
  connect(code: string): Promise<{ token: string; accountId: string; username: string; expiresIn: number }>;
  refresh(token: string): Promise<{ token: string; expiresIn: number }>;
  create(token: string, accountId: string, image: string): Promise<string>;
  status(token: string, container: string): Promise<string>;
  publish(token: string, accountId: string, container: string): Promise<string>;
}

export interface RealInstagramProviderOptions {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  fetchImpl?: typeof fetch;
}

const AUTHORIZATION_URL = "https://www.instagram.com/oauth/authorize";
const OAUTH_TOKEN_URL = "https://api.instagram.com/oauth/access_token";
const GRAPH_URL = "https://graph.instagram.com";
const API_VERSION = "v27.0";
const SCOPES = "instagram_business_basic,instagram_business_content_publish";
const MOCK_EXPIRY_SECONDS = 5_184_000;

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Instagram API returned an invalid response");
  }
  return value as JsonRecord;
}

function responseData(value: unknown): JsonRecord {
  const root = record(value);
  const data = root.data ?? root;
  const first = Array.isArray(data) ? data[0] : data;
  return record(first);
}

function requiredString(data: JsonRecord, name: string): string {
  const value = data[name];
  if ((typeof value !== "string" && typeof value !== "number") || String(value).length === 0) {
    throw new Error(`Instagram API response is missing ${name}`);
  }
  return String(value);
}

function requiredExpiry(data: JsonRecord): number {
  const value = data.expires_in;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error("Instagram API response is missing expires_in");
  }
  return value;
}

function requireScopes(data: JsonRecord): void {
  const permissions = data.permissions;
  const granted = typeof permissions === "string"
    ? permissions.split(",")
    : Array.isArray(permissions)
      ? permissions.filter((permission): permission is string => typeof permission === "string")
      : [];
  const grantedSet = new Set(granted.map((permission) => permission.trim()));
  if (SCOPES.split(",").some((scope) => !grantedSet.has(scope))) {
    throw new Error("Instagram authorization did not grant all required permissions");
  }
}

function form(values: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) body.set(name, value);
  return body;
}

export function mockInstagram(callback: string): InstagramProvider {
  const callbackUrl = new URL(callback);

  return {
    authorize(state) {
      const redirect = new URL(callbackUrl);
      redirect.searchParams.set("code", "mock");
      redirect.searchParams.set("state", state);
      return redirect.toString();
    },
    async connect(code) {
      if (code !== "mock") throw new Error("Mock Instagram provider only accepts code=mock");
      return {
        token: "mock-instagram-access-token",
        accountId: "mock-instagram-account",
        username: "mock_instagram",
        expiresIn: MOCK_EXPIRY_SECONDS,
      };
    },
    async refresh() {
      return { token: "mock-instagram-access-token", expiresIn: MOCK_EXPIRY_SECONDS };
    },
    async create() {
      return "mock-instagram-container";
    },
    async status() {
      return "FINISHED";
    },
    async publish() {
      return "mock-instagram-media";
    },
  };
}

export function createRealInstagramProvider(options: RealInstagramProviderOptions): InstagramProvider {
  const callbackUrl = new URL(options.callbackUrl).toString();
  const fetcher = options.fetchImpl ?? fetch;
  const graph = (path: string) => `${GRAPH_URL}/${API_VERSION}/${path}`;

  async function requestJson(url: string, init?: RequestInit): Promise<JsonRecord> {
    const response = await fetcher(url, { ...init, redirect: 'error' });
    if (!response.ok) throw new Error(`Instagram API request failed (${response.status})`);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("Instagram API returned invalid JSON");
    }
    return responseData(payload);
  }

  return {
    authorize(state) {
      const url = new URL(AUTHORIZATION_URL);
      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        scope: SCOPES,
        state,
      }).toString();
      return url.toString();
    },

    async connect(code) {
      const body = new FormData();
      body.set("client_id", options.clientId);
      body.set("client_secret", options.clientSecret);
      body.set("grant_type", "authorization_code");
      body.set("redirect_uri", callbackUrl);
      body.set("code", code);
      const authorization = await requestJson(OAUTH_TOKEN_URL, { method: "POST", body });
      requireScopes(authorization);
      const shortToken = requiredString(authorization, "access_token");

      const exchangeUrl = new URL(`${GRAPH_URL}/access_token`);
      exchangeUrl.search = new URLSearchParams({
        grant_type: "ig_exchange_token",
        client_secret: options.clientSecret,
        access_token: shortToken,
      }).toString();
      const exchange = await requestJson(exchangeUrl.toString());
      const token = requiredString(exchange, "access_token");
      const expiresIn = requiredExpiry(exchange);

      const profileUrl = new URL(graph("me"));
      profileUrl.search = new URLSearchParams({ fields: "user_id,username", access_token: token }).toString();
      const profile = await requestJson(profileUrl.toString());
      return {
        token,
        accountId: requiredString(profile, "user_id"),
        username: requiredString(profile, "username"),
        expiresIn,
      };
    },

    async refresh(token) {
      const url = new URL(`${GRAPH_URL}/refresh_access_token`);
      url.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token }).toString();
      const refreshed = await requestJson(url.toString());
      return {
        token: requiredString(refreshed, "access_token"),
        expiresIn: requiredExpiry(refreshed),
      };
    },

    async create(token, accountId, image) {
      const response = await requestJson(graph(`${encodeURIComponent(accountId)}/media`), {
        method: "POST",
        body: form({ image_url: image, access_token: token }),
      });
      return requiredString(response, "id");
    },

    async status(token, container) {
      const url = new URL(graph(encodeURIComponent(container)));
      url.search = new URLSearchParams({ fields: "status_code", access_token: token }).toString();
      const response = await requestJson(url.toString());
      return requiredString(response, "status_code");
    },

    async publish(token, accountId, container) {
      const response = await requestJson(graph(`${encodeURIComponent(accountId)}/media_publish`), {
        method: "POST",
        body: form({ creation_id: container, access_token: token }),
      });
      return requiredString(response, "id");
    },
  };
}
