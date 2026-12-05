import apiClient from './axios'
import type { ApiResponse } from '@/types/api.types'

/**
 * Pagos y facturas de la tienda con MiTienda (suscripción, comisiones y otros
 * servicios). No confundir con `/billing/*`, que es la facturación de la
 * tienda a sus propios compradores.
 */

export type PlatformInvoiceOrigin = 'suscripcion' | 'comision' | 'otros'

export type PlatformInvoiceStatus =
  | 'pagado'
  | 'pendiente'
  | 'parcial'
  | 'vencido'
  | 'sin_cargo'
  | 'cerrado'
  | 'anulado'
  | 'nota_credito'

export interface PlatformInvoice {
  id: number
  number: string
  document_type: 'factura' | 'boleta' | 'nota_credito'
  ref_number: string | null
  origin: string
  origin_label: string
  concept: string
  issue_date: string
  due_date: string | null
  currency: string
  total: number
  credited: number
  paid: number | null
  balance: number | null
  payment_date: string | null
  status: PlatformInvoiceStatus
  pdf_url: string | null
}

export interface PlatformBillingSummary {
  open: { currency: string; balance: number; count: number; overdue: number }[]
  last_paid: { number: string; origin: string; currency: string; total: number; date: string } | null
}

export interface PlatformInvoicesQuery {
  origin?: PlatformInvoiceOrigin | null
  status?: 'pendiente' | 'pagado' | null
  page?: number
  per_page?: number
}

export interface PlatformInvoicesResponse extends ApiResponse<PlatformInvoice[]> {
  pagination?: { page: number; per_page: number; total: number; pages: number }
  /** Primer día visible (último año); lo anterior solo aparece si tiene saldo. */
  since?: string
}

export const platformBillingApi = {
  async getSummary(): Promise<ApiResponse<PlatformBillingSummary>> {
    const response = await apiClient.get('/platform-billing/summary')
    return response.data
  },

  async getInvoices(query: PlatformInvoicesQuery): Promise<PlatformInvoicesResponse> {
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== null && v !== undefined && v !== ''))
    const response = await apiClient.get('/platform-billing/invoices', { params })
    return response.data
  }
}
