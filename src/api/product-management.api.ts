import apiClient from './axios'
import type { ApiResponse, PaginatedResponse } from '@/types/api.types'
import type {
  ProductPriceItem,
  ProductStockItem,
  ProductOrderItem,
  OrderNumberingMode,
  BatchPriceUpdate,
  BatchStockUpdate,
  BatchOrderUpdate,
  CsvImportPreview,
  ProductCreatePayload,
  ProductManagementFilters,
  PublishedFilter,
} from '@/types/product.types'

function buildParams(filters: ProductManagementFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.page) params.append('page', filters.page.toString())
  if (filters.limit) params.append('limit', filters.limit.toString())
  if (filters.search) params.append('search', filters.search)
  if (filters.published) params.append('published', filters.published)
  if (filters.sort_field) params.append('sort_field', filters.sort_field)
  if (filters.sort_order) params.append('sort_order', filters.sort_order)
  return params
}

export const productManagementApi = {
  // ── Lightweight listings ──

  async listPrices(
    filters: ProductManagementFilters = {}
  ): Promise<PaginatedResponse<ProductPriceItem>> {
    const params = buildParams(filters)
    const response = await apiClient.get(`/products/list-prices?${params.toString()}`)
    const apiResponse = response.data
    return {
      success: true,
      data: apiResponse.data || [],
      meta: apiResponse.pagination || {
        page: 1,
        total: 0,
        totalPages: 0,
        hasMore: false,
      },
    }
  },

  async listStock(
    filters: ProductManagementFilters = {}
  ): Promise<PaginatedResponse<ProductStockItem>> {
    const params = buildParams(filters)
    const response = await apiClient.get(`/products/list-stock?${params.toString()}`)
    const apiResponse = response.data
    return {
      success: true,
      data: apiResponse.data || [],
      meta: apiResponse.pagination || {
        page: 1,
        total: 0,
        totalPages: 0,
        hasMore: false,
      },
    }
  },

  async listOrder(
    filters: ProductManagementFilters = {}
  ): Promise<PaginatedResponse<ProductOrderItem> & { numberingMode: OrderNumberingMode }> {
    const params = buildParams(filters)
    const response = await apiClient.get(`/products/list-order?${params.toString()}`)
    const apiResponse = response.data
    return {
      success: true,
      data: apiResponse.data || [],
      numberingMode: apiResponse.settings?.numbering_mode === 1 ? 1 : 0,
      meta: apiResponse.pagination || {
        page: 1,
        total: 0,
        totalPages: 0,
        hasMore: false,
      },
    }
  },

  // ── Batch updates ──

  async batchUpdatePrices(
    items: BatchPriceUpdate[]
  ): Promise<ApiResponse<{ updated_products: number; updated_variants: number }>> {
    const response = await apiClient.put('/products/batch-prices', { items })
    return response.data
  },

  async batchUpdateStock(
    items: BatchStockUpdate[],
    /** Por qué cambia el stock; obligatorio con el inventario (kardex) encendido. */
    motivo?: string
  ): Promise<ApiResponse<{ updated_products: number; updated_variants: number }>> {
    const response = await apiClient.put('/products/batch-stock', { items, motivo })
    return response.data
  },

  // Se guarda en las preferencias del catálogo; PUT parcial, solo este campo.
  async updateOrderNumbering(mode: OrderNumberingMode): Promise<ApiResponse<unknown>> {
    const response = await apiClient.put('/appearance/catalog', { order_numbering: mode })
    return response.data
  },

  async batchUpdateOrder(
    items: BatchOrderUpdate[]
  ): Promise<ApiResponse<{ updated_products: number }>> {
    const response = await apiClient.put('/products/batch-order', { items })
    return response.data
  },

  // ── CSV Export ──

  async exportPrices(published?: PublishedFilter): Promise<Blob> {
    const response = await apiClient.get('/products/export-prices', {
      params: published ? { published } : undefined,
      responseType: 'blob',
    })
    return response.data
  },

  async exportStock(published?: PublishedFilter): Promise<Blob> {
    const response = await apiClient.get('/products/export-stock', {
      params: published ? { published } : undefined,
      responseType: 'blob',
    })
    return response.data
  },

  async exportOrder(published?: PublishedFilter): Promise<Blob> {
    const response = await apiClient.get('/products/export-order', {
      params: published ? { published } : undefined,
      responseType: 'blob',
    })
    return response.data
  },

  // ── CSV Import ──

  async importPricesPreview(file: File): Promise<ApiResponse<CsvImportPreview>> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/products/import-prices', formData)
    return response.data
  },

  async importPricesConfirm(
    file: File
  ): Promise<ApiResponse<{ processed: number; updated: number }>> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('confirm', '1')
    const response = await apiClient.post('/products/import-prices', formData)
    return response.data
  },

  async importStockPreview(file: File): Promise<ApiResponse<CsvImportPreview>> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/products/import-stock', formData)
    return response.data
  },

  async importStockConfirm(
    file: File
  ): Promise<ApiResponse<{ processed: number; updated: number }>> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('confirm', '1')
    const response = await apiClient.post('/products/import-stock', formData)
    return response.data
  },

  async importOrderPreview(file: File): Promise<ApiResponse<CsvImportPreview>> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/products/import-order', formData)
    return response.data
  },

  async importOrderConfirm(
    file: File
  ): Promise<ApiResponse<{ processed: number; updated: number }>> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('confirm', '1')
    const response = await apiClient.post('/products/import-order', formData)
    return response.data
  },

  // Precios por mayor: el export sirve de plantilla del import.
  async exportWholesalePrices(published?: PublishedFilter): Promise<Blob> {
    const response = await apiClient.get('/products/export-wholesale-prices', {
      params: published ? { published } : undefined,
      responseType: 'blob',
    })
    return response.data
  },

  async importWholesalePricesPreview(file: File): Promise<ApiResponse<CsvImportPreview>> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/products/import-wholesale-prices', formData)
    return response.data
  },

  async importWholesalePricesConfirm(
    file: File
  ): Promise<ApiResponse<{ processed: number; updated: number }>> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('confirm', '1')
    const response = await apiClient.post('/products/import-wholesale-prices', formData)
    return response.data
  },

  // ── Calculate missing prices ──

  async calculateMissingPrices(): Promise<
    ApiResponse<{ updated: number; without_tax_calculated: number; with_tax_calculated: number }>
  > {
    const response = await apiClient.post('/products/calculate-missing-prices')
    return response.data
  },

  // ── Bulk export ──

  async exportBulk(columns: string[]): Promise<Blob> {
    const response = await apiClient.get('/products/export-bulk', {
      params: { columns: columns.join(',') },
      responseType: 'blob',
    })
    return response.data
  },

  // ── Product creation ──

  async createProduct(data: ProductCreatePayload): Promise<ApiResponse<any>> {
    const response = await apiClient.post('/products', data)
    return response.data
  },

  async checkSkuAvailability(
    sku: string,
    excludeId?: number
  ): Promise<ApiResponse<{ available: boolean; sku: string }>> {
    const params: Record<string, string | number> = { sku }
    if (excludeId) params.exclude_id = excludeId
    const response = await apiClient.get('/products/check-sku', { params })
    return response.data
  },
}
