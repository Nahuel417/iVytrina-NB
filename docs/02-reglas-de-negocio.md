# 02 — Reglas de negocio

**Estado:** decisiones funcionales aprobadas; detalles operativos menores por refinar.

## Locales y sucursales
- BN-01: Un propietario solicita el alta de un local; el administrador lo aprueba o rechaza. La aprobación se requiere solo para el alta: las ediciones válidas posteriores del perfil se publican inmediatamente si el local sigue aprobado y activo. La suspensión y moderación siguen vigentes. Solo locales aprobados y activos tienen presencia pública.
- BN-02: Un local puede tener múltiples sucursales; **todas comparten un único catálogo**. No se duplican publicaciones por sucursal.
- BN-03: Cada sucursal tiene nombre, dirección, ciudad y medios de contacto. Si no tiene contacto propio, usa el contacto general del local. Las sucursales inactivas no figuran como puntos disponibles.
- Aclaración aprobada: admitir atención presencial y modalidad solo entregas. La dirección pública es obligatoria para atención presencial; no se exige publicar un domicilio privado en modalidad solo entregas. WhatsApp es obligatorio para el comercio; teléfono y redes son opcionales. Se permiten nombres comerciales repetidos con enlaces públicos únicos. Mientras espera aprobación, el propietario puede corregir la solicitud y preparar sucursales sin presencia pública. La aprobación revisa los datos, sin verificación obligatoria por contacto.
- BN-04: Un propietario administra únicamente sus datos y productos. El administrador puede suspender/reactivar locales y ocultar contenido.

## Catálogo y publicaciones
- BN-05: Se admiten todas las categorías Apple, con catálogo maestro de categorías/modelos y atributos específicos por categoría.
- BN-06: Las especificaciones comunes del modelo son diferentes de los datos específicos de una publicación/unidad.
- BN-07: Los equipos **usados** se publican por unidad individual. Para iPhones usados son obligatorios modelo, capacidad, porcentaje de batería, estado estético, color y al menos una imagen para publicar. No publicar IMEI ni número de serie.
- BN-08: Los productos **nuevos** se agrupan por modelo y variante dentro del mismo local; no agrupar productos con atributos de variante distintos.
- BN-09: Una publicación puede ser borrador, publicada, pausada o retirada/vendida. Solo publicaciones válidas, publicadas, con disponibilidad y de locales aprobados/activos son ofertas públicas.
- BN-10: El precio es opcional por publicación: precio y moneda o «Consultar precio». No inventar precios.
- BN-11: Al menos una fotografía es obligatoria **para publicar**, pero no para guardar/importar un borrador.

## Disponibilidad
- BN-12: El catálogo es compartido, pero la disponibilidad se registra por sucursal.
- BN-13: Cada unidad usada individual está asignada a **una única sucursal actual**; puede trasladarse sin duplicar la publicación.
- BN-14: Para productos nuevos, **la modalidad de stock se elige por producto y sucursal**, entre cantidad exacta o disponible/no disponible. Un mismo producto puede usar modalidades distintas en diferentes sucursales, sin duplicar la publicación. Cantidades no negativas. Las reglas de conversión entre modalidades siguen pendientes de definición.
- BN-15: Una publicación sin disponibilidad activa no aparece como oferta disponible en resultados. Puede conservarse internamente para administración.

## Carga y actualización masiva
- BN-16: Permitir creación y actualización masiva desde `.xlsx`, `.docx` y `.pdf` con texto/tablas legibles. PDF escaneados y archivos basados solo en imágenes quedan fuera del MVP. CSV es opcional, no requisito aprobado.
- BN-17: Todo archivo pasa por interpretación, validación, **vista previa editable** y confirmación antes de aplicar cambios.
- BN-18: Actualizaciones por identificador estable de publicación/SKU propio del local; no sobrescribir por coincidencia ambigua de nombre. La misma clave de SKU puede existir en locales distintos.
- BN-19: Informar filas creadas, actualizadas, omitidas o rechazadas y motivos. Evitar eliminaciones masivas implícitas. Al actualizar una publicación existente, una celda vacía conserva el valor actual; no indica borrado. Esta regla no asigna valores predeterminados a publicaciones nuevas. El mecanismo explícito para vaciar campos sigue pendiente.
- BN-20: Permitir carga posterior de imágenes de manera individual o en lote, asociadas a publicaciones identificadas; sin imagen, seguir en borrador.
- BN-21: Procesar archivos con límites y validación de seguridad; no prometer extracción perfecta de documentos arbitrarios.

## Experiencia pública y contacto
- BN-22: Búsqueda sin login por nombre/modelo y términos como «iPhone 14 Pro usado», con filtros por categoría, estado, características y ciudad.
- BN-23: Las fichas muestran información particular del artículo, vendedor y sucursales disponibles; si hay precio se muestra con moneda, si no «Consultar precio».
- BN-24: Contacto externo por WhatsApp, teléfono y enlaces a redes; si la sucursal no tiene contacto propio, se usa el general del local. WhatsApp precompleta producto y sucursal cuando corresponda, también al usar el contacto general. **No hay formulario interno ni chat.**

## Reseñas
- BN-25: Solo compradores autenticados pueden crear reseñas; máximo **una por usuario y local**, editable. Un propietario puede reseñar otros locales con su misma cuenta, pero no el propio; esta prohibición debe validarse en el servidor.
- BN-26: Calificación de 1 a 5 estrellas y comentario. Publicación automática si supera filtros antispam; contenido sospechoso puede retenerse.
- BN-27: Reseñas denunciables y moderables a posteriori; las ocultas no cuentan en el promedio público. Los locales no pueden alterar reseñas de terceros.

## Seguridad y control
- BN-28: Validar permisos y propiedad de recursos en el servidor. Aislar datos entre locales; proteger acciones administrativas.
- BN-29: Validar imágenes, documentos, tamaños y enlaces; proteger contra abuso y spam.
- BN-30: Registrar acciones administrativas relevantes; los datos privados y credenciales no se muestran públicamente.

## Identidad y acceso
- Registro e inicio de sesión mediante correo y contraseña con confirmación de correo, y mediante Google.
- El acceso por correo y contraseña requiere confirmar el correo. Se incluye recuperación de contraseña.
- Excepción aprobada: el administrador inicial se crea por una operación local controlada, con correo ya confirmado y contraseña hasheada. Esta excepción no está disponible mediante registro público.
- La verificación de identidad no aprueba automáticamente el alta de un comercio ni concede permisos administrativos.
- La política definitiva de vinculación entre cuentas de correo/contraseña y Google sigue pendiente de aprobación.

## Aclaración sobre niveles de prioridad
P0 = indispensable para operación y lanzamiento. P1 = incluido en el MVP pero posterior al núcleo. Ambos se entregan antes de considerar completo el MVP.
