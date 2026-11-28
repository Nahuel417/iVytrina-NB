# Instagram provider contract

`workers/instagram-provider.ts` defines the local simulator and the connect-only Unified Login adapter. The real adapter accepts an injected `fetchImpl` for isolated tests.

`createUnifiedInstagramProvider` opens Facebook Login for Business with the Meta App ID and configuration ID. It exchanges the code through Graph API, reads `client_business_id` and discovers assigned professional accounts. The Unified Login provider does not refresh or publish. The handler stores the token, business ID, and configuration ID together in encrypted `instagram_connection.ciphertext`; `expires_at` is nullable when no confirmed expiry is available. No migration beyond `0003` is required. Disconnect clears the local connection without revoking the Meta integration.

Staging stays OFF by default. The Unified Login candidate requires `META_APP_ID`, `META_LOGIN_CONFIG_ID`, the canonical `INSTAGRAM_REDIRECT_URI`, and `INSTAGRAM_MODE=connect-only`. The staging GitHub Environment supplies `META_APP_SECRET` and `INSTAGRAM_KEY_V1` only on the connect-only job. Confirm effective outbound observability settings before opening OAuth: the documented GET exchange carries the code and app secret in its query.

`mockInstagram(callback)` is deterministic and makes no network calls. Its authorization redirect adds `code=mock` and the supplied `state`; it returns stable synthetic connection and media identifiers and reports container status `FINISHED`. It is intended only for local simulation.

`workers/instagram-crypto.ts` exports `seal(token, key, aad)` and `open(ciphertext, key, aad)`. `key` is standard base64 encoding of exactly 32 random bytes. AES-256-GCM uses a fresh 12-byte IV and a 128-bit authentication tag. The serialized envelope is `v1.<base64 IV>.<base64 ciphertext-and-tag>`. The caller supplies the same associated data when opening; bind it to the intended environment and commerce so ciphertext cannot be moved across those boundaries. Invalid keys, malformed envelopes, wrong associated data, and tampering are rejected.

This unit does not own OAuth state/session checks, persistence, credential configuration, or route wiring; those remain responsibilities of the integration layer.
