# Marketplace Apple

**Estado:** base local de React Router SSR, TypeScript y Cloudflare Workers, autenticación local, solicitudes/aprobación de comercios y sistema visual local implementados para pruebas. No es un MVP terminado ni una versión lista para producción. Los detalles de datos, seguridad y UX/UI se aprobarán antes de implementar cada etapa.

## Propósito
Plataforma web mobile-first que conecta comercios que venden productos Apple con compradores. Los compradores buscan y comparan publicaciones de múltiples locales, consultan disponibilidad por sucursal y contactan al vendedor por canales externos. No hay compras ni pagos dentro de la aplicación.

## Documentos y orden de lectura
1. `AGENTS.md`: reglas de trabajo para agentes.
2. `docs/01-vision-y-alcance.md`: visión, usuarios, alcance y exclusiones.
3. `docs/02-reglas-de-negocio.md`: decisiones funcionales y reglas de dominio.
4. `docs/03-backlog-mvp.md`: historias HU-01 a HU-46, prioridad, aceptación y dependencias.
5. `docs/04-roadmap-y-validacion.md`: secuencia de entregas y definición de terminado.
6. `docs/05-decisiones-y-pendientes.md`: arquitectura aprobada, ambientes, autenticación, decisiones confirmadas y cuestiones abiertas.
7. `docs/07-staging.md`: preparación local de staging, política de entornos, migraciones y pasos remotos pendientes.

## Arquitectura aprobada
- Monolito modular con React Router en modo framework, SSR y TypeScript.
- Cloudflare Workers para ejecución del servidor, D1 para datos y R2 para imágenes/documentos.
- Better Auth: correo y contraseña con confirmación de correo, recuperación de contraseña y acceso con Google.
- Solo local, staging y producción; sin previews por rama.
- Sin servicios pagos antes de producción. La referencia inicial de USD 0–5 mensuales no es garantía de capacidad ni autorización para contratar planes pagos.

La selección técnica no equivale a una validación ejecutada. Correo transaccional, autenticación e importaciones dentro de las cuotas gratuitas siguen pendientes de prueba. No se recortan funciones del MVP para cumplir el presupuesto.

## Estado de avance
- [x] Visión y alcance funcional del MVP
- [x] Reglas generales y backlog inicial
- [x] Arquitectura y stack: arquitectura A
- [x] Lineamientos de propiedad, acceso, moderación y flujo de entrega (ver documento 05)
- [x] Validación local de Wrangler y de React Router SSR en Windows
- [ ] Validación del runner Windows de GitHub, antes de implementar workflows
- [ ] Diseño de datos y seguridad de cada etapa (requiere aprobación)
- [ ] Diseño UX/UI de cada etapa (requiere aprobación)
- [x] Base técnica local, build y prueba HTTP automatizada
- [x] Sistema visual local y componentes reutilizables (no es la marca definitiva)
- [ ] Implementación de los módulos del marketplace

**Importante:** P0 y P1 pertenecen al MVP; P1 no significa post-MVP. Los criterios son una base para refinamiento, no permiso para agregar funciones.

## Desarrollo local en Windows
Requiere Node.js 22, versión 22.22.0 o posterior dentro de esa versión mayor, y **pnpm 10.18.3**, fijado en `packageManager`. Validado localmente con Node 22.23.4. Usar únicamente pnpm en este proyecto: `pnpm-lock.yaml` es el lockfile de referencia; no generar `package-lock.json` ni mezclar instalaciones con npm.

```powershell
pnpm install --frozen-lockfile
pnpm run dev
```

Abrir `http://127.0.0.1:5180`. El servidor usa el runtime local de Cloudflare; no necesita login ni credenciales. Detenerlo con `Ctrl+C`. La pantalla de inicio es una comprobación técnica, no el diseño aprobado del producto.

### Comprobaciones
```powershell
pnpm run typecheck
pnpm test
pnpm run build
pnpm run preview
pnpm audit
```

`typecheck` genera los tipos de Wrangler y React Router antes de comprobar TypeScript. `pnpm test` ejecuta los scripts reales `dev` o `preview` en un puerto libre, comprueba HTML SSR, acceso a un módulo cliente y respuesta 404, y detiene sus procesos. También verifica versiones fijadas, el override de seguridad y la política de instalación. No reemplaza pruebas de hidratación en navegador.

`preview` requiere el build previo y ejecuta **localmente** el Worker compilado; no crea previews remotas ni publica en Cloudflare. Para ejecutar la misma prueba HTTP sobre el build:

```powershell
$env:SMOKE_MODE = "preview"
try { pnpm test } finally { Remove-Item Env:SMOKE_MODE }
```

### Flujo Git y CI/CD acordado

CI se divide en tres jobs independientes en Windows: `verify`, `e2e` y `db`.
Los comandos para reproducirlos están en [el runbook de CI/CD](docs/08-cicd.md).
`pnpm test` mantiene su alcance para desarrollo local.

**Actualización:** el flujo definitivo requiere PR `develop → staging` y CD posterior al merge, no por push directo. Ambos despliegues siguen bloqueados. Ver [runbook vigente](docs/08-cicd.md); las referencias anteriores a push directo quedan sustituidas.

CI solo en PR a `develop` o `main` (abierto, actualizado o reabierto), en Windows. Ningún push ejecuta CI por sí solo. Staging no repite la suite; producción queda preparada para PR mergeado de `staging` a `main`. GitHub Free privado no impone estas reglas de rama.

### Comprobar staging local

La configuración de staging se prepara y verifica sin crear recursos remotos. Ver `docs/07-staging.md`. Resumen:

```powershell
$env:CLOUDFLARE_ENV = "staging"
try { pnpm run build } finally { Remove-Item Env:CLOUDFLARE_ENV }
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config build/server/wrangler.json
pnpm test:preview
```

`pnpm test:preview` comprueba HTTP Basic Auth sobre SSR, APIs y assets usando un D1 temporal con las migraciones aplicadas. No crea nada en Cloudflare.

### Instalación controlada
`pnpm-workspace.yaml` aplica el override de `undici` 7.30.1 a todas las ramas del árbol: el override raíz de npm no es suficiente para pnpm. La excepción evita la versión vulnerable que arrastra el plugin Cloudflare 1.65.0; revisarla cuando sus dependencias incorporen la corrección.

Solo `esbuild` y `workerd` tienen permiso para ejecutar scripts de instalación necesarios para sus binarios. `strictDepBuilds: true` hace fallar la instalación ante scripts nuevos no revisados. No habilitar todos los scripts ni aprobar paquetes indiscriminadamente para silenciar errores. La versión exacta de pnpm se comprueba para no cambiar silenciosamente esta política entre versiones mayores.

Al cambiar dependencias de forma intencional, regenerar `pnpm-lock.yaml` con `pnpm install`, revisar los cambios y volver a ejecutar tipos, pruebas, build y auditoría. El modo `--frozen-lockfile` evita modificar el lockfile durante instalaciones reproducibles. Una auditoría sin hallazgos no garantiza ausencia de vulnerabilidades desconocidas.

No hay comandos de despliegue, workflows ni R2 configurado. D1 y autenticación se usan únicamente en desarrollo local. No guardar secretos en archivos versionados; `.env*` y `.dev.vars*` están excluidos de Git salvo `.env.example`. No se inicializó Git ni se creó un repositorio remoto.

### Probar cuentas localmente
Con el servidor detenido:

```powershell
pnpm auth:setup
pnpm auth:admin
pnpm run dev
```

- `auth:setup` crea un secreto aleatorio en `.dev.vars` sin sobrescribir un archivo existente y aplica el esquema de Better Auth en D1 **local**, más la tabla del buzón de pruebas. No crea una base remota. Si el archivo existente no tiene `AUTH_SECRET` generado por este comando, revisarlo manualmente; nunca pegar secretos en el chat.
- `auth:admin` pide nombre, correo y contraseña oculta (mínimo 12 caracteres). Crea únicamente el primer **superadmin** local, con correo confirmado y contraseña hasheada. Rechaza reutilizar cuentas existentes o crear otro superadmin. No pasar contraseñas como argumentos ni usar credenciales reales para pruebas.
- Roles: `superadmin` (administración, solicitudes y altas), `owner` (dueño de uno o más comercios) y `user` (cuenta normal). El registro público siempre crea `user`; los roles no se eligen desde el formulario.
- Para automatización local, `pnpm auth:admin --stdin` acepta exclusivamente JSON por entrada estándar con `name`, `email` y `password` (máximo 4096 bytes). No escribir el JSON secreto en la línea de comandos ni en archivos versionados: debe llegar por un canal de entrada seguro. Las pruebas automatizadas verifican este camino completo; el prompt interactivo requiere validación manual en una terminal real.
- Abrir `/auth/register` para registrar usuarios, `/auth/login` para ingresar y `/auth/forgot` para recuperar contraseña. La confirmación es obligatoria para el registro público; no concede permisos administrativos.
- Abrir `/local-mailbox` y pulsar **Cargar mensajes** para acceder a los enlaces de confirmación/recuperación. No se envía ningún correo real. El buzón contiene enlaces sensibles de prueba: cualquier persona con acceso al equipo puede usarlos. Solo se muestra en desarrollo sobre `127.0.0.1`; no exponer el servidor mediante túneles, proxies o la red local.
- `pnpm auth:clear-mail` borra los mensajes locales, no los usuarios. El buzón muestra mensajes de la última hora; los anteriores se eliminan al generar uno nuevo. Los datos locales persisten bajo `.wrangler/` y no deben compartirse.

Cerrar sesión invalida la sesión en el servidor. Restablecer la contraseña invalida las sesiones anteriores; no se almacenan contraseñas en texto plano ni se imprimen enlaces/tokens en logs de aplicación. La interfaz es funcional para validación, no el tema visual definitivo.

`preview` sigue comprobando el SSR compilado, pero **no habilita esta autenticación ni el buzón**: las páginas responden 404 y la API de autenticación 503. Google, correo real, configuración de staging/producción y adecuación del hash a CPU de Workers Free quedan pendientes. No considerar este incremento listo para producción.

Las pruebas de autenticación crean una copia y una base D1 aisladas en el directorio temporal externo; no usan ni borran tus cuentas locales. Verifican permisos de registro, superadmin inicial, confirmación, sesiones, recuperación y rechazo de orígenes externos. La hidratación en navegador sigue siendo una comprobación aparte.

### Probar solicitudes y alta de comercios
Con el servidor detenido y la autenticación ya preparada:

```powershell
pnpm commerce:setup
pnpm run dev
```

1. Abrir `/commerces` y elegir **Solicitar un comercio** (`/commerces/new`). El formulario es público: no requiere sesión y pide nombre de contacto, nombre del comercio, correo, WhatsApp, ciudad y modalidad. Enviar **no** crea el comercio, no crea una cuenta y no concede permisos.
2. Ingresar como superadmin en `/auth/login` y abrir `/admin/requests`. La solicitud aparece como **Recibida**. Contactar a la persona por el correo o WhatsApp mostrados.
3. Pedirle que se registre en `/auth/register` y confirme su correo desde `/local-mailbox`. La cuenta debe quedar verificada.
4. En la solicitud, elegir **Dar de alta**, buscar la cuenta por correo y completar el comercio y su primera sucursal. Si la cuenta no coincide con el correo de la solicitud, hay que confirmar explícitamente la diferencia.
5. Al confirmar, el comercio queda **aprobado** y asignado, la solicitud pasa a **Resuelta** y la cuenta pasa a `owner` si era `user`. El dueño lo ve en `/commerces/mine` y puede editarlo.
6. Las solicitudes se pueden **Descartar** y **Reabrir**; una resuelta no se puede volver a convertir. El superadmin puede editar cualquier comercio desde `/admin/applications`; cada edición administrativa queda registrada sin cambiar propietario ni estado.

`commerce:setup` crea las tablas e índices nuevos en D1 local (comercios, sucursales, historial administrativo, auditoría de ediciones, suspensión, solicitudes y su historial); es repetible, agrega solo columnas faltantes y no altera cuentas ni registros existentes. Debe ejecutarse después de `auth:setup`. No acepta operaciones remotas. No borres `.wrangler/` como forma de actualizar el esquema: contiene tus cuentas y datos locales.

Datos validados: nombres y ciudad hasta 120 caracteres, dirección hasta 240, motivo hasta 1000; WhatsApp con código de país y 7–15 dígitos sin espacios; solicitud JSON hasta 32 KiB. La solicitud pública valida correo, teléfono y campos permitidos. Las escrituras privadas verifican sesión, rol, propiedad y origen en el servidor. Las decisiones administrativas registran actor, acción, motivo y fecha; las versiones y escrituras en lote evitan decisiones obsoletas o cambios parciales. El alta y la resolución de la solicitud se confirman en un mismo lote transaccional.

Las pruebas usan bases temporales aisladas. La caché de Vite vive en `.wrangler/vite-cache` de cada copia, no en el `node_modules` compartido: así varios servidores de prueba no sobrescriben sus dependencias optimizadas.

`pnpm test` ejecuta regresiones HTTP/SSR, de autenticación y comercios. `pnpm test:e2e` ejecuta la aceptación real con Playwright sobre Edge en una copia temporal: solicitud pública, registro, confirmación en el buzón local, alta asistida, edición y persistencia del dueño, permisos, recuperación, dos pestañas, conflicto de versión, perfil y suspensión. No usa la base del desarrollador ni requiere descargar un navegador si Edge está instalado.

La ciudad es texto solo para estas pruebas: provincia y lista normalizada siguen pendientes. Ya existen perfil local (descripción, teléfono y redes) y suspensión administrativa con auditoría; logo en R2, bloqueo y fichas públicas siguen pendientes. Las pantallas y APIs de comercios están deshabilitadas en preview/producción. No declarar M1/M8 completos.

### Sistema visual local
La interfaz usa Tailwind v4, shadcn/ui y componentes compartidos en `app/components/`; los tokens viven en `app/app.css`. La identidad aprobada es **Soft Graphite**: fondo `#EEF0F2`, superficie `#F9FAFB`, grafito `#25282D` y texto secundario `#606670`. Los estados usan success, warning, destructive e info con fondos suaves; el grafito sigue siendo el color de acción. Inputs con borde accesible y foco sólido; sin modo oscuro.

Reglas para pantallas nuevas:

- Componer con `AppShell`, `PageHeader`, `StatusBadge`, `EmptyState`, `InlineAlert`, `SubmitButton`, `MotionIcon` y las primitivas de `app/components/ui/`.
- No definir colores, botones, badges ni mensajes de estado locales en las rutas.
- Primera carga de una lista: `ListSkeleton`; formulario existente: `DetailSkeleton`; mutación: spinner en el botón. Nunca skeleton y spinner para la misma operación.
- Iconos interactivos: estáticos en reposo; movimiento semántico de 150–250 ms en hover/foco/clic y respeto por `prefers-reduced-motion`.
- Revisar móvil, teclado, foco visible y estados vacíos/error. Ver `docs/06-diseno-ui.md`.

## Próximo paso
Continuar con el catálogo maestro Apple (M2) sobre el cierre local de M1. Google, correo real, logo en R2, provincia/ciudad normalizadas, bloqueo y antiabuso de infraestructura siguen pendientes antes de producción. Consultar `docs/05-decisiones-y-pendientes.md`.
