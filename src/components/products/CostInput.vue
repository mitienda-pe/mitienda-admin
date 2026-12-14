<script setup lang="ts">
/**
 * Costo de compra. El valor (v-model) es SIEMPRE sin impuesto — así se guarda
 * desde 2026-12-14 y así lo recalculan las compras (costo promedio).
 *
 * Quien tiene a mano el costo con IGV (el de su factura o ticket) activa
 * "lo tipeo con IGV": el campo muestra y recibe el monto con impuesto y el
 * componente lo convierte. Solo aplica a productos gravados de tiendas que
 * cobran IGV: en Nuevo RUS / sin RUC el costo es lo que se pagó, sin más.
 */
import { computed, ref } from 'vue'
import InputNumber from 'primevue/inputnumber'
import InputSwitch from 'primevue/inputswitch'
import { useFormatters } from '@/composables/useFormatters'
import { useStoreConfigStore } from '@/stores/store-config.store'

const props = withDefaults(
  defineProps<{
    modelValue: number | null | undefined
    /** Producto gravado: el único caso donde el costo trae impuesto. */
    taxable?: boolean
    /** Tasa del producto en %, si difiere de la general. */
    ratePercent?: number | null
    inputId?: string
    small?: boolean
  }>(),
  { taxable: true, ratePercent: null, inputId: 'cost', small: false }
)

const emit = defineEmits<{ 'update:modelValue': [number | null] }>()

const storeConfig = useStoreConfigStore()
const { currencySymbol, formatCurrency } = useFormatters()

const conImpuesto = ref(false)

const factor = computed(() => 1 + (props.ratePercent ?? storeConfig.taxRatePercent) / 100)
const conSwitch = computed(() => props.taxable && storeConfig.chargesTax)
const aplica = computed(() => conSwitch.value && conImpuesto.value)

const shown = computed(() => {
  if (props.modelValue == null) return null
  return aplica.value ? Math.round(props.modelValue * factor.value * 100) / 100 : props.modelValue
})

function onInput(v: number | null) {
  if (v == null) {
    emit('update:modelValue', null)
    return
  }
  emit('update:modelValue', aplica.value ? Math.round((v / factor.value) * 10000) / 10000 : v)
}
</script>

<template>
  <div>
    <InputNumber
      :input-id="inputId"
      :model-value="shown"
      mode="decimal"
      :prefix="`${currencySymbol} `"
      :min="0"
      :min-fraction-digits="2"
      :max-fraction-digits="4"
      class="w-full"
      :input-class="small ? 'p-inputtext-sm w-full' : 'w-full'"
      @update:model-value="onInput"
    />
    <div v-if="conSwitch" class="flex items-center gap-2 mt-1">
      <InputSwitch v-model="conImpuesto" :input-id="`${inputId}-con-impuesto`" />
      <label :for="`${inputId}-con-impuesto`" class="text-xs text-gray-600">
        Lo tipeo con {{ storeConfig.taxLabel }}
      </label>
      <span v-if="conImpuesto && modelValue != null" class="text-xs text-gray-500">
        · se guarda {{ formatCurrency(modelValue) }} sin {{ storeConfig.taxLabel }}
      </span>
    </div>
  </div>
</template>
