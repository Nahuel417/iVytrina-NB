# 04 — Roadmap, dependencias y validación

- [x] **M0.1 — CD automático de staging.** El merge del PR #6 publicó la versión `312facb6-12c9-432d-8dce-2c5f7deae080` (commit `8b99d112f16da10df1b6bc6ee35d876e3bb80ecb`). Se verificó el 100 % del tráfico, Basic Auth en SSR, assets y API, y producción sin despliegues.

## Secuencia recomendada
Arquitectura A aprobada: React Router con SSR y TypeScript, Cloudflare Workers, D1, R2 y Better Auth. El diseño definitivo de datos, seguridad y UX/UI sigue pendiente de aprobación. La implementación, las instalaciones y los despliegues requieren autorización explícita.

| Etapa | Módulos | Entregable verificable |
|---|---|---|
| 1. Fundamentos | M1, M2, M8 básico | Local se registra, admin lo aprueba, administra sucursales y existe catálogo maestro. |
| 2. Publicaciones | M3 | Local crea, edita, publica y pausa productos, con fotos y disponibilidad correcta. |
| 3. Descubrimiento | M5, M6 | Visitante busca, filtra, consulta ficha, elige sucursal y contacta. |
| 4. Operaciones masivas | M4 | Local importa/actualiza desde Excel, Word, PDF y asigna imágenes en lote. |
| 5. Reputación y piloto | M7, M8 completo | Compradores reseñan; admin modera; validación integral para piloto. |

M4 y M5/M6 pueden desarrollarse en paralelo tras M3. Esta secuencia es de trabajo, no fechas comprometidas. Etapa 3 habilita validación limitada, **no** MVP completo.

## Ambientes y restricción de costos
- Únicamente local, staging y producción; sin previews por rama.
- Local y staging deben operar sin servicios pagos. No activar planes pagos automáticamente al alcanzar cuotas ni al lanzar producción.
- Antes de implementar, definir la separación de datos, archivos y secretos entre ambientes; no configurar servicios externos sin autorización.
- Validar autenticación, envío de correo e importación de `.xlsx`, `.docx` y PDF con texto bajo los límites gratuitos. No hay pruebas ejecutadas que garanticen todavía su viabilidad completa.
- Si una cuota impide una validación, informar la limitación antes de proponer gastos. No debilitar seguridad ni eliminar funciones del MVP.
- Presupuesto objetivo inicial: USD 0–5 mensuales como referencia flexible para producción, no como garantía de costo o capacidad. Cualquier gasto requiere autorización explícita.

## Dependencias
- M1: base de identidad y locales.
- M2: necesita gestión administrativa mínima.
- M3: necesita locales, sucursales y catálogo maestro.
- M4: necesita publicaciones y claves estables para actualización.
- M5: necesita publicaciones y disponibilidad.
- M6: necesita perfiles, productos y sucursales.
- M7: necesita usuarios compradores, locales públicos y moderación.
- M8: transversal, desde el primer registro de local.

## Definición de terminado por historia
- Criterios de aceptación comprobados y permisos verificados.
- Validación de entradas y mensajes de error/estado vacío.
- Comportamiento móvil y escritorio revisado; accesibilidad básica.
- Sin exposición de secretos ni datos privados de otro local.
- Pruebas proporcionales al riesgo (unitarias, integración y E2E cuando corresponda); herramientas y comandos concretos pendientes de definición.
- Documentación de decisiones/cambios actualizada.

## Recorridos E2E obligatorios antes del piloto
1. Registro de local → aprobación inicial → sucursales → publicación → edición válida de perfil visible sin nueva aprobación, respetando suspensión y moderación.
2. Alta de iPhone usado → atributos requeridos → imagen → disponibilidad por sucursal.
3. Producto nuevo agrupado → variante → modalidades de stock diferentes por producto/sucursal → consulta pública sin duplicar publicación.
4. Importación Excel/Word/PDF con texto → vista previa → validación → confirmación → fotos → publicación.
5. Actualización masiva con identificador válido y coincidencias ambiguas rechazadas; celdas vacías conservan valores existentes.
6. Búsqueda sin cuenta → filtros → ficha → sucursal → WhatsApp/teléfono; sucursal sin contacto propio usa el general y WhatsApp mantiene producto/sucursal.
7. Registro de comprador por correo/contraseña con confirmación o Google → reseña → edición → denuncia → moderación; propietario reseña otros comercios con la misma cuenta y no puede reseñar el propio.
8. Suspensión de local → desaparición de ofertas públicas.
9. Intento de editar productos de otro local → denegación.

Los casos de autenticación también deben comprobar bloqueo de acceso por contraseña sin confirmar correo, recuperación de contraseña e invalidación de sesión al cerrar sesión. Son criterios por verificar, no resultados ya observados.

## Criterios de lanzamiento
Todos los módulos P0 y P1 incluidos, recorridos críticos aprobados, seguridad de acceso validada, imágenes y archivos con límites, experiencia móvil usable y errores controlados. No hay métricas numéricas de performance o capacidad definidas aún: acordarlas en planificación técnica.
