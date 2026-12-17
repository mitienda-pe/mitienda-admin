<script setup lang="ts">
import { ref, watch } from 'vue'
import Dropdown from 'primevue/dropdown'
import Calendar from 'primevue/calendar'
import Button from 'primevue/button'
import type { OrderStatus } from '@/types/order.types'

export type BilledFilter = 'all' | '1' | '0'

export interface OrderFiltersData {
  status: OrderStatus | 'all' | 'with_balance' | 'service_pending'
  dateFrom: Date | null
  dateTo: Date | null
  billed: BilledFilter
}

const props = defineProps<{
  modelValue: OrderFiltersData
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: OrderFiltersData): void
  (e: 'clear'): void
}>()

const localFilters = ref<OrderFiltersData>({ ...props.modelValue })

// El padre también cambia filtros (p. ej. el atajo "Ver solo los servicios por
// atender"); sin esto el desplegable seguiría mostrando el valor anterior.
watch(() => props.modelValue, (value) => {
  localFilters.value = { ...value }
})

// Solo estados de PAGO (no estados de envío).
// "Todos los estados" trae todo menos el 9 = Creado, que es el carrito
// abandonado en la pasarela y no una venta.
const statusOptions = [
  { label: 'Todos los estados', value: 'all' },
  { label: 'Pendiente', value: 'pending' },       // 2
  // Pendientes con abonos registrados: lo que todavía le deben a la tienda.
  { label: 'Con saldo por cobrar', value: 'with_balance' },
  // Pagados que son solo de servicios y nadie marcó como atendidos.
  { label: 'Servicios por atender', value: 'service_pending' },
  // 9: pagos asíncronos (PagoEfectivo, agentes) que se cobran después del
  // checkout. El listado los esconde por defecto; este filtro es la única
  // forma de revisarlos sin buscarlos uno por uno.
  { label: 'Sin pago iniciado', value: 'created' }, // 9
  { label: 'Pagado', value: 'paid' },             // 1
  { label: 'Rechazado', value: 'cancelled' },     // 0
  { label: 'Anulado', value: 'voided' },          // 4
  { label: 'Expirado', value: 'expired' },        // 12
  { label: 'Contracargo', value: 'chargeback' },  // 13
  { label: 'Reembolsado', value: 'refunded' }     // 14
]

const billedOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Facturado', value: '1' },
  { label: 'No facturado', value: '0' }
]

const handleFilterChange = () => {
  emit('update:modelValue', { ...localFilters.value })
}

const handleClear = () => {
  localFilters.value = {
    status: 'all',
    dateFrom: null,
    dateTo: null,
    billed: 'all'
  }
  emit('clear')
}

const activeFiltersCount = () =>
  [
    localFilters.value.status !== 'all',
    localFilters.value.dateFrom !== null,
    localFilters.value.dateTo !== null,
    localFilters.value.billed !== 'all'
  ].filter(Boolean).length

const hasActiveFilters = () => activeFiltersCount() > 0

// En móvil los cuatro filtros ocupaban la pantalla entera antes del primer
// pedido: arrancan plegados detrás de un botón. En md+ siempre visibles.
const expandedOnMobile = ref(false)
</script>

<template>
  <!-- Layout horizontal en desktop, vertical en móvil -->
  <div class="bg-white border border-gray-200 rounded-lg p-3 md:p-4">
    <button
      type="button"
      class="md:hidden w-full flex items-center justify-between text-sm font-medium text-gray-700"
      :aria-expanded="expandedOnMobile"
      @click="expandedOnMobile = !expandedOnMobile"
    >
      <span class="flex items-center gap-2">
        <i class="pi pi-filter"></i>
        Filtros
        <span
          v-if="hasActiveFilters()"
          class="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 text-xs font-semibold text-white bg-primary rounded-full"
        >
          {{ activeFiltersCount() }}
        </span>
      </span>
      <i :class="expandedOnMobile ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" class="text-xs"></i>
    </button>
    <div
      class="md:flex flex-col md:flex-row md:items-end gap-4 mt-3 md:mt-0"
      :class="expandedOnMobile ? 'flex' : 'hidden'"
    >
      <!-- Estado -->
      <div class="flex-1">
        <label class="block text-sm font-medium text-gray-700 mb-2">Estado de Pago</label>
        <Dropdown
          v-model="localFilters.status"
          :options="statusOptions"
          option-label="label"
          option-value="value"
          placeholder="Seleccionar estado"
          class="w-full"
          @change="handleFilterChange"
        />
      </div>

      <!-- Facturación -->
      <div class="flex-1">
        <label class="block text-sm font-medium text-gray-700 mb-2">Facturación</label>
        <Dropdown
          v-model="localFilters.billed"
          :options="billedOptions"
          option-label="label"
          option-value="value"
          placeholder="Seleccionar"
          class="w-full"
          @change="handleFilterChange"
        />
      </div>

      <!-- Fecha desde -->
      <div class="flex-1">
        <label class="block text-sm font-medium text-gray-700 mb-2">Fecha desde</label>
        <Calendar
          v-model="localFilters.dateFrom"
          placeholder="Seleccionar fecha"
          date-format="dd/mm/yy"
          show-icon
          :max-date="localFilters.dateTo || new Date()"
          class="w-full"
          @date-select="handleFilterChange"
        />
      </div>

      <!-- Fecha hasta -->
      <div class="flex-1">
        <label class="block text-sm font-medium text-gray-700 mb-2">Fecha hasta</label>
        <Calendar
          v-model="localFilters.dateTo"
          placeholder="Seleccionar fecha"
          date-format="dd/mm/yy"
          show-icon
          :min-date="localFilters.dateFrom || undefined"
          :max-date="new Date()"
          class="w-full"
          @date-select="handleFilterChange"
        />
      </div>

      <!-- Botón limpiar -->
      <div>
        <Button
          v-if="hasActiveFilters()"
          label="Limpiar"
          icon="pi pi-filter-slash"
          outlined
          @click="handleClear"
        />
      </div>
    </div>
  </div>
</template>
