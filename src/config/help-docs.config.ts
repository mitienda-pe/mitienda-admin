export const HELP_DOCS_BASE_URL =
  'https://cdn.jsdelivr.net/gh/mitienda-pe/mitienda-docs@main'

/**
 * Ordered array of [routePrefix, docSlug] tuples.
 * First match wins — more specific prefixes must come before generic ones.
 */
export const routeToDocMap: [string, string][] = [
  // Dashboard
  ['/dashboard', '01-dashboard'],

  // Products (Catálogo > Productos)
  ['/products', '05-catalogo/01-productos'],

  // Orders (Ventas > Pedidos)
  ['/orders', '03-ventas/01-pedidos'],

  // Customers (Clientes)
  ['/customers', '02-clientes'],

  // Reviews (Ventas > Opiniones)
  ['/reviews', '03-ventas/02-reviews'],

  // Complaints (Ventas > Libro de Reclamaciones)
  ['/complaints', '03-ventas/03-libro-reclamaciones'],

  // Dispatch (Ventas > Panel de Despacho)
  ['/dispatch', '03-ventas/05-despacho'],

  // Payment Links (Ventas > Links de Pago)
  ['/payment-links', '03-ventas/06-links-de-pago'],

  // Reports (Reportes)
  ['/reports', '04-reportes'],

  // Catalog
  ['/catalog/categories', '05-catalogo/02-categorias'],
  ['/catalog/brands', '05-catalogo/03-marcas'],
  ['/catalog/gammas', '05-catalogo/04-gammas'],
  ['/catalog/attributes', '05-catalogo/05-atributos'],
  ['/catalog/product-tags', '05-catalogo/06-etiquetas'],
  ['/catalog/product-lists', '05-catalogo/07-listas'],
  ['/catalog/config', '05-catalogo/08-config-catalogo'],
  ['/catalog/pdf', '05-catalogo/10-catalogos-pdf'],

  // Inventario multi-almacén: kardex, transferencias y stock por almacén
  // comparten artículo porque son tres vistas del mismo módulo.
  ['/inventory', '05-catalogo/09-inventario'],
  ['/store/branch-stock', '05-catalogo/09-inventario'],

  // Marketing
  ['/marketing/promotions-v2', '06-marketing/02-promociones-avanzadas'],
  ['/marketing/promotions', '06-marketing/01-promociones'],
  // Los cupones se documentan dentro del artículo de Promociones.
  ['/marketing/coupons', '06-marketing/01-promociones'],
  ['/marketing/upsales', '06-marketing/03-upsales'],
  ['/marketing/combos', '06-marketing/04-combos'],
  ['/marketing/announcement-bars', '06-marketing/05-barras-anuncio'],
  ['/marketing/announcement-popups', '06-marketing/05-barras-anuncio'],
  ['/marketing/referrals', '06-marketing/06-referidos'],
  ['/marketing/loyalty', '06-marketing/08-fidelizacion-contabilidad'],
  ['/marketing/abandoned-carts', '03-ventas/04-carritos-abandonados'],
  ['/marketing/cart-recovery', '06-marketing/09-recuperacion-carritos'],

  // Pages (Contenido > Páginas)
  ['/pages', '07-contenido/01-paginas'],

  // Blog (Contenido > Blog)
  ['/blog', '07-contenido/02-blog'],

  // Legal (Contenido > Páginas Legales)
  ['/legal', '07-contenido/03-paginas-legales'],

  // Content
  ['/content/carousel', '07-contenido/04-carrusel'],
  ['/content/images', '07-contenido/05-galeria'],
  ['/content/components', '07-contenido/06-componentes'],
  ['/content/messages', '07-contenido/07-mensajes'],
  // El builder de plantillas se documenta junto a Apariencia, que es donde
  // vive en el menú del panel.
  ['/content/template', '08-apariencia/07-plantilla'],

  // Appearance
  ['/appearance/config', '08-apariencia/01-general'],
  ['/appearance/colors', '08-apariencia/02-colores'],
  ['/appearance/typography', '08-apariencia/03-tipografia'],
  ['/appearance/product-card', '08-apariencia/04-tarjeta-producto'],
  ['/appearance/menu', '08-apariencia/05-menu'],
  ['/appearance/css', '08-apariencia/06-css-personalizado'],

  // Payment Gateways
  ['/payment-gateways', '09-formas-pago'],

  // Shipping
  ['/shipping', '10-envios'],

  // Billing (Facturación)
  ['/billing', '11-facturacion'],

  // Store Settings (Configuración)
  ['/store/info', '12-configuracion/01-informacion'],
  ['/store/addresses', '12-configuracion/02-sucursales'],
  ['/store/config', '12-configuracion/03-config-general'],
  ['/store/domain', '12-configuracion/04-dominio'],
  ['/store/seo', '12-configuracion/05-seo'],
  ['/store/google', '13-integraciones/02-google'],
  ['/store/facebook', '12-configuracion/06-facebook-meta'],
  ['/store/tiktok', '12-configuracion/07-tiktok'],
  ['/store/users', '12-configuracion/08-usuarios-equipo'],
  ['/store/subscription', '12-configuracion/10-suscripcion'],
  ['/store/plans', '19-planes-y-precios'],
  ['/store/doppler', '13-integraciones/04-email-marketing'],

  // Cuenta
  ['/profile', '23-cuenta/05-acceso-y-contrasena'],
  ['/my-stores', '12-configuracion/12-link-de-tu-tienda'],

  // Notifications
  ['/notifications', '12-configuracion/09-notificaciones'],

  // Integrations
  ['/integrations/dashboard', '13-integraciones/06-monitor'],
  ['/integrations/providers', '13-integraciones/01-overview'],
  ['/integrations/webhooks', '13-integraciones/05-webhooks'],
  ['/integrations/queue', '13-integraciones/06-monitor'],
  ['/integrations', '13-integraciones/01-overview'],
  ['/configuracion/netsuite', '14-netsuite'],
  ['/api', '15-api'],
  ['/plugins', '13-integraciones/07-plugins'],

  // POS
  ['/pos', '16-pos'],
]

export function getDocSlugForRoute(path: string): string {
  for (const [prefix, slug] of routeToDocMap) {
    if (path.startsWith(prefix)) return slug
  }
  return '00-introduccion'
}
