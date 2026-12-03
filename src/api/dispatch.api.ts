import apiClient from './axios'
import type {
  DispatchOrder,
  DispatchOrderDetail,
  DispatchState,
  DispatchStats,
  DispatchStatusChange,
  DispatchBatchStatusChange,
  DispatchBatchResult,
  DispatchTimelineEntry,
  DispatchOrdersFilters
} from '@/types/dispatch.types'

// Response type after Axios interceptor normalization (error → success)
interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  data: T
  [key: string]: unknown // pagination, etc.
}

export const dispatchApi = {
  /** List orders with dispatch status (paginated, filtered) */
  async getOrders(filters: DispatchOrdersFilters = {}): Promise<ApiResponse<DispatchOrder[]> & {
    pagination: { page: number; per_page: number; total: number; pages: number }
  }> {
    const response = await apiClient.get('/dispatch/orders', { params: filters })
    return response.data
  },

  /** Get single order detail for dispatch */
  async getOrder(orderId: number, mode?: 'picking'): Promise<ApiResponse<DispatchOrderDetail>> {
    const params = mode ? { mode } : {}
    const response = await apiClient.get(`/dispatch/orders/${orderId}`, { params })
    return response.data
  },

  /** Change dispatch status for a single order */
  async updateStatus(orderId: number, payload: DispatchStatusChange): Promise<ApiResponse<null>> {
    const response = await apiClient.put(`/dispatch/orders/${orderId}/status`, payload)
    return response.data
  },

  /** Batch change dispatch status for multiple orders */
  async batchUpdateStatus(payload: DispatchBatchStatusChange): Promise<ApiResponse<DispatchBatchResult>> {
    const response = await apiClient.post('/dispatch/orders/batch-status', payload)
    return response.data
  },

  /** Get dispatch state timeline for an order */
  async getTimeline(orderId: number): Promise<ApiResponse<DispatchTimelineEntry[]>> {
    const response = await apiClient.get(`/dispatch/orders/${orderId}/timeline`)
    return response.data
  },

  /** Get dispatch state catalog (30-39) */
  async getStates(): Promise<ApiResponse<DispatchState[]>> {
    const response = await apiClient.get('/dispatch/states')
    return response.data
  },

  /** Get count of orders per dispatch state */
  async getStats(): Promise<ApiResponse<DispatchStats>> {
    const response = await apiClient.get('/dispatch/stats')
    return response.data
  },

  /**
   * Crear o reintentar el envío en Olva para una orden con courier_id=9.
   * Persiste tracking + agrega evento al timeline. Idempotente desde el lado
   * del backoffice — si ya hay tracking, igual reintenta y Olva responde lo
   * que sea pertinente.
   */
  async redispatchOlva(orderId: number): Promise<ApiResponse<{
    success: boolean
    emision: string | null
    remito: string | null
    tracking_code: string | null
  }>> {
    const response = await apiClient.post(`/orders/${orderId}/olva-redispatch`)
    return response.data
  },

  /** URL al HTML imprimible (A6) con barcode para pegar al paquete */
  olvaLabelUrl(orderId: number): string {
    return `${apiClient.defaults.baseURL}/orders/${orderId}/olva-label`
  },

  /**
   * Crea/reintenta el envío en Cabify (createParcels + shipParcels).
   * Devuelve el tracking_code (parcel id) y la tracking_url de Cabify.
   *
   * `shippingTypeId` fuerza un tipo de envío puntual: sirve cuando el que
   * resuelve la configuración no tiene cobertura para el destino. Sin él, el
   * backend usa el mapa por tipo de servicio y, si no hay, el tipo por defecto.
   */
  async redispatchCabify(orderId: number, shippingTypeId?: string): Promise<ApiResponse<{
    success: boolean
    parcel_id: string | null
    tracking_url: string | null
    tracking_code: string | null
  }>> {
    const payload = shippingTypeId ? { shipping_type_id: shippingTypeId } : {}
    const response = await apiClient.post(`/orders/${orderId}/cabify-redispatch`, payload)
    return response.data
  },

  /**
   * Crea el envío en Chazki (POST /shipments). Si ya existe con el mismo
   * tracking, el backend lo recupera en vez de duplicarlo.
   */
  async redispatchChazki(orderId: number): Promise<ApiResponse<{
    success: boolean
    tracking_code: string | null
    tracking_url: string | null
    status: string | null
  }>> {
    const response = await apiClient.post(`/orders/${orderId}/chazki-redispatch`)
    return response.data
  },

  /**
   * Cancela en Chazki el envío de la orden. 409 si su estado ya no lo permite.
   */
  async cancelChazki(orderId: number, reason?: string): Promise<ApiResponse<{
    success: boolean
    previous_status: string | null
  }>> {
    const response = await apiClient.post(`/orders/${orderId}/chazki-cancel`, reason ? { reason } : {})
    return response.data
  },

  /**
   * Crea/reintenta el pedido en Home Delivery (nuevo-pedido).
   * Devuelve el lpn / tracking_code.
   */
  async redispatchHomeDelivery(orderId: number): Promise<ApiResponse<{
    success: boolean
    lpn: string | null
    tracking_code: string | null
  }>> {
    const response = await apiClient.post(`/orders/${orderId}/home-delivery-redispatch`)
    return response.data
  }
}
