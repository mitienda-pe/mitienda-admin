<template>
  <div class="bg-white rounded-lg shadow-sm p-4">
    <h3 class="text-lg font-semibold text-secondary mb-4">Nuevos vs. recurrentes por mes</h3>
    <div v-if="data.length === 0" class="flex items-center justify-center h-64 text-secondary-400">
      Sin datos
    </div>
    <v-chart v-else :option="chartOption" :autoresize="true" style="height: 280px" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { NewVsReturningMonth } from '@/types/customer-analytics.types'
import { formatMonthLabel } from '@/utils/monthLabel'

use([BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

interface Props {
  data: NewVsReturningMonth[]
}

const props = defineProps<Props>()

const chartOption = computed(() => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  legend: { data: ['Nuevos', 'Recurrentes'], bottom: 0 },
  grid: { left: '3%', right: '4%', top: '8%', bottom: '14%', containLabel: true },
  xAxis: {
    type: 'category',
    data: props.data.map(d => formatMonthLabel(d.month))
  },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      name: 'Nuevos',
      type: 'bar',
      stack: 'total',
      data: props.data.map(d => d.new),
      itemStyle: { color: '#00b2a6' },
      barMaxWidth: 40
    },
    {
      name: 'Recurrentes',
      type: 'bar',
      stack: 'total',
      data: props.data.map(d => d.returning),
      itemStyle: { color: '#0ea5e9' },
      barMaxWidth: 40
    }
  ]
}))
</script>
