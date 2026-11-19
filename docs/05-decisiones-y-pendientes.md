# 05 — Registro de decisiones y pendientes

**Estado:** base funcional, arquitectura y lineamientos de trabajo acordados. Base técnica, autenticación, solicitudes/aprobación de comercios y sistema visual local implementados para pruebas; sin despliegues ni servicios externos configurados. Los módulos M1/M8 todavía son parciales. Los detalles de cada etapa se definirán y aprobarán antes de implementarla.

### Incremento local de identidad aprobado
- Better Auth 1.7.14 con D1 local: usuarios, sesiones, credenciales y verificaciones; rol público predeterminado `user`, no editable desde el registro.
- Registro, ingreso/cierre de sesión, confirmación y recuperación mediante buzón local de pruebas. El superadmin inicial usa correo/contraseña, con correo confirmado por comando local; no hay bootstrap HTTP público.
- Sin dominio propio: no configurar proveedor ni enviar correo real. Resend es recomendación provisional, no servicio activado. Google y correo real siguen pendientes del MVP.
- Autenticación y buzón habilitados solo en desarrollo sobre `127.0.0.1`; no disponibles en el build de preview/producción. Es una validación local, no una implementación productiva terminada de HU-02.
- Alta de comercio aprobada e implementada como incremento local descrito a continuación: nombre, ciudad, dirección pública si atiende presencialmente y WhatsApp obligatorio. Se admiten solo entregas, nombres repetidos y preparación de sucursales durante aprobación. Revisión administrativa de datos sin contacto obligatorio. Provincia inicial pendiente.

### Incremento local de comercios aprobado
- Tres tablas nuevas: comercio (propietario, nombre, WhatsApp, estado, motivo y versión), sucursal (comercio, nombre, ciudad, modalidad, dirección, contacto propio opcional y actividad) e historial administrativo (actor, acción, motivo y fecha). Alta local separada mediante `pnpm commerce:setup`, sin cambiar cuentas existentes.
- Panel del propietario con varios comercios, alta/edición y sucursales; solicitudes pendientes sin presencia pública. El propietario puede preparar/corregir datos, no cambiar estados administrativos. Editar un aprobado mantiene su aprobación; editar un rechazado no lo reabre.
- Panel administrativo de revisión: aprobar o rechazar pendientes con motivo obligatorio; reabrir rechazadas. Acciones auditadas y versiones verificadas para evitar decisiones obsoletas. Los controles de propiedad y rol son del servidor.
- Ciudad como texto validado para la prueba local, expresamente aprobado mientras provincia/lista normalizada siguen pendientes. Dirección obligatoria solo si atiende presencialmente; contacto de sucursal vacío hereda WhatsApp general.
- Pantallas funcionales mínimas, sin tema definitivo. DEV/127.0.0.1 únicamente; preview/producción no habilitados. Sin fichas públicas, catálogo, publicaciones ni suspensión/bloqueo en este incremento; esas reglas aprobadas permanecen pendientes de implementación.

### Incremento local de roles y solicitudes públicas aprobado
- Roles: `superadmin` (administración, solicitudes y altas), `owner` (dueño de uno o más comercios) y `user` (cuenta normal). El registro público siempre crea `user`; los roles no se eligen desde el cliente. Norma de compatibilidad: cualquier rol desconocido falla cerrado como `user`.
- La solicitud pública de comercio es anónima y no crea comercios, cuentas ni permisos. Se guarda en `commerce_request` con estado `received`; el superadmin contacta al solicitante, verifica su cuenta y completa el alta.
- El alta asistida crea el comercio **aprobado**, lo asigna a una cuenta con correo verificado, promueve `user` a `owner` cuando corresponde y marca la solicitud `resolved` en un mismo lote. `discarded` puede reabrirse; `resolved` no se reconvierte. Los envíos repetidos se conservan como solicitudes independientes.
- El superadmin puede editar cualquier comercio; cada edición ajena queda auditada en `commerce_edit` sin cambiar propietario ni estado. La propiedad sigue verificándose por fila en el servidor.
- El formulario público pide datos mínimos (contacto, comercio, correo, WhatsApp, ciudad y modalidad); el alta completa comercio y primera sucursal. Sin borrado automático en esta etapa local.

### Cierre local M1: seguridad, perfil y suspensión
- El `POST /api/commerces` heredado quedó cerrado: el único alta válida es solicitud anónima → cuenta con correo verificado → alta asistida. Las APIs de comercios exigen sesión con correo confirmado y mismo origen; el alta directa responde 405.
- Se incorporó Playwright como dependencia de desarrollo y una aceptación aislada en Edge que cubre el recorrido público completo (solicitud anónima → registro → confirmación en el buzón local → alta asistida → edición y persistencia), permisos, recuperación de contraseña, aprobación, dos pestañas, conflicto de versión, edición de perfil y suspensión/reactivación. El comando es `pnpm test:e2e`.
- El perfil suma descripción, teléfono y redes editables por el propietario. La suspensión es un estado operativo separado de la aprobación (`suspended`), con motivo e historial en `commerce_suspension`; no cambia el estado administrativo ni permite que una edición la levante.
- La migración local es aditiva: `pnpm commerce:setup` agrega columnas y tablas faltantes sin borrar cuentas ni comercios. Provincia/ciudad normalizadas, logo en R2, Google, correo real y antiabuso de infraestructura siguen pendientes.
- M1 continúa parcial: este cierre es local y no acredita las integraciones externas ni un despliegue productivo.

### Preparación local de staging (opción B)
- Se aprobó un staging funcional controlado: autenticación, comercios y administración habilitados solo con `APP_ENV=staging`, protegidos por HTTP Basic Auth temporal, con registro público y buzón local deshabilitados y datos exclusivamente sintéticos.
- La política de entorno se resuelve en runtime (`APP_ENV`) y deniega por defecto. `APP_ENV=local` exige además hostname loopback, de modo que un despliegue remoto no hereda herramientas locales. Producción sigue sin configurar y deniega toda capacidad privada.
- Los assets de staging pasan por el Worker (`assets.run_worker_first` + binding `ASSETS`) para que el guard no pueda eludirse; esa configuración no se traslada a producción.
- Migraciones D1 versionadas en `migrations/` (Better Auth y comercios), comprobadas sobre una base local vacía. La aplicación remota queda como operación separada y autorizada.
- Worker staging: `ivytrina-social-staging`, con nombre explícito sin cambiar `apple-marketplace-local` ni sus datos locales. D1 staging: `ivytrina-nb-staging`, todavía con identificador ficticio hasta autorizar su creación remota. R2 queda postergado: staging no declara binding `MEDIA` ni requiere bucket o suscripción. Observability se limita a logs básicos, sin trazas pagas.
- Workflows preparados en `.github/workflows`, no ejecutados en GitHub. Ver el flujo vigente en `docs/08-cicd.md`.
- Sin commits, push, PR, despliegues, secretos remotos ni facturación en esta fase. Ver `docs/07-staging.md`.

## Arquitectura A aprobada
| Área | Decisión |
|---|---|
| Aplicación | Monolito modular con React Router en modo framework, SSR y TypeScript. |
| Servidor | Cloudflare Workers. |
| Base de datos | Cloudflare D1; no PostgreSQL externo ni Supabase en la arquitectura seleccionada. |
| Archivos | Cloudflare R2 para imágenes y documentos. |
| Autenticación | Better Auth; correo y contraseña con confirmación de correo, recuperación de contraseña y acceso mediante Google. |
| Ambientes | Solo local, staging y producción; sin previews por rama. |
| Costos | Sin servicios pagos antes de producción. Referencia inicial de USD 0–5 mensuales para producción, flexible según crecimiento y aprobación; no es garantía de costo ni autorización de gasto. |

La aprobación selecciona tecnologías, no acredita pruebas de compatibilidad, rendimiento o seguridad. No autoriza instalaciones, implementación, despliegues ni cambios en servicios externos. No activar automáticamente Workers Paid ni otros planes pagos.

## Decisiones funcionales confirmadas
- Todos los productos Apple; despliegue inicial en varias ciudades de una provincia.
- Compradores sin registro para explorar/contactar; registro solo para reseñas.
- Aprobación administrativa solo para el alta de locales. Las ediciones válidas posteriores del perfil son públicas inmediatamente si el local sigue aprobado y activo; suspensión y moderación permanecen vigentes.
- Múltiples sucursales con un único catálogo compartido y disponibilidad por sucursal.
- Usados individuales; nuevos agrupados por modelo y variante.
- iPhone usado: modelo, capacidad, batería, estado estético, color e imágenes requeridos para publicación.
- Precio opcional («Consultar precio»).
- Nuevo: modalidad de stock elegida por producto y sucursal, entre cantidad exacta o indicador disponible/no disponible; el mismo producto puede usar modalidades distintas sin duplicar su publicación.
- Importación y edición masiva mediante Excel, Word y PDF con texto/tablas; escaneados excluidos.
- Al actualizar publicaciones existentes mediante importación, una celda vacía conserva el valor actual; no significa borrar. Esta regla no define valores por defecto para nuevas publicaciones.
- Fotografías después de importar, individualmente o por lote; obligatorias para publicar.
- Contacto por WhatsApp, teléfono y redes; formulario interno fuera del MVP.
- Si una sucursal no tiene contacto propio, usa el general del comercio; WhatsApp mantiene la referencia al producto y la sucursal.
- Reseñas: una por usuario/local, editable, publicación automática con filtros antispam y moderación posterior.
- Un propietario puede reseñar otros comercios con su misma cuenta, pero no el propio; la prohibición se valida en el servidor.
- Cotizador, métricas, monetización y pagos fuera del MVP.

## Base acordada para iniciar el desarrollo

### Datos, acceso y moderación
- Una cuenta puede ser propietaria de varios comercios; cada comercio tiene un único propietario y aprobación independiente. No se incorpora administración compartida ni empleados.
- La suspensión de un comercio oculta su presencia pública, pero permite a su propietario consultar y corregir sus datos y catálogo. Reactivarlo sigue siendo una decisión administrativa.
- El bloqueo es reversible y conserva los datos. Bloquear un comercio impide administrarlo y lo oculta, sin bloquear los demás comercios de la cuenta.
- Bloquear una cuenta impide su acceso autenticado y oculta todos sus comercios y ofertas. Al desbloquearla, solo recuperan visibilidad los comercios aprobados, activos y sin restricciones propias; las publicaciones mantienen sus requisitos de validez y disponibilidad.
- Una solicitud de comercio rechazada solo puede volver a revisión cuando el administrador la reabra.
- El usuario afectado ve el motivo de suspensión o bloqueo; el propietario ve el motivo de una publicación ocultada.
- Corregir una publicación o reseña ocultada por moderación no levanta la restricción: requiere revisión administrativa.
- Las reseñas válidas de una cuenta bloqueada permanecen visibles y cuentan en el promedio, salvo moderación independiente.
- El público ve disponibilidad, nunca cantidades exactas. La modalidad interna de stock por producto/sucursal y el precio opcional no cambian. Las monedas admitidas siguen pendientes.
- Las comprobaciones de propiedad y permisos se realizan en el servidor; no se confía en identificadores o roles enviados por el cliente. Las restricciones administrativas no pueden eliminarse mediante ediciones del propietario.

### Trabajo, interfaz y entrega
- shadcn/ui es la base elegida para componentes; tema, preset y pantallas se definirán antes de la etapa de UI correspondiente.
- Sistema visual local aprobado: **Soft Graphite** (fondo `#EEF0F2`, superficie `#F9FAFB`, grafito `#25282D`, texto secundario `#606670`, borde `#DADDE2`, hover `#E5E8EC`), radios de 14 px y Geist. Los estados usan `success` `#2F6B4F`, `warning` `#7A4B00`, `destructive` `#B42318` e `info` `#245C87` con fondos suaves y texto/icono. Los campos usan borde `#7A828E` y foco sólido por accesibilidad; sin modo oscuro. Se implementó con Tailwind v4 y shadcn/ui copiado como código propio; ver `06-diseno-ui.md`.
- Usar ODD y TDD cuando exista un comportamiento determinista comprobable; verificación proporcional al riesgo. No adoptar SDD ni ceremonias redundantes.
- Gestor de paquetes: pnpm 10.18.3 fijado en `packageManager`, con `pnpm-lock.yaml` como único lockfile. Instalación reproducible mediante `pnpm install --frozen-lockfile`; scripts de dependencias permitidos solo para `esbuild` y `workerd`, con fallo ante scripts nuevos no revisados. Override nativo de pnpm para `undici` 7.30.1; no mezclar instalaciones npm/pnpm.
- Repositorio privado en GitHub Free, con un único desarrollador y sin aprobaciones obligatorias de terceros.
- El flujo vigente y sus condiciones de activación están en `docs/08-cicd.md`. Ambos jobs de despliegue siguen bloqueados; producción no está configurada y las migraciones quedan separadas.
- GitHub Free privado no impone estas condiciones mediante protecciones de ramas: el control previo al merge es manual; el bloqueo de despliegue por CI fallido debe implementarse en el workflow.
- Minimizar minutos con un job de validación sin matrices innecesarias, caché de dependencias y cancelación de validaciones obsoletas. No duplicar validaciones por PR y push de una rama de trabajo; la validación del commit integrado antes de desplegar sí es intencional. No cancelar despliegues en curso; serializarlos por ambiente.
- No usar Workers Builds ni previews por rama. Evitar uso facturable adicional; verificar los controles de facturación antes de habilitar Actions. Agotar la cuota detiene CI y despliegues, no autoriza omitir controles ni pagar.
- Las migraciones remotas no forman parte del despliegue automático de aplicación. Planificarlas y autorizarlas por separado, especialmente si modifican datos o afectan producción; un rollback de código no revierte datos.

## Orden de preparación y desarrollo
1. **Validación técnica local completada:** Wrangler 4.153.0, CLI, empaquetado sin despliegue y Worker local con respuestas HTTP 200/404, usando Node 22.23.4 y npm 10.9.9 en Windows. Prueba temporal eliminada, sin credenciales ni despliegues.
2. **Base de aplicación implementada con autorización:** React Router 8.5.0 SSR, React 19.3.1, TypeScript 5.9.3, Vite 8.3.5, plugin Cloudflare 1.65.0 y Wrangler 4.153.0. Inicio técnico mínimo, tipos y build; prueba HTTP de desarrollo y del Worker compilado. Sin tema visual, módulos de negocio, autenticación o bindings D1/R2. `README.md` contiene los comandos locales. Validación en navegador de hidratación y experiencia visual aún pendiente.
3. **Control de versiones y CI:** inicializar Git y conectar el repositorio privado solo con autorización específica. Validar Wrangler en el runner Windows elegido antes de adoptar los workflows definitivos; una prueba en el equipo local no acredita compatibilidad con Windows Server de GitHub. Una prueba remota requiere autorización y consume minutos.
4. **Fundamentos funcionales:** antes de M1/M2/M8 básico, acordar esquema inicial, matriz de permisos, estados, identidad y pantallas mínimas; implementar solo lo necesario para esa etapa.
5. **Resto del MVP:** seguir `04-roadmap-y-validacion.md`. Definir variantes y disponibilidad antes de M3; búsqueda/contacto antes de M5/M6; formatos, conflictos y límites antes de M4; antispam y moderación antes de M7/M8 completo.

Cada etapa debe confirmar alcance, decisiones bloqueantes, pruebas y autorización antes de implementar. No aprobar monedas, límites, proveedores, esquemas definitivos ni diseños visuales por omisión. Las pruebas de autenticación e importaciones deben anticiparse antes de comprometer una solución dependiente de su viabilidad gratuita.

## Pendientes técnicos por resolver en su etapa (no son cambios al alcance)
- Elegir proveedor de correo transaccional compatible con el requisito de no pagar antes de producción; validar requisitos de dominio, cuotas y entrega para confirmación y recuperación.
- Validar CPU y memoria de autenticación e importaciones en Workers Free, y compatibilidad real de los parsers para los tres formatos. Si una limitación bloquea la validación, informarla antes de proponer gastos; no recortar funciones ni reducir seguridad.
- Definir flujos definitivos de sesiones, recuperación, Google y vinculación segura entre métodos de acceso; la aprobación de Better Auth no aprueba automáticamente sus valores por defecto.
- Definir separación de datos, archivos, secretos y callbacks de Google entre local, staging y producción.
- Definir modelo de entidades, identificadores, permisos y auditoría.
- Definir diseño de UI y sistema visual, accesibilidad y navegación móvil.
- Definir estrategia de extracción de texto/tablas para Excel/Word/PDF, límites de archivo, manejo de errores y costos. El procesamiento en navegador o en un servicio adicional sigue siendo una alternativa por evaluar, no una decisión aprobada.
- Definir mecanismo de asociación de imágenes por lote y formato de plantilla Excel.
- Definir reglas de ordenamiento de resultados y experiencia de filtros.
- Definir límites antispam, moderación y requisitos de privacidad/legales aplicables.
- Definir umbrales de performance, volumen esperado, costos máximos y alcance del piloto.

## Refinamientos funcionales no bloqueantes
- Escala normalizada de estado estético, validación de batería, y atributos obligatorios por categoría distinta de iPhone.
- Política de publicaciones sin disponibilidad y cómo se muestra el histórico en panel privado.
- Tratamiento de duplicados, filas rechazadas y conflictos entre vista previa y confirmación; la conservación de valores ante celdas vacías ya está aprobada.
- Mecanismo explícito para vaciar campos en actualizaciones masivas, aún no definido.
- Conversión entre cantidad exacta y disponible/no disponible; no se ha definido cómo recuperar una cantidad exacta al cambiar de modalidad.

## Trazabilidad de las aclaraciones aprobadas
| Decisión | Referencias afectadas |
|---|---|
| Aprobación solo para alta | BN-01; HU-03. |
| Stock por producto y sucursal | BN-14; HU-16. |
| Celda vacía conserva valor existente | BN-19; HU-22. |
| Propietario reseña otros comercios, no el propio | BN-25; HU-35 y HU-36. |
| Contacto general cuando la sucursal no tiene propio | BN-03 y BN-24; HU-04, HU-33 y HU-34. |
| Correo/contraseña con confirmación y Google | Identidad y acceso; HU-02 y HU-35. |

Estas aclaraciones mantienen los ocho módulos y las 46 historias: 39 P0 y 7 P1. No se aprueban por implicación las propuestas pendientes de diseño.

## Protocolo de cambios
Cualquier cambio al MVP debe indicar: decisión original, motivo, historias afectadas, impacto en reglas/dependencias y aprobación del propietario del proyecto. No asumir funcionalidades adicionales por conveniencia técnica.
