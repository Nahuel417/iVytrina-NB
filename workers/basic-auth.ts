import type { AppPolicy } from "../app/lib/app-policy";

type StagingSecrets = {
  STAGING_BASIC_USER?: string;
  STAGING_BASIC_PASS?: string;
};

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const encoder = new TextEncoder();

function unauthorized() {
  return new Response("Autenticación requerida", {
    status: 401,
    headers: { ...noStore, "WWW-Authenticate": 'Basic realm="iVytrina staging", charset="UTF-8"' },
  });
}

/**
 * Fixed-length digest so the comparison never depends on the input length.
 * Both sides become 32 bytes regardless of how long the credential is.
 */
async function digest(value: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

/** Constant-time comparison over two equal-length SHA-256 digests. */
function sameDigest(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index++) {
    diff |= left[index] ^ right[index];
  }
  return diff === 0;
}

/**
 * Temporary staging protection.
 *
 * Returns a Response when the request must be rejected, or null when it may
 * continue. Fails closed: if the credentials are not configured, staging is
 * unavailable instead of open.
 */
export async function checkStagingBasicAuth(request: Request, env: unknown, policy: AppPolicy): Promise<Response | null> {
  if (!policy.basicAuth) return null;

  const { STAGING_BASIC_USER: user, STAGING_BASIC_PASS: pass } = (env ?? {}) as StagingSecrets;
  if (!user || !pass) {
    return new Response("La protección de staging no está configurada.", { status: 503, headers: noStore });
  }

  const header = request.headers.get("Authorization") ?? "";
  const separator = header.indexOf(" ");
  if (separator < 0 || header.slice(0, separator).toLowerCase() !== "basic") return unauthorized();

  let decoded: string;
  try {
    const bytes = Uint8Array.from(atob(header.slice(separator + 1).trim()), (char) => char.charCodeAt(0));
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return unauthorized();
  }

  const colon = decoded.indexOf(":");
  if (colon < 0) return unauthorized();

  const [providedUser, providedPass, expectedUser, expectedPass] = await Promise.all([
    digest(decoded.slice(0, colon)),
    digest(decoded.slice(colon + 1)),
    digest(user),
    digest(pass),
  ]);

  const userMatches = sameDigest(providedUser, expectedUser);
  const passMatches = sameDigest(providedPass, expectedPass);
  return userMatches && passMatches ? null : unauthorized();
}
