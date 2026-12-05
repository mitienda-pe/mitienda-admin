<template>
  <div>
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-3xl font-bold text-secondary">Pagos y facturas</h1>
        <p class="text-sm text-secondary-500 mt-1">
          Lo que tu tienda paga a MiTienda por su plan, comisiones y otros servicios
        </p>
      </div>
      <router-link to="/store/subscription" class="text-sm text-primary hover:underline flex items-center gap-1">
        <i class="pi pi-star text-xs"></i>
        Ver mi suscripción
      </router-link>
    </div>

    <!-- Resumen -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <div class="bg-white rounded-lg shadow p-5">
        <p class="text-xs text-secondary-500 uppercase tracking-wide mb-2">Saldo pendiente</p>
        <div v-if="loadingSummary" class="h-8 w-32 bg-gray-100 rounded animate-pulse"></div>
        <template v-else-if="summary && summary.open.length">
          <div v-for="o in summary.open" :key="o.currency" class="mb-1 last:mb-0">
            <span class="text-2xl font-bold text-amber-700 tabular-nums">{{ money(o.balance, o.currency) }}</span>
            <span class="text-sm text-secondary-500 ml-2">
              {{ o.count }} {{ o.count === 1 ? 'comprobante' : 'comprobantes' }}
            </span>
            <p v-if="o.overdue > 0" class="text-sm text-red-600 mt-0.5">
              {{ money(o.overdue, o.currency) }} vencido
            </p>
          </div>
          <button type="button" class="text-sm text-primary hover:underline mt-2" @click="setStatus('pendiente')">
            Ver pendientes
          </button>
        </template>
        <div v-else class="flex items-center gap-2">
          <i class="pi pi-check-circle text-primary text-xl"></i>
          <span class="text-lg font-semibold text-secondary">Estás al día</span>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow p-5">
        <p class="text-xs text-secondary-500 uppercase tracking-wide mb-2">Último pago</p>
        <div v-if="loadingSummary" class="h-8 w-32 bg-gray-100 rounded animate-pulse"></div>
        <template v-else-if="summary?.last_paid">
          <span class="text-2xl font-bold text-secondary tabular-nums">
            {{ money(summary.last_paid.total, summary.last_paid.currency) }}
          </span>
          <p class="text-sm text-secondary-500 mt-0.5">
            {{ formatDate(summary.last_paid.date) }} · {{ summary.last_paid.number }}
          </p>
        </template>
        <p v-else class="text-secondary-500">Aún no hay pagos registrados</p>
      </div>
    </div>

    <!-- Comprobantes -->
    <div class="bg-white rounded-lg shadow p-6">
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <h2 class="text-lg font-semibold text-secondary flex items-center gap-2">
          <i class="pi pi-file text-primary"></i>
          Comprobantes
        </h2>
        <div class="flex flex-wrap gap-2">
          <SelectButton
            v-model="origin"
            :options="ORIGIN_OPTIONS"
            option-label="label"
            option-value="value"
            :allow-empty="false"
            class="p-selectbutton-sm"
          />
          <SelectButton
            v-model="status"
            :options="STATUS_OPTIONS"
            option-label="label"
            option-value="value"
            :allow-empty="false"
            class="p-selectbutton-sm"
          />
        </div>
      </div>

      <AppErrorState v-if="error" :message="error" @retry="loadInvoices" />

      <AppEmptyState
        v-else-if="!loading && !invoices.length"
        title="Sin comprobantes"
        :description="origin || status ? 'No hay comprobantes con estos filtros' : 'No hay comprobantes emitidos a tu tienda en el último año'"
        icon="pi pi-file"
      />

      <DataTable
        v-else
        :value="invoices"
        :loading="loading"
        :lazy="true"
        :paginator="pagination.total > PER_PAGE"
        :rows="PER_PAGE"
        :total-records="pagination.total"
        :first="(page - 1) * PER_PAGE"
        striped-rows
        class="p-datatable-sm"
        responsive-layout="scroll"
        @page="onPage"
      >
        <Column header="Fecha">
          <template #body="{ data }">
            <span class="whitespace-nowrap">{{ formatDate(data.issue_date) }}</span>
          </template>
        </Column>
        <Column header="Comprobante">
          <template #body="{ data }">
            <div class="font-medium text-secondary whitespace-nowrap">{{ data.number }}</div>
            <div class="text-xs text-secondary-500">
              {{ docLabel(data) }}<template v-if="data.ref_number"> de {{ data.ref_number }}</template>
            </div>
          </template>
        </Column>
        <Column header="Concepto">
          <template #body="{ data }">
            <AppBadge :label="data.origin_label" variant="neutral" size="small" />
            <div v-if="data.concept" class="text-sm text-secondary-600 mt-1 max-w-md">{{ data.concept }}</div>
          </template>
        </Column>
        <Column header="Total" header-class="text-right" body-class="text-right">
          <template #body="{ data }">
            <span class="tabular-nums whitespace-nowrap" :class="{ 'line-through text-secondary-400': data.status === 'anulado' }">
              {{ data.document_type === 'nota_credito' ? '−' : '' }}{{ money(data.total, data.currency) }}
            </span>
            <div v-if="data.credited > 0" class="text-xs text-secondary-500 whitespace-nowrap">
              NC −{{ money(data.credited, data.currency) }}
            </div>
          </template>
        </Column>
        <Column header="Estado">
          <template #body="{ data }">
            <AppBadge :label="statusMeta(data).label" :variant="statusMeta(data).variant" size="small" />
            <div v-if="data.balance" class="text-xs text-amber-700 mt-1 whitespace-nowrap">
              Saldo {{ money(data.balance, data.currency) }}
            </div>
            <div v-else-if="data.status === 'pagado' && data.payment_date" class="text-xs text-secondary-500 mt-1 whitespace-nowrap">
              {{ formatDate(data.payment_date) }}
            </div>
            <div v-if="data.due_date && data.balance && data.due_date > data.issue_date" class="text-xs text-secondary-500 whitespace-nowrap">
              Vence {{ formatDate(data.due_date) }}
            </div>
          </template>
        </Column>
        <Column header="" body-class="text-right">
          <template #body="{ data }">
            <a
              v-if="data.pdf_url"
              :href="data.pdf_url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-sm text-primary hover:underline whitespace-nowrap"
            >
              <i class="pi pi-file-pdf"></i>
              PDF
            </a>
            <span
              v-else
              v-tooltip.left="'El PDF de este comprobante no está disponible. Escríbenos y te lo enviamos.'"
              class="text-xs text-secondary-400 whitespace-nowrap"
            >
              Sin PDF
            </span>
          </template>
        </Column>
      </DataTable>

      <p v-if="since" class="text-xs text-secondary-500 mt-4">
        Se muestran los comprobantes del último año (desde el {{ formatDate(since) }}) y los que aún tienen saldo pendiente.
      </p>
      <p class="text-xs text-secondary-500 mt-1">
        ¿Pagaste y aún figura pendiente? Puede tardar unos días en conciliarse. Si tienes dudas, escríbenos a soporte.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import DataTable, { type DataTablePageEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import SelectButton from 'primevue/selectbutton'
import { AppBadge, AppEmptyState, AppErrorState } from '@/components/ui'
import { useFormatters } from '@/composables/useFormatters'
import {
  platformBillingApi,
  type PlatformBillingSummary,
  type PlatformInvoice,
  type PlatformInvoiceOrigin,
  type PlatformInvoiceStatus
} from '@/api/platform-billing.api'

const PER_PAGE = 20

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const STATUS: Record<PlatformInvoiceStatus, { label: string; variant: BadgeVariant }> = {
  pagado: { label: 'Pagado', variant: 'success' },
  pendiente: { label: 'Pendiente', variant: 'warning' },
  parcial: { label: 'Pago parcial', variant: 'warning' },
  vencido: { label: 'Vencido', variant: 'danger' },
  sin_cargo: { label: 'Sin costo', variant: 'info' },
  cerrado: { label: 'Cerrado', variant: 'neutral' },
  anulado: { label: 'Anulado', variant: 'neutral' },
  nota_credito: { label: 'Nota de crédito', variant: 'info' }
}

const DOC_LABELS: Record<PlatformInvoice['document_type'], string> = {
  factura: 'Factura',
  boleta: 'Boleta',
  nota_credito: 'Nota de crédito'
}

const ORIGIN_OPTIONS: { label: string; value: PlatformInvoiceOrigin | null }[] = [
  { label: 'Todos', value: null },
  { label: 'Suscripción', value: 'suscripcion' },
  { label: 'Comisiones', value: 'comision' },
  { label: 'Otros', value: 'otros' }
]

const STATUS_OPTIONS: { label: string; value: 'pendiente' | 'pagado' | null }[] = [
  { label: 'Todos', value: null },
  { label: 'Pendientes', value: 'pendiente' },
  { label: 'Pagados', value: 'pagado' }
]

const { formatDate } = useFormatters()

// Las celdas de DataTable reciben `data` sin tipo: se indexa por acá.
const docLabel = (inv: PlatformInvoice) => DOC_LABELS[inv.document_type] ?? inv.document_type
const statusMeta = (inv: PlatformInvoice) => STATUS[inv.status] ?? { label: inv.status, variant: 'neutral' as BadgeVariant }

const summary = ref<PlatformBillingSummary | null>(null)
const loadingSummary = ref(true)

const invoices = ref<PlatformInvoice[]>([])
const pagination = ref({ total: 0 })
const loading = ref(false)
const error = ref<string | null>(null)

const origin = ref<PlatformInvoiceOrigin | null>(null)
const status = ref<'pendiente' | 'pagado' | null>(null)
const page = ref(1)
const since = ref<string | null>(null)

// Cada comprobante va en su propia moneda (PEN o USD), no en la de venta de
// la tienda: por eso no se usa formatCurrency().
function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

async function loadSummary() {
  loadingSummary.value = true
  try {
    const res = await platformBillingApi.getSummary()
    summary.value = res.success && res.data ? res.data : null
  } catch (e) {
    console.error('Error cargando resumen de pagos:', e)
    summary.value = null
  } finally {
    loadingSummary.value = false
  }
}

async function loadInvoices() {
  loading.value = true
  error.value = null
  try {
    const res = await platformBillingApi.getInvoices({
      origin: origin.value,
      status: status.value,
      page: page.value,
      per_page: PER_PAGE
    })
    if (!res.success) throw new Error(res.message || 'No se pudieron cargar los comprobantes')
    invoices.value = res.data ?? []
    pagination.value = { total: res.pagination?.total ?? invoices.value.length }
    since.value = res.since ?? null
  } catch (e: any) {
    error.value = e?.response?.data?.message || e?.message || 'No se pudieron cargar los comprobantes'
  } finally {
    loading.value = false
  }
}

function onPage(event: DataTablePageEvent) {
  page.value = event.page + 1
  loadInvoices()
}

function setStatus(value: 'pendiente' | 'pagado' | null) {
  status.value = value
}

watch([origin, status], () => {
  page.value = 1
  loadInvoices()
})

onMounted(() => {
  loadSummary()
  loadInvoices()
})
</script>
