<template>
  <!-- Mini-dashboard de la cartera de clientes. Se auto-oculta si la carga falla,
       para no romper el listado. -->
  <div v-if="loading" class="bg-white rounded-lg shadow-sm flex justify-center py-8">
    <ProgressSpinner style="width: 40px; height: 40px" />
  </div>
  <div v-else-if="analytics" class="space-y-4">
    <!-- Fila 1: segmentos de la cartera -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricsCard
        title="Clientes totales"
        :value="String(analytics.scorecards.total_customers)"
        icon="pi-users"
        icon-color="primary"
      />
      <MetricsCard
        title="Clientes nuevos"
        :value="String(analytics.scorecards.new_customers)"
        :subtitle="`Primera compra · ${periodLabel}`"
        icon="pi-user-plus"
        icon-color="success"
      />
      <MetricsCard
        title="Recurrentes"
        :value="String(analytics.scorecards.returning_customers)"
        :subtitle="`${analytics.scorecards.repeat_rate_pct}% de quienes compran`"
        icon="pi-replay"
        icon-color="info"
      />
      <MetricsCard
        title="Dormidos"
        :value="String(analytics.scorecards.dormant_customers)"
        :subtitle="`Sin comprar hace +${analytics.dormant_days} días`"
        icon="pi-moon"
        icon-color="warning"
      />
    </div>

    <!-- Fila 2: valor y volumen -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricsCard
        title="Sin compras"
        :value="String(analytics.scorecards.customers_without_orders)"
        icon="pi-user-minus"
        icon-color="danger"
      />
      <MetricsCard
        title="Compradores"
        :value="String(analytics.scorecards.buyers)"
        icon="pi-shopping-bag"
        icon-color="primary"
      />
      <MetricsCard
        title="LTV promedio"
        :value="formatCurrency(analytics.scorecards.avg_ltv_net)"
        subtitle="Neto, sin IGV"
        icon="pi-wallet"
        icon-color="success"
      />
      <MetricsCard
        title="Ticket promedio"
        :value="formatCurrency(analytics.scorecards.avg_ticket_net)"
        subtitle="Neto, sin IGV"
        icon="pi-receipt"
        icon-color="info"
      />
    </div>

    <!-- Gráficos -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2">
        <NewVsReturningChart :data="analytics.new_vs_returning_monthly" />
      </div>
      <CustomerSegmentsChart :data="analytics.segments" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import ProgressSpinner from 'primevue/progressspinner'
import MetricsCard from '@/components/dashboard/MetricsCard.vue'
import NewVsReturningChart from './NewVsReturningChart.vue'
import CustomerSegmentsChart from './CustomerSegmentsChart.vue'
import { customersApi } from '@/api/customers.api'
import { useFormatters } from '@/composables/useFormatters'
import type { CustomersAnalytics } from '@/types/customer-analytics.types'

const { formatCurrency, formatDate } = useFormatters()

const analytics = ref<CustomersAnalytics | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    const res = await customersApi.getCustomersAnalytics()
    if (res.success && res.data) {
      analytics.value = res.data
    }
  } catch {
    // Silencioso: el listado sigue siendo usable aunque falle el panel.
  } finally {
    loading.value = false
  }
})

const periodLabel = computed(() => {
  if (!analytics.value) return ''
  return `${formatDate(analytics.value.period.from)} – ${formatDate(analytics.value.period.to)}`
})
</script>
