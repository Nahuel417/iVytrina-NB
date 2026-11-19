# Feature: Staging Fase 1 (local-only)

Objetivo: preparar localmente la configuración de staging (policy runtime, Basic Auth, migraciones D1, R2, CI/CD) sin operaciones remotas ni commits.
Branch: `develop` (sin commits). Entrega: cambios en working tree + verificación local.
Runner: `pnpm test` (Node), `pnpm test:e2e` (Playwright/Edge), `pnpm test:preview` (Worker compilado).

## Specs

- **S1.** Mantener React Router SSR + Workers + D1 + R2 y entornos local/staging/producción separados.
- **S2.** Preparar staging con autenticación y APIs funcionales, usando exclusivamente datos sintéticos.
- **S3.** Protección temporal HTTP Basic Auth para staging, aplicada antes de servir SSR, assets y APIs, sin rutas que puedan eludirla. Credenciales exclusivamente mediante secretos.
- **S4.** Deshabilitar registro público y buzón local en staging.
- **S5.** Separar las restricciones de desarrollo local de la habilitación explícita de staging. No relajar permisos ni controles de producción.
- **S6.** Crear migraciones D1 versionadas y comprobarlas desde una base local vacía. Preservar los datos locales actuales.
- **S7.** Preparar R2 sin habilitar suscripción ni crear recursos remotos todavía.
- **S8.** Configurar CI en Windows con las pruebas existentes y CD de staging, evitando despliegues duplicados.
- **S9.** Mantener las migraciones remotas como operación separada y autorizada.
- **S10.** No activar trazas pagas; utilizar inicialmente logs básicos.
- **S11.** Revisar el desfase entre develop y staging. No desplegar la rama staging antigua.
- **S12.** Mantener producción sin configurar ni modificar.
- **S13.** `APP_ENV=local` nunca debe habilitar herramientas locales en un despliegue remoto.
- **S14.** El guard Basic Auth debe proteger SSR, APIs y assets, sin excepciones involuntarias.
- **S15.** Verificar el comportamiento real con `pnpm run preview` y solicitudes sin credenciales, con credenciales incorrectas y con credenciales válidas.
- **S16.** No trasladar automáticamente `assets.run_worker_first` a producción.
- **S17.** Si R2 impide completar el dry-run sin recursos remotos, documentar el bloqueo y no crear recursos para resolverlo.
- **S18.** Preservar los datos locales existentes.

## Tasks

| ID | Specs | Ruta | Estado | Evidencia |
|---|---|---|---|---|
| T1 | S1,S5,S13 | inline | hecho | `app/lib/app-policy.ts`, `workers/env-policy.ts`; contexto por `Symbol.for` |
| T2 | S3,S14,S15,S16 | inline | hecho | `workers/basic-auth.ts`, `assets.binding=ASSETS` solo en staging |
| T3 | S1,S2,S4,S5,S12 | inline | hecho | `wrangler.jsonc`, cookies `secure` en https, `disableSignUp` |
| T4 | S6,S18 | inline | hecho | `migrations/0001_auth.sql`, `0002_commerce.sql`; aplicadas en D1 temporal |
| T5 | S7,S10,S17 | inline | hecho | binding `MEDIA` solo staging; `observability.enabled`; dry-run OK |
| T6 | S8,S9,S11 | inline | hecho | `.github/workflows/ci.yml`, `deploy-staging.yml` |
| T7 | S15,S16 | inline | hecho | `tests/staging-guard.test.mjs`; 1/1 pass |
| T8 | S2,S6 | inline | hecho | `docs/07-staging.md`, `README.md`, `docs/05` |

## Log

- **L1 (2026-11-07):** Autorización de Fase 1 en Build Mode, exclusivamente local. Ver contrato completo en la conversación: sin commits, push, PR, merges, despliegues, recursos remotos, secretos remotos ni facturación. Aprobada opción B (staging funcional controlado) con Basic Auth temporal.
- **L2 (2026-11-07):** Hallazgo: con `run_worker_first` sin binding, los assets quedaban inaccesibles tras el guard. Se agregó `assets.binding=ASSETS` y fallback `env.ASSETS.fetch()` después del guard.
- **L3 (2026-11-07):** Hallazgo: los chunks del Worker y del build SSR no comparten exportaciones; el contexto se registra en el registro global de símbolos (`Symbol.for`) para que el loader reciba la misma política.
- **L4 (2026-11-07):** Verificación: typecheck OK; `pnpm test` 6/7 (falla preexistente de pin del lockfile, ajena a esta fase); `pnpm test:preview` 1/1; E2E 2/2; build staging y default OK; dry-run OK. `pnpm run preview` literal: 503 sin secretos, 401 sin/malas credenciales, 200 con credenciales, assets 401/200, register y mailbox 404.
- **L5 (2026-11-07):** Datos locales: `.sqlite` y `-wal` de `.wrangler/state/v3/d1` sin escrituras (fechas 2026-11-02/04); solo se tocó el índice `-shm` al abrir la base. Sin commits ni operaciones remotas.
- **L6 (2026-11-07):** Revisión independiente estática: sin bloqueadores. Tres recomendaciones de endurecimiento registradas en `docs/07-staging.md` (longitud en `safeEqual`, `Authorization` reenviado, `error.message` en logs). No se modificó código tras la verificación.
- **L7 (2026-11-08):** Iteración de endurecimiento autorizada: comparación por digest SHA-256 de longitud fija, eliminación de `Authorization` antes del despacho, log de autenticación sin mensaje. Verificado: typecheck OK; `pnpm test` 6/7 (misma falla preexistente); `pnpm test:preview` 2/2 (incluye 503 sin secretos y POST de solicitud pública 201 tras sanitizar la request); build staging y default OK. Sin commits ni operaciones remotas.
