# 01 — Visión y alcance funcional

**Versión:** MVP 1.0 — 25-10-2026. Estado: alcance funcional aprobado.

## Problema
Los compradores deben consultar catálogos dispersos de distintos vendedores. Los comercios necesitan publicar y mantener productos sin carga manual repetitiva, incluso si operan varias sucursales.

## Propuesta de valor
Buscador público unificado de productos Apple, fichas detalladas, ubicación y disponibilidad por sucursal, perfil comercial y contacto directo. Gestión sencilla de catálogo, incluyendo importación y edición masiva.

## Público y alcance
- Lanzamiento inicial en varias ciudades de una provincia; arquitectura preparada para ampliar cobertura.
- Productos: iPhone, iPad, Mac, Apple Watch, AirPods, accesorios y otros productos Apple.
- Web responsive mobile-first; no app móvil nativa inicial.
- Plataforma gratuita para locales inicialmente; monetización futura sin definir.
- Marketplace de consulta, **no** checkout ni intermediación de pagos.

## Roles
| Rol | Capacidades |
|---|---|
| Visitante | Buscar, filtrar, consultar fichas, locales y contactos, sin cuenta. |
| Comprador registrado | Capacidades de visitante + crear y editar una reseña por local, denunciar. |
| Propietario de local | Solicitar registro, administrar perfil/sucursales y catálogo propio, importar y editar productos; reseñar otros comercios con su misma cuenta, nunca el propio. |
| Administrador de plataforma | Aprobar/rechazar/suspender locales, gestionar catálogo maestro, ocultar publicaciones y moderar reseñas. |

No se incluye un sistema avanzado de empleados o permisos internos del local en MVP.

## Módulos incluidos
M1 Usuarios/locales/sucursales; M2 catálogo maestro Apple; M3 publicaciones y disponibilidad; M4 importación/edición masiva; M5 buscador público; M6 perfiles y contacto externo; M7 reseñas; M8 administración/moderación.

## Fuera del MVP (explícito)
- Cotizador local: cuotas, financiación, canjes, presupuestos.
- Formulario interno de consultas y mensajería/chat.
- Métricas de visitas, clics, búsquedas o paneles por local.
- Publicaciones destacadas, publicidad, suscripciones o monetización.
- Compras, reservas, pagos en línea y aplicación móvil nativa.
- Recomendaciones personalizadas y alertas avanzadas.

## Éxito funcional del piloto
Un local puede registrarse, ser aprobado, gestionar sucursales, publicar productos manual y masivamente y mantener disponibilidad. Un visitante puede encontrar un artículo, identificar dónde está y contactar. Un usuario registrado puede reseñar. Un administrador puede controlar altas y moderación.

**No se fijaron metas numéricas de rendimiento, cantidad de locales ni plazos:** deben definirse durante la planificación, no inventarse.
