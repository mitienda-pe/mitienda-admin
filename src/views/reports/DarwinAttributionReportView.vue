<template>
  <div class="md:p-6">
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-secondary-900">Ventas por Darwin AI</h1>
      <p class="text-secondary-600 mt-1">
        Ventas de la tienda online que vienen de conversaciones con tu agente de Darwin en WhatsApp e Instagram.
      </p>
    </div>

    <!-- Filtros -->
    <Card class="mb-6">
      <template #content>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Rango de fechas (pago)</label>
            <Calendar
              v-model="dateRange"
              selectionMode="range"
              :showIcon="true"
              :manualInput="false"
              dateFormat="dd/mm/yy"
              class="w-full"
              :maxDate="today"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Campaña</label>
            <Dropdown
              v-model="campaign"
              :options="campaignOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Todas"
              showClear
              class="w-full"
            />
          </div>
          <div class="md:col-span-2 flex gap-2 justify-end">
            <AppButton variant="secondary" :disabled="loading" @click="resetFilters">Limpiar</AppButton>
            <AppButton variant="primary" :loading="loading" @click="loadReport">Aplicar</AppButton>
          </div>
        </div>
      </template>
    </Card>

    <div class="mb-6 flex items-start gap-2 rounded-lg bg-secondary-50 border border-secondary-200 p-4 text-sm text-secondary-600">
      <i class="pi pi-info-circle text-primary mt-0.5"></i>
      <p>
        <strong>Atribuida:</strong> el cliente entró desde un link que compartió el agente.
        <strong>Asistida:</strong> no usó el link, pero su teléfono conversó con el agente en los 7 días previos al pago.
        Se cuentan por fecha de pago.
      </p>
    </div>

    <div v-if="loading && !report" class="flex justify-center py-16">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
    </div>

    <div v-else-if="error" class="py-8">
      <AppErrorState title="Error al cargar el reporte" :message="error" @retry="loadReport" />
    </div>

    <div v-else-if="report && report.totals.total.orders === 0" class="py-8">
      <AppEmptyState
        icon="pi-whatsapp"
        title="Sin ventas de Darwin en el rango"
        message="No hay ventas pagadas vinculadas a conversaciones de Darwin en las fechas y campaña seleccionadas."
      />
    </div>

    <div v-else-if="report" class="space-y-6">
      <p v-if="report.currencies.length > 1" class="text-sm text-amber-700">
        Hay ventas en más de una moneda ({{ report.currencies.join(', ') }}): los totales las suman sin convertir.
      </p>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <template #content>
            <div class="text-sm text-secondary-600">Atribuidas</div>
            <div class="text-2xl font-bold text-secondary-900 mt-1">{{ formatCurrency(report.totals.atribuida.amount) }}</div>
            <div class="text-xs text-secondary-500 mt-1">{{ pluralVentas(report.totals.atribuida.orders) }}</div>
          </template>
        </Card>
        <Card>
          <template #content>
            <div class="text-sm text-secondary-600">Asistidas</div>
            <div class="text-2xl font-bold text-secondary-900 mt-1">{{ formatCurrency(report.totals.asistida.amount) }}</div>
            <div class="text-xs text-secondary-500 mt-1">{{ pluralVentas(report.totals.asistida.orders) }}</div>
          </template>
        </Card>
        <Card>
          <template #content>
            <div class="text-sm text-secondary-600">Total Darwin</div>
            <div class="text-2xl font-bold text-primary mt-1">{{ formatCurrency(report.totals.total.amount) }}</div>
            <div class="text-xs text-secondary-500 mt-1">{{ pluralVentas(report.totals.total.orders) }}</div>
          </template>
        </Card>
      </div>

      <Card>
        <template #title><span>Por campaña</span></template>
        <template #content>
          <DataTable :value="report.by_campaign" :stripedRows="true" class="text-sm">
            <Column header="Campaña">
              <template #body="{ data }">{{ campaignLabel(data.campaign) }}</template>
            </Column>
            <Column header="Atribuidas" bodyStyle="text-align: right" headerStyle="text-align: right">
              <template #body="{ data }">
                {{ data.atribuida.orders }} · {{ formatCurrency(data.atribuida.amount) }}
              </template>
            </Column>
            <Column header="Asistidas" bodyStyle="text-align: right" headerStyle="text-align: right">
              <template #body="{ data }">
                {{ data.asistida.orders }} · {{ formatCurrency(data.asistida.amount) }}
              </template>
            </Column>
            <Column header="Total" bodyStyle="text-align: right; font-weight: 600" headerStyle="text-align: right">
              <template #body="{ data }">{{ formatCurrency(data.total_amount) }}</template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <Card>
        <template #title><span>Ventas</span></template>
        <template #content>
          <DataTable
            :value="report.orders"
            :stripedRows="true"
            :paginator="report.orders.length > 25"
            :rows="25"
            sortField="paid_at"
            :sortOrder="-1"
            class="text-sm"
          >
            <Column field="order_id" header="Venta" sortable>
              <template #body="{ data }">
                <router-link
                  :to="{ name: 'OrderDetail', params: { id: data.order_id } }"
                  class="text-primary hover:underline font-medium"
                >
                  #{{ data.order_id }}
                </router-link>
              </template>
            </Column>
            <Column field="paid_at" header="Pagada" sortable>
              <template #body="{ data }">{{ formatDateTime(data.paid_at) }}</template>
            </Column>
            <Column field="type" header="Tipo" sortable>
              <template #body="{ data }">
                <AppBadge
                  :label="data.type === 'atribuida' ? 'Atribuida' : 'Asistida'"
                  :variant="data.type === 'atribuida' ? 'success' : 'info'"
                  size="small"
                />
              </template>
            </Column>
            <Column field="campaign" header="Campaña" sortable>
              <template #body="{ data }">{{ campaignLabel(data.campaign) }}</template>
            </Column>
            <Column field="channel" header="Canal" />
            <Column field="interest" header="Interés" />
            <Column field="amount" header="Monto" sortable bodyStyle="text-align: right" headerStyle="text-align: right">
              <template #body="{ data }">{{ formatCurrency(data.amount) }}</template>
            </Column>
            <Column field="sent_status" header="Darwin Marketing">
              <template #body="{ data }">
                <AppBadge
                  :label="DARWIN_SENT_STATUS[data.sent_status as DarwinSentStatus]?.label ?? data.sent_status"
                  :variant="DARWIN_SENT_STATUS[data.sent_status as DarwinSentStatus]?.variant ?? 'neutral'"
                  size="small"
                />
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import Card from 'primevue/card'
import Calendar from 'primevue/calendar'
import Dropdown from 'primevue/dropdown'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { AppBadge, AppButton, AppEmptyState, AppErrorState } from '@/components/ui'
import reportsApi from '@/api/reports.api'
import { useFormatters } from '@/composables/useFormatters'
import { DARWIN_SENT_STATUS, type DarwinAttributionReport, type DarwinSentStatus } from '@/types/darwin.types'

const { formatCurrency, formatDateTime } = useFormatters()
const toast = useToast()
const today = new Date()

const dateRange = ref<Date[]>(defaultDateRange())
/** null = todas; '' = sin campaña (orgánicas). */
const campaign = ref<string | null>(null)
const report = ref<DarwinAttributionReport | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const ORGANICO = 'Orgánico (sin campaña)'

function campaignLabel(c: string): string {
  return c === '' ? ORGANICO : c
}

const campaignOptions = computed(() =>
  (report.value?.campaigns ?? []).map((c) => ({ label: campaignLabel(c), value: c }))
)

function pluralVentas(n: number): string {
  return n === 1 ? '1 venta' : `${n} ventas`
}

function defaultDateRange(): Date[] {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - 30)
  return [from, to]
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function resetFilters() {
  dateRange.value = defaultDateRange()
  campaign.value = null
  loadReport()
}

async function loadReport() {
  if (!dateRange.value || !dateRange.value[0]) {
    toast.add({ severity: 'warn', summary: 'Rango inválido', detail: 'Selecciona un rango de fechas', life: 3000 })
    return
  }

  loading.value = true
  error.value = null

  try {
    report.value = await reportsApi.getDarwinAttribution({
      date_from: toIsoDate(dateRange.value[0]),
      date_to: toIsoDate(dateRange.value[1] ?? dateRange.value[0]),
      campaign: campaign.value,
    })
  } catch (e) {
    console.error('Error loading Darwin report:', e)
    error.value = e instanceof Error ? e.message : 'Error desconocido'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadReport()
})
</script>
