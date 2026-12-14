export type CourierEnvironment = 'produccion' | 'prueba'

export type CourierDispatchMode = 'manual' | 'auto'

export interface CourierProvider {
  id: number
  code: string
  name: string
  logo: string
  description: string
  configured: boolean
  enabled: boolean
  environment?: CourierEnvironment | null
  dispatch_mode?: CourierDispatchMode
}

export interface CourierProviderConfig {
  courier: CourierProvider
  credentials: Record<string, string | boolean | number | null> | null
  /**
   * Mapa service_type_id (plataforma) -> identificador del servicio en el
   * courier. Vacío para los couriers que no lo soportan.
   */
  service_type_map?: Record<string, string>
}

export interface SaveCourierConfigRequest {
  credentials: Record<string, unknown>
  dispatch_mode?: CourierDispatchMode
  service_type_map?: Record<string, string>
}

export interface CalculatePriceRequest {
  origin: {
    lat?: number
    lng?: number
    address?: string
    zipcode?: string
    ubigeo?: string
    [key: string]: unknown
  }
  destination: {
    lat?: number
    lng?: number
    address?: string
    zipcode?: string
    ubigeo?: string
    [key: string]: unknown
  }
  vehicle_type?: number
  service_type?: number
  weight?: number
  country?: string
  package_size?: 'small' | 'medium' | 'large'
  taxi_class?: string
  package_value?: number
  height?: number
  length?: number
  width?: number
  [key: string]: unknown
}

export interface CreateOrderRequest {
  order_data: Record<string, unknown>
}

// Urbaner-specific types
export interface UrbanerCredentials {
  api_key: string
  latitude: string
  longitude: string
  services: string // JSON
  vehicle_type: string
  sender_name: string
  sender_email: string
  sender_phone: string
  origin_address: string
  origin_interior: string
  origin_reference: string
  environment: CourierEnvironment
}

export interface UrbanerService {
  id: number
  name?: string
  tipo?: string
}

export type Minutos99ApiVersion = 'v1' | 'v3'

// 99 Minutos-specific types
export interface Minutos99Credentials {
  api_key: string          // v1: API Key, v3: "client_id|client_secret"
  sender_first_name: string
  sender_last_name: string
  sender_email: string
  sender_phone: string
  origin_address: string
  origin_interior: string
  country: string
  services: string // JSON
  environment: CourierEnvironment
  company_name: string
  api_version: Minutos99ApiVersion
}

// Chazki-specific types
// API de partners de Paquery: OAuth2 client_credentials.
export interface ChazkiCredentials {
  client_id: string
  client_secret: string
  scope: string
  service_type: ChazkiServiceType
  sender_name: string
  sender_email: string
  sender_phone: string
  origin_address: string
  origin_district: string
  origin_reference: string
  origin_latitude: string
  origin_longitude: string
  // Correo(s) del equipo que arma el pedido (separados por coma)
  preparation_emails: string
  preparation_emails_cc: string
}

export type ChazkiServiceType = 'NEXTDAY' | 'SAMEDAY' | 'ONEWEEK' | 'TWOWEEKS' | 'PICKUP_STORE'

// Urbano-specific types
export interface UrbanoCredentials {
  api_key: string
  contrato: string
  seller_id: string
  seller_name: string
  sender_name: string
  sender_phone: string
  origin_address: string
  origin_ubigeo: string
  origin_region: string
  origin_provincia: string
  origin_ciudad: string
  environment: CourierEnvironment
}

// Yango-specific types
export interface YangoCredentials {
  api_token: string
  taxi_class: string
  sender_name: string
  sender_email: string
  sender_phone: string
  origin_address: string
  origin_latitude: string
  origin_longitude: string
  origin_comment: string
  callback_url: string
}

// HOP-specific types
export interface HopCredentials {
  client_id: string
  client_secret: string
  email: string
  password: string
  seller_code: string
  sender_name: string
  sender_phone: string
  origin_address: string
  origin_zipcode: string
  country: string
  environment: CourierEnvironment
}

// Nirex-specific types
export interface NirexCredentials {
  api_key: string
  sender_name: string
  sender_email: string
  sender_phone: string
  origin_address: string
  origin_district: string
  origin_reference: string
  environment: CourierEnvironment
}

// Cabify-specific types
export interface CabifyShippingType {
  id: string
  name: string
  description: string | null
}

export interface CabifyShippingTypesRequest {
  client_id?: string
  client_secret?: string
  environment?: CourierEnvironment
  lat?: number
  lon?: number
}

// Cobrar al comprador la tarifa del courier en el checkout
// (GET/PUT /courier-providers/{code}/quote-config)
export interface CourierQuoteConfig {
  quote_enabled: boolean
  /** null = tarifa única (tienda sin tipos de servicio) */
  service_type_id: number | null
  /** Servicio del courier. Urbaner: 1 Express, 2 SameDay, 3 NextDay */
  courier_service_code: string
  /** null = el vehículo de la configuración del courier */
  courier_vehicle: string | null
  /** Con signo: positivo = recargo, negativo = subsidio */
  ajuste_pct: number
  ajuste_fijo: number
  /** Redondeo hacia arriba: 0, 0.1, 0.5 o 1 */
  redondeo: number
  precio_minimo: number | null
  precio_maximo: number | null
  fallback: 'manual' | 'ocultar'
}

export interface CourierQuoteConfigResponse {
  supported: boolean
  configured: boolean
  origin_configured: boolean
  needs_coordinates: boolean
  mapa_checkout: 'oculto' | 'opcional' | 'visible' | 'obligatorio'
  config: CourierQuoteConfig
}

export interface SaveCourierQuoteConfigResponse {
  config: CourierQuoteConfig
  mapa_checkout: CourierQuoteConfigResponse['mapa_checkout']
  map_forced: boolean
}

/** Lo que pagaría el comprador con una cotización del simulador. */
export type CourierQuotePreview =
  | {
      ok: true
      amount_courier: number
      amount_charged: number
      /** Positivo: la tienda gana; negativo: la tienda subsidia */
      difference: number
      eta_seconds: number | null
      distance_m: number | null
    }
  | { ok: false; error: string }

export interface CalculatePriceWithQuoteResponse {
  data: unknown
  quote: CourierQuotePreview | null
}
