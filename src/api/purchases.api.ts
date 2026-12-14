import apiClient from './axios'
import type { ApiResponse } from '@/types/api.types'
import type { InventoryPagination, Warehouse, WarehouseProductStock } from './inventory.api'

/**
 * Compras de mercadería con costo, y proveedores.
 *
 * Los montos vienen SIN IGV; `igv` y `total` aparte. Al recibir una compra el
 * API recalcula el costo promedio ponderado de cada producto.
 */

export type PurchaseStatus = 'borrador' | 'recibida' | 'anulada'

export type PurchaseDocumentType = 'factura' | 'boleta' | 'guia' | 'nota_venta' | 'ticket' | 'otro'

export const PURCHASE_DOCUMENT_LABELS: Record<PurchaseDocumentType, string> = {
  factura: 'Factura',
  boleta: 'Boleta',
  guia: 'Guía de remisión',
  nota_venta: 'Nota de venta',
  ticket: 'Ticket',
  otro: 'Otro'
}

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  borrador: 'Borrador',
  recibida: 'Recibida',
  anulada: 'Anulada'
}

export interface Purchase {
  id: number
  estado: PurchaseStatus
  proveedor_id: number | null
  proveedor: string | null
  proveedor_documento: string | null
  almacen_id: number
  almacen: string | null
  comprobante_tipo: PurchaseDocumentType | null
  comprobante_serie: string | null
  comprobante_numero: string | null
  fecha_emision: string
  igv_tasa: number
  precios_incluyen_igv: boolean
  subtotal: number
  igv: number
  total: number
  items_count: number
  unidades_total: number
  recibida_at: string | null
  anulada_at: string | null
  usuario_id: number | null
  created_at: string | null
}

export interface PurchaseLine {
  id: number
  producto_id: number
  producto: string | null
  sku: string | null
  productoatributo_id: number
  cantidad: number
  /** Sin IGV. */
  costo_unitario: number
  afecto_igv: boolean
  subtotal: number
  igv: number
  costo_anterior: number | null
  costo_resultante: number | null
}

export interface PurchaseDetail extends Purchase {
  nota: string | null
  anulada_motivo: string | null
  lineas: PurchaseLine[]
}

export interface PurchaseFilters {
  estado?: PurchaseStatus | null
  proveedor_id?: number | null
  desde?: string | null
  hasta?: string | null
  q?: string | null
  page?: number
  per_page?: number
}

export interface PurchasePayload {
  proveedor_id?: number | null
  almacen_id?: number | null
  comprobante_tipo?: PurchaseDocumentType | null
  comprobante_serie?: string | null
  comprobante_numero?: string | null
  fecha_emision?: string | null
  precios_incluyen_igv: boolean
  nota?: string | null
  /** true = crear y recibir en un paso (la mercadería ya llegó). */
  recibir?: boolean
  items: Array<{
    producto_id: number
    productoatributo_id?: number
    cantidad: number
    costo_unitario: number
    afecto_igv?: boolean
  }>
}

export interface PurchaseShortage {
  producto_id: number
  productoatributo_id: number
  requerido: number
  disponible: number
}

export interface Supplier {
  id: number
  nombre: string
  tipo_documento: 'RUC' | 'DNI' | 'CE' | 'OTRO' | null
  numero_documento: string | null
  contacto: string | null
  telefono: string | null
  email: string | null
  nota: string | null
  activo: boolean
}

export type SupplierPayload = Omit<Supplier, 'id' | 'activo'> & { activo?: boolean }

function unwrap<T>(response: { data?: { data?: T } & T }): T {
  return (response.data?.data ?? response.data) as T
}

export const purchasesApi = {
  async list(filters: PurchaseFilters = {}): Promise<ApiResponse<{ items: Purchase[]; pagination: InventoryPagination }>> {
    const qs = new URLSearchParams()
    if (filters.estado) qs.append('estado', filters.estado)
    if (filters.proveedor_id) qs.append('proveedor_id', String(filters.proveedor_id))
    if (filters.desde) qs.append('desde', filters.desde)
    if (filters.hasta) qs.append('hasta', filters.hasta)
    if (filters.q) qs.append('q', filters.q)
    if (filters.page) qs.append('page', String(filters.page))
    if (filters.per_page) qs.append('per_page', String(filters.per_page))

    const response = await apiClient.get(`/purchases?${qs.toString()}`)
    return { success: true, data: unwrap(response) }
  },

  async get(id: number): Promise<ApiResponse<PurchaseDetail>> {
    const response = await apiClient.get(`/purchases/${id}`)
    return { success: true, data: unwrap(response) }
  },

  async create(payload: PurchasePayload): Promise<ApiResponse<PurchaseDetail>> {
    const response = await apiClient.post('/purchases', payload)
    return { success: true, data: unwrap(response) }
  },

  async update(id: number, payload: PurchasePayload): Promise<ApiResponse<PurchaseDetail>> {
    const response = await apiClient.put(`/purchases/${id}`, payload)
    return { success: true, data: unwrap(response) }
  },

  async receive(id: number): Promise<ApiResponse<PurchaseDetail>> {
    const response = await apiClient.post(`/purchases/${id}/receive`)
    return { success: true, data: unwrap(response) }
  },

  async void(id: number, motivo?: string): Promise<ApiResponse<PurchaseDetail>> {
    const response = await apiClient.post(`/purchases/${id}/void`, { motivo })
    return { success: true, data: unwrap(response) }
  },

  /** Almacenes donde el usuario puede recibir compras. */
  async warehouses(): Promise<ApiResponse<{ items: Warehouse[]; default_id: number }>> {
    const response = await apiClient.get('/purchases/warehouses')
    return { success: true, data: unwrap(response) }
  },

  /** Producto + variantes con saldo y costo actual (no requiere el módulo de inventario). */
  async units(productoId: number, almacenId?: number | null): Promise<ApiResponse<WarehouseProductStock>> {
    const qs = new URLSearchParams({ producto_id: String(productoId) })
    if (almacenId) qs.append('almacen_id', String(almacenId))
    const response = await apiClient.get(`/purchases/units?${qs.toString()}`)
    return { success: true, data: unwrap(response) }
  }
}

export const suppliersApi = {
  async list(params: { q?: string; incluir_inactivos?: boolean } = {}): Promise<ApiResponse<Supplier[]>> {
    const qs = new URLSearchParams()
    if (params.q) qs.append('q', params.q)
    if (params.incluir_inactivos) qs.append('incluir_inactivos', '1')
    const response = await apiClient.get(`/suppliers?${qs.toString()}`)
    return { success: true, data: unwrap(response) }
  },

  async create(payload: SupplierPayload): Promise<ApiResponse<Supplier>> {
    const response = await apiClient.post('/suppliers', payload)
    return { success: true, data: unwrap(response) }
  },

  async update(id: number, payload: Partial<SupplierPayload>): Promise<ApiResponse<Supplier>> {
    const response = await apiClient.put(`/suppliers/${id}`, payload)
    return { success: true, data: unwrap(response) }
  },

  async deactivate(id: number): Promise<ApiResponse<{ id: number; activo: boolean }>> {
    const response = await apiClient.delete(`/suppliers/${id}`)
    return { success: true, data: unwrap(response) }
  }
}
