/**
 * Darwin AI: agente de ventas por WhatsApp e Instagram.
 *
 * - `atribuida`: el comprador llegó desde un link que compartió el agente (dw_sid).
 * - `asistida`: sin link, pero su teléfono conversó con Darwin en los 7 días previos al pago.
 */
export type DarwinSaleType = 'atribuida' | 'asistida'

/** pendiente → enviado; error = Darwin la rechazó; sin_fuente = falta configurar la fuente de Marketing. */
export type DarwinSentStatus = 'pendiente' | 'enviado' | 'error' | 'sin_fuente'

/** Bloque `darwin` del detalle de venta (null si la venta no tiene relación con Darwin). */
export interface OrderDarwin {
  type: DarwinSaleType
  session_id: number
  channel: string | null
  pipeline: string | null
  stage: string | null
  conversation_date: string | null
  origin: {
    utm_source: string | null
    utm_medium: string | null
    utm_campaign: string | null
    ad_id: string | null
    ad_title: string | null
  }
  interest: string | null
  suggested_products: string | null
  topic: string | null
  sentiment: string | null
  sent: {
    status: DarwinSentStatus
    error: string | null
    sent_at: string | null
    attributed: boolean | null
  }
}

/** Conversación del historial de la ficha de cliente. */
export interface DarwinConversation {
  session_id: number
  date: string | null
  channel: string | null
  channel_name: string | null
  topic: string | null
  sentiment: string | null
  interest: string | null
  suggested_products: string | null
  stage: string | null
  pipeline: string | null
  campaign: string | null
  orders: { order_id: number; type: DarwinSaleType }[]
}

export interface DarwinTotals {
  orders: number
  amount: number
}

export interface DarwinAttributionReport {
  period: { from: string; to: string }
  currencies: string[]
  totals: { atribuida: DarwinTotals; asistida: DarwinTotals; total: DarwinTotals }
  /** Campañas del periodo, para el filtro. '' = sin campaña (orgánica). */
  campaigns: string[]
  by_campaign: {
    campaign: string
    atribuida: DarwinTotals
    asistida: DarwinTotals
    total_amount: number
  }[]
  orders: {
    order_id: number
    paid_at: string
    type: DarwinSaleType
    amount: number
    currency: string
    campaign: string
    channel: string | null
    interest: string | null
    sent_status: DarwinSentStatus
  }[]
}

/** Darwin devuelve tema y sentimiento en inglés; en el panel van en español. */
export const DARWIN_TOPIC_LABELS: Record<string, string> = {
  Inquiry: 'Consulta',
  Complaint: 'Reclamo',
  Sales: 'Ventas',
  Finance: 'Finanzas',
  Administration: 'Administración',
  Logistics: 'Logística',
}

export const DARWIN_SENTIMENT: Record<string, { label: string; variant: 'success' | 'neutral' | 'danger' }> = {
  Positive: { label: 'Positivo', variant: 'success' },
  Neutral: { label: 'Neutral', variant: 'neutral' },
  Negative: { label: 'Negativo', variant: 'danger' },
}

export const DARWIN_SENT_STATUS: Record<DarwinSentStatus, { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  pendiente: { label: 'Pendiente de envío', variant: 'warning' },
  enviado: { label: 'Reportada a Darwin', variant: 'success' },
  error: { label: 'Error al reportar', variant: 'danger' },
  sin_fuente: { label: 'Sin fuente de Marketing', variant: 'neutral' },
}

export const darwinTopicLabel = (topic: string | null | undefined): string =>
  topic ? (DARWIN_TOPIC_LABELS[topic] ?? topic) : '—'
