<template>
  <div class="bg-white rounded-lg shadow p-6">
    <div class="flex items-start justify-between gap-4">
      <div>
        <h3 class="text-lg font-semibold text-secondary-700">
          Cobrar al cliente la tarifa de {{ courierName }}
        </h3>
        <p class="text-sm text-secondary-500 mt-1">
          En el checkout, el envío a domicilio se cobra con lo que cotiza {{ courierName }} para
          la dirección del cliente, en vez de tu tarifa por distrito. Tus coberturas siguen
          definiendo a dónde repartes, y tu tarifa por distrito queda de respaldo.
        </p>
      </div>
      <InputSwitch
        v-model="form.quote_enabled"
        :disabled="isLoading || !meta?.supported"
        aria-label="Cobrar la tarifa del courier"
      />
    </div>

    <div v-if="isLoading" class="mt-4 text-sm text-secondary-400">
      <i class="pi pi-spin pi-spinner mr-2"></i>Cargando…
    </div>

    <template v-else-if="meta">
      <!-- Avisos de requisitos -->
      <div v-if="!meta.configured" class="mt-4 rounded-lg p-3 bg-yellow-50 border border-yellow-200 text-sm text-yellow-700">
        Primero conecta tu cuenta de {{ courierName }} y guarda la configuración.
      </div>
      <div
        v-else-if="!originReady"
        class="mt-4 rounded-lg p-3 bg-yellow-50 border border-yellow-200 text-sm text-yellow-700"
      >
        Marca en el mapa de "Dirección de origen" el punto de recojo y guarda: {{ courierName }}
        calcula el precio desde ahí.
      </div>
      <div
        v-if="form.quote_enabled && meta.needs_coordinates && meta.mapa_checkout !== 'obligatorio'"
        class="mt-4 rounded-lg p-3 bg-primary-50 border border-primary-200 text-sm text-secondary-700"
      >
        <i class="pi pi-map-marker text-primary mr-1"></i>
        Al guardar, el mapa del checkout pasará a <strong>obligatorio</strong>: sin la ubicación del
        cliente no hay precio que cotizar.
      </div>

      <div v-if="form.quote_enabled" class="mt-6 space-y-6">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Servicio a cotizar</label>
            <Dropdown
              v-model="form.courier_service_code"
              :options="serviceOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Opción de envío del checkout</label>
            <Dropdown
              v-model="form.service_type_id"
              :options="appliesToOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
            <p class="text-xs text-secondary-400 mt-1">
              "Tarifa única" si tu tienda no usa tipos de servicio (Express, Programado, …).
            </p>
          </div>
        </div>

        <!-- Ajuste -->
        <div>
          <label class="block text-sm font-medium text-secondary-700 mb-2">¿Ajustas el precio del courier?</label>
          <SelectButton
            v-model="adjustMode"
            :options="adjustModeOptions"
            optionLabel="label"
            optionValue="value"
            :allowEmpty="false"
          />
          <div v-if="adjustMode !== 'none'" class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                {{ adjustMode === 'surcharge' ? 'Recargo' : 'Subsidio' }} en %
              </label>
              <InputNumber
                v-model="adjustPct"
                suffix=" %"
                :min="0"
                :max="adjustMode === 'surcharge' ? 500 : 100"
                :maxFractionDigits="2"
                class="w-full"
                inputClass="w-full"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                {{ adjustMode === 'surcharge' ? 'Recargo' : 'Subsidio' }} fijo
              </label>
              <InputNumber
                v-model="adjustFixed"
                :prefix="`${currencySymbol} `"
                :min="0"
                :max="1000"
                :minFractionDigits="2"
                :maxFractionDigits="2"
                class="w-full"
                inputClass="w-full"
              />
            </div>
          </div>
          <p v-if="adjustMode === 'subsidy'" class="text-xs text-secondary-400 mt-2">
            Con subsidio tú pagas la diferencia a {{ courierName }}. Un subsidio de 100 % deja el envío gratis.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Redondeo hacia arriba</label>
            <Dropdown
              v-model="form.redondeo"
              :options="roundingOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Cobrar como mínimo</label>
            <InputNumber
              v-model="form.precio_minimo"
              :prefix="`${currencySymbol} `"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              placeholder="Sin mínimo"
              class="w-full"
              inputClass="w-full"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Cobrar como máximo</label>
            <InputNumber
              v-model="form.precio_maximo"
              :prefix="`${currencySymbol} `"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              placeholder="Sin máximo"
              class="w-full"
              inputClass="w-full"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-secondary-700 mb-2">
            Si {{ courierName }} no responde o el cliente no marcó su ubicación
          </label>
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <RadioButton v-model="form.fallback" value="manual" inputId="fallback-manual" />
              <label for="fallback-manual" class="text-sm text-secondary-700">
                Cobrar mi tarifa por distrito (recomendado)
              </label>
            </div>
            <div class="flex items-center gap-2">
              <RadioButton v-model="form.fallback" value="ocultar" inputId="fallback-ocultar" />
              <label for="fallback-ocultar" class="text-sm text-secondary-700">
                No ofrecer envío a domicilio en ese momento
              </label>
            </div>
          </div>
        </div>

        <div class="rounded-lg p-4 bg-secondary-50 text-sm text-secondary-700">
          <strong>Ejemplo:</strong> si {{ courierName }} cobra {{ formatCurrency(EXAMPLE_COURIER) }},
          tu cliente paga <strong>{{ formatCurrency(examplePrice) }}</strong>
          <span v-if="exampleDiff > 0"> (ganas {{ formatCurrency(exampleDiff) }})</span>
          <span v-else-if="exampleDiff < 0" class="text-orange-600">
            (subsidias {{ formatCurrency(-exampleDiff) }} por envío)
          </span>.
        </div>
      </div>

      <div class="flex justify-end mt-6">
        <Button
          label="Guardar"
          icon="pi pi-check"
          :loading="isSaving"
          :disabled="!isDirty || !meta.supported"
          @click="save"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import Dropdown from 'primevue/dropdown'
import InputNumber from 'primevue/inputnumber'
import InputSwitch from 'primevue/inputswitch'
import RadioButton from 'primevue/radiobutton'
import SelectButton from 'primevue/selectbutton'
import { courierProvidersApi } from '@/api/courier-providers.api'
import { shippingServiceTypesApi } from '@/api/shipping.api'
import { useFormatters } from '@/composables/useFormatters'
import type { CourierQuoteConfig, CourierQuoteConfigResponse } from '@/types/courier-provider.types'

const props = defineProps<{
  code: string
  courierName: string
  serviceOptions: Array<{ value: string; label: string }>
  /** Punto de recojo cargado en el formulario (aunque no se haya guardado). */
  originFilled: boolean
}>()

const emit = defineEmits<{
  /** Config en edición, para que el simulador muestre su efecto. */
  'update:draft': [value: CourierQuoteConfig]
}>()

const toast = useToast()
const { formatCurrency, currencySymbol } = useFormatters()

const EXAMPLE_COURIER = 12.4

const meta = ref<CourierQuoteConfigResponse | null>(null)
const isLoading = ref(true)
const isSaving = ref(false)
const serviceTypes = ref<Array<{ service_type_id: number; service_type_nombre: string }>>([])

const form = ref<CourierQuoteConfig>(defaults())
const saved = ref('')

// El ajuste se edita como "recargo / subsidio" + montos positivos; se guarda con signo.
type AdjustMode = 'none' | 'surcharge' | 'subsidy'
const adjustMode = ref<AdjustMode>('none')
const adjustPct = ref<number | null>(0)
const adjustFixed = ref<number | null>(0)

const adjustModeOptions = [
  { label: 'Sin ajuste', value: 'none' },
  { label: 'Recargo', value: 'surcharge' },
  { label: 'Subsidio', value: 'subsidy' },
]

const roundingOptions = computed(() => [
  { label: 'Sin redondeo', value: 0 },
  { label: `A ${formatCurrency(0.1)}`, value: 0.1 },
  { label: `A ${formatCurrency(0.5)}`, value: 0.5 },
  { label: `A ${formatCurrency(1)}`, value: 1 },
])

const appliesToOptions = computed(() => [
  { label: 'Tarifa única', value: null },
  ...serviceTypes.value.map(t => ({ label: t.service_type_nombre, value: t.service_type_id })),
])

const originReady = computed(() => (meta.value?.origin_configured ?? false) || props.originFilled)

function defaults(): CourierQuoteConfig {
  return {
    quote_enabled: false,
    service_type_id: null,
    courier_service_code: props.serviceOptions[0]?.value ?? '1',
    courier_vehicle: null,
    ajuste_pct: 0,
    ajuste_fijo: 0,
    redondeo: 0,
    precio_minimo: null,
    precio_maximo: null,
    fallback: 'manual',
  }
}

// Sincroniza modo + montos positivos → ajuste con signo.
watch([adjustMode, adjustPct, adjustFixed], () => {
  const sign = adjustMode.value === 'subsidy' ? -1 : 1
  const off = adjustMode.value === 'none'
  form.value.ajuste_pct = off ? 0 : sign * Math.abs(adjustPct.value ?? 0)
  form.value.ajuste_fijo = off ? 0 : sign * Math.abs(adjustFixed.value ?? 0)
})

watch(form, value => emit('update:draft', { ...value }), { deep: true })

const isDirty = computed(() => JSON.stringify(form.value) !== saved.value)

function load(config: CourierQuoteConfig) {
  form.value = { ...config }
  const pct = config.ajuste_pct ?? 0
  const fixed = config.ajuste_fijo ?? 0
  adjustMode.value = pct < 0 || fixed < 0 ? 'subsidy' : (pct > 0 || fixed > 0 ? 'surcharge' : 'none')
  adjustPct.value = Math.abs(pct)
  adjustFixed.value = Math.abs(fixed)
  saved.value = JSON.stringify(form.value)
}

/** Mismo cálculo que PriceAdjustment.php en el API. */
function adjust(courier: number, c: CourierQuoteConfig): number {
  let price = courier * (1 + c.ajuste_pct / 100) + c.ajuste_fijo
  if (c.precio_minimo !== null && price < c.precio_minimo) price = c.precio_minimo
  if (c.precio_maximo !== null && price > c.precio_maximo) price = c.precio_maximo
  price = Math.max(0, price)
  if (c.redondeo > 0 && price > 0) {
    price = Math.ceil(Number((price / c.redondeo).toFixed(6))) * c.redondeo
  }
  return Math.round(price * 100) / 100
}

const examplePrice = computed(() => adjust(EXAMPLE_COURIER, form.value))
const exampleDiff = computed(() => Math.round((examplePrice.value - EXAMPLE_COURIER) * 100) / 100)

async function fetchAll() {
  isLoading.value = true
  try {
    const [config, types] = await Promise.all([
      courierProvidersApi.getQuoteConfig(props.code),
      shippingServiceTypesApi.getAll().catch(() => ({ data: [] as any[] })),
    ])
    meta.value = config
    serviceTypes.value = (types.data || []) as any[]
    load(config.config)
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || 'No se pudo cargar la configuración del checkout',
      life: 5000,
    })
  } finally {
    isLoading.value = false
  }
}

async function save() {
  isSaving.value = true
  try {
    const result = await courierProvidersApi.saveQuoteConfig(props.code, form.value)
    load(result.config)
    if (meta.value) {
      meta.value.mapa_checkout = result.mapa_checkout
      meta.value.config = result.config
    }
    toast.add({
      severity: 'success',
      summary: 'Guardado',
      detail: result.map_forced
        ? 'Listo. El mapa del checkout ahora es obligatorio.'
        : 'Configuración del checkout guardada',
      life: 4000,
    })
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'No se pudo guardar',
      detail: err.response?.data?.messages?.error || 'Error al guardar',
      life: 6000,
    })
  } finally {
    isSaving.value = false
  }
}

/** La pantalla del courier vuelve a pedir esto después de guardar su origen. */
defineExpose({ refresh: fetchAll })

onMounted(fetchAll)
</script>
