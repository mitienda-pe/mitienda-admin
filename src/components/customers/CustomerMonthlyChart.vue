<template>
  <div class="bg-white rounded-lg shadow-sm p-4">
    <h3 class="text-lg font-semibold text-secondary mb-4">Compras por mes</h3>
    <div v-if="data.length === 0" class="flex items-center justify-center h-64 text-secondary-400">
      Aún no hay compras registradas
    </div>
    <v-chart v-else :option="chartOption" :autoresize="true" style="height: 280px" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { CustomerMonthlyOrder } from '@/types/customer-analytics.types'
import { formatMonthLabel } from '@/utils/monthLabel'
import { useFormatters } from '@/composables/useFormatters'

use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

interface Props {
  data: CustomerMonthlyOrder[]
}

const props = defineProps<Props>()
const { formatCurrency } = useFormatters()

const chartOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    formatter(params: any) {
      const p = params[0]
      const item = props.data[p.dataIndex]
      const pedidos = item?.orders ?? 0
      return `<strong>${p.axisValue}</strong><br/>Pedidos: ${pedidos}<br/>Neto: ${formatCurrency(item?.net ?? 0)}`
    }
  },
  grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
  xAxis: {
    type: 'category',
    data: props.data.map(d => formatMonthLabel(d.month))
  },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      type: 'bar',
      data: props.data.map(d => d.orders),
      itemStyle: { color: '#00b2a6', borderRadius: [4, 4, 0, 0] },
      barMaxWidth: 40
    }
  ]
}))
</script>
