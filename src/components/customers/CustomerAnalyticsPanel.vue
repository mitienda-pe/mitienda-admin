<template>
  <div v-if="loading" class="bg-white rounded-lg shadow-sm flex justify-center py-8">
    <ProgressSpinner style="width: 40px; height: 40px" />
  </div>
  <div v-else-if="analytics" class="space-y-4">
    <!-- Scorecards del cliente -->
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
      <MetricsCard
        title="Antigüedad"
        :value="tenureLabel"
        :subtitle="firstContactLabel"
        icon="pi-calendar"
        icon-color="primary"
      />
      <MetricsCard
        title="Última compra"
        :value="recencyLabel"
        :subtitle="analytics.status.label"
        :icon="statusIcon"
        :icon-color="statusColor"
      />
      <MetricsCard
        title="Pedidos"
        :value="String(analytics.orders_count)"
        :subtitle="cadenceLabel"
        icon="pi-shopping-cart"
        icon-color="info"
      />
      <MetricsCard
        title="Total gastado"
        :value="formatCurrency(analytics.total_spent_net)"
        subtitle="Neto, sin IGV"
        icon="pi-wallet"
        icon-color="success"
      />
      <MetricsCard
        title="Ticket promedio"
        :value="formatCurrency(analytics.avg_ticket_net)"
        subtitle="Neto, sin IGV"
        icon="pi-receipt"
        icon-color="primary"
      />
    </div>

    <!-- Compras por mes + productos preferidos -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2">
        <CustomerMonthlyChart :data="analytics.monthly_orders" />
      </div>
      <div class="bg-white rounded-lg shadow-sm p-4">
        <h3 class="text-lg font-semibold text-secondary mb-4">Productos que más compra</h3>
        <div
          v-if="analytics.top_products.length === 0"
          class="flex items-center justify-center h-64 text-secondary-400"
        >
          Sin datos
        </div>
        <ul v-else class="space-y-3">
          <li
            v-for="(p, i) in analytics.top_products"
            :key="p.id"
            class="flex items-center gap-3"
          >
            <span
              class="w-6 h-6 rounded-full bg-primary-50 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0"
            >
              {{ i + 1 }}
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-gray-900 truncate">{{ p.name }}</p>
              <p class="text-xs text-gray-500">
                {{ p.units }} {{ p.units === 1 ? 'unidad' : 'unidades' }} · {{ formatCurrency(p.net) }}
              </p>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import ProgressSpinner from 'primevue/progressspinner'
import MetricsCard from '@/components/dashboard/MetricsCard.vue'
import CustomerMonthlyChart from './CustomerMonthlyChart.vue'
import { customersApi } from '@/api/customers.api'
import { useFormatters } from '@/composables/useFormatters'
import type { CustomerDetailAnalytics } from '@/types/customer-analytics.types'

type IconColor = 'primary' | 'success' | 'warning' | 'danger' | 'info'

interface Props {
  customerId: number
}

const props = defineProps<Props>()
const { formatCurrency, formatDate } = useFormatters()

const analytics = ref<CustomerDetailAnalytics | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    const res = await customersApi.getCustomerAnalytics(props.customerId)
    if (res.success && res.data) {
      analytics.value = res.data
    }
  } catch {
    // Silencioso: la ficha sigue mostrando el resto de la información.
  } finally {
    loading.value = false
  }
})

// Humaniza una cantidad de días en años/meses/días.
function humanizeDuration(days: number | null): string {
  if (days === null) return '—'
  if (days < 1) return 'Hoy'
  if (days < 30) return `${days} ${days === 1 ? 'día' : 'días'}`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} ${months === 1 ? 'mes' : 'meses'}`
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  const yearPart = `${years} ${years === 1 ? 'año' : 'años'}`
  return remMonths > 0 ? `${yearPart} ${remMonths} ${remMonths === 1 ? 'mes' : 'meses'}` : yearPart
}

const tenureLabel = computed(() => humanizeDuration(analytics.value?.tenure_days ?? null))

const firstContactLabel = computed(() => {
  const a = analytics.value
  if (!a) return ''
  const anchor = a.first_contact || a.first_order_date
  return anchor ? `Desde ${formatDate(anchor)}` : ''
})

const recencyLabel = computed(() => {
  const a = analytics.value
  if (!a || a.recency_days === null) return 'Sin compras'
  return a.recency_days < 1 ? 'Hoy' : `Hace ${humanizeDuration(a.recency_days)}`
})

const cadenceLabel = computed(() => {
  const a = analytics.value
  if (!a) return ''
  if (a.avg_days_between_orders === null) {
    return a.orders_count === 1 ? 'Una sola compra' : ''
  }
  const d = a.avg_days_between_orders
  if (d < 14) return `Compra cada ~${d} ${d === 1 ? 'día' : 'días'}`
  if (d < 60) {
    const weeks = Math.round(d / 7)
    return `Compra cada ~${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
  }
  const months = Math.round(d / 30)
  return `Compra cada ~${months} ${months === 1 ? 'mes' : 'meses'}`
})

const STATUS_META: Record<string, { icon: string; color: IconColor }> = {
  activo: { icon: 'pi-check-circle', color: 'success' },
  en_riesgo: { icon: 'pi-exclamation-triangle', color: 'warning' },
  dormido: { icon: 'pi-moon', color: 'danger' },
  sin_compras: { icon: 'pi-minus-circle', color: 'info' }
}

const statusIcon = computed(
  () => STATUS_META[analytics.value?.status.key ?? 'sin_compras']?.icon ?? 'pi-minus-circle'
)
const statusColor = computed<IconColor>(
  () => STATUS_META[analytics.value?.status.key ?? 'sin_compras']?.color ?? 'info'
)
</script>
