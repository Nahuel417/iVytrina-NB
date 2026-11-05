# 06 — Sistema visual local

**Estado:** identidad visual local **Soft Graphite** aprobada para las pantallas locales. No es una marca definitiva ni una aprobación de producción. La estética es minimalista, tecnológica y de bajo contraste agresivo; no copia carrito, favoritos, publicidad ni métricas.

## Camino rápido
1. Usar los tokens de `app/app.css`; no introducir colores ni tipografías locales.
2. Componer con `app/components/ui/*` y los patrones de `app/components/*`.
3. Carga inicial: `ListSkeleton` o `DetailSkeleton`. Mutación: `SubmitButton` con `Spinner`.
4. Verificar móvil, teclado, foco visible y `prefers-reduced-motion`.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `background` | `#EEF0F2` | Fondo general |
| `card` / `popover` | `#F9FAFB` | Superficies y tarjetas |
| `primary` | `#25282D` | Acciones y enlaces de énfasis |
| `primary-foreground` | `#F9FAFB` | Texto sobre grafito |
| `secondary` / `muted` / `accent` | `#E5E8EC` | Hover, selección y bloques |
| `muted-foreground` | `#606670` | Texto secundario |
| `border` | `#DADDE2` | Bordes decorativos |
| `input` | `#7A828E` | Límite de campos; 3:1 |
| `ring` | `#606670` | Foco sólido |
| `success` | `#2F6B4F` | Éxito, aprobado, confirmado |
| `warning` | `#7A4B00` | Pendiente, advertencia |
| `destructive` | `#B42318` | Error, rechazo, eliminación |
| `info` | `#245C87` | Información y avisos neutrales |
| `radius` | 14 px | Tarjetas y controles |
| Tipografía | Geist Variable | UI completa; títulos con tracking ajustado |

Los fondos de estado derivan del color semántico al 5 % (`bg-*/5`) con borde al 25 %; el texto y el icono llevan el color pleno. El grafito sigue siendo el color de acción: verde, ámbar, rojo y azul son solo semánticos. Los estados no dependen únicamente del color.

Los campos usan `input` (`#7A828E`) para alcanzar 3:1; `border` queda para separadores y superficies decorativas. El foco es sólido (`ring`, 3 px) y no hay modo oscuro en esta etapa.

## Idioma

Todo el copy visible está en español neutro: pantallas, estados vacíos, errores de API, etiquetas accesibles (`aria-label`, `sr-only`) y metadatos de página. La marca “iVytrina” no se traduce ni cambia en ninguna pantalla. No hay selector de idioma: la interfaz se sirve siempre en español.

## Navegación

- **Escritorio (≥1024 px):** barra lateral izquierda de 256 px, sticky, con marca, iconos y etiquetas. Inicio, Solicitar un comercio y Mis comercios; el grupo **Administración** (Solicitudes, Comercios) aparece solo para `superadmin`; al pie, Cuenta y Buzón local (solo desarrollo).
- **Contraer:** un botón de 32 px centrado verticalmente en el borde de la barra la reduce a un riel de 72 px con solo iconos. La preferencia se guarda en `localStorage`; la transición de ancho es de 300 ms con una curva suave (`cubic-bezier(0.32, 0.72, 0, 1)`). En el riel, cada enlace conserva su `aria-label` y muestra el nombre con `title`. Con `prefers-reduced-motion`, la transición se desactiva.
- **Móvil/tableta:** barra superior con marca y menú desplegable; los mismos ítems e iconos. Cierra al navegar y con Escape, y devuelve el foco al botón.
- **Ítem activo:** píldora `bg-accent` con `aria-current="page"`. Los iconos usan `MotionIcon` y las animaciones existentes de 180 ms; en reposo no hay movimiento.
- **Volver:** enlaces explícitos al padre de cada pantalla. No se usa `history.back()`, para que funcione también con enlaces directos o recargas.
- **Accesibilidad:** `nav` etiquetado, skip link “Saltar al contenido”, foco visible y `prefers-reduced-motion` respetado.

## Componentes compartidos

| Componente | Responsabilidad |
|---|---|
| `AppShell` | Encabezado, marca, ancho de página, enlace de vuelta y pie local |
| `PageHeader` | Título, descripción y acciones de la pantalla |
| `StatusBadge` | Único mapa de `pending` / `approved` / `rejected` y del estado operativo `suspended` |
| `EmptyState` | Listas vacías con icono, explicación y acción |
| `InlineAlert` | Avisos informativos, éxito, advertencia y error; rol y `aria-live` |
| `SubmitButton` | Botón de envío con icono, spinner, bloqueo y `aria-busy` |
| `ListSkeleton` / `DetailSkeleton` | Primera carga de listas y formularios |
| `MotionIcon` | Microanimación semántica de iconos |

Las primitivas viven en `app/components/ui/` y son código propio editable. Las rutas no deben redefinir botones, badges, campos ni mensajes de estado. El CLI de shadcn se usa solo para incorporar componentes; no queda como dependencia de ejecución.

## Carga

| Situación | Patrón |
|---|---|
| Primera carga de una lista | `ListSkeleton` con la forma del contenido |
| Primera carga de un formulario existente | `DetailSkeleton` |
| Guardar, aprobar, rechazar, reabrir, suspender, reactivar, recargar | Spinner dentro del botón y controles bloqueados |
| Acción sobre una tarjeta administrativa | Bloquear solo esa tarjeta |
| Operación terminada | Retirar el spinner y mostrar el resultado persistido |

Nunca mostrar skeleton y spinner para la misma operación. El skeleton conserva el layout; el spinner no reemplaza el texto del botón de forma abrupta.

## Movimiento de iconos

| Acción | Movimiento |
|---|---|
| Crear / agregar | escala |
| Editar | inclinación corta |
| Guardar / aprobar | escala y pulso |
| Rechazar | rotación sobria |
| Reabrir / recargar | giro |
| Navegar / salir | desplazamiento horizontal |
| Desplegar | rotación de 180° al abrir |
| Cerrar | rotación corta |

Duración 150–250 ms, solo `transform` y `opacity`. En reposo no hay movimiento; `hover` y `focus-visible` anticipan; el clic confirma. Con `prefers-reduced-motion`, todo queda estático salvo los indicadores de carga.

## Alcance y pendientes
- Las pantallas siguen habilitadas solo en desarrollo sobre `127.0.0.1`; el rediseño no las publica.
- No se implementaron catálogo, fichas públicas, navegación inferior ni tema oscuro.
- El perfil local incluye descripción, teléfono, redes y suspensión; el logo en R2 y las integraciones externas siguen pendientes.
- La identidad aprobada es **Soft Graphite**; el logo, la marca definitiva y la iconografía siguen pendientes.
- La aceptación E2E cubre los flujos críticos; la revisión visual sistemática en 1024 px, `prefers-reduced-motion` y la identidad de marca definitiva siguen pendientes.
