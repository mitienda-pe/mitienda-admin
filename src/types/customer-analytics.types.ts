// Tipos de las analíticas de clientes (endpoints /customers/analytics y
// /customers/:id/analytics). Todos los importes van en NETO (sin IGV), igual
// que el dashboard de ventas.

export interface CustomerSegment {
  key: string
  label: string
  count: number
}

export interface NewVsReturningMonth {
  month: string // 'YYYY-MM'
  new: number
  returning: number
}

export interface CustomersAnalytics {
  period: { from: string; to: string }
  dormant_days: number
  scorecards: {
    total_customers: number
    buyers: number
    customers_without_orders: number
    new_customers: number
    returning_customers: number
    dormant_customers: number
    repeat_rate_pct: number
    avg_ltv_net: number
    avg_ticket_net: number
  }
  segments: CustomerSegment[]
  new_vs_returning_monthly: NewVsReturningMonth[]
}

export interface CustomerStatus {
  key: 'sin_compras' | 'activo' | 'en_riesgo' | 'dormido'
  label: string
}

export interface CustomerMonthlyOrder {
  month: string // 'YYYY-MM'
  orders: number
  net: number
}

export interface CustomerTopProduct {
  id: number
  name: string
  units: number
  net: number
}

export interface CustomerDetailAnalytics {
  customer_id: number
  first_contact: string | null
  first_order_date: string | null
  last_order_date: string | null
  tenure_days: number | null
  recency_days: number | null
  orders_count: number
  avg_days_between_orders: number | null
  total_spent_net: number
  avg_ticket_net: number
  max_ticket_net: number
  status: CustomerStatus
  monthly_orders: CustomerMonthlyOrder[]
  top_products: CustomerTopProduct[]
}
