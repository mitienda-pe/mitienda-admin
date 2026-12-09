export interface IntegrationProviderField {
  key: string
  label: string
  type: 'text' | 'password' | 'select'
  required: boolean
  /** Required to configure the provider, but not to edit it afterwards (e.g. one-time OAuth grant tokens) */
  required_on_create_only?: boolean
  placeholder?: string
  help?: string
  default?: string
  options?: { label: string; value: string }[]
}

/**
 * Estado del índice del Asistente IA (`shopping_chat`), el único proveedor que lo
 * tiene. Su catálogo se indexa en el backend RAG, y hasta que eso termina la API
 * no publica el widget en la tienda: `enabled` sin `indexed` es el estado
 * intermedio que hay que explicarle al comerciante.
 */
export interface IntegrationIndexingStatus {
  indexed?: boolean
  indexed_at?: string | null
  indexed_products?: number | null
  /** El sync corrió y la tienda no tiene productos publicados que indexar */
  index_empty?: boolean
  /** El plan de la tienda habilita el indexado; si es false no va a indexarse nunca */
  index_eligible?: boolean
}

export interface IntegrationProvider extends IntegrationIndexingStatus {
  code: string
  name: string
  description: string
  supported_events: string[]
  config_fields: IntegrationProviderField[]
  configured: boolean
  enabled: boolean
  category?: string
  frontend_only?: boolean
  consent_category?: string
  config_url?: string
  /**
   * En beta abierta: el proveedor se salta el mínimo de plan de su categoría.
   * Lo marca el backend (`FrontendIntegrationRegistry`), no el panel, para que
   * abrir o cerrar la beta sea un solo cambio y no dos que se desincronizan.
   */
  beta?: boolean
  /** Qué decirle al comerciante sobre esa excepción, si la hay. */
  plan_note?: string
  /**
   * Plan mínimo para activarla ('Micro' | 'Small' | 'Medium' | 'Large'), o null
   * si no tiene piso. Lo calcula `IntegrationPlanGate` en el backend, que es
   * también quien lo hace cumplir: esta vista pinta el candado, no lo decide.
   */
  min_plan?: string | null
  /**
   * Si ESTA tienda puede activarla, ya resuelto por `IntegrationPlanGate`. Es lo
   * que cubre la prueba gratis, que no está en la escala Micro→Large: ve todo y
   * solo activa lo que no tiene piso. Ausente en tarjetas que arma el panel
   * (pasarelas, couriers), que tienen su propio gate.
   */
  can_activate?: boolean
  last_success_at?: string | null
  last_failure_at?: string | null
  last_error?: string | null
}

export interface IntegrationProviderConfig extends IntegrationIndexingStatus {
  provider: IntegrationProvider
  credentials: Record<string, string | null> | null
  config: IntegrationProviderEventConfig | null
  enabled: boolean
  configured: boolean
  last_success_at?: string | null
  last_failure_at?: string | null
  last_error?: string | null
}

export interface IntegrationProviderEventConfig {
  events: string[]
  [key: string]: unknown
}

export interface SaveIntegrationProviderRequest {
  credentials: Record<string, string>
  config?: IntegrationProviderEventConfig
}

export interface TestConnectionResult {
  success: boolean
  message: string
}
