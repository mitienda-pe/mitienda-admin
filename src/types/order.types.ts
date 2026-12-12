import type { OrderDarwin } from './darwin.types'
// Tipos de pedidos
export interface Order {
  id: number
  order_number: string
  customer: Customer
  /**
   * Clasificación del comprador por número de compras pagadas en esta tienda.
   * La calcula el backend en el detalle; null cuando la venta no tiene ficha.
   */
  customer_segment?: CustomerSegment | null
  items: OrderItem[]
  subtotal: number
  discount: number
  shipping: number
  shipping_cost?: number
  tax: number
  /** false = la tienda no discrimina IGV: se ocultan subtotal sin IGV e IGV (los montos siguen viniendo). */
  show_tax_breakdown?: boolean
  total: number
  rounding_amount?: number // Monto del redondeo aplicado (puede ser positivo o negativo)
  total_after_rounding?: number // Total después de aplicar el redondeo
  status: OrderStatus
  payment_method: string
  payment_status: string
  payment_gateway?: string
  payments?: OrderPayment[] // For POS sales with multiple payment methods
  /** Intentos de cobro en la pasarela (hoy solo ProntoPaga). Solo en el detalle. */
  gateway_attempts?: GatewayAttempt[]
  gateway_code?: string
  gateway_error_user?: string
  gateway_error_store?: string
  shipping_address?: Address | string
  shipping_details?: ShippingDetails
  billing_address?: Address
  notes?: string
  store_notes?: string
  /**
   * Si alguien de la tienda ya abrió la venta (`tiendaventa_visto`). El listado
   * pone en negrita las que no, como una bandeja de entrada.
   */
  viewed?: boolean
  /** Estado de despacho vigente (listado y detalle de pedidos). */
  dispatch_state?: { id: number; name: string | null } | null
  /**
   * Pedido de solo servicios: no tiene paquete que despachar. Se cierra con
   * "Marcar como atendido" (estado 34, que en estos pedidos se llama
   * "Servicio atendido").
   */
  service_only?: boolean
  /**
   * Código crudo de `tiendaventa_estado_notif_erp`. Ojo: NO significa lo mismo
   * según qué integración lo escribió (para NetSuite 0 = éxito, para Contanet y
   * el WMS 1 = éxito). Para mostrar estado usar `integrations`, que ya viene
   * traducido por el backend.
   */
  tiendaventa_estado_notif_erp?: number
  tiendaventa_mensaje_notif_erp?: string
  tiendaventa_payload_notif_erp?: string // Request payload sent to NetSuite
  erp_sync?: ErpSync
  /** Resumen de la sincronización con el ERP/WMS. Solo en el listado. */
  sync?: OrderSyncSummary | null
  /** Estado actual de cada integración ERP/WMS. Solo en el detalle. */
  integrations?: OrderIntegration[]
  /** Intentos de sincronización registrados. Solo en el detalle. */
  integration_attempts?: OrderIntegrationAttempt[]
  fulfillment?: {
    status: 'not_sent' | 'sent' | 'error' | 'processing' | 'unknown'
    status_code: number
    tracking_code: string | null
    message: string | null
    provider: string | null
  }
  billing_document?: BillingDocument
  promotions?: OrderPromotion[] // Applied promotions (2x1, discounts, etc.)
  promotions_discount?: number // Total discount from promotions
  coupon_discount?: number // Total discount from coupon
  coupon_code?: string | null // Coupon code used
  coupon_value?: number // Coupon value (percentage or fixed amount)
  coupon_type?: 'percentage' | 'fixed' // Coupon discount type
  referrer_code?: string | null // Referrer/affiliate code
  /** Conversación de Darwin AI que originó la venta. Null si no tiene relación con Darwin. */
  darwin?: OrderDarwin | null
  shipping_history?: ShippingHistoryEvent[] // Eventos de despacho (tiendasestadosdespacho)
  payment_comments_count?: number // Comentarios del seller sobre el pago (anotaciones manuales)
  /** Abonos vigentes (anticipo y saldo). Null si el pedido no tiene. */
  partial_payment?: OrderPartialPayment | null
  created_at: string
  /** Fecha real de confirmación del pago (`date_payment` del backend). Null si aún no se pagó. */
  paid_at?: string | null
  updated_at: string
}

export interface OrderPaymentComment {
  id: number
  order_id: number
  text: string
  author: {
    id: number
    name: string | null
    email: string | null
  }
  created_at: string
  updated_at: string | null
  can_edit: boolean
  can_delete: boolean
}

/** Cambio manual del estado de pago (aprobar / rechazar / pendiente). */
/** Resumen de abonos que trae cada pedido en el listado y el detalle. */
export interface OrderPartialPayment {
  paid: number
  balance: number
  count: number
}

export type OrderAbonoStatus = 'vigente' | 'anulado' | 'devuelto' | 'retenido'

/** Un abono (pago parcial) de un pedido. */
export interface OrderAbono {
  id: number
  date: string
  amount: number
  method: string
  reference: string | null
  note: string | null
  /** backoffice: lo registró el vendedor. cierre: el saldo, al marcar pagado. */
  origin: 'backoffice' | 'cierre'
  status: OrderAbonoStatus
  author: { id: number; name: string | null } | null
  impersonated: boolean
  created_at: string
  change: { at: string; by: number | null; note: string | null } | null
  refund: { date: string; method: string | null; reference: string | null } | null
}

/** GET /orders/{id}/abonos */
export interface OrderAbonosSummary {
  order_id: number
  payment_status: number
  currency_id: number
  total: number
  paid: number
  balance: number
  /** Saldo cubierto en un pedido todavía pendiente: falta aprobar el pago. */
  settled: boolean
  can_register: boolean
  payments: OrderAbono[]
}

/**
 * Un intento de cobro en ProntoPaga. `uid` y `reference` son los datos que pide
 * su soporte para revisar o cambiar el estado de un pago.
 */
export interface GatewayAttempt {
  uid: string | null
  reference: string | null
  order: string
  method: 'tarjeta' | 'qr' | 'pagoefectivo' | 'codigo_bcp' | string
  status: string
  amount: number
  cip: string | null
  error: string | null
  created_at: string | null
}

export interface OrderAbonoPayload {
  amount: number
  date: string
  method: string
  reference?: string
  note?: string
}

export type OrderAbonoResolution =
  | { outcome: 'devuelto'; date: string; method: string; reference?: string; note?: string }
  | { outcome: 'retenido'; note: string }

export interface OrderPaymentHistoryEntry {
  id: number
  from_status: number | null
  to_status: number
  action: 'approved' | 'rejected' | 'pending' | null
  author: {
    id: number
    name: string | null
    email: string | null
  } | null
  impersonated: boolean
  source: string | null
  transaction_id: string | null
  notes: string | null
  created_at: string
}

export interface OrderPromotion {
  name: string
  code?: string
  discount_amount: number
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  order_item_id?: number | null // Links promotion to specific order item (null = order-level)
  product_id?: number | null
}

// --- Notificaciones de orden (Confirmación de Venta/Pedido) ---------------
// Estado y reenvío manual del webhook v2 + email al vendedor.

export interface OrderWebhookDelivery {
  id: number
  subscription_id: number
  url: string
  status: 'success' | 'failed' | 'pending'
  response_code: number | null
  response_body: string | null
  attempt: number
  max_attempts: number
  duration_ms: number | null
  event_type: string
  created_at: string
}

export interface OrderNotificationsStatus {
  order_id: number
  is_paid: boolean
  webhook: {
    active_subscriptions: number
    // Suscripciones activas que además escuchan `order.paid`. Puede ser 0 con
    // active_subscriptions > 0 (p.ej. una tienda suscrita solo a product.updated),
    // y en ese caso el comercio NO recibe la venta. Opcional: las APIs previas
    // a este campo no lo devuelven.
    subscribed_to_order_paid?: number
    last_status: 'success' | 'failed' | 'pending' | null
    last_response_code: number | null
    last_delivered_at: string | null
    deliveries: OrderWebhookDelivery[]
  }
  seller_email: {
    sent: boolean
    is_paid: boolean
    /**
     * Fecha del último aviso al vendedor (automático o reenvío manual).
     * `null` en órdenes notificadas antes de que existiera el timestamp.
     */
    last_sent_at?: string | null
    /**
     * Segundos transcurridos desde el último envío, calculados en el servidor:
     * la cuenta regresiva no puede salir de `last_sent_at` porque el navegador
     * puede estar en otro huso horario.
     */
    seconds_since_last_sent?: number | null
    /** Ventana en la que el API rechaza un segundo reenvío del mismo correo. */
    cooldown_seconds?: number
  }
}

/** Respuesta de `POST /orders/{id}/void`. */
export interface VoidOrderResult {
  order_id: number
  /** Siempre 4 (Anulado). */
  status: number
  motivo: string
  /** Movimientos de caja dados de baja (solo aplica a ventas POS). */
  movimientos_eliminados: number
  items_stock_restaurado: number
  netsuite_jobs_eliminados: number
  /**
   * `'pending'` = hay comprobante y la baja ante SUNAT quedó encolada.
   * `'unsupported'` = el proveedor de facturación no soporta baja automática.
   * `null` = la venta no tenía comprobante emitido.
   */
  billing_void: 'pending' | 'unsupported' | null
  billing_void_message: string | null
  /**
   * Resultado de cancelar el pedido en el WMS/3PL. `null` si la tienda no tiene
   * proveedor de fulfillment activo. `success: false` incluye el caso "el
   * almacén ya lo despachó": la venta queda anulada igual y hay que resolverlo
   * con el proveedor.
   */
  wms_cancel: {
    provider: string | null
    success: boolean
    message: string
  } | null
}

export type ResendNotificationChannel = 'webhook' | 'email' | 'both'

export interface ResendNotificationsResult {
  webhook?: {
    ok: boolean
    /** Suscripciones que escuchan el evento (las que realmente reciben el reenvío). */
    subscriptions?: number
    /** Todas las suscripciones activas de la tienda, escuchen o no el evento. */
    subscriptions_total?: number
    delivered?: number
    failed?: number
    error?: string | null
    deliveries?: Array<{
      subscription_id: number
      url: string
      status: 'success' | 'failed' | 'pending'
      response_code: number | null
      response_body: string | null
      duration_ms: number | null
    }>
    /**
     * Webhook legacy (`tiendaswebhooks`), canal aparte de las suscripciones v2.
     * `null` cuando la tienda no lo tiene configurado. Es la contingencia que
     * antes solo existía como "API - Notificar" en la plataforma 1.0.
     */
    legacy?: {
      url: string
      status: 'success' | 'failed' | 'skipped_not_paid' | 'missing_credentials' | 'unknown'
      response_code: number | null
    } | null
  }
  email?: {
    ok: boolean
    recipients?: string[]
    sent?: string[]
    failed?: string[]
    /** `'no_recipients_configured'` | `'throttled'` | mensaje de error. */
    error?: string | null
    last_sent_at?: string | null
    /** Solo con `error === 'throttled'`: segundos que faltan para poder reenviar. */
    retry_after_seconds?: number
  }
}

export interface OrderPayment {
  method: string
  method_name: string
  amount: string
  reference?: string | null
  authorization_number?: string | null
  payment_date?: string | null
}

export interface BillingDocument {
  id: number
  status: number // 0 = no emitido, 1 = emitido
  source?: 'nubefact' | 'netsuite' | null // Fuente de emisión
  billing_date: string | null
  serie: string
  correlative: string
  document_type?: string // factura, boleta
  pdf_url?: string
  xml_url?: string
  netsuite_invoice_id?: string | null // ID interno del invoice en NetSuite (solo si source = netsuite)
  sunat_pending?: boolean // emitido pero aún no aceptado por SUNAT (estado 2, resumen diario boletas)
}

export interface OrderSyncSummary {
  provider: string
  name: string
  status: 'synced' | 'error' | 'pending' | 'unknown'
  status_label: string
}

export interface OrderIntegration {
  provider: string
  /** Nombre para mostrar, ya resuelto por el backend. */
  name: string
  /**
   * `review` no es un error: el ERP confirmó el registro pero no devolvió con
   * qué referenciar la venta, así que reintentar la duplicaría. Hay que
   * verificar en el ERP antes de volver a enviar nada.
   */
  status: 'synced' | 'error' | 'pending' | 'review' | 'unknown'
  status_label: string
  status_code: number | null
  /** Respuesta cruda del ERP, o el motivo del fallo. */
  message: string | null
  payload: string | null
  tracking_code: string | null
  /** Número de documento que devolvió el ERP, cuando lo devuelve. */
  document: string | null
  last_attempt_at: string | null
  /**
   * Si el backend admite reenviar esta orden a mano. Lo decide él: el adapter
   * tiene que implementar el envío, la orden estar pagada y no estar ya
   * sincronizada (reenviar lo sincronizado duplica el pedido en el WMS).
   */
  can_retry?: boolean
  /**
   * Si se puede rehacer la orden entera en el ERP, no solo completar lo que
   * faltó. Es otra operación que `can_retry`, no una versión más fuerte: sirve
   * cuando el comercio anuló el documento del lado del ERP y por eso está
   * disponible incluso sobre una orden sincronizada, que es donde `can_retry`
   * se corta. Sobre una venta vigente duplica la contabilidad, así que el
   * backend exige un motivo.
   */
  can_force_resend?: boolean
}

export interface OrderIntegrationAttempt {
  provider: string
  name: string
  status: 'success' | 'failed'
  error_message: string | null
  duration_ms: number | null
  event_type: string | null
  at: string
}

export interface ErpSync {
  status: 'synced' | 'error' | 'not_synced'
  netsuite_invoice_id?: string | null
  netsuite_document_number?: string | null
  /** ID interno del Sales Order en NetSuite (modo sales_order, sin invoice). */
  netsuite_salesorder_id?: string | null
  /** Código del Sales Order tal como lo nombra la tienda ("OV-646045"). */
  netsuite_salesorder_tranid?: string | null
  error_message?: string | null
}

export interface ShippingDetails {
  /** True si la orden es "Recojo en tienda" (no delivery a domicilio). */
  is_pickup?: boolean
  /** Sucursal de recojo cuando is_pickup = true. */
  pickup_branch?: {
    name?: string
    address?: string
    district?: string
    province?: string
    department?: string
    phone?: string
    reference?: string
  } | null
  cost: string
  address: string
  address_line2?: string
  country?: string
  department?: string
  province?: string
  district?: string
  ubigeo_code?: string
  zip_code?: string
  latitude?: string
  longitude?: string
  reference?: string
  courier?: string
  courier_id?: number
  courier_error?: string | null
  /** Tarifa elegida por el comprador (Express, Mismo día, etc.). Null si la tienda no usa tipos de servicio. */
  service_type?: {
    id: number | null
    code: string | null
    name: string
    icon?: string | null
  } | null
  tracking_code?: string
  tracking_url?: string
  delivery_proof_url?: string | null
  recipient_name?: string
  recipient_phone?: string
  // Documento del receptor del envío. Cuando el comprador pidió Factura (a nombre
  // de un RUC), aquí queda su DNI real preservado, para no perderlo (venta 871467).
  doc_id?: number
  doc_type?: string
  doc_number?: string
  date_delivered?: string | null
  /**
   * Tiempo de envío de la tarifa del destino. `source = 'order'` es el que vio el
   * comprador al pagar; `'current_rate'` es la tarifa de hoy (ventas anteriores
   * al snapshot), y se rotula como estimado.
   */
  delivery_time?: {
    value: number
    unit: 'days' | 'hours' | 'minutes'
    source: 'order' | 'current_rate'
  } | null
  /**
   * `scheduled`: fecha (o día de la semana) que eligió el comprador.
   * `estimated`: pago (o venta, si no está pagada) + tiempo de envío.
   * `kind`: `pickup` en recojo en tienda (siempre `scheduled`).
   */
  promised_delivery?: {
    source: 'scheduled' | 'estimated'
    kind?: 'delivery' | 'pickup'
    base?: 'payment' | 'order'
    date: string | null
    datetime: string | null
    weekday: number | null
    window: string | null
  } | null
}

export interface ShippingHistoryEvent {
  tiendaestado_id: number
  status: string
  modulo: string
  observacion: string | null
  date: string
}

export interface OrderItem {
  id: number
  product_id: number
  product_name: string
  product_sku: string
  product_variant?: string | null
  variant_sku?: string | null
  product_image?: string
  quantity: number
  price: number
  original_price?: number // Precio original antes de descuento
  igv_percent?: number
  // Afectación tributaria de la línea: 1=Gravado, 2=Exonerado, 3=Inafecto.
  tax_affectation?: number
  tax_exempt?: boolean
  subtotal: number
  product?: {
    id: number
    sku: string
    images?: Array<{ url: string }>
  }
  plugin_slug?: string | null
  plugin_summary?: string | null
  plugin_data?: Record<string, any> | null
}

export interface Customer {
  /**
   * Ficha de cliente (`tiendacliente_id`). Es null con frecuencia: la ficha se
   * crea recién al confirmarse el pago y el POS vende casi siempre a "Cliente
   * General", así que no se puede enlazar a /customers/:id sin comprobarlo.
   */
  id: number | null
  name: string
  email: string
  phone?: string
  doc_id?: number // tipo de doc del receptor: 1=DNI, 2=RUC, 3=CIM, 4=Pasaporte, 5=CE (2=RUC => Factura)
  document_type?: string
  document_number?: string
  business_name?: string
  billing_address?: {
    address_line?: string
    district?: string
    province?: string
    department?: string
  }
  created_at: string
}

export type CustomerSegmentCode = 'nuevo' | 'recurrente' | 'frecuente'

export interface CustomerSegment {
  code: CustomerSegmentCode
  label: string
  /**
   * Solo ventas con `tiendaventa_pagado = 1`. NO coincide con el `total_orders`
   * del detalle de cliente, que suma también los pedidos sin pagar.
   */
  paid_orders: number
}

export interface Address {
  street: string
  city: string
  state: string
  zip_code: string
  country: string
  reference?: string
}

// 'created' = tiendaventa_pagado 9: el comprador llegó al checkout pero el pago
// nunca se confirmó. En las pasarelas asíncronas (PagoEfectivo, agentes) puede
// pagarse horas o días después, así que NO es un estado final.
export type OrderStatus = 'created' | 'pending' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'voided' | 'expired' | 'chargeback' | 'refunded'

export interface OrderFilters {
  search: string
  status: OrderStatus | null
  dateFrom: string | null
  dateTo: string | null
}

export interface OrdersState {
  orders: Order[]
  currentOrder: Order | null
  isLoading: boolean
  error: string | null
  pagination: {
    page: number
    limit: number
    total: number
    hasMore: boolean
  }
  filters: OrderFilters
}
