import apiClient from './axios'
import type { ApiResponse } from '@/types/api.types'
import type {
  CountryCode,
  Location,
  ShippingRate,
  RateTreeNode,
  SaveShippingRateRequest,
  SaveProvinceRatesRequest,
  UpdateShippingRateRequest,
  Country,
  ShippingConfig,
  ShippingSchedule,
  ShippingScheduleDay,
  ShippingServiceType,
  ServiceTypeRate,
  ShippingRateCsvRow,
  ShippingRateImportRow,
  ShippingRateImportResult
} from '@/types/shipping.types'
import { SUPPORTED_COUNTRIES } from '@/types/shipping.types'
import { useStoreConfigStore } from '@/stores/store-config.store'

// Mocks disabled — using real API endpoints
const USE_MOCKS = false

// Mapping from ISO country code to ubigeo codPais
// codPais de la tabla `ubigeo`, que NO es el ISO ni el pais_id de `paises`.
const COUNTRY_COD_PAIS: Record<CountryCode, number> = {
  PE: 1,
  EC: 58,
  CO: 46,
  CR: 53
}

// Mock: países habilitados para la tienda actual (normalmente viene del backend)
// Cambiar esto para simular diferentes configuraciones de tienda
const MOCK_STORE_ENABLED_COUNTRIES: CountryCode[] = ['PE', 'EC', 'CO']  // Los 3 países

// Mock data para desarrollo - Perú
const MOCK_PERU_TREE: RateTreeNode[] = [
  {
    key: '15',
    data: {
      id: 1,
      locationId: 1,
      code: '15',
      name: 'Lima',
      fullName: 'Lima',
      level: 1,
      price: 10,
      deliveryTime: 2,
      deliveryTimeUnit: 'days',
      enabled: true,
      hasRate: true,
      hasChildren: true
    },
    children: [
      {
        key: '1501',
        data: {
          id: 2,
          locationId: 2,
          code: '1501',
          name: 'Lima',
          fullName: 'Lima / Lima',
          level: 2,
          price: 8,
          deliveryTime: 1,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: true
        },
        children: [
          {
            key: '150101',
            data: {
              id: 3,
              locationId: 3,
              code: '150101',
              name: 'Lima (Cercado)',
              fullName: 'Lima / Lima / Lima (Cercado)',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150102',
            data: {
              id: 4,
              locationId: 4,
              code: '150102',
              name: 'Ancón',
              fullName: 'Lima / Lima / Ancón',
              level: 3,
              price: 12,
              deliveryTime: 1,
              deliveryTimeUnit: 'days',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150103',
            data: {
              id: 5,
              locationId: 5,
              code: '150103',
              name: 'Ate',
              fullName: 'Lima / Lima / Ate',
              level: 3,
              price: 6,
              deliveryTime: 6,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150104',
            data: {
              id: 6,
              locationId: 6,
              code: '150104',
              name: 'Barranco',
              fullName: 'Lima / Lima / Barranco',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150105',
            data: {
              id: 7,
              locationId: 7,
              code: '150105',
              name: 'Breña',
              fullName: 'Lima / Lima / Breña',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150112',
            data: {
              id: 8,
              locationId: 8,
              code: '150112',
              name: 'La Victoria',
              fullName: 'Lima / Lima / La Victoria',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150114',
            data: {
              id: 9,
              locationId: 9,
              code: '150114',
              name: 'Miraflores',
              fullName: 'Lima / Lima / Miraflores',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150131',
            data: {
              id: 10,
              locationId: 10,
              code: '150131',
              name: 'San Isidro',
              fullName: 'Lima / Lima / San Isidro',
              level: 3,
              price: 5,
              deliveryTime: 4,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150133',
            data: {
              id: 11,
              locationId: 11,
              code: '150133',
              name: 'San Miguel',
              fullName: 'Lima / Lima / San Miguel',
              level: 3,
              price: 6,
              deliveryTime: 5,
              deliveryTimeUnit: 'hours',
              enabled: true,
              hasRate: true,
              hasChildren: false
            }
          },
          {
            key: '150140',
            data: {
              id: 12,
              locationId: 12,
              code: '150140',
              name: 'Santiago de Surco',
              fullName: 'Lima / Lima / Santiago de Surco',
              level: 3,
              price: 6,
              deliveryTime: 5,
              deliveryTimeUnit: 'hours',
              enabled: false,
              hasRate: true,
              hasChildren: false
            }
          }
        ]
      },
      {
        key: '1502',
        data: {
          id: 13,
          locationId: 13,
          code: '1502',
          name: 'Barranca',
          fullName: 'Lima / Barranca',
          level: 2,
          price: 20,
          deliveryTime: 3,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      },
      {
        key: '1503',
        data: {
          id: 14,
          locationId: 14,
          code: '1503',
          name: 'Cajatambo',
          fullName: 'Lima / Cajatambo',
          level: 2,
          price: 25,
          deliveryTime: 4,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      },
      {
        key: '1504',
        data: {
          id: 15,
          locationId: 15,
          code: '1504',
          name: 'Canta',
          fullName: 'Lima / Canta',
          level: 2,
          price: 22,
          deliveryTime: 3,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      },
      {
        key: '1506',
        data: {
          id: 16,
          locationId: 16,
          code: '1506',
          name: 'Huaral',
          fullName: 'Lima / Huaral',
          level: 2,
          price: 15,
          deliveryTime: 2,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      },
      {
        key: '1507',
        data: {
          id: 17,
          locationId: 17,
          code: '1507',
          name: 'Huarochirí',
          fullName: 'Lima / Huarochirí',
          level: 2,
          price: 18,
          deliveryTime: 2,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      }
    ]
  },
  {
    key: '04',
    data: {
      id: 18,
      locationId: 18,
      code: '04',
      name: 'Arequipa',
      fullName: 'Arequipa',
      level: 1,
      price: 20,
      deliveryTime: 3,
      deliveryTimeUnit: 'days',
      enabled: true,
      hasRate: true,
      hasChildren: true
    },
    children: [
      {
        key: '0401',
        data: {
          id: 19,
          locationId: 19,
          code: '0401',
          name: 'Arequipa',
          fullName: 'Arequipa / Arequipa',
          level: 2,
          price: 18,
          deliveryTime: 2,
          deliveryTimeUnit: 'days',
          enabled: true,
          hasRate: true,
          hasChildren: false
        }
      }
    ]
  },
  {
    key: '13',
    data: {
      id: 20,
      locationId: 20,
      code: '13',
      name: 'La Libertad',
      fullName: 'La Libertad',
      level: 1,
      price: 18,
      deliveryTime: 2,
      deliveryTimeUnit: 'days',
      enabled: true,
      hasRate: true,
      hasChildren: false
    }
  },
  {
    key: '14',
    data: {
      id: 21,
      locationId: 21,
      code: '14',
      name: 'Lambayeque',
      fullName: 'Lambayeque',
      level: 1,
      price: 18,
      deliveryTime: 2,
      deliveryTimeUnit: 'days',
      enabled: true,
      hasRate: true,
      hasChildren: false
    }
  },
  {
    key: '08',
    data: {
      id: 22,
      locationId: 22,
      code: '08',
      name: 'Cusco',
      fullName: 'Cusco',
      level: 1,
      price: 25,
      deliveryTime: 4,
      deliveryTimeUnit: 'days',
      enabled: true,
      hasRate: true,
      hasChildren: false
    }
  }
]

// Mock data para Ecuador - Vacío (sin tarifas configuradas)
const MOCK_ECUADOR_TREE: RateTreeNode[] = []

// Mock data para Colombia - Vacío (sin tarifas configuradas)
const MOCK_COLOMBIA_TREE: RateTreeNode[] = []

// Simular delay de red
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

// Contador para IDs mock
let mockIdCounter = 1000

export const shippingApi = {
  /**
   * Obtiene las tarifas de envío de un país en estructura de árbol
   */
  async getRates(countryCode: CountryCode): Promise<ApiResponse<RateTreeNode[]>> {
    if (USE_MOCKS) {
      await delay(300)
      let data: RateTreeNode[] = []
      switch (countryCode) {
        case 'PE':
          data = MOCK_PERU_TREE
          break
        case 'EC':
          data = MOCK_ECUADOR_TREE
          break
        case 'CO':
          data = MOCK_COLOMBIA_TREE
          break
      }
      return { success: true, data }
    }

    // Mismo mapa que el resto del módulo: una copia local sin Costa Rica hacía
    // que el listado pidiera las tarifas de Perú y la tienda las viera vacías
    // aunque se hubieran guardado bien.
    const codPais = COUNTRY_COD_PAIS[countryCode] || 1
    const response = await apiClient.get(`/shipping-rates/tree?codPais=${codPais}`)
    if (response.data?.success) {
      return { success: true, data: response.data.data }
    }
    return { success: false, data: [] }
  },

  /**
   * Obtiene ubicaciones por país y código padre (para dropdowns en cascada).
   * Uses real ubigeo API endpoints for all countries.
   * Code format: "codDpto" for level 1, "codDpto-codProv" for level 2,
   * "codDpto-codProv-codDist" for level 3.
   */
  async getLocations(countryCode: CountryCode, parentCode?: string): Promise<ApiResponse<Location[]>> {
    const codPais = COUNTRY_COD_PAIS[countryCode]
    if (!codPais) return { success: true, data: [] }

    try {
      if (!parentCode) {
        // Level 1: departments/regions
        const { data } = await apiClient.get('/ubigeo/regions', { params: { codPais } })
        const items = (data.data || data) as Array<{
          id: number
          name: string
          codDpto: number
        }>
        return {
          success: true,
          data: items.map(r => ({
            id: r.id,
            code: String(r.codDpto),
            name: r.name,
            level: 1 as const,
            countryCode
          }))
        }
      }

      const parts = parentCode.split('-')

      if (parts.length === 1) {
        // Parent is a department → get provinces
        const codDpto = parseInt(parts[0])
        const { data } = await apiClient.get('/ubigeo/provinces', {
          params: { codPais, codDpto }
        })
        const items = (data.data || data) as Array<{
          id: number
          name: string
          codDpto: number
          codProv: number
        }>
        return {
          success: true,
          data: items.map(p => ({
            id: p.id,
            code: `${p.codDpto}-${p.codProv}`,
            name: p.name,
            level: 2 as const,
            parentCode,
            countryCode
          }))
        }
      }

      if (parts.length === 2) {
        // Parent is a province → get districts
        const codDpto = parseInt(parts[0])
        const codProv = parseInt(parts[1])
        const { data } = await apiClient.get('/ubigeo/districts', {
          params: { codPais, codDpto, codProv }
        })
        const items = (data.data || data) as Array<{
          id: number
          name: string
          codDpto: number
          codProv: number
          codDist: number
        }>
        return {
          success: true,
          data: items.map(d => ({
            id: d.id,
            code: `${d.codDpto}-${d.codProv}-${d.codDist}`,
            name: d.name,
            level: 3 as const,
            parentCode,
            countryCode
          }))
        }
      }

      return { success: true, data: [] }
    } catch (err) {
      console.error('Error fetching locations:', err)
      return { success: true, data: [] }
    }
  },

  /**
   * Crea una nueva tarifa de envío
   */
  async createRate(data: SaveShippingRateRequest): Promise<ApiResponse<ShippingRate>> {
    if (USE_MOCKS) {
      await delay(500)
      const newRate: ShippingRate = {
        id: ++mockIdCounter,
        locationId: data.locationId,
        locationCode: data.locationCode,
        locationName: '',
        locationFullName: '',
        level: 1,
        countryCode: data.countryCode,
        price: data.price,
        deliveryTime: data.deliveryTime,
        deliveryTimeUnit: data.deliveryTimeUnit,
        enabled: data.enabled ?? true
      }
      return { success: true, data: newRate, message: 'Tarifa creada exitosamente' }
    }

    const response = await apiClient.post('/shipping-rates/base', data)
    return response.data?.success
      ? { success: true, data: response.data.data, message: response.data.data?.mensaje }
      : { success: false, message: response.data?.message || 'Error al crear tarifa' }
  },

  /**
   * Fija la cobertura base de una provincia a un conjunto de distritos
   * (misma tarifa). Idempotente: los distritos no incluidos quedan sin cobertura.
   */
  async createProvinceDistrictRates(data: SaveProvinceRatesRequest): Promise<ApiResponse<void>> {
    if (USE_MOCKS) {
      await delay(500)
      return { success: true, message: 'Cobertura de provincia actualizada' }
    }

    const response = await apiClient.post('/shipping-rates/base/province', data)
    return response.data?.success
      ? { success: true, data: response.data.data, message: response.data.data?.mensaje }
      : { success: false, message: response.data?.message || 'Error al guardar cobertura de la provincia' }
  },

  /**
   * Actualiza una tarifa existente
   */
  async updateRate(id: number, data: UpdateShippingRateRequest): Promise<ApiResponse<ShippingRate>> {
    if (USE_MOCKS) {
      await delay(500)
      // En mocks no actualizamos realmente, solo simulamos éxito
      return {
        success: true,
        message: 'Tarifa actualizada exitosamente',
        data: {
          id,
          locationId: 0,
          locationCode: '',
          locationName: '',
          locationFullName: '',
          level: 1,
          countryCode: 'PE',
          price: data.price ?? 0,
          deliveryTime: data.deliveryTime ?? 0,
          deliveryTimeUnit: data.deliveryTimeUnit ?? 'days',
          enabled: data.enabled ?? true
        }
      }
    }

    const response = await apiClient.put(`/shipping-rates/base/${id}`, data)
    return response.data?.success
      ? { success: true, message: response.data.data?.mensaje }
      : { success: false, message: response.data?.message || 'Error al actualizar tarifa' }
  },

  /**
   * Elimina una tarifa
   */
  async deleteRate(id: number): Promise<ApiResponse<void>> {
    if (USE_MOCKS) {
      await delay(300)
      return { success: true, message: 'Tarifa eliminada exitosamente' }
    }

    const response = await apiClient.delete(`/shipping-rates/base/${id}`)
    return response.data?.success
      ? { success: true, message: response.data.data?.mensaje }
      : { success: false, message: response.data?.message || 'Error al eliminar tarifa' }
  },

  /**
   * Habilita o deshabilita una tarifa (toggle = update enabled field)
   */
  async toggleRate(_id: number, _enabled: boolean): Promise<ApiResponse<void>> {
    if (USE_MOCKS) {
      await delay(200)
      return { success: true, message: _enabled ? 'Tarifa habilitada' : 'Tarifa deshabilitada' }
    }

    // Toggle is just an update of the enabled field — not yet supported for base rates
    // For now, treat as no-op success
    return { success: true }
  },

  /**
   * Filas para el CSV de tarifas base. Con `todas` trae cada ubicación del país
   * aunque no tenga tarifa (plantilla para llenar y volver a subir).
   */
  async exportRates(countryCode: CountryCode, todas: boolean): Promise<ApiResponse<ShippingRateCsvRow[]>> {
    const codPais = COUNTRY_COD_PAIS[countryCode] || 1
    const response = await apiClient.get('/shipping-rates/export', {
      params: { codPais, todas: todas ? 1 : 0 }
    })
    return response.data?.success
      ? { success: true, data: response.data.data ?? [] }
      : { success: false, data: [], message: response.data?.message || 'Error al exportar tarifas' }
  },

  /**
   * Importa tarifas base por código de ubigeo. Con `dryRun` solo devuelve qué
   * haría cada fila; sin él aplica las válidas.
   */
  async importRates(
    countryCode: CountryCode,
    rows: ShippingRateImportRow[],
    dryRun: boolean
  ): Promise<ApiResponse<ShippingRateImportResult>> {
    const codPais = COUNTRY_COD_PAIS[countryCode] || 1
    const response = await apiClient.post('/shipping-rates/import', { codPais, rows, dryRun })
    return response.data?.success
      ? { success: true, data: response.data.data }
      : { success: false, message: response.data?.message || 'Error al importar tarifas' }
  },

  /**
   * Obtiene los países habilitados para envío de la tienda
   */
  async getEnabledCountries(): Promise<ApiResponse<Country[]>> {
    if (USE_MOCKS) {
      await delay(100)
      const enabledCountries = SUPPORTED_COUNTRIES.filter(c =>
        MOCK_STORE_ENABLED_COUNTRIES.includes(c.code)
      )
      return { success: true, data: enabledCountries }
    }

    // El país de la tienda (`GET /store-config/country`, ya cargado por
    // DashboardLayout). Antes devolvía Perú fijo, así que una tienda de Costa
    // Rica no podía crear ninguna zona de envío y su checkout se quedaba sin
    // provincias. Sin config, Perú: es lo que hacía siempre.
    // La config del país la carga DashboardLayout, pero al refrescar esta
    // pantalla puede no haber llegado todavía: sin esperarla, la tienda de Costa
    // Rica caía a Perú y perdía sus tarifas de vista.
    const storeConfig = useStoreConfigStore()
    if (!storeConfig.countryConfig) {
      await storeConfig.fetchCountryConfig()
    }

    const iso2 = storeConfig.countryConfig?.iso2 as CountryCode | undefined
    const country = (iso2 && SUPPORTED_COUNTRIES.find(c => c.code === iso2)) || SUPPORTED_COUNTRIES[0]

    // Los nombres de los niveles salen de `paises`, igual que en el checkout:
    // así el comerciante y su comprador leen lo mismo. La lista fija queda de
    // respaldo mientras la config no llega.
    const labels = storeConfig.countryConfig?.iso2 === country.code ? storeConfig.countryConfig?.labels : null
    if (labels) {
      return {
        success: true,
        data: [{ ...country, levels: [labels.dpto || country.levels[0], labels.prov || country.levels[1], labels.dist || country.levels[2]] }]
      }
    }

    return { success: true, data: [country] }
  },

  /**
   * Obtiene la configuración de envío de la tienda
   */
  async getConfig(): Promise<ApiResponse<ShippingConfig>> {
    const response = await apiClient.get('/shipping-config')
    if (response.data?.success && response.data?.data) {
      return { success: true, data: mapConfigFromApi(response.data.data) }
    }
    return response.data
  },

  /**
   * Actualiza la configuración de envío de la tienda
   */
  async updateConfig(data: Partial<ShippingConfig>): Promise<ApiResponse<ShippingConfig>> {
    const apiData = mapConfigToApi(data)
    const response = await apiClient.put('/shipping-config', apiData)
    if (response.data?.success && response.data?.data) {
      return {
        success: true,
        data: mapConfigFromApi(response.data.data),
        message: response.data.message
      }
    }
    return response.data
  }
}

// --- Service Types & Service Rates API ---

export const shippingServiceTypesApi = {
  /**
   * Lista todos los tipos de servicio disponibles
   */
  async getAll(): Promise<ApiResponse<ShippingServiceType[]>> {
    const response = await apiClient.get('/shipping-service-types')
    return { success: response.data?.success ?? true, data: response.data?.data || [] }
  },

  /**
   * Lista tipos de servicio con mapping de couriers
   */
  async getCourierMapping(): Promise<ApiResponse<any[]>> {
    const response = await apiClient.get('/shipping-service-types/couriers')
    return { success: response.data?.success ?? true, data: response.data?.data || [] }
  },
}

export const serviceRatesApi = {
  /**
   * Lista tarifas por servicio de la tienda
   */
  async getAll(params?: { ubigeo_id?: number; service_type_id?: number }): Promise<ApiResponse<ServiceTypeRate[]>> {
    const response = await apiClient.get('/shipping-rates', { params })
    return { success: response.data?.success ?? true, data: response.data?.data || [] }
  },

  /**
   * Crear tarifa por tipo de servicio
   */
  async create(data: {
    ubigeo_id: number
    service_type_id: number
    precio: number
    tiempo_envio: number
    tipo_tiempo: number
  }): Promise<ApiResponse<any>> {
    const response = await apiClient.post('/shipping-rates', data)
    return { success: response.data?.success ?? true, data: response.data?.data }
  },

  /**
   * Actualizar tarifa
   */
  async update(id: number, data: {
    precio?: number
    tiempo_envio?: number
    tipo_tiempo?: number
    activo?: number
  }): Promise<ApiResponse<any>> {
    const response = await apiClient.put(`/shipping-rates/${id}`, data)
    return { success: response.data?.success ?? true, data: response.data?.data }
  },

  /**
   * Eliminar tarifa
   */
  async remove(id: number): Promise<ApiResponse<any>> {
    const response = await apiClient.delete(`/shipping-rates/${id}`)
    return { success: response.data?.success ?? true, data: response.data?.data }
  },

  /**
   * Crear/actualizar tarifas en lote para un ubigeo
   */
  async bulk(ubigeo_id: number, rates: Array<{
    service_type_id: number
    precio: number
    tiempo_envio: number
    tipo_tiempo: number
  }>): Promise<ApiResponse<any>> {
    const response = await apiClient.post('/shipping-rates/bulk', { ubigeo_id, rates })
    return { success: response.data?.success ?? true, data: response.data?.data }
  },
}

// Map API response (DB column names) to frontend ShippingConfig
/** Índice de media hora del panel legacy → "HH:MM" (0 = 00:30, 21 = 11:00, 47 = fin del día). */
function legacyHalfHour(index: unknown): string | null {
  const n = Number(index)
  if (!Number.isInteger(n) || n < 0 || n > 47) return null
  if (n === 47) return '23:59'
  const minutes = (n + 1) * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/**
 * Horarios guardados por el panel legacy traen solo {dia, horarios:[{from,to}]}:
 * sin esto el editor los mostraba como "No disponible" y, al tocar un día, el
 * resto quedaba apagado. Se completa enabled/start/end desde las franjas
 * (de la primera apertura al último cierre) sin perder los campos legacy.
 */
function normalizeSchedule(raw: unknown): ShippingSchedule | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const schedule: ShippingSchedule = {}
  for (const [day, value] of Object.entries(raw as Record<string, Partial<ShippingScheduleDay>>)) {
    if (!value || typeof value !== 'object') continue
    const ranges = (value.horarios || [])
      .map(h => [legacyHalfHour(h.from), legacyHalfHour(h.to)] as const)
      .filter((r): r is readonly [string, string] => r[0] !== null && r[1] !== null && r[0] < r[1])
    schedule[day] = {
      ...value,
      enabled: value.enabled ?? ranges.length > 0,
      start: value.start || (ranges.length ? ranges.map(r => r[0]).sort()[0] : '09:00'),
      end: value.end || (ranges.length ? ranges.map(r => r[1]).sort().slice(-1)[0] : '18:00'),
    }
  }
  return schedule
}

function mapConfigFromApi(raw: Record<string, unknown>): ShippingConfig {
  return {
    swEntregaADomicilio: raw.tiendageneral_swentregaadomicilio === 1 || raw.tiendageneral_swentregaadomicilio === '1',
    swRecojoEnTienda: raw.tiendageneral_swrecojoentienda === 1 || raw.tiendageneral_swrecojoentienda === '1',
    swRepartoGratis: raw.tiendageneral_swrepartogratis === 1 || raw.tiendageneral_swrepartogratis === '1',
    montoRepartoGratis: Number(raw.tiendageneral_montorepartogratis) || 0,
    zonaRepartoGratis: raw.tiendageneral_zonarepartogratis != null
      ? Number(raw.tiendageneral_zonarepartogratis)
      : null,
    swHabilitarEstadoEnvio: raw.tiendageneral_swhabilitarestadoenvio === 1 || raw.tiendageneral_swhabilitarestadoenvio === '1',
    envioporProducto: Number(raw.tiendageneral_sw_envioporproducto) || 0,
    swServiciosEnvio: raw.tiendageneral_sw_servicios_envio === 1 || raw.tiendageneral_sw_servicios_envio === '1',
    swMostrarHorarioEnvio: raw.tiendageneral_sw_mostrarhorarioenvio === 1 || raw.tiendageneral_sw_mostrarhorarioenvio === '1',
    horarioEnvio: normalizeSchedule(raw.tiendageneral_horarioenvio),
    tipoMostrarFecha: (Number(raw.tiendageneral_tipomostrarfecha) || 1) as 1 | 2,
    swRepartoHoy: Number(raw.sw_repartohoy) || 0,
    diasBloqueados: (raw.tiendageneral_dias_bloqueados as ShippingConfig['diasBloqueados']) || [],
    swMostrarHorarioRecojoTienda: raw.tiendageneral_sw_mostrarhorariorecojoTienda === 1 || raw.tiendageneral_sw_mostrarhorariorecojoTienda === '1',
    horarioRecojoTienda: normalizeSchedule(raw.tiendageneral_horariorecojoTienda),
    tipoMostrarFechaRecojoTienda: (Number(raw.tiendageneral_tipomostrarfechaRecojoTienda) || 1) as 1 | 2,
    swRecojoTiendaHoy: Number(raw.sw_recojoTiendaHoy) || 0,
    plazoMaximoRecojoTienda: Number(raw.tiendageneral_plazomaximoRecojoTienda) || 30,
    horaCorteEnvio: (raw.tiendageneral_horacorteenvio as string) || null,
    horaCorteRecojoTienda: (raw.tiendageneral_horacorteRecojoTienda as string) || null,
    // Encendido por defecto (columna con default 1)
    swPromesaEntrega: raw.tiendageneral_sw_promesa_entrega !== 0 && raw.tiendageneral_sw_promesa_entrega !== '0',
    labelRecojoEnTienda: (raw.tiendageneral_label_recojoentienda as string) || ''
  }
}

// Map frontend ShippingConfig to API format (DB column names)
function mapConfigToApi(config: Partial<ShippingConfig>): Record<string, unknown> {
  const map: Record<string, unknown> = {}

  if (config.swEntregaADomicilio !== undefined)
    map.tiendageneral_swentregaadomicilio = config.swEntregaADomicilio ? 1 : 0
  if (config.swRecojoEnTienda !== undefined)
    map.tiendageneral_swrecojoentienda = config.swRecojoEnTienda ? 1 : 0
  if (config.labelRecojoEnTienda !== undefined)
    map.tiendageneral_label_recojoentienda = config.labelRecojoEnTienda.trim()
  if (config.swRepartoGratis !== undefined)
    map.tiendageneral_swrepartogratis = config.swRepartoGratis ? 1 : 0
  if (config.montoRepartoGratis !== undefined)
    map.tiendageneral_montorepartogratis = config.montoRepartoGratis
  if (config.zonaRepartoGratis !== undefined)
    map.tiendageneral_zonarepartogratis = config.zonaRepartoGratis
  if (config.swHabilitarEstadoEnvio !== undefined)
    map.tiendageneral_swhabilitarestadoenvio = config.swHabilitarEstadoEnvio ? 1 : 0
  if (config.envioporProducto !== undefined)
    map.tiendageneral_sw_envioporproducto = config.envioporProducto
  if (config.swServiciosEnvio !== undefined)
    map.tiendageneral_sw_servicios_envio = config.swServiciosEnvio ? 1 : 0
  if (config.swMostrarHorarioEnvio !== undefined)
    map.tiendageneral_sw_mostrarhorarioenvio = config.swMostrarHorarioEnvio ? 1 : 0
  if (config.horarioEnvio !== undefined)
    map.tiendageneral_horarioenvio = config.horarioEnvio
  if (config.tipoMostrarFecha !== undefined)
    map.tiendageneral_tipomostrarfecha = config.tipoMostrarFecha
  if (config.swRepartoHoy !== undefined)
    map.sw_repartohoy = config.swRepartoHoy
  if (config.diasBloqueados !== undefined)
    map.tiendageneral_dias_bloqueados = config.diasBloqueados
  if (config.swMostrarHorarioRecojoTienda !== undefined)
    map.tiendageneral_sw_mostrarhorariorecojoTienda = config.swMostrarHorarioRecojoTienda ? 1 : 0
  if (config.horarioRecojoTienda !== undefined)
    map.tiendageneral_horariorecojoTienda = config.horarioRecojoTienda
  if (config.tipoMostrarFechaRecojoTienda !== undefined)
    map.tiendageneral_tipomostrarfechaRecojoTienda = config.tipoMostrarFechaRecojoTienda
  if (config.swRecojoTiendaHoy !== undefined)
    map.sw_recojoTiendaHoy = config.swRecojoTiendaHoy
  if (config.plazoMaximoRecojoTienda !== undefined)
    map.tiendageneral_plazomaximoRecojoTienda = config.plazoMaximoRecojoTienda
  if (config.horaCorteEnvio !== undefined)
    map.tiendageneral_horacorteenvio = config.horaCorteEnvio || null
  if (config.horaCorteRecojoTienda !== undefined)
    map.tiendageneral_horacorteRecojoTienda = config.horaCorteRecojoTienda || null
  if (config.swPromesaEntrega !== undefined)
    map.tiendageneral_sw_promesa_entrega = config.swPromesaEntrega ? 1 : 0

  return map
}
