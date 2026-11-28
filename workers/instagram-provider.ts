export interface InstagramProvider {
  authorize(state: string): string;
  connect(code: string): Promise<{ token: string; accountId: string; username: string; expiresIn: number }>;
  refresh(token: string): Promise<{ token: string; expiresIn: number }>;
  create(token: string, accountId: string, image: string): Promise<string>;
  status(token: string, container: string): Promise<string>;
  publish(token: string, accountId: string, container: string): Promise<string>;
}

export type UnifiedInstagramAccount = { id: string; username: string };
export type UnifiedInstagramConnection = {
  token: string;
  clientBusinessId: string;
  loginConfigId: string;
  accounts: UnifiedInstagramAccount[];
  expiresIn: number | null;
};

export interface UnifiedInstagramProvider {
  authorize(state: string): string;
  connect(code: string): Promise<UnifiedInstagramConnection>;
}

export interface UnifiedInstagramProviderOptions {
  appId: string;
  appSecret: string;
  loginConfigId: string;
  callbackUrl: string;
  fetchImpl?: typeof fetch;
}

const MOCK_EXPIRY_SECONDS = 5_184_000;
const UNIFIED_AUTHORIZATION_URL = "https://www.facebook.com/dialog/oauth";
const UNIFIED_GRAPH_URL = "https://graph.facebook.com/v27.0";
const UNIFIED_MAX_ACCOUNT_PAGES = 100;

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Instagram API returned an invalid response");
  }
  return value as JsonRecord;
}

function requiredString(data: JsonRecord, name: string): string {
  const value = data[name];
  if ((typeof value !== "string" && typeof value !== "number") || String(value).length === 0) {
    throw new Error(`Instagram API response is missing ${name}`);
  }
  return String(value);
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


export function createUnifiedInstagramProvider(options: UnifiedInstagramProviderOptions): UnifiedInstagramProvider {
  const callbackUrl = new URL(options.callbackUrl).toString();
  const fetcher = options.fetchImpl ?? fetch;

  async function requestJson(url: string, token?: string): Promise<JsonRecord> {
    const response = await fetcher(url, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Instagram API request failed (${response.status})`);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("Instagram API returned invalid JSON");
    }
    return record(payload);
  }

  async function assignedAccounts(token: string): Promise<UnifiedInstagramAccount[]> {
    const accounts: UnifiedInstagramAccount[] = [];
    const knownIds = new Set<string>();
    const cursors = new Set<string>();
    let after: string | undefined;

    for (let pageNumber = 0; pageNumber < UNIFIED_MAX_ACCOUNT_PAGES; pageNumber += 1) {
      const url = new URL(`${UNIFIED_GRAPH_URL}/me/assigned_instagram_accounts`);
      url.searchParams.set("fields", "id,username");
      if (after) url.searchParams.set("after", after);
      const page = await requestJson(url.toString(), token);
      if (!Array.isArray(page.data)) throw new Error("Instagram API returned an invalid account list");
      for (const value of page.data) {
        const account = record(value);
        const id = requiredString(account, "id");
        const username = requiredString(account, "username");
        if (!knownIds.has(id)) {
          knownIds.add(id);
          accounts.push({ id, username });
        }
      }

      const paging = page.paging === undefined ? undefined : record(page.paging);
      const pageCursors = paging?.cursors === undefined ? undefined : record(paging.cursors);
      const next = pageCursors?.after;
      if (next === undefined || next === null || next === "") return accounts;
      if (typeof next !== "string" || cursors.has(next)) throw new Error("Instagram API returned an invalid account cursor");
      if (pageNumber === UNIFIED_MAX_ACCOUNT_PAGES - 1) throw new Error("Instagram account pagination exceeded the safety limit");
      cursors.add(next);
      after = next;
    }

    return accounts;
  }

  return {
    authorize(state) {
      const url = new URL(UNIFIED_AUTHORIZATION_URL);
      url.search = new URLSearchParams({
        client_id: options.appId,
        config_id: options.loginConfigId,
        redirect_uri: callbackUrl,
        response_type: "code",
        display: "popup",
        prompt: "login",
        state,
      }).toString();
      return url.toString();
    },

    async connect(code) {
      const exchangeUrl = new URL(`${UNIFIED_GRAPH_URL}/oauth/access_token`);
      exchangeUrl.search = new URLSearchParams({
        client_id: options.appId,
        client_secret: options.appSecret,
        code,
      }).toString();
      const exchange = await requestJson(exchangeUrl.toString());
      const token = requiredString(exchange, "access_token");
      const rawExpiry = exchange.expires_in;
      const expiresIn = typeof rawExpiry === "number" && Number.isSafeInteger(rawExpiry) && rawExpiry > 0
        ? rawExpiry
        : null;

      const profileUrl = new URL(`${UNIFIED_GRAPH_URL}/me`);
      profileUrl.searchParams.set("fields", "client_business_id");
      const profile = await requestJson(profileUrl.toString(), token);
      const clientBusinessId = requiredString(profile, "client_business_id");
      const accounts = await assignedAccounts(token);
      return { token, clientBusinessId, loginConfigId: options.loginConfigId, accounts, expiresIn };
    },
  };
}
