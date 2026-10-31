# 06 — Sistema visual local

**Estado:** dirección visual aprobada para las pantallas locales. No es una marca definitiva ni una aprobación de producción. La estética se inspira en `references/vitryna image 1.jpeg` y `references/vitryna image 2.jpeg`, sin copiar carrito, favoritos, publicidad ni métricas.

## Camino rápido
1. Usar los tokens de `app/app.css`; no introducir colores ni tipografías locales.
2. Componer con `app/components/ui/*` y los patrones de `app/components/*`.
3. Carga inicial: `ListSkeleton` o `DetailSkeleton`. Mutación: `SubmitButton` con `Spinner`.
4. Verificar móvil, teclado, foco visible y `prefers-reduced-motion`.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `background` | gris verdoso muy claro | Fondo general |
| `card` | blanco | Superficies y tarjetas |
| `primary` | verde esmeralda profundo | Acción principal, enlaces de énfasis |
| `accent` | verde suave | Selección, estados aprobados |
| `muted` | gris verdoso claro | Bloques secundarios y skeletons |
| `destructive` | rojo profundo | Errores y acciones destructivas |
| `radius` | 14 px | Tarjetas y controles |
| Tipografía | Geist Variable | UI completa; títulos con tracking ajustado |

El naranja de la referencia no forma parte del sistema. Los estados no dependen solo del color: siempre incluyen texto e icono.

## Componentes compartidos

| Componente | Responsabilidad |
|---|---|
| `AppShell` | Encabezado, marca, ancho de página, enlace de vuelta y pie local |
| `PageHeader` | Título, descripción y acciones de la pantalla |
| `StatusBadge` | Único mapa de `pending` / `approved` / `rejected` |
| `EmptyState` | Listas vacías con icono, explicación y acción |
| `InlineAlert` | Avisos informativos, éxito y error; rol y `aria-live` |
| `SubmitButton` | Botón de envío con icono, spinner, bloqueo y `aria-busy` |
| `ListSkeleton` / `DetailSkeleton` | Primera carga de listas y formularios |
| `MotionIcon` | Microanimación semántica de iconos |

Las primitivas viven en `app/components/ui/` y son código propio editable. Las rutas no deben redefinir botones, badges, campos ni mensajes de estado. El CLI de shadcn se usa solo para incorporar componentes; no queda como dependencia de ejecución.

## Carga

| Situación | Patrón |
|---|---|
| Primera carga de una lista | `ListSkeleton` con la forma del contenido |
| Primera carga de un formulario existente | `DetailSkeleton` |
| Guardar, aprobar, rechazar, reabrir, recargar | Spinner dentro del botón y controles bloqueados |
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
- La marca “Apple Marketplace” es provisional.
- La validación visual en navegador y la aprobación de una identidad de marca definitiva siguen pendientes.
