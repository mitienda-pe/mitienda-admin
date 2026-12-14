import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { storeApi } from '@/api/store.api'
import type {
  StoreConfig,
  StoreConfigUpdate,
  Currency,
  Country,
  CountryConfig,
  TaxRegimeStatus
} from '@/types/store.types'

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

// Defaults usados sólo mientras el store carga (skeleton de UI). El valor real
// viene del backend vía fetchConfig() / fetchCountryConfig().
const DEFAULT_CONFIG: StoreConfig = {
  tiendageneral_idioma: 'spanish',
  moneda_id: 1,
  moneda_nombre: '',
  moneda_simbolo: '',
  moneda_iso: '',
  tiendageneral_paisorigen: 0,
  tiendageneral_montominimo: null,
  tiendageneral_montomaximo: 100000,
  sw_tienda_visible: 1,
  tiendageneral_banner_desactivado_url: null,
  tiendageneral_texto_desactivado: null,
  tiendageneral_sw_horarioActivo: 0,
  tiendageneral_json_horarioActivo: null,
  sw_logincliente: 0,
  tiendageneral_sw_solo_boleta: 0,
  tiendageneral_sw_validar_documento: 0,
  tiendageneral_texto_validacion_documento: null,
  tiendageneral_mapa_checkout: 'opcional',
  tiendageneral_sw_verificacion_edad: 0,
  tiendageneral_edad_minima: 18,
  tiendageneral_texto_verificacion_edad: null,
  tiendageneral_imagen_verificacion_edad: null,
  sw_notif_incluir_email_tienda: 1,
  tiendageneral_sw_inventario: 0,
  tiendageneral_sw_lotes: 0,
  tiendageneral_lote_estrategia: 'fefo',
  sw_limitarproducto: 0,
  tiendageneral_sw_ar_3d: 0,
  tiendageneral_sw_embeds: 0,
  has_legacy_webhooks: false,
  has_netsuite: false
}

export const useStoreConfigStore = defineStore('store-config', () => {
  const savedConfig = ref<StoreConfig>(deepClone(DEFAULT_CONFIG))
  const draftConfig = ref<StoreConfig>(deepClone(DEFAULT_CONFIG))
  const currencies = ref<Currency[]>([])
  const countries = ref<Country[]>([])
  const countryConfig = ref<CountryConfig | null>(null)

  const isLoading = ref(false)
  const isSaving = ref(false)
  const isUploadingBanner = ref(false)
  const isUploadingAgeGateImage = ref(false)
  const error = ref<string | null>(null)
  const isLoaded = ref(false)

  const hasChanges = computed(() => {
    return JSON.stringify(draftConfig.value) !== JSON.stringify(savedConfig.value)
  })

  // El catálogo `currencies` solo se carga en /store/config, así que fuera de
  // esa vista la moneda sale de `savedConfig` (el GET /store-config ya trae el
  // join con `monedas`). El país es el último recurso: una tienda peruana puede
  // vender en dólares, y ahí la moneda del país no aplica.
  const currentCurrencySymbol = computed(() => {
    const c = currencies.value.find(c => c.moneda_id === draftConfig.value.moneda_id)
    return c?.moneda_simbolo || savedConfig.value.moneda_simbolo || countryConfig.value?.moneda_simbolo || ''
  })

  const currentCurrencyIso = computed(() => {
    const c = currencies.value.find(c => c.moneda_id === draftConfig.value.moneda_id)
    return c?.moneda_iso || savedConfig.value.moneda_iso || countryConfig.value?.moneda_iso || ''
  })

  const currentDecimales = computed(() => countryConfig.value?.decimales ?? 2)

  const territoryLabels = computed(() => countryConfig.value?.labels ?? {
    dpto: 'Departamento',
    prov: 'Provincia',
    dist: 'Distrito'
  })

  // Impuesto al consumo del país (IGV 18% en PE, IVA 13% en CR, 15% en EC).
  // Mientras countryConfig no carga se asume Perú, que es lo que el backoffice
  // hacía siempre.
  const isPeru = computed(() => !countryConfig.value || countryConfig.value.iso2 === 'PE')
  const taxLabel = computed(() => (isPeru.value ? 'IGV' : 'IVA'))
  const taxRatePercent = computed(() => {
    const rate = Number(countryConfig.value?.iva_rate)
    return rate > 0 ? Math.round(rate * 10000) / 100 : 18
  })

  /**
   * ¿La tienda cobra IGV? Si no (Nuevo RUS / sin RUC), el costo va tal como se
   * pagó y la ganancia no descuenta impuesto. Sin dato, sí (lo de siempre).
   */
  const taxRegime = computed<TaxRegimeStatus | null>(() => savedConfig.value.tax_regime ?? null)
  const chargesTax = computed(() => taxRegime.value?.cobra_igv ?? true)

  /** Guarda la respuesta y la deja en la config sin marcarla como cambio pendiente. */
  async function setTaxRegime(cobraIgv: boolean) {
    const response = await storeApi.updateTaxRegime(cobraIgv)
    const { costos_ajustados, ...status } = response.data!
    savedConfig.value = { ...savedConfig.value, tax_regime: status }
    draftConfig.value = { ...draftConfig.value, tax_regime: status }
    return costos_ajustados
  }

  /**
   * Tasas que puede tener un producto fuera de Perú, la general primero. En
   * Costa Rica 13, 4, 2 y 1 (Ley 10548: 1% en protectores solares). Viene del API
   * (`iva_rates`); sin ese dato, solo la general.
   */
  const taxRateOptions = computed<number[]>(() => {
    const rates = (countryConfig.value?.iva_rates ?? []).map(Number).filter(r => r > 0)
    return rates.length ? rates : [taxRatePercent.value]
  })

  /**
   * Tasa a usar para un producto. En Perú se respeta el `igv_percent` guardado;
   * fuera de Perú, la guardada si es una tasa legal del país y si no la general
   * (el API aplica la misma regla al guardar, y productos creados antes pueden
   * traer un 18 que no aplica).
   */
  function resolveTaxPercent(stored?: number | null): number {
    if (!isPeru.value) {
      const value = Number(stored)
      return taxRateOptions.value.includes(value) ? value : taxRatePercent.value
    }
    return stored || taxRatePercent.value
  }

  async function fetchConfig() {
    isLoading.value = true
    error.value = null
    try {
      const response = await storeApi.getConfig()
      if (response.success && response.data) {
        savedConfig.value = response.data
        draftConfig.value = deepClone(response.data)
      }
      isLoaded.value = true
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Error al cargar la configuración'
      error.value = message
    } finally {
      isLoading.value = false
    }
  }

  async function saveConfig(): Promise<boolean> {
    isSaving.value = true
    error.value = null
    try {
      const update: StoreConfigUpdate = {
        tiendageneral_idioma: draftConfig.value.tiendageneral_idioma,
        moneda_id: draftConfig.value.moneda_id,
        tiendageneral_paisorigen: draftConfig.value.tiendageneral_paisorigen,
        tiendageneral_montominimo: draftConfig.value.tiendageneral_montominimo,
        tiendageneral_montomaximo: draftConfig.value.tiendageneral_montomaximo,
        sw_tienda_visible: draftConfig.value.sw_tienda_visible,
        tiendageneral_sw_horarioActivo: draftConfig.value.tiendageneral_sw_horarioActivo,
        tiendageneral_json_horarioActivo: draftConfig.value.tiendageneral_json_horarioActivo,
        sw_logincliente: draftConfig.value.sw_logincliente,
        tiendageneral_sw_solo_boleta: draftConfig.value.tiendageneral_sw_solo_boleta,
        tiendageneral_sw_validar_documento: draftConfig.value.tiendageneral_sw_validar_documento,
        tiendageneral_texto_validacion_documento: draftConfig.value.tiendageneral_texto_validacion_documento,
        tiendageneral_mapa_checkout: draftConfig.value.tiendageneral_mapa_checkout,
        tiendageneral_sw_verificacion_edad: draftConfig.value.tiendageneral_sw_verificacion_edad,
        tiendageneral_edad_minima: draftConfig.value.tiendageneral_edad_minima,
        tiendageneral_texto_verificacion_edad: draftConfig.value.tiendageneral_texto_verificacion_edad,
        sw_notif_incluir_email_tienda: draftConfig.value.sw_notif_incluir_email_tienda,
        tiendageneral_sw_lotes: draftConfig.value.tiendageneral_sw_lotes,
        tiendageneral_lote_estrategia: draftConfig.value.tiendageneral_lote_estrategia,
        sw_limitarproducto: draftConfig.value.sw_limitarproducto
      }
      const response = await storeApi.updateConfig(update)
      if (response.success && response.data) {
        savedConfig.value = response.data
        draftConfig.value = deepClone(response.data)
      } else {
        savedConfig.value = deepClone(draftConfig.value)
      }
      return true
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Error al guardar la configuración'
      error.value = message
      return false
    } finally {
      isSaving.value = false
    }
  }

  async function fetchCurrencies() {
    try {
      const response = await storeApi.getCurrencies()
      if (response.success && response.data) {
        currencies.value = response.data
      }
    } catch {
      // Non-critical, currencies will be empty
    }
  }

  async function fetchCountries() {
    try {
      const response = await storeApi.getCountries()
      if (response.success && response.data) {
        countries.value = response.data
      }
    } catch {
      // Non-critical, countries will be empty
    }
  }

  async function fetchCountryConfig() {
    try {
      const response = await storeApi.getCountryConfig()
      if (response.success && response.data) {
        countryConfig.value = response.data
      }
    } catch {
      // Non-critical, formatters fall back to '' / defaults
    }
  }

  async function uploadBanner(file: File): Promise<boolean> {
    isUploadingBanner.value = true
    error.value = null
    try {
      const response = await storeApi.uploadConfigBanner(file)
      if (response.success && response.data) {
        savedConfig.value.tiendageneral_banner_desactivado_url = response.data.banner_url
        draftConfig.value.tiendageneral_banner_desactivado_url = response.data.banner_url
      }
      return true
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Error al subir el banner'
      error.value = message
      return false
    } finally {
      isUploadingBanner.value = false
    }
  }

  async function deleteBanner(): Promise<boolean> {
    error.value = null
    try {
      const response = await storeApi.deleteConfigBanner()
      if (response.success) {
        savedConfig.value.tiendageneral_banner_desactivado_url = null
        draftConfig.value.tiendageneral_banner_desactivado_url = null
      }
      return true
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Error al eliminar el banner'
      error.value = message
      return false
    }
  }

  async function uploadAgeGateImage(file: File): Promise<boolean> {
    isUploadingAgeGateImage.value = true
    error.value = null
    try {
      const response = await storeApi.uploadAgeGateImage(file)
      if (response.success && response.data) {
        savedConfig.value.tiendageneral_imagen_verificacion_edad = response.data.image_url
        draftConfig.value.tiendageneral_imagen_verificacion_edad = response.data.image_url
      }
      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Error al subir la imagen'
      return false
    } finally {
      isUploadingAgeGateImage.value = false
    }
  }

  async function deleteAgeGateImage(): Promise<boolean> {
    error.value = null
    try {
      const response = await storeApi.deleteAgeGateImage()
      if (response.success) {
        savedConfig.value.tiendageneral_imagen_verificacion_edad = null
        draftConfig.value.tiendageneral_imagen_verificacion_edad = null
      }
      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Error al eliminar la imagen'
      return false
    }
  }

  function updateField<K extends keyof StoreConfig>(field: K, value: StoreConfig[K]) {
    ;(draftConfig.value as Record<string, unknown>)[field] = value
  }

  function resetConfig() {
    draftConfig.value = deepClone(savedConfig.value)
  }

  /**
   * Descarta la config de la tienda anterior al cambiar de tienda. Sin esto,
   * `savedConfig` (que alimenta la moneda de los formatters) y `countryConfig`
   * quedan pegados de la tienda previa: DashboardLayout no se remonta en el
   * switch, así que su `fetchConfig()` de onMounted no vuelve a correr.
   */
  function clearConfig() {
    savedConfig.value = deepClone(DEFAULT_CONFIG)
    draftConfig.value = deepClone(DEFAULT_CONFIG)
    countryConfig.value = null
    currencies.value = []
    isLoaded.value = false
    error.value = null
  }

  return {
    savedConfig,
    draftConfig,
    currencies,
    countries,
    countryConfig,
    isLoading,
    isSaving,
    isUploadingBanner,
    isUploadingAgeGateImage,
    error,
    isLoaded,
    hasChanges,
    currentCurrencySymbol,
    currentCurrencyIso,
    currentDecimales,
    territoryLabels,
    isPeru,
    taxLabel,
    taxRatePercent,
    taxRateOptions,
    resolveTaxPercent,
    taxRegime,
    chargesTax,
    setTaxRegime,
    fetchConfig,
    saveConfig,
    fetchCurrencies,
    fetchCountries,
    fetchCountryConfig,
    uploadBanner,
    deleteBanner,
    uploadAgeGateImage,
    deleteAgeGateImage,
    updateField,
    resetConfig,
    clearConfig
  }
})
