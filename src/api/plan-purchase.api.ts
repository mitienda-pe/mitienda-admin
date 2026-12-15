import apiClient from './axios'
import type { ApiResponse } from '@/types/api.types'

/** "Elige tu plan": la tienda paga su plan con tarjeta (Culqi de la plataforma). */

export interface PlanPriceOption {
  plandetalle_id: number
  price: number
  /** Precio de lista; difiere de `price` si hay descuento de programa (solo anual). */
  list_price: number
}

export interface PurchasablePlan {
  plan_id: number
  name: string
  /** 0 o ≥ 99999 = ilimitados */
  items: number
  pages: number
  /** 0 = el del plan / sin tope */
  users: number
  monthly: PlanPriceOption | null
  annual: PlanPriceOption | null
  /** Módulos que incluye el plan */
  modules: { code: string; name: string }[]
}

/** Subir de plan ya, sin mover el vencimiento: se paga la diferencia por los días que quedan. */
export interface PlanUpgradeOption {
  plan_id: number
  price: number
  interval: 'monthly' | 'annual'
  remaining_days: number
  expires_at: string
}

export interface PlanBillingData {
  document_number: string
  business_name: string
  first_name: string
  last_name: string
  email: string
  phone?: string
}

export type PlanPurchaseBlockReason = 'no_plan' | 'not_peru' | 'auto_renew' | 'already_paid_ahead'

export interface PlanPurchaseCatalog {
  available: boolean
  blocked_reason: PlanPurchaseBlockReason | null
  blocked_message: string | null
  currency: string
  current: {
    plan_id: number
    plan_name: string
    is_trial: boolean
    expires_at: string
    auto_renew: boolean
    /** false con un plan pagado vigente: el cambio inmediato lo hace Ventas */
    can_change_plan: boolean
  } | null
  program_discount: { program: string; percent: number } | null
  upgrade: {
    available: boolean
    blocked_reason: string | null
    /** Solo cuando conviene decírselo (auto-renovación, fuera de Perú, período adelantado) */
    blocked_message: string | null
    options: PlanUpgradeOption[]
  }
  plans: PurchasablePlan[]
  billing_defaults: PlanBillingData | null
  culqi_public_key: string
}

export type PlanPurchaseStatus =
  | 'paid'
  | 'paid_not_activated'
  | 'needs_3ds'
  | 'declined'
  | 'busy'
  | 'blocked'
  | 'invalid'
  | 'error'

export interface PlanPurchaseResult {
  success: boolean
  status: PlanPurchaseStatus
  message: string
  charge_id?: string
  plan?: {
    tiendaplan_id: number
    plan_name: string
    interval: 'monthly' | 'annual'
    price: number
    starts_at: string
    expires_at: string
    upgrade?: boolean
  }
}

export interface PlanPurchasePayload {
  /** Compra o renovación; en una subida de plan va `upgrade` + `plan_id` */
  plandetalle_id?: number
  upgrade?: boolean
  plan_id?: number
  token: string
  device_finger_print_id?: string | null
  authentication_3DS?: Record<string, unknown> | null
  billing: PlanBillingData
}

export const planPurchaseApi = {
  async getCatalog(): Promise<ApiResponse<PlanPurchaseCatalog>> {
    const response = await apiClient.get('/planes/contratacion')
    return response.data
  },

  /**
   * Devuelve el resultado también cuando el cobro no pasa (rechazo, 3DS): el
   * API responde 200 con `status` y la vista decide qué mostrar.
   */
  async pay(payload: PlanPurchasePayload): Promise<PlanPurchaseResult> {
    try {
      const response = await apiClient.post('/planes/contratacion/pagar', payload)
      return response.data as PlanPurchaseResult
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { message?: string; status?: PlanPurchaseStatus } } })?.response?.data
      return {
        success: false,
        status: data?.status ?? 'error',
        message: data?.message || 'No pudimos procesar el pago. Intenta nuevamente.'
      }
    }
  }
}
