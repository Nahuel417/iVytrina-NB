# 03 — Backlog MVP por módulos

**Total:** 46 historias; 39 P0 y 7 P1. **P1 también pertenece al MVP.**

Cada criterio indicado es comprobable y puede subdividirse en pruebas/tareas técnicas. No son estimaciones de esfuerzo.

## M1 — Usuarios, locales y sucursales
**Prioridad del módulo:** P0. **Dependencias:** Ninguna funcional previa; requiere base de identidad y permisos.

### HU-01 · P0
**Como propietario, quiero registrarme para solicitar el alta de mi comercio.**
- **Criterios de aceptación:** La solicitud se guarda pendiente; no hay presencia pública hasta aprobación; datos mínimos validados.

### HU-02 · P0
**Como usuario, quiero iniciar y cerrar sesión.**
- **Criterios de aceptación:** Acceso protegido mediante correo y contraseña con confirmación de correo, o Google; el acceso por contraseña exige correo confirmado; recuperación de contraseña disponible; sesión cerrada invalida operaciones autenticadas; errores controlados. Autenticarse no aprueba un comercio ni concede permisos administrativos.

### HU-03 · P0
**Como propietario, quiero editar el perfil comercial.**
- **Criterios de aceptación:** Nombre, descripción, logo y contactos editables solo por propietario; aprobación administrativa solo para el alta del comercio; ediciones válidas posteriores públicas inmediatamente mientras el comercio siga aprobado y activo, sin anular suspensión ni moderación.

### HU-04 · P0
**Como propietario, quiero crear, editar y desactivar sucursales.**
- **Criterios de aceptación:** Dirección, ciudad y contactos por sucursal; si no tiene contacto propio, usa el general del comercio; catálogo compartido; sucursales inactivas no ofrecen disponibilidad.

### HU-05 · P0
**Como propietario, quiero consultar el estado de aprobación.**
- **Criterios de aceptación:** Estados pendiente/aprobado/rechazado/suspendido visibles al propietario; no se autoaprueba.

---

## M2 — Catálogo maestro Apple
**Prioridad del módulo:** P0. **Dependencias:** M1 y administración básica.

### HU-06 · P0
**Como vendedor, quiero seleccionar una categoría Apple.**
- **Criterios de aceptación:** Categorías iniciales iPhone, iPad, Mac, Watch, AirPods, accesorios y otros; selección persistida.

### HU-07 · P0
**Como vendedor, quiero buscar y seleccionar un modelo.**
- **Criterios de aceptación:** Búsqueda por nombre; modelo con identificador único; evita duplicados ambiguos.

### HU-08 · P0
**Como vendedor, quiero obtener especificaciones comunes automáticamente.**
- **Criterios de aceptación:** Atributos comunes precargados, separados de atributos particulares del artículo.

### HU-09 · P0
**Como administrador, quiero gestionar categorías, modelos y atributos.**
- **Criterios de aceptación:** Solo administrador autorizado; cambios no corrompen publicaciones previas.

---

## M3 — Gestión de productos y disponibilidad
**Prioridad del módulo:** P0. **Dependencias:** M1 y M2.

### HU-10 · P0
**Como vendedor, quiero crear publicaciones individuales.**
- **Criterios de aceptación:** Usados por unidad; nuevos por variante; datos obligatorios según categoría.

### HU-11 · P0
**Como vendedor, quiero editar información y fotografías.**
- **Criterios de aceptación:** Solo dueño; edición validada; al menos una imagen para publicación activa.

### HU-12 · P0
**Como vendedor, quiero mostrar precio o solicitar consulta.**
- **Criterios de aceptación:** Precio opcional; moneda requerida si hay importe; «Consultar precio» sin importe.

### HU-13 · P0
**Como vendedor, quiero guardar borradores, publicar y pausar.**
- **Criterios de aceptación:** Borradores incompletos admitidos; publicar requiere datos/imagen/disponibilidad/local aprobado; pausados no visibles.

### HU-14 · P0
**Como vendedor, quiero marcar equipos como vendidos o retirados.**
- **Criterios de aceptación:** Dejan de aparecer como disponibles; registro no se elimina implícitamente.

### HU-15 · P0
**Como vendedor, quiero asignar disponibilidad por sucursal.**
- **Criterios de aceptación:** Usado: una sucursal actual; nuevo: por sucursal; no duplicar catálogo.

### HU-16 · P0
**Como vendedor, quiero elegir cantidad exacta o estado de disponibilidad para nuevos.**
- **Criterios de aceptación:** Modalidad configurable por producto nuevo y sucursal; el mismo producto puede tener cantidad exacta en una sucursal y disponible/no disponible en otra sin duplicar publicación; cantidades no negativas; el estado público refleja disponibilidad.

---

## M4 — Importación y edición masiva
**Prioridad del módulo:** P0. **Dependencias:** M2 y M3.

### HU-17 · P0
**Como vendedor, quiero importar desde Excel.**
- **Criterios de aceptación:** Acepta .xlsx; interpreta filas; errores detectables; sin publicación automática.

### HU-18 · P0
**Como vendedor, quiero importar desde Word.**
- **Criterios de aceptación:** Acepta .docx con texto/tablas; permite revisión; documentos solo-imagen no soportados.

### HU-19 · P0
**Como vendedor, quiero importar desde PDF.**
- **Criterios de aceptación:** Acepta PDF con texto/tablas extraíbles; escaneados excluidos; errores explicados.

### HU-20 · P0
**Como vendedor, quiero previsualizar registros interpretados.**
- **Criterios de aceptación:** Tabla previa editable con acción prevista (crear/actualizar/omitir) y campos detectados.

### HU-21 · P0
**Como vendedor, quiero corregir errores antes de confirmar.**
- **Criterios de aceptación:** Señala filas inválidas y duplicados; no aplica cambios sin confirmación.

### HU-22 · P0
**Como vendedor, quiero actualizar publicaciones masivamente.**
- **Criterios de aceptación:** Identificación por clave estable dentro del local; ambiguos no se sobrescriben; al actualizar una publicación existente, las celdas vacías conservan sus valores actuales; sin borrados implícitos.

### HU-23 · P0
**Como vendedor, quiero asociar fotografías individualmente o por lote.**
- **Criterios de aceptación:** Asociación por identificador; se valida imagen; productos sin foto permanecen borradores.

### HU-24 · P0
**Como vendedor, quiero consultar el resultado de importación.**
- **Criterios de aceptación:** Resumen de creados, actualizados, omitidos y rechazados con motivos.

---

## M5 — Buscador y catálogo público
**Prioridad del módulo:** P0. **Dependencias:** M2 y M3.

### HU-25 · P0
**Como visitante, quiero buscar por nombre y modelo.**
- **Criterios de aceptación:** Admite términos combinados como «iPhone 14 Pro usado»; sin autenticación.

### HU-26 · P0
**Como visitante, quiero filtrar por categoría, estado y características.**
- **Criterios de aceptación:** Filtros pertinentes a categoría; resultados coherentes con filtros.

### HU-27 · P0
**Como visitante, quiero filtrar por ciudad y disponibilidad.**
- **Criterios de aceptación:** Solo sucursales activas con disponibilidad; ciudad seleccionable.

### HU-28 · P0
**Como visitante, quiero ver ofertas de diferentes comercios.**
- **Criterios de aceptación:** Cada resultado identifica local, imagen, modelo, estado y precio o consulta.

### HU-29 · P0
**Como visitante, quiero consultar una ficha detallada.**
- **Criterios de aceptación:** Muestra atributos particulares, fotos, estado y sucursales disponibles.

### HU-30 · P0
**Como visitante, quiero acceder al perfil del comercio.**
- **Criterios de aceptación:** Enlace correcto desde ficha/resultados; no requiere cuenta.

---

## M6 — Perfil público y contacto
**Prioridad del módulo:** P0. **Dependencias:** M1, M3 y M5.

### HU-31 · P0
**Como visitante, quiero consultar el perfil de un local.**
- **Criterios de aceptación:** Logo, descripción, catálogo y contactos públicos del local aprobado.

### HU-32 · P0
**Como visitante, quiero ver sucursales y direcciones.**
- **Criterios de aceptación:** Solo sucursales activas; dirección y ciudad visibles.

### HU-33 · P0
**Como visitante, quiero contactar por WhatsApp desde un producto.**
- **Criterios de aceptación:** Enlace válido con mensaje de producto y sucursal; si la sucursal no tiene contacto propio, usa el general del comercio sin perder la referencia a la sucursal; no hay chat interno.

### HU-34 · P0
**Como visitante, quiero acceder a teléfono y redes.**
- **Criterios de aceptación:** Enlaces y números configurados/validados; si la sucursal no tiene contacto propio, usa el general del comercio; acceso móvil funcional.

---

## M7 — Compradores y reseñas
**Prioridad del módulo:** P1. **Dependencias:** M1, M6 y moderación básica M8.

### HU-35 · P1
**Como comprador, quiero crear una cuenta para reseñar.**
- **Criterios de aceptación:** Registro mediante correo y contraseña con confirmación de correo, o Google; se aplican las reglas de acceso de HU-02; un propietario puede usar su misma cuenta para reseñar otros comercios; visitantes siguen pudiendo buscar/contactar.

### HU-36 · P1
**Como comprador, quiero calificar un local de 1 a 5 estrellas.**
- **Criterios de aceptación:** Solo autenticado; una reseña por usuario/local; puntuación válida; un propietario puede reseñar otros comercios pero no el propio, con denegación validada en servidor.

### HU-37 · P1
**Como comprador, quiero escribir un comentario.**
- **Criterios de aceptación:** Se publica si pasa antispam; sospechosos retenidos; contenido validado.

### HU-38 · P1
**Como comprador, quiero editar mi reseña.**
- **Criterios de aceptación:** Solo autor puede editar; se mantiene límite de una por local.

### HU-39 · P1
**Como visitante, quiero consultar promedio y comentarios.**
- **Criterios de aceptación:** Promedio basado en reseñas públicas válidas; ocultas excluidas.

### HU-40 · P1
**Como usuario, quiero denunciar una reseña.**
- **Criterios de aceptación:** Denuncia registrada y accesible a moderación; medidas contra abuso.

---

## M8 — Administración y moderación
**Prioridad del módulo:** Mixto. **Dependencias:** Transversal: inicia con M1/M2; termina con M7.

### HU-41 · P0
**Como administrador, quiero revisar solicitudes de locales.**
- **Criterios de aceptación:** Lista de pendientes y datos suficientes para evaluar; acceso restringido.

### HU-42 · P0
**Como administrador, quiero aprobar o rechazar locales.**
- **Criterios de aceptación:** Solo admin; estados coherentes; rechazo no publica catálogo.

### HU-43 · P0
**Como administrador, quiero suspender y reactivar comercios.**
- **Criterios de aceptación:** Suspensión oculta ofertas; reactivación respeta validaciones y disponibilidad.

### HU-44 · P0
**Como administrador, quiero gestionar catálogo maestro.**
- **Criterios de aceptación:** Control de categorías/modelos/atributos; permisos y consistencia.

### HU-45 · P0
**Como administrador, quiero ocultar publicaciones que incumplan reglas.**
- **Criterios de aceptación:** Publicación deja de ser pública; se preserva propiedad y registro.

### HU-46 · P1
**Como administrador, quiero moderar denuncias y reseñas.**
- **Criterios de aceptación:** Ocultar/revisar reseñas; ocultas no afectan promedio; acción registrada.

---

## Reglas de referencia
- Consultar `02-reglas-de-negocio.md` para reglas completas, en especial imágenes, variantes, sucursales, importaciones y reseñas.
- M8-HU-41/45 se ejecutan de manera transversal y no deben esperar a M7.
- La prioridad no implica una fecha o duración comprometida.
