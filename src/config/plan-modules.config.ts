/**
 * Mapping of module codes (modulo_nombrecodigo from DB) to frontend route prefixes.
 * Used by the plan store to determine if a route is accessible based on the store's plan.
 *
 * Routes not listed here are ALWAYS accessible (no plan gating).
 * A route matches if it starts with any of the listed prefixes for a module.
 */
export const MODULE_ROUTE_MAP: Record<string, string[]> = {
  // Sales
  mod_ventas: ['/orders'],
  mod_opiniones: ['/reviews'],
  mod_reclamaciones: ['/complaints'],

  // Web Analytics (Umami) - must be before mod_reportes_ventas (more specific route)
  mod_analitica_web: ['/reports/web-analytics'],
  // Reports
  mod_reportes_ventas: ['/reports'],

  // Catalog (specific routes MUST come before generic /products)
  mod_carga_productos_lote: ['/products/bulk-import'],
  mod_precios_producto: ['/products/prices'],
  mod_stock_producto: ['/products/stock'],
  // Mismo módulo para el stock por sucursal y para todo el bloque de
  // inventario (kardex y transferencias): es una sola unidad vendible.
  mod_stock_sucursal: ['/store/branch-stock', '/inventory'],
  mod_orden_producto: ['/products/order'],
  // Compras y proveedores van con el catálogo: abiertas a todo plan (2026-12-14).
  mod_productos: ['/products', '/purchases'],
  mod_categorias: ['/catalog/categories'],
  mod_marcas: ['/catalog/brands'],
  mod_gammas: ['/catalog/gammas'],
  mod_listas_productos: ['/catalog/product-lists'],
  mod_atributos: ['/catalog/attributes'],
  mod_etiquetas: ['/catalog/product-tags'],

  // Marketing
  // mod_promociones (legacy): mantiene gating para /marketing/promotions (V1) durante la
  // ventana de transición. Después de migrar todas las tiendas y deprecar V1, eliminar.
  mod_promociones: ['/marketing/promotions'],
  // mod_cupones: subset de promotions V2 (solo activation_type=coupon). Plan Small+.
  mod_cupones: ['/marketing/coupons'],
  // mod_promociones_v2: motor completo (automáticas, referrals, conditions avanzadas). Plan Medium+.
  mod_promociones_v2: ['/marketing/promotions-v2'],
  mod_upsales: ['/marketing/upsales'],
  mod_combos: ['/marketing/combos'],
  mod_barras_anuncios: ['/marketing/announcement-bars', '/marketing/announcement-popups'],
  mod_referidos: ['/marketing/referrals'],
  mod_fidelizacion: ['/marketing/loyalty'],
  mod_carrito_abandonado: ['/marketing/abandoned-carts'],
  // Reusa el módulo del panel legacy, ya asignado a ~17.4k tiendas.
  mod_link_pago: ['/payment-links'],

  // Content
  mod_paginas: ['/pages'],
  mod_blog: ['/blog'],
  mod_terminos: ['/legal'],
  mod_carrusel: ['/content/carousel'],
  mod_imagenes: ['/content/images'],
  mod_plantillas: ['/content/components'],

  // Appearance
  mod_apariencia: ['/appearance'],
  mod_menu: ['/appearance/menu'],

  // Billing
  mod_facturacion_electronica: ['/billing'],

  // Dispatch
  mod_panel_despacho: ['/dispatch'],

  // Shipping (básico: disponible en todos los planes)
  mod_tarifas_envio: ['/shipping/rates', '/shipping/zones', '/shipping/config'],
  // Courier (avanzado: Proveedores y Reglas, gated a Medium+)
  mod_courier_avanzado: ['/shipping/couriers', '/shipping/courier-routing'],

  // Store settings
  mod_varios_usuarios: ['/store/users'],
  mod_informacion: ['/store/info'],
  mod_dominio_propio: ['/store/domain'],
  mod_seo: ['/store/seo'],
  mod_tienda_facebook: ['/store/facebook'],
  mod_tiktok: ['/store/tiktok'],
  mod_preferencias: ['/store/config', '/notifications'],
  mod_formas_pago: ['/payment-gateways'],

  // Integrations
  mod_integraciones: ['/integrations'],
  mod_netsuite: ['/configuracion/netsuite'],

  // API
  mod_api: ['/api'],

  // POS (Punto de Venta)
  mod_pos: ['/pos']
}

/**
 * Routes that are ALWAYS accessible regardless of plan.
 * These are core features that every store needs.
 */
export const ALWAYS_ACCESSIBLE_ROUTES = [
  '/dashboard',
  '/customers',
  '/store/addresses',
  '/store/subscription',
  '/store/plans',
  '/store/payments',
  '/profile',
  '/store-selection',
  // Los reportes personalizados se asignan tienda por tienda desde superadmin:
  // esa asignación ES la habilitación. Gatearlos además por `mod_reportes_ventas`
  // (que aplica a todo `/reports`) los dejaría fuera del alcance de clientes en
  // plan Small que sí los tienen contratados — el caso de 3 de los 5 locales de
  // una misma cadena. El menú solo muestra el ítem si el backend devuelve al
  // menos un reporte asignado, así que no hay ruta visible sin habilitación.
  '/reports/custom'
]

/**
 * Rutas que una tienda en prueba gratis puede abrir aunque su plan no traiga el
 * módulo. Son vitrina: se ve todo lo que la plataforma ofrece y qué plan lo
 * habilita, pero activar lo decide el backend proveedor por proveedor
 * (`can_activate`). Por eso solo se abren pantallas cuyo backend ya niega la
 * activación por su cuenta.
 *
 * `/integrations/asistente` va porque el Asistente IA, en beta, sí se puede
 * activar en la prueba, y sus pantallas de conocimiento y conversaciones
 * cuelgan de `/integrations`.
 *
 * Espejo de `ModuleRoutes::$freeTrialShowcase` en la API.
 */
export const FREE_TRIAL_SHOWCASE_ROUTES = [
  '/integrations/providers',
  '/integrations/asistente',
]
