import apiClient from './axios'
import type {
  Order,
  OrderAbonoPayload,
  OrderAbonoResolution,
  OrderAbonosSummary,
  OrderPaymentComment,
  OrderPaymentHistoryEntry,
  OrderStatus,
  OrderNotificationsStatus,
  ResendNotificationChannel,
  ResendNotificationsResult,
  VoidOrderResult
} from '@/types/order.types'
import type { ApiResponse, PaginatedResponse } from '@/types/api.types'

export type OrderSortField = 'date' | 'total' | 'status' | 'customer' | 'code' | 'billed'
export type OrderSortDir = 'asc' | 'desc'

/**
 * Normaliza textos de ubigeo del backend: descarta placeholders como
 * "Sin especificar" (default cuando no hay dato) y espacios en blanco.
 */
function cleanUbigeoText(value?: string | null): string {
  const text = (value || '').trim()
  return text === '' || text === 'Sin especificar' ? '' : text
}

export interface OrdersFilters {
  page?: number
  limit?: number
  search?: string
  /**
   * 'with_balance': pendientes con abonos. 'service_pending': pedidos de solo
   * servicios pagados y sin atender. Ninguno es un estado de pago.
   */
  status?: OrderStatus | 'all' | 'with_balance' | 'service_pending'
  date_from?: string
  date_to?: string
  billed?: '1' | '0' | 'all'
  sort_by?: OrderSortField
  sort_dir?: OrderSortDir
}

export interface OrderStats {
  total: number
  pending: number
  paid: number
  shipped: number
  delivered: number
  cancelled: number
}

/** Respuesta de la consulta directa a la API de la pasarela. */
export interface GatewayStatusResult {
  order: {
    id: number
    reference_code: string
    total: number
    paid_status: number
    transaction_id: string | null
  }
  gateway: {
    code: string | null
    name: string | null
    pasarela_id: number
    supported: boolean
  }
  lookup: {
    /** 'transaction_id' si ya teníamos el id; 'reference' si hubo que buscarlo. */
    method: 'transaction_id' | 'reference'
    found: boolean
    approved: boolean
    status: string
    transaction_id: string | null
    /** 'order' = PagoEfectivo/agente/billetera; 'charge'/'payment' = tarjeta. */
    kind: string | null
    /** null = la pasarela no informa el monto en la consulta (PowerPay). */
    amount: number | null
    amount_matches?: boolean | null
    is_refunded: boolean
    is_chargeback: boolean
    error: string | null
  } | null
  /** Solo true si el pago está aprobado, el monto cuadra y la orden sigue impaga. */
  can_approve: boolean
  message: string
}

// Helper para mapear el estado del pago a OrderStatus
// tiendaventa_pagado: 0=rechazado, 1=pagado, 2=pendiente, 4=anulado, 9=creado,
// 12=expirado, 13=contracargo, 14=reembolsado
function mapPaymentToOrderStatus(pagado: string | number): OrderStatus {
  const statusStr = String(pagado)
  if (statusStr === '1') return 'paid'
  if (statusStr === '0') return 'cancelled'
  if (statusStr === '4') return 'voided'
  // 12 tiene etiqueta propia: se mostraba como "Rechazado", que es otra cosa
  // (el comprador nunca llegó a pagar vs. la pasarela le negó el cobro).
  if (statusStr === '12') return 'expired'
  // 5 = "Fraude" del catálogo legacy, sin uso desde 2020: se muestra como
  // contracargo, que es donde terminan esos cobros.
  if (statusStr === '5' || statusStr === '13') return 'chargeback'
  if (statusStr === '14') return 'refunded'
  // 9 = "Creado": nació en el checkout y el pago nunca se confirmó. Se mostraba
  // como "Pendiente", que es otra cosa — pendiente es un cobro que el comercio
  // espera conciliar, y estos ni siquiera aparecían en el listado.
  if (statusStr === '9') return 'created'
  return 'pending'
}

// Helper para mapear el estado del pago a texto
function mapPaymentStatusText(pagado: string | number): string {
  const statusStr = String(pagado)
  if (statusStr === '1') return 'confirmado'
  if (statusStr === '0') return 'rechazado'
  if (statusStr === '4') return 'anulado'
  if (statusStr === '12') return 'expirado'
  if (statusStr === '5' || statusStr === '13') return 'contracargo'
  if (statusStr === '14') return 'reembolsado'
  if (statusStr === '9') return 'sin pago iniciado'
  return 'pendiente'
}

// Helper para convertir OrderStatus del frontend a código de pago del backend
function statusToPaymentCode(status: OrderStatus): string {
  const statusMap: Record<OrderStatus, string> = {
    created: '9',     // sin pago iniciado
    cancelled: '0',   // rechazado
    paid: '1',        // confirmado/pagado
    pending: '2',     // pendiente
    processing: '1',  // procesando = ya está pagado
    shipped: '1',     // enviado = ya está pagado
    delivered: '1',   // entregado = ya está pagado
    voided: '4',      // anulado
    expired: '12',    // expirado
    chargeback: '13', // contracargo
    refunded: '14'    // reembolsado
  }
  return statusMap[status] || '2'
}

export const ordersApi = {
  /**
   * Obtener lista de pedidos con filtros y paginación
   */
  async getOrders(filters: OrdersFilters = {}): Promise<PaginatedResponse<Order>> {
    const params = new URLSearchParams()

    if (filters.page) params.append('page', filters.page.toString())
    if (filters.limit) params.append('limit', filters.limit.toString())
    if (filters.search) params.append('search', filters.search)
    if (filters.status === 'with_balance') {
      params.append('with_balance', '1')
    } else if (filters.status === 'service_pending') {
      params.append('service_pending', '1')
    } else if (filters.status && filters.status !== 'all') {
      // Convertir el status del frontend al código de pago del backend
      params.append('status', statusToPaymentCode(filters.status))
    }
    if (filters.date_from) params.append('date_from', filters.date_from)
    if (filters.date_to) params.append('date_to', filters.date_to)
    if (filters.billed && filters.billed !== 'all') params.append('billed', filters.billed)
    if (filters.sort_by) params.append('sort_by', filters.sort_by)
    if (filters.sort_dir) params.append('sort_dir', filters.sort_dir.toUpperCase())

    // Use new paginated endpoint that returns: { error: 0, data: [...], pagination: {...} }
    const response = await apiClient.get(`/orders/paginated?${params.toString()}`)

    const rawData = response.data
    const orders = rawData.data || []

    if (orders) {
      return {
        success: true,
        data: orders.map((order: any) => {
          // La API puede devolver formato transformado O formato directo de BD
          // Detectar cuál formato es basándonos en la presencia de campos clave
          const isTransformed = 'billing_info' in order

          if (isTransformed) {
            // Formato OrderTransformer (con billing_info, shipping, etc.)
            const billingInfo = order.billing_info || {}
            const shipping = order.shipping || {}
            const discount = order.discount || {}
            const eBilling = billingInfo['e-billing']

            return {
              id: order.id,
              order_number: order.code || '',
              customer: {
                id: 0,
                name: `${billingInfo.name || ''} ${billingInfo.last_name || ''}`.trim(),
                email: billingInfo.email || '',
                phone: billingInfo.phone_number || '',
                doc_id: Number(billingInfo.doc_id ?? 0),
                document_type: billingInfo.doc_type || '',
                document_number: billingInfo.doc_number || '',
                business_name: billingInfo.bussiness_name || '',
                created_at: order.date_created || ''
              },
              items: order.order_items || [],
              subtotal: 0,
              discount: parseFloat(discount.discount_amount || '0'),
              shipping: parseFloat(shipping.cost || '0'),
              tax: 0,
              total: parseFloat(order.total_amount || '0'),
              status: mapPaymentToOrderStatus(order.status),
              payment_method: order.payment_method || 'No especificado',
              payment_status: mapPaymentStatusText(order.status),
              shipping_address: shipping.receiver_address?.address_line || '',
              created_at: order.date_created || '',
              updated_at: order.date_created || '',
              notes: shipping.receiver_address?.comment || undefined,
              dispatch_state: order.dispatch_state || null,
              service_only: order.service_only === true,
              partial_payment: order.partial_payment || null,
              // Estado de sincronización con el ERP/WMS. Solo viene si la tienda
              // tiene una integración que escriba estado.
              sync: order.sync || null,
              // Si el backend no manda el campo, se asume vista: mejor perder la
              // negrita que pintar todo el listado.
              viewed: order.viewed !== false,
              billing_document: eBilling ? {
                id: eBilling.id || 0,
                status: eBilling.status || 0,
                source: eBilling.source || null,
                billing_date: eBilling.billing_date || null,
                serie: eBilling.serie || '',
                correlative: eBilling.correlative || '',
                pdf_url: eBilling.url_pdf || undefined,
                xml_url: eBilling.url_xml || undefined,
                netsuite_invoice_id: eBilling.netsuite_invoice_id || undefined,
                sunat_pending: eBilling.sunat_pending || false
              } : undefined
            }
          } else {
            // Formato directo de BD (campos en español)
            const shipping = parseFloat(order.tiendaventa_montoenvio || '0')
            const discount = parseFloat(order.tiendaventa_cuponvalor || '0')

            return {
              id: parseInt(order.tiendaventa_id),
              order_number: order.tiendaventa_codigoreferencia,
              customer: {
                id: parseInt(order.tiendacliente_id || '0'),
                name: `${order.tiendaventa_nombres} ${order.tiendaventa_apellidos}`.trim(),
                email: order.tiendaventa_correoelectronico,
                phone: order.tiendaventa_telefono,
                document_type: order.documento_id_facturacion,
                document_number: order.tiendaventa_numerodocumento,
                created_at: order.tiendaventa_fecha
              },
              items: [],
              subtotal: 0,
              discount,
              shipping,
              tax: 0,
              total: parseFloat(order.tiendaventa_totalpagar || '0'), // Corregido: es totalpagar
              status: mapPaymentToOrderStatus(order.tiendaventa_pagado),
              payment_method: order.tiendaventa_nombrecodigopago || 'No especificado',
              payment_status: mapPaymentStatusText(order.tiendaventa_pagado),
              shipping_address: order.tiendaventa_direccion_envio || order.tiendaventa_direccion,
              created_at: order.tiendaventa_fecha,
              updated_at: order.tiendaventa_fecha,
              notes: order.tiendaventa_mensaje || undefined
            }
          }
        }),
        meta: {
          page: rawData.pagination?.page || filters.page || 1,
          limit: rawData.pagination?.perPage || filters.limit || 20,
          total: rawData.pagination?.total || 0,
          totalPages: rawData.pagination?.totalPages || 0,
          hasMore: rawData.pagination?.hasMore || false
        }
      }
    }

    return {
      success: false,
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasMore: false
      }
    }
  },

  /**
   * Obtener detalle de un pedido
   * Usa la estructura que devuelve el OrderTransformer del backend
   */
  async getOrder(id: number): Promise<ApiResponse<Order>> {
    const response = await apiClient.get(`/orders/${id}`)

    // La API devuelve un objeto transformado con campos en inglés
    const rawData = response.data

    if (rawData) {
      // La API usa OrderTransformer - ver app/Libraries/OrderTransformer.php
      const billingInfo = rawData.billing_info || {}
      const shipping = rawData.shipping || {}
      const receiverAddress = shipping.receiver_address || {}

      const order: Order = {
        id: rawData.id,
        order_number: rawData.code || '',
        customer: {
          id: rawData.customer_id ?? null,
          name: `${billingInfo.name || ''} ${billingInfo.last_name || ''}`.trim(),
          email: billingInfo.email || '',
          phone: billingInfo.phone_number || '',
          doc_id: Number(billingInfo.doc_id ?? 0),
          document_type: billingInfo.doc_type || '',
          document_number: billingInfo.doc_number || '',
          business_name: billingInfo.bussiness_name || '',
          billing_address: billingInfo.billing_address ? {
            address_line: billingInfo.billing_address.address_line || '',
            district: cleanUbigeoText(billingInfo.billing_address.distric?.name || billingInfo.billing_address.city?.name),
            province: cleanUbigeoText(billingInfo.billing_address.state?.name),
            department: cleanUbigeoText(billingInfo.billing_address.department?.name)
          } : undefined,
          created_at: rawData.date_created || ''
        },
        customer_segment: rawData.customer_segment ?? null,
        viewed: rawData.viewed !== false,
        items: (rawData.order_items || []).map((item: any) => {
          return {
            id: item.id,
            product_id: item.product_id || 0,
            product_name: item.tittle || '', // Nota: API usa 'tittle' (typo)
            product_sku: item.sku || '',
            product_variant: item.variant || null,
            variant_sku: item.variant_sku || null,
            product_image: item.image || undefined,
            quantity: item.quantity || 0,
            price: parseFloat(item.price || '0'),
            tax_affectation: item.tax_affectation,
            tax_exempt: item.tax_exempt,
            subtotal: parseFloat(item.total || '0'),
            // Configuración del plugin (torta, sabores, calculadora): sin esto el
            // detalle del pedido no sabe qué armó el cliente.
            plugin_slug: item.plugin_slug ?? null,
            plugin_summary: item.plugin_summary ?? null,
            plugin_data: item.plugin_data ?? null
          }
        }),
        // subtotal/tax vienen del backend (OrderTransformer) ya conscientes de la
        // afectación tributaria por ítem; no recalcular sobre el total general.
        subtotal: parseFloat(rawData.subtotal ?? '0'),
        discount: parseFloat(rawData.discount?.discount_amount || '0'),
        shipping_cost: rawData.shipping_cost !== undefined && rawData.shipping_cost !== null
          ? parseFloat(rawData.shipping_cost.toString())
          : parseFloat(shipping.cost || '0'),
        shipping: parseFloat(shipping.cost || '0'), // Mantener por compatibilidad
        tax: parseFloat(rawData.tax ?? '0'),
        // Solo `false` explícito oculta: un API viejo sin el campo sigue mostrando.
        show_tax_breakdown: rawData.show_tax_breakdown !== false,
        total: parseFloat(rawData.total_amount || '0'),
        rounding_amount: rawData.rounding_amount !== undefined && rawData.rounding_amount !== null
          ? parseFloat(rawData.rounding_amount)
          : undefined,
        total_after_rounding: rawData.total_after_rounding !== undefined && rawData.total_after_rounding !== null
          ? parseFloat(rawData.total_after_rounding)
          : undefined,
        status: mapPaymentToOrderStatus(rawData.status), // Estado basado en el pago
        payment_method: rawData.payment_method || 'unknown',
        payment_gateway: rawData.payment_gateway || 'No especificado',
        payments: rawData.payments || [], // POS sales may have multiple payments
        gateway_attempts: rawData.gateway_attempts || undefined,
        gateway_code: rawData.gateway_code || undefined,
        gateway_error_user: rawData.gateway_error_user || undefined,
        gateway_error_store: rawData.gateway_error_store || undefined,
        payment_status: mapPaymentStatusText(rawData.status), // Texto del estado de pago
        shipping_address: receiverAddress.address_line || '',
        shipping_details: {
          is_pickup: rawData.pickup_store?.status === 'enabled',
          pickup_branch: rawData.pickup_store?.branch ?? null,
          cost: shipping.cost || '0.00',
          address: receiverAddress.address_line || '',
          address_line2: receiverAddress.address_line2 || undefined,
          country: receiverAddress.country?.name || undefined,
          department: receiverAddress.department?.name || undefined,
          province: receiverAddress.province?.name || undefined,
          district: receiverAddress.district?.name || undefined,
          ubigeo_code: receiverAddress.ubigeo_code || undefined,
          zip_code: receiverAddress.zip_code || undefined,
          latitude: receiverAddress.latitude || undefined,
          longitude: receiverAddress.longitud || undefined,
          reference: receiverAddress.reference || undefined,
          courier: shipping.courrier?.name || undefined,
          courier_id: shipping.courrier?.id || undefined,
          courier_error: shipping.courrier?.error ?? null,
          service_type: shipping.service_type ?? null,
          tracking_code: shipping.tracking_code ?? rawData.tracking_code ?? undefined,
          tracking_url: shipping.url_traking || undefined,
          delivery_proof_url: shipping.delivery_proof_url ?? null,
          recipient_name: shipping.recipient_name || undefined,
          recipient_phone: shipping.recipient_phone || undefined,
          doc_id: shipping.doc_id || undefined,
          doc_type: shipping.doc_type || undefined,
          doc_number: shipping.doc_number || undefined,
          date_delivered: shipping.date_delivered || undefined,
          delivery_time: shipping.delivery_time ?? null,
          promised_delivery: shipping.promised_delivery ?? null,
        },
        dispatch_state: rawData.dispatch_state || null,
        service_only: rawData.service_only === true,
        shipping_history: Array.isArray(rawData.shipping_history)
          ? rawData.shipping_history.map((ev: any) => ({
              tiendaestado_id: Number(ev.tiendaestado_id) || 0,
              status: String(ev.status || ''),
              modulo: String(ev.modulo || ''),
              observacion: ev.observacion ?? null,
              date: String(ev.date || ''),
            }))
          : undefined,
        payment_comments_count: typeof rawData.payment_comments_count === 'number'
          ? rawData.payment_comments_count
          : Number(rawData.payment_comments_count) || 0,
        partial_payment: rawData.partial_payment || null,
        created_at: rawData.date_created || '',
        // El backend no expone un `updated_at` de la venta. Antes se copiaba
        // `date_created` en ambos, y el timeline del detalle terminaba mostrando
        // "Pedido creado" y "Pago confirmado" exactamente a la misma hora.
        paid_at: rawData.date_payment || null,
        updated_at: rawData.date_payment || rawData.date_created || '',
        notes: rawData.notes || undefined,
        store_notes: rawData.store_notes || undefined,
        // ERP Sync fields - intentar varios nombres posibles del backend
        tiendaventa_estado_notif_erp: rawData.tiendaventa_estado_notif_erp ??
                                       rawData.erp_sync_status ??
                                       rawData.erp_status ??
                                       undefined,
        tiendaventa_mensaje_notif_erp: rawData.tiendaventa_mensaje_notif_erp ??
                                        rawData.erp_sync_message ??
                                        rawData.erp_message ??
                                        undefined,
        tiendaventa_payload_notif_erp: rawData.tiendaventa_payload_notif_erp ?? undefined,
        erp_sync: rawData.erp_sync ?? undefined,
        // Estado por integración e intentos: solo vienen en el detalle.
        integrations: rawData.integrations ?? undefined,
        integration_attempts: rawData.integration_attempts ?? undefined,
        // Promotions info
        promotions: rawData.discount?.promotions || rawData.promotions || undefined,
        promotions_discount: rawData.discount?.promotions_discount || rawData.promotions_discount || undefined,
        coupon_discount: rawData.discount?.coupon_discount || rawData.coupon_discount || undefined,
        // Coupon details
        coupon_code: rawData.coupon_code || rawData.discount?.discount_type?.discount_cupon || undefined,
        coupon_value: rawData.coupon_value || undefined,
        coupon_type: rawData.coupon_type || undefined,
        // Referrer info
        referrer_code: rawData.referrer_code || undefined,
        // Billing document info
        billing_document: billingInfo['e-billing'] ? {
          id: billingInfo['e-billing'].id || 0,
          status: billingInfo['e-billing'].status || 0,
          source: billingInfo['e-billing'].source || null,
          billing_date: billingInfo['e-billing'].billing_date || null,
          serie: billingInfo['e-billing'].serie || '',
          correlative: billingInfo['e-billing'].correlative || '',
          pdf_url: billingInfo['e-billing'].url_pdf || undefined,
          xml_url: billingInfo['e-billing'].url_xml || undefined,
          netsuite_invoice_id: billingInfo['e-billing'].netsuite_invoice_id || undefined,
          sunat_pending: billingInfo['e-billing'].sunat_pending || false
        } : undefined
      }

      return {
        success: true,
        data: order
      }
    }

    return {
      success: false,
      data: undefined
    }
  },

  /**
   * Crear un nuevo pedido
   */
  async createOrder(orderData: Partial<Order>): Promise<ApiResponse<Order>> {
    const response = await apiClient.post('/orders', orderData)
    return response.data
  },

  /**
   * Actualizar un pedido
   */
  async updateOrder(id: number, orderData: Partial<Order>): Promise<ApiResponse<Order>> {
    const response = await apiClient.put(`/orders/${id}`, orderData)
    return response.data
  },

  /**
   * Actualizar estado de un pedido
   *
   * - 'paid' y 'cancelled' van al endpoint dedicado /payment-status, que
   *   además de actualizar el estado emite el evento OrderPaid (factura en
   *   Nubefact, email al cliente, sync NetSuite, loyalty).
   * - 'refunded' usa el endpoint genérico con la etiqueta semántica que espera
   *   el backend.
   * - 'chargeback' NO pasa por aquí: el backend lo rechaza. Va por
   *   `markChargeback`, que pide contraseña y motivo.
   */
  async updateOrderStatus(id: number, status: OrderStatus): Promise<ApiResponse<Order>> {
    if (status === 'paid' || status === 'cancelled') {
      const paymentStatus = status === 'paid' ? 'approved' : 'rejected'
      const response = await apiClient.put(`/orders/${id}/payment-status`, {
        payment_status: paymentStatus,
        source: 'web'
      })
      return response.data
    }

    const response = await apiClient.put(`/orders/${id}`, { status })
    return response.data
  },

  /**
   * Confirmar el pago guardando el id de transacción verificado en la pasarela.
   *
   * Es el mismo endpoint que usa `updateOrderStatus(id, 'paid')` — y por lo
   * tanto emite OrderPaid igual — pero deja registrado con qué cobro se aprobó.
   * Sin eso la venta queda pagada "porque alguien dijo que sí", que es
   * justamente lo que hace ilegible al panel legacy.
   */
  async confirmPaymentWithTransaction(
    orderId: number,
    params: { transaction_id: string; payment_method?: string; payment_notes?: string }
  ): Promise<ApiResponse<Order>> {
    const response = await apiClient.put(`/orders/${orderId}/payment-status`, {
      payment_status: 'approved',
      transaction_id: params.transaction_id,
      payment_method: params.payment_method,
      payment_notes: params.payment_notes,
      source: 'web'
    })
    return response.data
  },

  /**
   * Consultar el estado real del pago en la API de la pasarela.
   *
   * Sirve para los pagos asíncronos (PagoEfectivo, agentes, billeteras) cuyo
   * webhook nunca llegó: la orden figura como "Creado" aunque el dinero ya se
   * haya cobrado. Solo consulta — confirmar sigue siendo `updateOrderStatus`,
   * que es el que dispara la facturación, el WMS y el resto del pipeline.
   */
  async getGatewayStatus(orderId: number): Promise<ApiResponse<GatewayStatusResult>> {
    const response = await apiClient.get(`/orders/${orderId}/gateway-status`)
    return response.data
  },

  /**
   * Obtener estadísticas de pedidos
   */
  async getStats(): Promise<ApiResponse<OrderStats>> {
    const response = await apiClient.get('/orders/stats')
    return response.data
  },

  /**
   * Reenviar email de factura al cliente
   */
  async resendInvoiceEmail(orderId: number): Promise<ApiResponse<{
    order_id: number
    email_sent_to: string
    document: string
  }>> {
    const response = await apiClient.post(`/orders/${orderId}/resend-invoice-email`)
    return response.data
  },

  /**
   * Guardar la nota interna de la tienda (campo `tiendaventa_observaciontienda`,
   * el mismo que edita el modal "Observaciones" del panel legacy).
   */
  async setViewed(orderId: number, viewed = true): Promise<ApiResponse<{ viewed: boolean }>> {
    const response = await apiClient.put(`/orders/${orderId}/viewed`, { viewed })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  async updateStoreNotes(orderId: number, storeNotes: string): Promise<ApiResponse<{ store_notes: string }>> {
    const response = await apiClient.put(`/orders/${orderId}/store-notes`, { store_notes: storeNotes })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  /**
   * Listar comentarios del seller sobre el pago de la orden. Solo retorna los
   * comentarios vigentes (no soft-deleted). El interceptor de axios ya
   * normaliza la respuesta a `{ success, data }`, así que solo la devolvemos.
   */
  async listPaymentComments(orderId: number): Promise<ApiResponse<OrderPaymentComment[]>> {
    const response = await apiClient.get(`/orders/${orderId}/payment-comments`)
    return {
      success: response.data?.success === true,
      data: Array.isArray(response.data?.data) ? response.data.data : []
    }
  },

  /** Quién aprobó, rechazó o devolvió a pendiente el pago, del más viejo al más nuevo. */
  /** Abonos (anticipo y saldo): total, cobrado, saldo y la lista. */
  async getAbonos(orderId: number): Promise<ApiResponse<OrderAbonosSummary>> {
    const response = await apiClient.get(`/orders/${orderId}/abonos`)
    return response.data
  },

  async createAbono(orderId: number, payload: OrderAbonoPayload): Promise<ApiResponse<OrderAbonosSummary>> {
    const response = await apiClient.post(`/orders/${orderId}/abonos`, payload)
    return response.data
  },

  /** Anula un abono registrado por error. */
  async cancelAbono(orderId: number, abonoId: number, note?: string): Promise<ApiResponse<OrderAbonosSummary>> {
    const response = await apiClient.post(`/orders/${orderId}/abonos/${abonoId}/anular`, { note })
    return response.data
  },

  /** Qué pasó con el dinero antes de cancelar un pedido con abonos. */
  async resolveAbonos(orderId: number, payload: OrderAbonoResolution): Promise<ApiResponse<OrderAbonosSummary>> {
    const response = await apiClient.post(`/orders/${orderId}/abonos/resolver`, payload)
    return response.data
  },

  async listPaymentHistory(orderId: number): Promise<ApiResponse<OrderPaymentHistoryEntry[]>> {
    const response = await apiClient.get(`/orders/${orderId}/payment-history`)
    return {
      success: response.data?.success === true,
      data: Array.isArray(response.data?.data) ? response.data.data : []
    }
  },

  async createPaymentComment(orderId: number, text: string): Promise<ApiResponse<OrderPaymentComment>> {
    const response = await apiClient.post(`/orders/${orderId}/payment-comments`, { text })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  async updatePaymentComment(
    orderId: number,
    commentId: number,
    text: string
  ): Promise<ApiResponse<OrderPaymentComment>> {
    const response = await apiClient.put(`/orders/${orderId}/payment-comments/${commentId}`, { text })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  async deletePaymentComment(orderId: number, commentId: number): Promise<ApiResponse<{ id: number }>> {
    const response = await apiClient.delete(`/orders/${orderId}/payment-comments/${commentId}`)
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  /**
   * Estado de las notificaciones de "Confirmación de Venta/Pedido" de la orden:
   * entregas del webhook v2 + estado del email al vendedor.
   */
  async getNotificationsStatus(orderId: number): Promise<ApiResponse<OrderNotificationsStatus>> {
    const response = await apiClient.get(`/orders/${orderId}/notifications`)
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  /**
   * Reenviar manualmente la notificación de la orden (webhook v2 y/o email al
   * vendedor). `channel` por defecto reenvía ambos canales.
   */
  async resendNotifications(
    orderId: number,
    channel: ResendNotificationChannel = 'both'
  ): Promise<ApiResponse<ResendNotificationsResult>> {
    const response = await apiClient.post(`/orders/${orderId}/resend-notifications`, { channel })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  /**
   * Reenviar la orden a su integración ERP/WMS (Contanet, Niux, Mintsoft…).
   *
   * El backend lo **encola** y contesta 202: un envío puede tardar casi un
   * minuto si el proveedor no contesta, así que acá no se espera el resultado.
   * Aparece después en `integration_attempts`, recargando el detalle.
   */
  async retryIntegration(
    orderId: number,
    provider: string,
    options: { force?: boolean; reason?: string } = {}
  ): Promise<ApiResponse<{ order_id: number; provider: string; name: string; forced: boolean }>> {
    const response = await apiClient.post(
      `/orders/${orderId}/integrations/${provider}/retry`,
      options.force ? { force: true, reason: options.reason } : {}
    )
    return {
      success: response.data?.success === true,
      message: response.data?.message,
      data: response.data?.data
    }
  },

  /**
   * Anular una venta pagada: la deja en estado 4 (Anulado), repone el stock y
   * pide la baja del comprobante ante SUNAT si se emitió.
   *
   * No devuelve el dinero en la pasarela ni cancela la orden en el WMS/ERP —
   * eso sigue siendo manual. La contraseña es la del usuario logueado y el
   * backend la exige en cada anulación: es una acción irreversible.
   */
  async voidOrder(
    orderId: number,
    params: { motivo: string; password: string }
  ): Promise<ApiResponse<VoidOrderResult>> {
    const response = await apiClient.post(`/orders/${orderId}/void`, {
      auth_type: 'password',
      auth_value: params.password,
      motivo: params.motivo
    })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  },

  /**
   * Marcar una venta pagada como contracargo.
   *
   * Registra un fraude confirmado: el correo, documento y teléfono del
   * comprador quedan bloqueados en el checkout de TODAS las tiendas. Por eso
   * el backend exige la contraseña del usuario y un motivo, y consulta la
   * pasarela antes de marcar (si la pasarela no lo reporta queda como manual).
   */
  async markChargeback(
    orderId: number,
    params: { motivo: string; password: string }
  ): Promise<ApiResponse<ChargebackResult>> {
    const response = await apiClient.post(`/orders/${orderId}/chargeback`, {
      motivo: params.motivo,
      password: params.password
    })
    return {
      success: response.data?.success === true,
      data: response.data?.data
    }
  }
}

export interface ChargebackResult {
  id: number
  /** true si la pasarela reportó el contracargo; false si quedó como manual. */
  gateway_confirmed: boolean
  gateway_summary: string
}
