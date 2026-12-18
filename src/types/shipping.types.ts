// Shipping Rates Types

import { useStoreConfigStore } from '@/stores/store-config.store'

export type CountryCode = 'PE' | 'EC' | 'CO' | 'CR'

export type DeliveryTimeUnit = 'days' | 'hours' | 'minutes'

export type RateType = 'standard' | 'express' | 'same_day' | 'next_day'

// Tipo de servicio de envío (del catálogo global)
export interface ShippingServiceType {
  service_type_id: number
  service_type_code: RateType
  service_type_nombre: string
  service_type_descripcion?: string
  service_type_icono?: string
  service_type_orden: number
}

// Tarifa por tipo de servicio (tiendascoberturas_servicios)
export interface ServiceTypeRate {
  cobertura_servicio_id: number
  tienda_id: number
  ubigeo_id: number
  service_type_id: number
  service_type_code: string
  service_type_nombre: string
  precio: number
  tiempo_envio: number
  tipo_tiempo: number // 1=Días, 2=Horas
  activo: number
  departamento_nombre?: string
  provincia_nombre?: string
  distrito_nombre?: string
}

// Información de país
export interface Country {
  code: CountryCode
  name: string
  flag: string
  currency: string
  currencySymbol: string
  levels: string[] // ['Departamento', 'Provincia', 'Distrito'] para Perú
}

// Ubicación geográfica (ubigeo)
export interface Location {
  id: number
  code: string              // Código ubigeo completo
  name: string
  level: 1 | 2 | 3          // 1=Depto, 2=Provincia, 3=Distrito
  parentCode?: string       // Código del padre
  countryCode: CountryCode
}

// Tarifa de envío configurada
export interface ShippingRate {
  id: number
  locationId: number
  locationCode: string
  locationName: string
  locationFullName: string  // "Lima / Lima / Miraflores"
  level: 1 | 2 | 3
  countryCode: CountryCode
  price: number
  deliveryTime: number
  deliveryTimeUnit: DeliveryTimeUnit
  enabled: boolean
  // Preparado para futuro (nullable por ahora)
  rateType?: RateType
}

// Nodo del árbol para TreeTable
export interface RateTreeNode {
  key: string
  data: RateTreeNodeData
  children?: RateTreeNode[]
}

export interface RateTreeNodeData {
  id?: number               // ID de la tarifa (si existe)
  locationId: number
  code: string
  ubigeoCode?: string       // Código de ubigeo legible (150101); vacío en "Todo el país"
  name: string
  fullName?: string         // Nombre completo con padres
  level: 0 | 1 | 2 | 3      // 0=País, 1=Depto, 2=Provincia, 3=Distrito
  price?: number
  deliveryTime?: number
  deliveryTimeUnit?: DeliveryTimeUnit
  enabled?: boolean
  hasRate: boolean          // Si tiene tarifa configurada
  hasChildren: boolean      // Si tiene ubicaciones hijo
}

// ── CSV de tarifas base ──

/** Fila de GET /shipping-rates/export (precio/tiempo/unidad null = sin tarifa) */
export interface ShippingRateCsvRow {
  ubigeo: string
  departamento: string
  provincia: string
  distrito: string
  precio: number | null
  tiempo: number | null
  unidad: 'dias' | 'horas' | 'minutos' | null
}

/** Fila leída del CSV que se manda a POST /shipping-rates/import */
export interface ShippingRateImportRow {
  linea: number
  ubigeo: string
  precio: string
  tiempo: string
  unidad: string
}

export type ShippingRateImportAction = 'crear' | 'actualizar' | 'sin_cambios' | 'ignorar' | 'error'

export interface ShippingRateImportResult {
  aplicado: boolean
  resumen: {
    total: number
    crear: number
    actualizar: number
    sin_cambios: number
    ignoradas: number
    errores: number
  }
  filas: Array<{
    linea: number
    ubigeo: string
    nombre: string | null
    precio: number | null
    precio_actual: number | null
    tiempo: number | null
    unidad: string | null
    accion: ShippingRateImportAction
    mensaje: string
  }>
}

// Request para crear/actualizar tarifa
export interface SaveShippingRateRequest {
  locationId: number
  locationCode: string
  countryCode: CountryCode
  price: number
  deliveryTime: number
  deliveryTimeUnit: DeliveryTimeUnit
  enabled?: boolean
}

export interface UpdateShippingRateRequest {
  price?: number
  deliveryTime?: number
  deliveryTimeUnit?: DeliveryTimeUnit
  enabled?: boolean
}

// Request para fijar la cobertura base de una provincia a un conjunto de
// distritos (misma tarifa). Permite atender casi toda una provincia menos
// los distritos desmarcados.
export interface SaveProvinceRatesRequest {
  districtUbigeoIds: number[]
  price: number
  deliveryTime: number
  deliveryTimeUnit: DeliveryTimeUnit
}

// Catálogo de países soportados
export const SUPPORTED_COUNTRIES: Country[] = [
  {
    code: 'PE',
    name: 'Perú',
    flag: '🇵🇪',
    currency: 'PEN',
    currencySymbol: 'S/',
    levels: ['Departamento', 'Provincia', 'Distrito']
  },
  {
    code: 'EC',
    name: 'Ecuador',
    flag: '🇪🇨',
    currency: 'USD',
    currencySymbol: '$',
    levels: ['Provincia', 'Cantón', 'Parroquia']
  },
  {
    code: 'CO',
    name: 'Colombia',
    flag: '🇨🇴',
    currency: 'COP',
    currencySymbol: '$',
    levels: ['Departamento', 'Municipio', 'Localidad']
  },
  {
    code: 'CR',
    name: 'Costa Rica',
    flag: '🇨🇷',
    currency: 'CRC',
    currencySymbol: '₡',
    levels: ['Provincia', 'Cantón', 'Distrito']
  }
]

// Helper para obtener país por código
export function getCountryByCode(code: CountryCode): Country | undefined {
  return SUPPORTED_COUNTRIES.find(c => c.code === code)
}

// Helper para formatear tiempo de entrega
export function formatDeliveryTime(time: number, unit: DeliveryTimeUnit): string {
  if (unit === 'minutes') {
    return `${time} min`
  }
  if (unit === 'hours') {
    return time === 1 ? '1 hora' : `${time} horas`
  }
  return time === 1 ? '1 día' : `${time} días`
}

// Helper para formatear precio con símbolo de moneda. La tarifa se cobra en la
// moneda de la tienda (`tiendasgenerales.moneda_id`), no en la del país de
// destino: el country code solo es el fallback cuando el store aún no cargó.
export function formatPrice(price: number, countryCode: CountryCode): string {
  const country = getCountryByCode(countryCode)
  let symbol = ''
  try {
    // Import perezoso: este módulo es de tipos y lo consumen stores.
    symbol = useStoreConfigStore().currentCurrencySymbol
  } catch {
    symbol = ''
  }
  return `${symbol || country?.currencySymbol || 'S/'} ${price.toFixed(2)}`
}

// --- Shipping Config Types ---

export interface ShippingScheduleDay {
  enabled: boolean
  start: string // "09:00"
  end: string // "18:00"
  // Panel legacy: franjas por índice de media hora (21 = 11:00). Se conservan
  // al guardar; el API prefiere start/end cuando están.
  dia?: string
  horarios?: Array<{ orden?: number; from: number | string; to: number | string }>
}

// { "1": { enabled, start, end }, ..., "7": {...} } — día ISO (1 = lunes)
export type ShippingSchedule = Record<string, ShippingScheduleDay>

// [year, month, day]
export type BlockedDate = [number, number, number]

export interface ShippingConfig {
  // Delivery methods
  swEntregaADomicilio: boolean
  swRecojoEnTienda: boolean
  // Free shipping
  swRepartoGratis: boolean
  montoRepartoGratis: number
  zonaRepartoGratis: number | null
  // Dispatch
  swHabilitarEstadoEnvio: boolean
  // Shipping cost method: 0=single price, 1=highest, 2=sum
  envioporProducto: number
  // Service types (differentiated shipping rates)
  swServiciosEnvio: boolean
  // Delivery schedule
  swMostrarHorarioEnvio: boolean
  horarioEnvio: ShippingSchedule | null
  tipoMostrarFecha: 1 | 2 // 1=dropdown, 2=calendar
  swRepartoHoy: number // 0-10 days in advance
  // Blocked dates
  diasBloqueados: BlockedDate[]
  // Pickup schedule
  swMostrarHorarioRecojoTienda: boolean
  horarioRecojoTienda: ShippingSchedule | null
  tipoMostrarFechaRecojoTienda: 1 | 2
  swRecojoTiendaHoy: number
  plazoMaximoRecojoTienda: number
  // Hora de corte ("HH:MM"): pasada esa hora la primera fecha se corre un día.
  // null = sin corte.
  horaCorteEnvio: string | null
  horaCorteRecojoTienda: string | null
  /**
   * "Pide antes de las 14:00 y recíbelo hoy" en la ficha y el checkout. Solo
   * aplica a Express / Mismo día / Día siguiente con hora de corte.
   */
  swPromesaEntrega: boolean
  /**
   * Nombre del método de recojo en el checkout. Vacío = "Recojo en tienda".
   * No siempre es una tienda: puede ser un almacén o el local de un operador.
   */
  labelRecojoEnTienda: string
}
