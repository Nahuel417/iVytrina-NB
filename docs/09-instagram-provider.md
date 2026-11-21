# Instagram provider contract

`workers/instagram-provider.ts` defines the provider boundary used by the later local integration. It is not wired into the Worker. The real adapter accepts an injected `fetchImpl` for isolated tests; only calls made through a real adapter without that override can reach Meta.

`InstagramProvider` exposes `authorize(state)`, `connect(code)`, `refresh(token)`, `create(token, accountId, image)`, `status(token, container)`, and `publish(token, accountId, container)`. `createRealInstagramProvider({ clientId, clientSecret, callbackUrl, fetchImpl? })` builds the Meta adapter. It requests `instagram_business_basic` and `instagram_business_content_publish`, checks that both were granted (array or CSV response), exchanges the authorization code and short-lived token, then reads `user_id` and `username`. Media methods create a container, read its `status_code`, and publish it.

`mockInstagram(callback)` is deterministic and makes no network calls. Its authorization redirect adds `code=mock` and the supplied `state`; it returns stable synthetic connection and media identifiers and reports container status `FINISHED`. It is intended only for local simulation.

`workers/instagram-crypto.ts` exports `seal(token, key, aad)` and `open(ciphertext, key, aad)`. `key` is standard base64 encoding of exactly 32 random bytes. AES-256-GCM uses a fresh 12-byte IV and a 128-bit authentication tag. The serialized envelope is `v1.<base64 IV>.<base64 ciphertext-and-tag>`. The caller supplies the same associated data when opening; bind it to the intended environment and commerce so ciphertext cannot be moved across those boundaries. Invalid keys, malformed envelopes, wrong associated data, and tampering are rejected.

This unit does not own OAuth state/session checks, persistence, credential configuration, or route wiring; those remain responsibilities of the integration layer.
