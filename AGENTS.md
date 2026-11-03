# AGENTS.md — Marketplace Apple

## Objetivo y estado
Marketplace de consulta de productos Apple de varios comercios y sucursales. Priorizar una experiencia mobile-first, rápida, accesible y mantenible; entregar incrementos pequeños sin reescrituras ni sobreingeniería.

- Visitantes exploran y contactan por WhatsApp/teléfono/redes; no hay checkout. Compradores registrados reseñan comercios.
- Un propietario puede tener varios comercios; cada comercio tiene un único propietario y aprobación independiente. Las sucursales comparten catálogo, no publicaciones duplicadas.
- Ya existen autenticación y solicitudes/aprobación de comercios para pruebas locales. M1/M8 son parciales; no presentar el MVP como terminado ni listo para producción.
- Google, correo real, catálogo/productos, fichas públicas y otras partes del MVP siguen pendientes. Consultar el estado vigente, no asumir que algo existe porque está aprobado.

## Alcance y autorización
- Primero inspeccionar y planificar proporcionalmente. Una consulta, auditoría o propuesta no autoriza editar archivos; durante auditorías no usar correcciones automáticas.
- No implementar, instalar/actualizar dependencias, inicializar Git, crear ramas, commits, push, PR, merges, despliegues ni modificar servicios externos sin autorización explícita para esa operación.
- Una implementación autorizada incluye sus cambios, documentación y pruebas locales necesarias; no pedir permiso para cada paso. Detenerse ante decisiones de producto pendientes, operaciones destructivas o autorizaciones externas faltantes.
- La arquitectura A y el alcance funcional están aprobados: no reabrirlos. Para una decisión nueva de infraestructura, autenticación, esquema o gasto, presentar alternativas, impacto/costo y recomendación antes de ejecutarla.
- Mantener las 46 historias del MVP (P0 y P1). No agregar cotizador, formulario interno de consultas, chat, métricas, pagos, suscripciones ni publicidad.
- Conservar funciones y datos existentes. No eliminar paquetes/código sin comprobar sus usos ni ampliar alcance para resolver un problema no relacionado.
- Trabajar en la raíz seleccionada de este proyecto; una carpeta anidada con otro proyecto no es autorización para modificarla ni adoptar su stack.

## Contexto antes de trabajar
- Al iniciar una etapa, leer `README.md` y los cinco documentos de `docs/` enumerados al final. En cambios puntuales, revisar sus reglas aplicables y el código real antes de editar.
- Usar `docs/05-decisiones-y-pendientes.md` para distinguir decisiones aprobadas, implementaciones verificadas y pendientes. Definir datos, permisos y pantallas antes de implementar cada etapa.
- Revisar `package.json`, configuración y pruebas antes de asumir rutas, scripts, dependencias o herramientas. Este archivo no sustituye sus fuentes.

## Stack y estructura
Arquitectura A: React Router en modo framework con SSR y TypeScript; Cloudflare Workers, D1, R2 y Better Auth. React/Vite ya están instalados; comprobar sus versiones fijadas en `package.json`. No reemplazar la arquitectura por una SPA con localStorage ni incorporar otro backend.

| Ruta | Responsabilidad |
|---|---|
| `app/routes.ts`, `app/routes/` | Rutas y pantallas SSR. |
| `app/lib/` | Tipos y utilidades compartidas; no importar secretos ni módulos del servidor al cliente. |
| `workers/app.ts`, `workers/` | Entrada Worker, autenticación, APIs, permisos y acceso D1. |
| `scripts/` | Preparación local controlada y esquema; no ejecutar automáticamente contra remoto. |
| `tests/` | Regresiones Node/HTTP con datos y procesos aislados. |
| `wrangler.jsonc`, `vite.config.ts` | Bindings, ejecución local y build. |
| `references/` | Referencias visuales; orientan estética, no agregan funcionalidades. |

R2 y shadcn/ui están elegidos, pero eso no significa que estén configurados. No asumir React Query, Zustand, SheetJS, jsPDF, Tailwind o Radix instalados; verificar antes y pedir autorización para incorporarlos.

## Paquetes y comandos
- Usar pnpm y respetar `packageManager` y la versión fijada. Para dependencias autorizadas, actualizar el manifiesto/configuración necesarios y **solo `pnpm-lock.yaml` entre los lockfiles**. No generar, borrar ni actualizar lockfiles de npm/Bun/u otros gestores sin autorización de migración; preservar los que existan.
- Instalación reproducible: `pnpm install --frozen-lockfile`. No mezclar instalaciones con npm/Bun ni ejecutar actualizaciones forzadas para silenciar auditorías.
- Respetar `pnpm-workspace.yaml`: permisos de instalación limitados a dependencias revisadas, `strictDepBuilds` y override de seguridad vigente. No habilitar todos los scripts ni retirar protecciones sin evaluación y autorización.

| Comando existente | Uso |
|---|---|
| `pnpm run dev` | Desarrollo en `127.0.0.1`. |
| `pnpm run typecheck` | Genera tipos Wrangler/React Router y comprueba TypeScript; genera archivos locales. |
| `pnpm test` | Regresiones de paquetes, SSR, autenticación y comercios. |
| `pnpm run build` | Compila cliente y Worker en `build/`, no `dist/`; no acredita por sí solo corrección de tipos. |
| `pnpm run preview` | Ejecuta localmente el Worker compilado; requiere build, no despliega. |
| `pnpm auth:setup`, `pnpm commerce:setup` | Preparan esquema local; leer documentación antes de ejecutarlos, nunca usarlos para resetear datos. |
| `pnpm auth:admin` | Crea el administrador inicial local; no pasar contraseñas por argumentos ni compartirlas en el chat. |
| `pnpm auth:clear-mail` | Borra mensajes de prueba locales; no usuarios. |
| `pnpm audit` | Informa vulnerabilidades conocidas; no garantiza seguridad absoluta. |

Comprobar scripts nuevamente antes de usarlos. Actualmente no existen `lint`, `test:e2e`, `test:e2e:types` ni `test:e2e:production`; no inventar ejecuciones ni instalar herramientas para agregarlos sin autorización.

## Seguridad y persistencia
- Reutilizar la capa del servidor y los helpers existentes, especialmente `createLocalAuth`/sesión y las reglas de comercios. Los componentes no acceden directamente a D1 ni almacenan una copia de la base en localStorage.
- Verificar sesión, propietario y rol en el servidor para cada lectura/escritura privada; nunca confiar en roles, propietarios, estados o identificadores enviados por el cliente. No filtrar datos de otro comercio.
- Conservar validación de origen, campos permitidos, límites de entrada, consultas parametrizadas y errores sin secretos. Mostrar éxito solo tras confirmar persistencia.
- Preservar versiones, escrituras atómicas y sus guardas: una confirmación obsoleta o doble envío no debe generar cambios parciales ni acciones administrativas duplicadas. Un escenario de carrera exitoso no prueba todos los caminos concurrentes.
- No cambiar aprobación/rechazo desde ediciones del propietario ni eludir la reapertura administrativa. Las restricciones de suspensión/bloqueo aprobadas no desaparecen por editar o reactivar otros estados; no afirmar que ya están implementadas.
- Ante datos ilegibles, esquema incompatible o fallo de validación, bloquear la operación y conservar los datos; no reinicializar silenciosamente ni aplicar migraciones destructivas. Respaldar antes de modificar formatos/datos existentes o restaurarlos y autorizar esas operaciones por separado.
- No borrar `.wrangler/` para reparar un error: contiene datos locales. No usar cuentas, contraseñas, perfiles ni bases reales en pruebas que puedan modificarlos.
- Mantener la confirmación del registro público. La excepción del administrador inicial es una operación local controlada, no un bypass del registro/API públicos.
- Autenticación, buzón y comercios actuales son locales: preservar las guardas DEV/loopback y la exclusión de preview/producción. No exponerlos por túneles/red ni imprimir tokens, enlaces de recuperación o contraseñas.
- Mantener secretos fuera de archivos versionados y del bundle cliente. `.dev.vars`, `.wrangler/` y `build/` pueden contener material sensible aunque estén ignorados: no adjuntarlos ni publicarlos.
- En importaciones futuras, validar formato, contenido, tamaño, identificadores y pertenencia; usar vista previa y confirmación antes de escribir. Reutilizar las reglas de `docs/02`, sin adivinar coincidencias ni convertir celdas vacías en borrados.

## Interfaz, rendimiento y movimiento
- Usar las capturas `references/vitryna image 1.jpeg` y `references/vitryna image 2.jpeg` como referencia: superficies claras, imágenes protagonistas, bordes suaves y adaptación móvil/escritorio. La identidad local aprobada es **Soft Graphite**: fondo `#EEF0F2`, superficie `#F9FAFB`, grafito `#25282D`, secundario `#606670`, borde `#DADDE2`, hover `#E5E8EC`; estados success/warning/destructive/info con fondos suaves; inputs con borde accesible y foco sólido; sin modo oscuro. La marca y el logo definitivos siguen pendientes.
- Las pantallas actuales son funcionales, no una identidad visual definitiva. No rediseñar ni instalar/reinicializar shadcn/Tailwind sin autorización. Una vez aprobado el sistema visual, reutilizar sus colores, tipografía, espaciado, componentes y estados en todas las pantallas.
- No copiar carrito, favoritos, anuncios, métricas ni reseñas de productos de las capturas: no amplían el alcance del MVP. Reutilizar componentes existentes antes de agregar variantes.
- Toda pantalla nueva compone los tokens de `app/app.css`, las primitivas de `app/components/ui/` y los patrones de `app/components/`; no define colores, botones, badges ni mensajes de estado propios. Si un patrón se repite, extraerlo. Ver `docs/06-diseno-ui.md`.
- Carga inicial: `ListSkeleton`/`DetailSkeleton`. Mutación: `SubmitButton` con `Spinner`. Nunca ambos para la misma operación; bloquear solo la tarjeta afectada en administración.
- Llamar hooks incondicionalmente y antes de retornos anticipados. Evitar módulos exclusivos del navegador en SSR y diferencias de hidratación. Revisar foco, etiquetas, teclado, carga, vacíos, errores y formularios/tablas en pantallas pequeñas.
- Mantener reglas de negocio fuera de componentes visuales. Evitar escrituras por fila y cargas pesadas anticipadas al diseñar importaciones; evaluar carga diferida antes de agregar optimizaciones complejas.
- Iconos interactivos: estáticos en reposo; microanimación semántica de 150–250 ms con `transform`/`opacity`, nunca bucles ni animaciones al cargar. `hover`/`focus-visible` anticipan y vuelven a reposo; click/tap confirma una vez sin retrasar la acción.
- Reutilizar el mismo movimiento para cada acción: crear/guardar → escala o pulso; editar → inclinación; subir/bajar/navegar → desplazamiento correspondiente; actualizar → giro; copiar → desplazamiento leve; cerrar → rotación corta; eliminar → movimiento sobrio.
- Chevron, menú y tema animan al cambiar de estado; hover solo realza. Respetar `prefers-reduced-motion`: sin animación cuando esté activo. Solo los indicadores de carga pueden animarse mientras haya una operación pendiente. El movimiento no sustituye foco, confirmaciones ni nombres accesibles; no agregar dependencias decorativas.

## Pruebas de aceptación y verificación
- Ante un fallo reportado, reproducirlo primero. Para cambios deterministas con un ejecutor adecuado, agregar la regresión y observar RED antes de implementar GREEN; comprobar el comportamiento previo de los caminos compartidos que se toquen.
- Reutilizar las pruebas y fixtures existentes. Si se incorpora `tests/e2e`, leer primero `tests/README.md` y la configuración Playwright que exista; no crear una configuración paralela ni usar perfiles reales. Su ausencia actual no es autorización para instalar Playwright.
- Probar el comportamiento por la interfaz pública y, para UI, en un navegador real: completar acciones, recargar y verificar persistencia. Cubrir errores, listas vacías y escrituras/importaciones rechazadas; conservar capturas/trazas de fallos en ubicaciones de prueba ignoradas y sin secretos.
- Ante una escritura rechazada, comprobar que los datos almacenados permanecen intactos. Medir igualdad de bytes cuando corresponda; para D1 distinguir filas/datos de metadatos variables y archivos WAL. No llamar “bytes sin cambios” a una comparación solo lógica ni incluir duraciones del motor en comparaciones de filas.
- Para estado compartido, extender pruebas de dos pestañas en el **mismo contexto**, incluyendo confirmaciones obsoletas, doble envío y efectos duplicados. Las carreras HTTP son complementarias, no equivalentes a probar la coordinación de la UI en dos pestañas.
- Aislar bases, archivos, perfiles y procesos en temporales externos al proyecto; nunca reutilizar los datos del desarrollador. Mantener la caché Vite por copia en `.wrangler/vite-cache`, no en el `node_modules` compartido. Detener solo procesos de las pruebas y limpiar sus temporales al terminar, conservando la evidencia de fallos.
- Antes de declarar verificado un cambio de comportamiento, ejecutar `pnpm test`, suites afectadas, `pnpm run typecheck` y `pnpm run build`. Para el Worker compilado: después del build, establecer `$env:SMOKE_MODE='preview'`, ejecutar `pnpm test` y quitar la variable en `finally`.
- Ejecutar también lint y `pnpm test:e2e`, `pnpm test:e2e:types`, `pnpm test:e2e:production` cuando existan y sean aplicables. Si faltan scripts, navegador o herramientas, reportarlos como no disponibles: no simular PASS ni confundir HTTP/SSR/build con hidratación, UX o pruebas productivas.
- Verificar dependencias cambiadas con instalación congelada y auditoría; informar fallos, omisiones y limitaciones. Una modificación pasiva de documentación requiere lectura estructural, no inventar un RED ni ejecutar toda la suite sin motivo.
- Actualizar documentación al cambiar comportamientos/comandos. Separar claramente implementación terminada de comprobaciones pendientes y no declarar una etapa completa con aceptación faltante.

## Ambientes y entrega
- Solo local, staging y producción; sin previews por rama. La orden `preview` local no crea un ambiente remoto.
- Pruebas/CI únicamente en Windows. La compatibilidad local no prueba Windows Server de GitHub; validar el runner antes de adoptar workflows.
- Git privado/GitHub Free y flujo aprobado: `feat/*`, `fix/*`, `chore/*` → PR a `develop` → PR a `staging` → PR a `main`. Merges humanos, sin auto-merge; las operaciones Git/remotas requieren autorización específica.
- CI de PR sin secretos de despliegue; `develop` no despliega. Un despliegue autorizado de staging/main debe validar el commit integrado y proceder del PR esperado; push directo o CI fallido no despliegan. Las migraciones remotas se autorizan aparte; rollback de código no revierte datos.
- No habilitar workflows, Workers Builds ni servicios externos por inferencia. Minimizar minutos de Actions; agotar cuotas no autoriza saltar pruebas ni pagar. Nada pago antes de producción y ningún gasto automático al lanzar; presupuesto inicial de referencia USD 0–5/mes, no garantía ni autorización.

## Skills y comunicación
- Leer solo las skills pertinentes bajo `.agents/skills/`; no copiar su contenido aquí ni permitir que amplíen el alcance.
- `vercel-react-best-practices`: React/rendimiento compatible con SSR/Vite, sin asumir Next.js. `shadcn`: reutilizar lo configurado, no reinicializar. `impeccable` y `frontend-design`: accesibilidad, adaptación/estética dentro del alcance autorizado. `webapp-testing`: comprobar herramientas y usar datos aislados. `supabase-postgres-best-practices`: solo ante autorización expresa de Postgres/Supabase; no aplica a D1.
- Responder breve en el idioma del usuario. Separar hechos/supuestos, resumir cambios y comprobaciones, informar riesgos y el siguiente paso. Preguntas interactivas, una por vez y con recomendación, solo para decisiones pendientes; no pedir “continuar” entre pasos ya autorizados.
- Artefactos técnicos en inglés salvo documentación existente en español o pedido explícito; conservar el idioma del contexto y no introducir modismos en código/UI.

## Documentos de referencia
`docs/01-vision-y-alcance.md`, `docs/02-reglas-de-negocio.md`, `docs/03-backlog-mvp.md`, `docs/04-roadmap-y-validacion.md`, `docs/05-decisiones-y-pendientes.md`, `docs/06-diseno-ui.md`.
