# 07 — Preparación local de staging

**Estado:** Fase 1 preparada y verificada localmente. No se creó ningún recurso remoto, no se cargaron secretos, no se habilitó facturación y no hubo commits ni despliegues. La habilitación remota requiere autorización separada.

Staging usa el nombre explícito `ivytrina-social-staging` y D1 `ivytrina-nb-staging`. El Worker superior `apple-marketplace-local` no cambia. El identificador D1 de staging sigue siendo ficticio: build/dry-run y simulación local no demuestran que exista una base remota.

## Política de entornos

`APP_ENV` se lee en tiempo de ejecución desde el binding `env`. Un valor ausente o desconocido resuelve a una política que deniega toda capacidad privada.

| Capacidad | `local` (o desarrollo Vite) | `staging` | `production` / sin valor |
|---|---|---|---|
| Requiere hostname loopback | Sí | No | — |
| Autenticación (`/api/auth/*`) | Sí | Sí | No |
| Comercios y administración | Sí | Sí | No |
| Solicitud pública de comercio | Sí | Sí | No |
| Registro público | Sí | **No** | No |
| Buzón local (página y API) | Sí | **No** | No |
| HTTP Basic Auth | No | **Sí** | No |
| Assets a través del Worker | No | **Sí** | No |

Reglas duras:

- `APP_ENV=local` solo habilita herramientas locales cuando el hostname es `127.0.0.1`. Un despliegue remoto que herede ese valor sigue denegando todo.
- El fallback de desarrollo (`import.meta.env.DEV`) solo aplica al servidor Vite. Un build de preview sin `APP_ENV` deniega, como antes.
- `production` no está configurado: deniega autenticación, comercios, administración, registro y buzón.
- `assets.run_worker_first` vive **solo** en `env.staging`. No se traslada a producción.

## Protección temporal de staging

`workers/basic-auth.ts` se ejecuta antes de SSR, assets y APIs. Falla cerrado: si los secretos no están configurados, staging responde 503 en lugar de quedar abierto.

Secretos requeridos en el Worker de staging (nunca en el repositorio ni en el chat):

- `AUTH_SECRET`
- `STAGING_BASIC_USER`
- `STAGING_BASIC_PASS`

Comparación en tiempo constante y respuesta `401` con `WWW-Authenticate: Basic realm="iVytrina staging"`.

## Migraciones D1

- `migrations/0001_auth.sql`: esquema de Better Auth 1.7.14 compilado con `better-auth/db/migration` más `local_mail`.
- `migrations/0002_commerce.sql`: comercios, sucursales, historial y solicitudes, derivado de `scripts/commerce-schema.sql`.

Comprobar desde una base local vacía (nunca contra `.wrangler`, que contiene datos del desarrollador):

```powershell
$env:CI = "true"
node node_modules/wrangler/bin/wrangler.js d1 migrations apply DB --local `
  --persist-to "$env:TEMP\ivytrina-migrations" `
  --config build/server/wrangler.json
Remove-Item Env:CI
```

La aplicación remota de migraciones es una operación separada y autorizada; ningún workflow la ejecuta.

## Comprobaciones locales

```powershell
pnpm run typecheck
pnpm test
pnpm run build
```

Build y verificación de staging sobre el Worker compilado:

```powershell
$env:CLOUDFLARE_ENV = "staging"
try { pnpm run build } finally { Remove-Item Env:CLOUDFLARE_ENV }

# Dry run: no crea ni modifica recursos remotos.
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config build/server/wrangler.json

# HTTP Basic Auth sobre SSR, APIs y assets (aplica migraciones en un D1 temporal).
pnpm test:preview
```

`pnpm test:preview` requiere un build de staging y falla con instrucciones si no existe.

## R2

R2 está postergado porque multimedia todavía no se utiliza. Staging no declara `r2_buckets` ni binding `MEDIA`; la validación del deploy exige el nombre exacto `ivytrina-social-staging`, conserva D1 y rechaza cualquier bucket R2 inesperado. La arquitectura mantiene R2 como integración futura, pero no se requiere bucket, suscripción ni checkout para esta preparación. No se cambian los guards Basic Auth ni `ASSETS`/`run_worker_first`.

Verificación local de esta preparación: typecheck y regeneración de tipos sin `MEDIA`; suite 7/7, Basic Auth 1/1, preview staging 2/2 y E2E 2/2. Build staging y dry-run aprobados con bindings `DB`, `ASSETS` y `APP_ENV`, sin R2. La validación exacta del workflow acepta el build y rechaza nombre incorrecto, D1 ausente o R2 añadido. Ambos jobs de deploy siguen deshabilitados. El ID D1 ficticio no impide estas pruebas locales, pero debe sustituirse únicamente por el ID real tras crear la base con autorización. El build advierte que faltan secretos Basic locales; las pruebas usan credenciales sintéticas y comprueban 503 sin secretos. No se configuraron secretos ni recursos remotos.

## CI y CD

- `.github/workflows/ci.yml`: solo PR hacia `develop`/`main`, eventos opened/synchronize/reopened. Sin trigger push. Instalación congelada, typecheck, tests, Basic Auth, build, E2E y comprobación local del build staging en `windows-latest`. No hay lint ni snapshots visuales configurados. Un push que actualiza un PR elegible sí dispara CI por el evento del PR.
- Ambos jobs de despliegue usan `if: ${{ false }}`. Las promociones se preparan por merge de PR, no por push. Ver validaciones y activación en `docs/08-cicd.md`.
- Las referencias futuras de secretos son `CLOUDFLARE_STAGING_API_TOKEN` / `CLOUDFLARE_STAGING_ACCOUNT_ID` y `CLOUDFLARE_PRODUCTION_API_TOKEN` / `CLOUDFLARE_PRODUCTION_ACCOUNT_ID`. No se crearon ni modificaron secretos. No reutilizar tokens entre ambientes; credenciales solo en el paso de deploy.

### Protección pendiente de develop y main

Las reglas de PR, checks y aprobación son políticas operativas: la auditoría remota confirmó que el repositorio privado no tiene protecciones exigibles en su plan actual.

El contexto aprobado del proyecto declara repositorio privado y GitHub Free. Según la [comparativa oficial de planes](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), las ramas protegidas privadas requieren Pro (cuenta personal) o Team/Enterprise (organización); Free no ofrece la garantía requerida. Consultar también [protecciones](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) y [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).

No se autoriza contratar planes, cambiar visibilidad, cargar tokens ni activar CD.

## Pasos manuales pendientes (Fase 2, requieren autorización)

Cloudflare:

1. Crear la base D1 `ivytrina-nb-staging` y reemplazar el `database_id` de relleno en `wrangler.jsonc`.
2. Mantener R2 postergado: no crear buckets ni habilitar suscripción.
3. Crear el Worker `ivytrina-social-staging` solo mediante operación autorizada; después preparar un token limitado al Worker existente para CD, sin permisos de administración de R2. La provisión D1 y sus migraciones usan autorización separada.
4. Cargar `AUTH_SECRET`, `STAGING_BASIC_USER` y `STAGING_BASIC_PASS` como secretos del Worker de staging.
5. Aplicar las migraciones remotas en una operación autorizada aparte.
6. Ejecutar el primer deploy con dry-run previo.

GitHub:

1. Revisar protecciones de `develop`/`main` y obtener autorización separada antes de activar cualquier job de deploy.
2. Cargar los secretos específicos de staging únicamente con autorización.
3. Validar el runner `windows-latest` con un PR real antes de confiar en el CD.
4. Promover mediante PR `develop → staging` autorizado y validar el evento sin publicar.

## Revisión independiente del guard

Revisión estática por contexto independiente: **sin bloqueadores**. Confirmó que en staging el guard corre antes de assets, APIs y SSR; que `APP_ENV=local` exige hostname `127.0.0.1`; que falla cerrado sin secretos; que `run_worker_first` solo existe en staging; y que registro y buzón quedan cerrados.

Recomendaciones de endurecimiento, ya implementadas en esta iteración:

- Las credenciales se comparan por digest SHA-256 de longitud fija con comparación en tiempo constante.
- El encabezado `Authorization` se elimina antes de despachar a assets, SSR y APIs; Better Auth usa cookies, no ese encabezado.
- El registro de errores de autenticación es una marca fija, sin mensaje, stack ni credenciales.

## Limitaciones conocidas
- F1 corregido: la prueba fallaba por CRLF en Windows, no por el sufijo de peers. Se normaliza exclusivamente la lectura del lockfile en `tests/smoke.test.mjs`; sin cambios en dependencias, lockfile ni `.gitattributes`.
- La recuperación de contraseña queda accesible por API en staging, pero sin buzón ni correo real el enlace no puede leerse. No se amplió el alcance para resolverlo.
- No hay cuentas semilla todavía: crearlas requiere el D1 de staging ya creado y una operación autorizada.
- La validación del runner Windows de GitHub sigue pendiente; los workflows están preparados, no ejecutados.

## Correcciones F1–F4: verificación local

- F2: base64 se decodifica a bytes y luego a UTF-8 estricto; UTF-8 inválido se rechaza. Se preservan digests SHA-256 y comparación de longitud fija. Pruebas ASCII, no ASCII, contraseña incorrecta y Basic malformado: `node --experimental-strip-types --test tests/basic-auth.test.mjs` (ejecución separada de `pnpm test`).
- F3: sin configuración de build o con build no staging, `pnpm test:preview` falla (exit 1, sin skips); con staging válido pasan ambas pruebas.
- Typecheck, builds staging/default y E2E: aprobados. Suite completa `pnpm test`: 7/7 en la repetición y 7/7 con `SMOKE_MODE=preview`.
- Primera ejecución de la suite: `fetch failed` en `tests/commerces.test.mjs:93`. No se modificó ese test: pasó aislado y en las siguientes suites. Causa no determinada; si reaparece, investigar con autorización fuera de estas correcciones.
- El encabezado Basic se consume en staging y no se reenvía; cookies siguen intactas. Un futuro esquema Bearer necesitará rediseñar esta protección temporal porque comparte `Authorization`.
