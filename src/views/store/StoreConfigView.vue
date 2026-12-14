<script setup lang="ts">
import { onMounted, computed, watch, ref } from 'vue'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { useStoreInfoStore } from '@/stores/store-info.store'
import { IMAGE_VALIDATION_RULES } from '@/config/image-validation.config'
import { UnsavedChangesBar } from '@/components/ui'
import BrandingUploader from '@/components/appearance/BrandingUploader.vue'
import StoreScheduleEditor from '@/components/store/StoreScheduleEditor.vue'
import TaxRegimeSetting from '@/components/store/TaxRegimeSetting.vue'
import InputSwitch from 'primevue/inputswitch'
import InputNumber from 'primevue/inputnumber'
import Dropdown from 'primevue/dropdown'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import type { StoreScheduleDay, CheckoutMapMode } from '@/types/store.types'

const store = useStoreConfigStore()
const storeInfoStore = useStoreInfoStore()
const toast = useToast()

const whatsappConsultaDraft = ref<number>(0)
const whatsappConsultaEnabled = computed<boolean>({
  get: () => whatsappConsultaDraft.value === 1,
  set: (val) => { whatsappConsultaDraft.value = val ? 1 : 0 }
})
const whatsappConsultaChanged = computed(() => {
  const saved = Number(storeInfoStore.info?.tienda_sw_consulta_whatsapp ?? 0) === 1 ? 1 : 0
  return saved !== whatsappConsultaDraft.value
})

const bannerRules = IMAGE_VALIDATION_RULES.storeDisabledBanner
const ageGateImageRules = IMAGE_VALIDATION_RULES.ageGateImage

const DEFAULT_SCHEDULE: StoreScheduleDay[] = [
  { day: 'lunes', active: true, open: '09:00', close: '18:00' },
  { day: 'martes', active: true, open: '09:00', close: '18:00' },
  { day: 'miercoles', active: true, open: '09:00', close: '18:00' },
  { day: 'jueves', active: true, open: '09:00', close: '18:00' },
  { day: 'viernes', active: true, open: '09:00', close: '18:00' },
  { day: 'sabado', active: true, open: '09:00', close: '13:00' },
  { day: 'domingo', active: false, open: '09:00', close: '13:00' }
]

const schedule = computed<StoreScheduleDay[]>({
  get() {
    const json = store.draftConfig.tiendageneral_json_horarioActivo
    if (json) {
      try {
        return JSON.parse(json)
      } catch {
        return DEFAULT_SCHEDULE
      }
    }
    return DEFAULT_SCHEDULE
  },
  set(val: StoreScheduleDay[]) {
    store.updateField('tiendageneral_json_horarioActivo', JSON.stringify(val))
  }
})

const isStoreActive = computed({
  get: () => store.draftConfig.sw_tienda_visible === 1,
  set: (val: boolean) => store.updateField('sw_tienda_visible', val ? 1 : 0)
})

const isScheduleEnabled = computed({
  get: () => store.draftConfig.tiendageneral_sw_horarioActivo === 1,
  set: (val: boolean) => {
    store.updateField('tiendageneral_sw_horarioActivo', val ? 1 : 0)
    if (val && !store.draftConfig.tiendageneral_json_horarioActivo) {
      store.updateField('tiendageneral_json_horarioActivo', JSON.stringify(DEFAULT_SCHEDULE))
    }
  }
})

const isSoloBoletaEnabled = computed({
  get: () => store.draftConfig.tiendageneral_sw_solo_boleta === 1,
  set: (val: boolean) => store.updateField('tiendageneral_sw_solo_boleta', val ? 1 : 0)
})

const isDocumentValidationEnabled = computed({
  get: () => store.draftConfig.tiendageneral_sw_validar_documento === 1,
  set: (val: boolean) => store.updateField('tiendageneral_sw_validar_documento', val ? 1 : 0)
})

const isAgeVerificationEnabled = computed({
  get: () => store.draftConfig.tiendageneral_sw_verificacion_edad === 1,
  set: (val: boolean) => store.updateField('tiendageneral_sw_verificacion_edad', val ? 1 : 0)
})

const isLotsEnabled = computed({
  get: () => store.draftConfig.tiendageneral_sw_lotes === 1,
  set: (val: boolean) => store.updateField('tiendageneral_sw_lotes', val ? 1 : 0)
})

const isPurchaseLimitEnabled = computed({
  get: () => store.draftConfig.sw_limitarproducto === 1,
  set: (val: boolean) => store.updateField('sw_limitarproducto', val ? 1 : 0)
})

const lotsStrategy = computed({
  get: () => store.draftConfig.tiendageneral_lote_estrategia || 'fefo',
  set: (val: string) => store.updateField('tiendageneral_lote_estrategia', val)
})

const checkoutMapMode = computed({
  get: () => store.draftConfig.tiendageneral_mapa_checkout || 'opcional',
  set: (val: CheckoutMapMode) => store.updateField('tiendageneral_mapa_checkout', val)
})

const CHECKOUT_MAP_OPTIONS = [
  {
    value: 'oculto',
    label: 'No pedir ubicación',
    description: 'El mapa no aparece en el checkout.'
  },
  {
    value: 'opcional',
    label: 'Opcional (recomendado)',
    description: 'El comprador ve un botón para abrir el mapa si quiere marcar su ubicación.'
  },
  {
    value: 'visible',
    label: 'Siempre visible',
    description: 'El mapa aparece abierto, pero el comprador puede continuar sin marcarlo.'
  },
  {
    value: 'obligatorio',
    label: 'Obligatorio',
    description: 'Sin ubicación marcada no se puede confirmar el pedido. Solo aplica a envío a domicilio.'
  }
]

const LOTS_STRATEGY_OPTIONS = [
  { value: 'fefo', label: 'FEFO — vence primero, sale primero', description: 'Descuenta primero el lote que vence antes. Ideal para perecibles.' },
  { value: 'fifo', label: 'FIFO — primero en entrar, primero en salir', description: 'Descuenta primero el lote más antiguo (por fecha de producción o ingreso).' }
]

const STORE_TYPE_OPTIONS = [
  {
    value: 0,
    label: 'Abierta sin registro',
    description: 'Cualquier visitante puede comprar sin crear cuenta'
  },
  {
    value: 1,
    label: 'Abierta con registro obligatorio',
    description: 'Requiere crear cuenta para poder comprar'
  },
  {
    value: 2,
    label: 'Cerrada',
    description: 'Solo usuarios registrados pueden ver y comprar'
  }
]

// Initialize schedule JSON when enabling for first time
watch(isScheduleEnabled, val => {
  if (val && !store.draftConfig.tiendageneral_json_horarioActivo) {
    store.updateField('tiendageneral_json_horarioActivo', JSON.stringify(DEFAULT_SCHEDULE))
  }
})

async function save() {
  const promises: Promise<unknown>[] = []
  if (store.hasChanges) {
    promises.push(store.saveConfig())
  }
  if (whatsappConsultaChanged.value) {
    promises.push(storeInfoStore.saveInfo({ tienda_sw_consulta_whatsapp: whatsappConsultaDraft.value }))
  }
  if (promises.length === 0) return

  try {
    const results = await Promise.all(promises)
    const configFailed = store.hasChanges && results[0] === false
    if (configFailed) {
      toast.add({ severity: 'error', summary: 'Error', detail: store.error, life: 5000 })
      return
    }
    toast.add({ severity: 'success', summary: 'Configuración guardada', life: 3000 })
  } catch (err: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: err?.message || 'Error al guardar', life: 5000 })
  }
}

async function handleBannerUpload(file: File) {
  const ok = await store.uploadBanner(file)
  if (ok) {
    toast.add({ severity: 'success', summary: 'Banner actualizado', life: 3000 })
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: store.error, life: 5000 })
  }
}

async function handleBannerDelete() {
  const ok = await store.deleteBanner()
  if (ok) {
    toast.add({ severity: 'success', summary: 'Banner eliminado', life: 3000 })
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: store.error, life: 5000 })
  }
}

async function handleAgeGateImageUpload(file: File) {
  const ok = await store.uploadAgeGateImage(file)
  if (ok) {
    toast.add({ severity: 'success', summary: 'Imagen actualizada', life: 3000 })
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: store.error, life: 5000 })
  }
}

async function handleAgeGateImageDelete() {
  const ok = await store.deleteAgeGateImage()
  if (ok) {
    toast.add({ severity: 'success', summary: 'Imagen eliminada', life: 3000 })
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: store.error, life: 5000 })
  }
}

onMounted(() => {
  Promise.all([
    store.fetchConfig(),
    store.fetchCurrencies(),
    store.fetchCountries(),
    store.fetchCountryConfig(),
    storeInfoStore.fetchInfo()
  ])
})

watch(
  () => storeInfoStore.info?.tienda_sw_consulta_whatsapp,
  (val) => {
    whatsappConsultaDraft.value = Number(val) === 1 ? 1 : 0
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-3xl font-bold text-secondary">Configuración</h1>
        <p class="text-sm text-secondary-500 mt-1">
          Idioma, moneda, límites de compra y estado de la tienda
        </p>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="store.isLoading" class="flex justify-center py-20">
      <ProgressSpinner />
    </div>

    <!-- Content -->
    <div v-else class="space-y-6">
      <!-- Card 1: General -->
      <div class="bg-white rounded-lg shadow p-6">
        <h2 class="text-lg font-semibold text-secondary mb-4 flex items-center gap-2">
          <i class="pi pi-globe text-primary" />
          General
        </h2>

        <div class="space-y-5">
          <!-- Idioma -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">Idioma</label>
            <div class="flex gap-4">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="idioma"
                  value="spanish"
                  :checked="store.draftConfig.tiendageneral_idioma === 'spanish'"
                  class="text-primary focus:ring-primary"
                  @change="store.updateField('tiendageneral_idioma', 'spanish')"
                />
                <span class="text-sm text-gray-700">Español</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="idioma"
                  value="english"
                  :checked="store.draftConfig.tiendageneral_idioma === 'english'"
                  class="text-primary focus:ring-primary"
                  @change="store.updateField('tiendageneral_idioma', 'english')"
                />
                <span class="text-sm text-gray-700">Inglés</span>
              </label>
            </div>
          </div>

          <hr class="border-gray-100" />

          <!-- Moneda -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">Moneda</label>
            <div class="flex flex-wrap gap-4">
              <label
                v-for="currency in store.currencies"
                :key="currency.moneda_id"
                class="flex items-center gap-2 cursor-pointer"
              >
                <input
                  type="radio"
                  name="moneda"
                  :value="currency.moneda_id"
                  :checked="store.draftConfig.moneda_id === currency.moneda_id"
                  class="text-primary focus:ring-primary"
                  @change="store.updateField('moneda_id', currency.moneda_id)"
                />
                <span class="text-sm text-gray-700">
                  {{ currency.moneda_nombre }} ({{ currency.moneda_simbolo }})
                </span>
              </label>
            </div>
          </div>

          <hr class="border-gray-100" />

          <!-- País -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">
              País predeterminado
            </label>
            <Dropdown
              :modelValue="store.draftConfig.tiendageneral_paisorigen"
              :options="store.countries"
              optionLabel="name"
              optionValue="id"
              placeholder="Selecciona un país"
              class="w-full md:w-80"
              @update:modelValue="store.updateField('tiendageneral_paisorigen', $event)"
            />
          </div>

          <hr class="border-gray-100" />

          <!-- ¿Cobra IGV? Se guarda solo: mueve costos -->
          <TaxRegimeSetting />
        </div>
      </div>

      <!-- Card 2: Compras -->
      <div class="bg-white rounded-lg shadow p-6">
        <h2 class="text-lg font-semibold text-secondary mb-4 flex items-center gap-2">
          <i class="pi pi-shopping-cart text-primary" />
          Compras
        </h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- Compra mínima -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">
              Compra mínima
            </label>
            <p class="text-xs text-gray-400 mb-2">
              Monto mínimo para realizar un pedido. Dejar vacío para no aplicar.
            </p>
            <InputNumber
              :modelValue="store.draftConfig.tiendageneral_montominimo"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              :min="0"
              :prefix="store.currentCurrencySymbol + ' '"
              placeholder="Sin mínimo"
              class="w-full"
              @update:modelValue="store.updateField('tiendageneral_montominimo', $event)"
            />
          </div>

          <!-- Compra máxima -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">
              Compra máxima
            </label>
            <p class="text-xs text-gray-400 mb-2">
              Monto máximo permitido por pedido.
            </p>
            <InputNumber
              :modelValue="store.draftConfig.tiendageneral_montomaximo"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              :min="0"
              :prefix="store.currentCurrencySymbol + ' '"
              placeholder="100,000.00"
              class="w-full"
              @update:modelValue="store.updateField('tiendageneral_montomaximo', $event)"
            />
          </div>
        </div>

        <!-- Solo Boleta de Venta -->
        <div class="mt-6 pt-6 border-t border-gray-100">
          <div class="flex items-center justify-between">
            <div>
              <label class="text-sm font-medium text-secondary-700">Solo emito Boleta de Venta</label>
              <p class="text-xs text-gray-400 mt-0.5">
                Oculta la opción de factura (RUC) en el checkout. Actívalo si tu negocio no emite facturas electrónicas.
              </p>
            </div>
            <InputSwitch v-model="isSoloBoletaEnabled" />
          </div>
        </div>

        <!-- Validación obligatoria de documento -->
        <div class="mt-6 pt-6 border-t border-gray-100">
          <div class="flex items-center justify-between">
            <div>
              <label class="text-sm font-medium text-secondary-700">Exigir documento validado</label>
              <p class="text-xs text-gray-400 mt-0.5">
                Bloquea la compra si el DNI o RUC no se encuentra en RENIEC/SUNAT. Desactivado, el comprador
                completa sus datos a mano cuando el documento no aparece.
              </p>
            </div>
            <InputSwitch v-model="isDocumentValidationEnabled" />
          </div>
          <div v-if="isDocumentValidationEnabled" class="space-y-4 mt-4 pl-1">
            <div class="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              El Carné de Extranjería y el Pasaporte no se pueden consultar, así que quedan exentos.
              Si RENIEC/SUNAT no responde, la compra continúa para no frenar tus ventas.
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-2">
                Mensaje cuando no se puede validar
              </label>
              <p class="text-xs text-gray-400 mb-2">
                Se muestra en el checkout junto al botón de continuar. Dejar vacío para usar el mensaje predeterminado.
              </p>
              <textarea
                :value="store.draftConfig.tiendageneral_texto_validacion_documento ?? ''"
                rows="2"
                maxlength="500"
                class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                placeholder="No pudimos validar tu número de documento. Por favor comunícate con nosotros para ayudarte."
                @input="store.updateField('tiendageneral_texto_validacion_documento', ($event.target as HTMLTextAreaElement).value || null)"
              />
            </div>
          </div>
        </div>

        <!-- Mapa de ubicación en el checkout -->
        <div class="mt-6 pt-6 border-t border-gray-100">
          <label class="text-sm font-medium text-secondary-700">Ubicación en el mapa</label>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">
            Permite que el comprador marque en un mapa el punto exacto de entrega. Las coordenadas
            quedan guardadas en el pedido y sirven para planificar rutas de reparto.
          </p>
          <Dropdown
            v-model="checkoutMapMode"
            :options="CHECKOUT_MAP_OPTIONS"
            option-label="label"
            option-value="value"
            class="w-full"
          >
            <template #option="{ option }">
              <div>
                <div class="text-sm font-medium">{{ option.label }}</div>
                <div class="text-xs text-gray-400">{{ option.description }}</div>
              </div>
            </template>
          </Dropdown>
          <div
            v-if="checkoutMapMode === 'obligatorio'"
            class="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 mt-3"
          >
            Solo se exige en envío a domicilio: en recojo en tienda no se pide la ubicación.
            Si tus compradores tienen direcciones guardadas sin coordenadas, se les pedirá marcarlas
            antes de comprar.
          </div>
        </div>
      </div>

      <!-- Card 3: Estado de la Tienda -->
      <div class="bg-white rounded-lg shadow p-6">
        <h2 class="text-lg font-semibold text-secondary mb-4 flex items-center gap-2">
          <i class="pi pi-shop text-primary" />
          Estado de la Tienda
        </h2>

        <div class="space-y-6">
          <!-- Tipo de tienda -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-3">
              Tipo de tienda
            </label>
            <div class="space-y-3">
              <label
                v-for="option in STORE_TYPE_OPTIONS"
                :key="option.value"
                class="flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors"
                :class="
                  store.draftConfig.sw_logincliente === option.value
                    ? 'border-primary bg-primary/5'
                    : 'border-gray-200 hover:border-gray-300'
                "
              >
                <input
                  type="radio"
                  name="tipoTienda"
                  :value="option.value"
                  :checked="store.draftConfig.sw_logincliente === option.value"
                  class="mt-0.5 text-primary focus:ring-primary"
                  @change="store.updateField('sw_logincliente', option.value)"
                />
                <div>
                  <span class="text-sm font-medium text-gray-700">{{ option.label }}</span>
                  <p class="text-xs text-gray-400 mt-0.5">{{ option.description }}</p>
                </div>
              </label>
            </div>
          </div>

          <hr class="border-gray-100" />

          <!-- Estado activa/inactiva -->
          <div class="flex items-center justify-between">
            <div>
              <label class="text-sm font-medium text-secondary-700">Estado</label>
              <p class="text-xs text-gray-400 mt-0.5">
                {{ isStoreActive ? 'La tienda está activa y visible' : 'La tienda está temporalmente fuera de servicio' }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span
                class="text-xs font-medium px-2 py-0.5 rounded-full"
                :class="isStoreActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'"
              >
                {{ isStoreActive ? 'Activa' : 'Inactiva' }}
              </span>
              <InputSwitch v-model="isStoreActive" />
            </div>
          </div>

          <!-- Banner tienda desactivada -->
          <div v-if="!isStoreActive">
            <BrandingUploader
              :currentUrl="store.draftConfig.tiendageneral_banner_desactivado_url"
              :isUploading="store.isUploadingBanner"
              :rules="bannerRules"
              label="Banner de tienda desactivada"
              hint="Se muestra cuando la tienda está desactivada. JPG, PNG o WebP."
              @upload="handleBannerUpload"
              @delete="handleBannerDelete"
            />
          </div>

          <hr class="border-gray-100" />

          <!-- Horario -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <label class="text-sm font-medium text-secondary-700">Horario de atención</label>
                <p class="text-xs text-gray-400 mt-0.5">
                  Establece los horarios en que tu tienda está disponible
                </p>
              </div>
              <InputSwitch v-model="isScheduleEnabled" />
            </div>
            <StoreScheduleEditor
              v-if="isScheduleEnabled"
              :schedule="schedule"
              @update:schedule="schedule = $event"
            />
          </div>

          <hr class="border-gray-100" />

          <!-- Verificación de edad -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <label class="text-sm font-medium text-secondary-700">Verificación de edad</label>
                <p class="text-xs text-gray-400 mt-0.5">
                  Solicita confirmación de mayoría de edad antes de acceder a la tienda
                </p>
              </div>
              <InputSwitch v-model="isAgeVerificationEnabled" />
            </div>
            <div v-if="isAgeVerificationEnabled" class="space-y-4 mt-3 pl-1">
              <div>
                <label class="block text-sm font-medium text-secondary-700 mb-2">
                  Edad mínima
                </label>
                <InputNumber
                  :modelValue="store.draftConfig.tiendageneral_edad_minima"
                  :min="1"
                  :max="99"
                  suffix=" años"
                  class="w-full md:w-48"
                  @update:modelValue="store.updateField('tiendageneral_edad_minima', $event ?? 18)"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-secondary-700 mb-2">
                  Mensaje personalizado
                </label>
                <p class="text-xs text-gray-400 mb-2">
                  Se muestra al visitante antes de ingresar a la tienda. Dejar vacío para usar el mensaje predeterminado.
                </p>
                <textarea
                  :value="store.draftConfig.tiendageneral_texto_verificacion_edad ?? ''"
                  rows="2"
                  maxlength="500"
                  class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary"
                  placeholder="Debes ser mayor de edad para acceder a esta tienda."
                  @input="store.updateField('tiendageneral_texto_verificacion_edad', ($event.target as HTMLTextAreaElement).value || null)"
                />
              </div>
              <div>
                <BrandingUploader
                  :currentUrl="store.draftConfig.tiendageneral_imagen_verificacion_edad"
                  :isUploading="store.isUploadingAgeGateImage"
                  :rules="ageGateImageRules"
                  label="Imagen de advertencia (opcional)"
                  hint="Rótulo legal que se muestra en el aviso, p. ej. el de Indecopi para productos con nicotina o alcohol. Se guarda al subirla. JPG, PNG o WebP."
                  @upload="handleAgeGateImageUpload"
                  @delete="handleAgeGateImageDelete"
                />
              </div>
            </div>
          </div>

          <hr class="border-gray-100" />

          <!-- Pedir por WhatsApp -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <label class="text-sm font-medium text-secondary-700">Pedir por WhatsApp en la ficha de producto</label>
                <p class="text-xs text-gray-400 mt-0.5">
                  Agrega un botón en cada producto que abre WhatsApp con un mensaje prellenado (nombre, SKU y precio).
                </p>
              </div>
              <InputSwitch
                v-model="whatsappConsultaEnabled"
                :disabled="!storeInfoStore.info?.tienda_whatsapp"
              />
            </div>
            <p v-if="!storeInfoStore.info?.tienda_whatsapp" class="text-xs text-amber-600 mt-1">
              Configura primero un número de WhatsApp en <em>Información de tienda</em> para poder activar esta opción.
            </p>
          </div>

          <hr class="border-gray-100" />

          <!-- Control de inventario por lotes / vencimiento -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <label class="text-sm font-medium text-secondary-700">Control por lotes y vencimiento</label>
                <p class="text-xs text-gray-400 mt-0.5">
                  Para productos perecibles: registra lotes con fecha de caducidad y agota primero los que vencen antes.
                  Actívalo aquí y luego marca cada producto en su ficha.
                </p>
              </div>
              <InputSwitch v-model="isLotsEnabled" />
            </div>
            <div v-if="isLotsEnabled" class="space-y-3 mt-3 pl-1">
              <div>
                <label class="block text-sm font-medium text-secondary-700 mb-1">Estrategia de consumo</label>
                <Dropdown
                  v-model="lotsStrategy"
                  :options="LOTS_STRATEGY_OPTIONS"
                  option-label="label"
                  option-value="value"
                  class="w-full"
                >
                  <template #option="{ option }">
                    <div>
                      <div class="text-sm font-medium">{{ option.label }}</div>
                      <div class="text-xs text-gray-400">{{ option.description }}</div>
                    </div>
                  </template>
                </Dropdown>
                <p class="text-xs text-gray-400 mt-1">
                  En ambos modos se bloquea la venta de lotes vencidos. La estrategia solo decide el orden de consumo.
                </p>
              </div>
            </div>
          </div>

          <hr class="border-gray-100" />

          <!-- Límite de compra por producto -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <label class="text-sm font-medium text-secondary-700">Límite de compra por producto</label>
                <p class="text-xs text-gray-400 mt-0.5">
                  Permite fijar cuántas unidades como máximo puede llevar un comprador de cada producto.
                  Actívalo aquí y luego define el tope en la ficha de cada producto (0 = sin límite).
                </p>
              </div>
              <InputSwitch v-model="isPurchaseLimitEnabled" />
            </div>
            <p v-if="isPurchaseLimitEnabled" class="text-xs text-gray-400 mt-1">
              Solo aplica a la tienda virtual. Las ventas del POS no tienen tope.
            </p>
          </div>
        </div>
      </div>

    </div>

    <UnsavedChangesBar
      :dirty="store.hasChanges || whatsappConsultaChanged"
      :loading="store.isSaving || storeInfoStore.isSaving"
      save-label="Guardar configuración"
      @save="save"
    />
  </div>
</template>
