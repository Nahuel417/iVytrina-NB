# META G1
Local simulated Instagram integration. Branch `feat/activate-staging-cd`; no commits or delivery. Node and Playwright.

## Specs
S1. Migración aditiva local para conexiones, estados OAuth e intenciones de publicación.
S2. Cifrado de tokens con AES-256-GCM y secretos separados por entorno.
S3. OAuth con state de un solo uso, vencimiento y vinculación a sesión, propietario y comercio.
S4. Adaptador Meta desacoplado para permitir simulación local.
S5. Conexión, consulta de estado, renovación y desconexión.
S6. Vista previa, confirmación explícita y publicación idempotente.
S7. Manejo de errores, resultados inciertos y recuperación segura.
S8. Interfaz responsive para móvil y escritorio, respetando el diseño visual existente de Vytrina Social.
S9. Pruebas de autorización multi-tenant, concurrencia, expiración, cifrado, desconexión y prevención de duplicados.
S10. Documentación técnica y operativa.

## Tasks
- [ ] T1 S2/S4: adapter and crypto, delegated independent provider unit.
- [ ] T2 S1/S3/S5–S7/S9: local Worker and D1, inline.
- [ ] T3 S8–S10: responsive UI and isolated journey, inline after API.
- [ ] T4 S5–S7/S9–S10: renewal, post-dispatch faults, disconnect races and Windows evidence; inline, no commit.

## Log
L1: Build tasks 1–4 only, no remote accounts, publishing, migrations, configuration, secrets, CI/CD, R2 or delivery operations. Never reuse consumed OAuth state. Official Meta references checked before adapter implementation.
L2: Typecheck passed after Web Crypto buffer types were narrowed. Provider/schema tests passed (7); isolated Edge journey passed with expired-state rejection, concurrent confirmation, and disconnect. Build and default/preview regressions passed in the earlier verification run. Independent verification did not execute its probes; do not treat local results as staging approval.
L3: Fault suite RED: empty media ID was recorded as published. GREEN: all 21 focused tests passed. Final typecheck/build, serial D1 (3), and Edge (2 M1 and 1 Instagram) passed. Independent copy could not resolve esbuild; independent proof remains pending. No staging preparation or delivery.
