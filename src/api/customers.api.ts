import apiClient from './axios'
import type {
  Customer,
  CustomerDetail,
  CustomerStats,
  CustomerFormData,
  CustomerAddress,
  CustomerAddressFormData,
  DocumentLookupResult
} from '@/types/customer.types'
import type { ApiResponse, PaginatedResponse } from '@/types/api.types'
import type {
  CustomersAnalytics,
  CustomerDetailAnalytics
} from '@/types/customer-analytics.types'

export interface CustomersFilters {
  page?: number
  limit?: number
  search?: string
  verified?: boolean
  blocked?: boolean
  date_from?: string
  date_to?: string
  has_orders?: boolean
  sort?: string
  order?: 'asc' | 'desc'
}

/**
 * Transform frontend form data to backend column names
 */
function transformFormToApi(data: CustomerFormData): Record<string, any> {
  const result: Record<string, any> = {}

  if (data.first_name !== undefined) result.tiendacliente_nombres = data.first_name
  if (data.last_name !== undefined) result.tiendacliente_apellidos = data.last_name
  if (data.email !== undefined) result.tiendacliente_correo_electronico = data.email
  if (data.phone !== undefined) result.tiendacliente_telefono = data.phone
  if (data.document_type !== undefined) result.documento_id = data.document_type
  if (data.document_number !== undefined)
    result.tiendacliente_numerodocumento = data.document_number
  if (data.birthdate !== undefined) result.tiendacliente_fechanacimiento = data.birthdate

  return result
}

export const customersApi = {
  /**
   * Obtener lista de clientes con filtros y paginación
   */
  async getCustomers(
    filters: CustomersFilters = {}
  ): Promise<PaginatedResponse<Customer> & { emailFragmentSkipped?: boolean }> {
    const params = new URLSearchParams()

    if (filters.page) params.append('page', filters.page.toString())
    if (filters.limit) params.append('limit', filters.limit.toString())
    if (filters.search) params.append('search', filters.search)
    if (filters.verified !== undefined) params.append('verified', filters.verified ? '1' : '0')
    if (filters.blocked !== undefined) params.append('blocked', filters.blocked ? '1' : '0')
    if (filters.date_from) params.append('date_from', filters.date_from)
    if (filters.date_to) params.append('date_to', filters.date_to)
    if (filters.has_orders !== undefined)
      params.append('has_orders', filters.has_orders ? '1' : '0')
    if (filters.sort) params.append('sort', filters.sort)
    if (filters.order) params.append('order', filters.order)

    const response = await apiClient.get(`/customers?${params.toString()}`)

    // La API devuelve { data: [...], pagination: {...} }
    const rawData = response.data

    if (rawData.data) {
      return {
        success: true,
        data: rawData.data.map((customer: any) => ({
          id: parseInt(customer.id),
          name: customer.name,
          email: customer.email,
          phone: customer.phone || '',
          address: customer.address || '',
          document_type: customer.document_type,
          document_number: customer.document_number,
          birthdate: customer.birthdate,
          created_at: customer.created_at,
          verified: customer.verified || false,
          blocked: customer.blocked || false,
          total_orders: customer.total_orders || 0,
          total_spent: customer.total_spent || 0,
          last_order_date: customer.last_order_date || null
        })),
        meta: {
          page: rawData.pagination?.current_page || filters.page || 1,
          limit: rawData.pagination?.per_page || filters.limit || 20,
          total: rawData.pagination?.total || rawData.data.length,
          totalPages: rawData.pagination?.total_pages || 1,
          hasMore: rawData.pagination?.has_next || false
        },
        // La tienda es demasiado grande para descifrar correos en la petición,
        // así que la búsqueda por fragmento no se ejecutó. Sin esto el panel
        // mostraría "sin resultados" cuando en realidad no llegó a buscar.
        emailFragmentSkipped: rawData.search?.email_fragment_skipped === true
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
   * Descargar la base de clientes (CSV o Excel) con los mismos filtros del
   * listado, más un rango opcional de fecha de registro. El API arma archivos
   * de hasta 10.000 clientes; por encima responde 400 `EXPORT_TOO_LARGE` con la
   * cantidad de partes y cada una se pide con `part`. El timeout va holgado
   * porque descifrar los correos de una parte completa toma decenas de segundos.
   */
  async exportCustomers(
    format: 'csv' | 'xlsx',
    filters: Pick<CustomersFilters, 'search' | 'has_orders' | 'sort' | 'order' | 'date_from' | 'date_to'> & {
      part?: number
    } = {}
  ): Promise<Blob> {
    const params = new URLSearchParams({ format })

    if (filters.search) params.append('search', filters.search)
    if (filters.has_orders !== undefined)
      params.append('has_orders', filters.has_orders ? '1' : '0')
    if (filters.sort) params.append('sort', filters.sort)
    if (filters.order) params.append('order', filters.order)
    if (filters.date_from) params.append('date_from', filters.date_from)
    if (filters.date_to) params.append('date_to', filters.date_to)
    if (filters.part) params.append('part', filters.part.toString())

    const response = await apiClient.get(`/customers/export?${params.toString()}`, {
      responseType: 'blob',
      timeout: 120000
    })

    return response.data
  },

  /**
   * Obtener detalle de un cliente
   */
  async getCustomer(id: number): Promise<ApiResponse<CustomerDetail>> {
    const response = await apiClient.get(`/customers/${id}`)

    // Después del interceptor: response.data = { success, data: customerObj }
    const normalized = response.data
    if (!normalized?.success || !normalized?.data) {
      console.error('getCustomer: respuesta inesperada', response.data)
      return { success: false, data: undefined }
    }

    const rawData = normalized.data
    const recentOrders = rawData.recent_orders || rawData.orders || []

    const customer: CustomerDetail = {
      id: parseInt(rawData.id),
      name: rawData.name,
      first_name: rawData.first_name || '',
      last_name: rawData.last_name || '',
      email: rawData.email,
      phone: rawData.phone || '',
      address: rawData.address || '',
      document_type: rawData.document_type,
      document_number: rawData.document_number,
      birthdate: rawData.birthdate,
      created_at: rawData.created_at,
      verified: rawData.verified || false,
      blocked: rawData.blocked || false,
      total_orders: rawData.total_orders || 0,
      total_spent: parseFloat(rawData.total_spent || '0'),
      recent_orders: recentOrders,
      orders: recentOrders,
      addresses: rawData.addresses || [],
      wishlist: (rawData.wishlist || []).map((item: any) => ({
        id: item.id || item.tiendaclientedeseo_id || 0,
        product_id: item.product_id || item.producto_id || 0,
        product_name: item.product_name || item.tiendaproducto_titulo || '',
        product_price: parseFloat(item.product_price || item.producto_precio || '0'),
        product_slug: item.product_slug || item.producto_slug || '',
        product_image: item.product_image || item.imagen || undefined,
        added_at: item.added_at || item.created_at || ''
      })),
      stats: rawData.stats || {
        total_orders: rawData.total_orders || 0,
        total_spent: parseFloat(rawData.total_spent || '0'),
        average_order_value: 0,
        last_order_date: rawData.last_order_date || null
      }
    }

    return {
      success: true,
      data: customer
    }
  },

  /**
   * Crear un nuevo cliente
   */
  async createCustomer(formData: CustomerFormData): Promise<ApiResponse<Customer>> {
    const apiData = transformFormToApi(formData)
    const response = await apiClient.post('/customers', apiData)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al crear cliente' }
  },

  /**
   * Actualizar un cliente
   */
  async updateCustomer(
    id: number,
    formData: Partial<CustomerFormData>
  ): Promise<ApiResponse<Customer>> {
    const apiData = transformFormToApi(formData as CustomerFormData)
    const response = await apiClient.put(`/customers/${id}`, apiData)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al actualizar cliente' }
  },

  /**
   * Bloquear/Desbloquear cliente
   */
  async toggleBlockCustomer(id: number, blocked: boolean): Promise<ApiResponse<Customer>> {
    const response = await apiClient.put(`/customers/${id}`, {
      tiendacliente_bloqueado: blocked ? '1' : '0'
    })
    return response.data
  },

  /**
   * Obtener estadísticas de clientes
   */
  async getStats(): Promise<ApiResponse<CustomerStats>> {
    const response = await apiClient.get('/customers/stats')
    return response.data
  },

  // ==========================================
  // Analytics (dashboards de clientes)
  // ==========================================

  /**
   * Dashboard de la cartera de clientes (vista de listado).
   * Importes en neto (sin IGV).
   */
  async getCustomersAnalytics(
    filters: { date_from?: string; date_to?: string; dormant_days?: number } = {}
  ): Promise<ApiResponse<CustomersAnalytics>> {
    const params = new URLSearchParams()
    if (filters.date_from) params.append('date_from', filters.date_from)
    if (filters.date_to) params.append('date_to', filters.date_to)
    if (filters.dormant_days) params.append('dormant_days', filters.dormant_days.toString())

    const qs = params.toString()
    const response = await apiClient.get(`/customers/analytics${qs ? `?${qs}` : ''}`)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al obtener analíticas de clientes' }
  },

  /**
   * Dashboard de un cliente (ficha de detalle).
   * Importes en neto (sin IGV).
   */
  async getCustomerAnalytics(id: number): Promise<ApiResponse<CustomerDetailAnalytics>> {
    const response = await apiClient.get(`/customers/${id}/analytics`)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al obtener analíticas del cliente' }
  },

  // ==========================================
  // Document Lookup
  // ==========================================

  /**
   * Buscar datos por DNI o RUC
   */
  async lookupDocument(
    documentNumber: string,
    type: 'dni' | 'ruc'
  ): Promise<ApiResponse<DocumentLookupResult>> {
    const response = await apiClient.get(`/customers/lookup/${documentNumber}?type=${type}`)
    const rawData = response.data

    if (rawData?.success && rawData?.data) {
      const data = rawData.data
      if (type === 'dni') {
        return {
          success: true,
          data: {
            first_name: data.nombres || '',
            last_name:
              [data.apellidoPaterno, data.apellidoMaterno].filter(Boolean).join(' ') || '',
            full_name: data.fullName || '',
            document_number: rawData.document_number,
            document_type: '1'
          }
        }
      } else {
        return {
          success: true,
          data: {
            first_name: data.razonSocial || '',
            last_name: '',
            full_name: data.razonSocial || '',
            document_number: rawData.document_number,
            document_type: '2'
          }
        }
      }
    }

    return { success: false, message: rawData?.message || 'Documento no encontrado' }
  },

  // ==========================================
  // Customer Addresses
  // ==========================================

  /**
   * Obtener direcciones de un cliente
   */
  async getCustomerAddresses(customerId: number): Promise<ApiResponse<CustomerAddress[]>> {
    const response = await apiClient.get(`/customers/${customerId}/addresses`)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, data: [] }
  },

  /**
   * Crear dirección para un cliente
   */
  async createCustomerAddress(
    customerId: number,
    data: CustomerAddressFormData
  ): Promise<ApiResponse<CustomerAddress>> {
    const response = await apiClient.post(`/customers/${customerId}/addresses`, data)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al crear dirección' }
  },

  /**
   * Actualizar dirección de un cliente
   */
  async updateCustomerAddress(
    customerId: number,
    addressId: number,
    data: Partial<CustomerAddressFormData>
  ): Promise<ApiResponse<CustomerAddress>> {
    const response = await apiClient.put(`/customers/${customerId}/addresses/${addressId}`, data)
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return { success: false, message: normalized?.message || 'Error al actualizar dirección' }
  },

  /**
   * Eliminar dirección de un cliente
   */
  async deleteCustomerAddress(
    customerId: number,
    addressId: number
  ): Promise<ApiResponse<void>> {
    const response = await apiClient.delete(`/customers/${customerId}/addresses/${addressId}`)
    const normalized = response.data
    if (normalized?.success) {
      return { success: true }
    }
    return { success: false, message: normalized?.message || 'Error al eliminar dirección' }
  },

  /**
   * Establecer dirección como predeterminada
   */
  async setDefaultAddress(
    customerId: number,
    addressId: number
  ): Promise<ApiResponse<CustomerAddress>> {
    const response = await apiClient.patch(
      `/customers/${customerId}/addresses/${addressId}/set-default`
    )
    const normalized = response.data
    if (normalized?.success && normalized?.data) {
      return { success: true, data: normalized.data }
    }
    return {
      success: false,
      message: normalized?.message || 'Error al establecer dirección predeterminada'
    }
  }
}
