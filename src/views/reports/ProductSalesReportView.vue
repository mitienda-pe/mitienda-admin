<template>
  <div class="container mx-auto py-6 px-4">
    <!-- Page Header -->
    <div class="mb-6">
      <h1 class="text-3xl font-bold text-secondary-900 mb-2">
        Reporte de Ventas por Producto
      </h1>
      <p class="text-secondary-600">
        Exporta el detalle de ventas por producto en formato CSV o Excel
      </p>
    </div>

    <TaxRegimeConfirmBanner class="mb-4" />

    <!-- Modo del reporte -->
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <SelectButton
        v-model="view"
        :options="viewOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        aria-labelledby="modo-reporte"
        @change="handleViewChange"
      />
      <span class="text-sm text-secondary-600">
        {{ viewDescription }}
      </span>
    </div>

    <!-- Producto (opcional) -->
    <div class="mb-4 max-w-xl">
      <label for="filtro-producto" class="block text-sm font-medium text-secondary-700 mb-1">
        Producto
      </label>
      <AutoComplete
        v-model="selectedProduct"
        inputId="filtro-producto"
        :suggestions="productSuggestions"
        optionLabel="label"
        placeholder="Todos los productos (escribe para buscar uno)"
        class="w-full"
        inputClass="w-full"
        :delay="300"
        @complete="searchProducts"
        @item-select="handleProductChange"
        @clear="handleProductChange"
      >
        <template #option="{ option }">
          <div>
            <div class="font-medium">{{ option.name }}</div>
            <div v-if="option.sku" class="text-xs text-secondary-500">SKU {{ option.sku }}</div>
          </div>
        </template>
      </AutoComplete>
      <p class="text-xs text-secondary-500 mt-1">
        Incluye todas las variantes del producto. Déjalo vacío para ver todos.
      </p>
    </div>

    <!-- Filters Card -->
    <ReportFiltersCard
      :filters="filters"
      :payment-gateways="paymentGateways"
      :loading-gateways="loadingGateways"
      @update:filters="handleUpdateFilters"
      @apply="handleApplyFilters"
    />

    <!-- Preview Results -->
    <Card v-if="previewData.length > 0" class="mb-6">
      <template #title>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <i class="pi pi-eye text-primary"></i>
            <span>Vista Previa</span>
            <span class="text-sm text-secondary-600 font-normal">
              (Primeros {{ previewData.length }} de {{ totalCount }} registros)
            </span>
          </div>
          <ExportButton
            :has-data="previewData.length > 0"
            @export="handleExport"
          />
        </div>
      </template>
      <template #content>
        <div class="overflow-x-auto">
          <!-- Por ubicación: producto × departamento × provincia -->
          <DataTable
            v-if="view === 'location'"
            :value="locationRows"
            stripedRows
            responsiveLayout="scroll"
            :loading="loadingPreview"
            class="text-sm"
          >
            <Column field="shipping_department" header="Departamento" style="min-width: 140px"></Column>
            <Column field="shipping_province" header="Provincia" style="min-width: 140px"></Column>
            <Column field="sku" header="SKU" style="min-width: 130px">
              <template #body="{ data }">
                <span v-if="data.sku">{{ data.sku }}</span>
                <span v-else class="text-secondary-400">-</span>
              </template>
            </Column>
            <Column field="product_name" header="Producto" style="min-width: 240px"></Column>
            <Column field="product_quantity" header="Cantidad Vendida" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-medium">{{ formatNumber(data.product_quantity) }}</span>
              </template>
            </Column>
            <Column field="order_count" header="Pedidos" style="min-width: 90px"></Column>
            <Column field="product_discount" header="Descuento" style="min-width: 110px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_discount) }}
              </template>
            </Column>
            <Column field="product_total" header="Monto Total" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-bold">{{ data.currency }} {{ formatNumber(data.product_total) }}</span>
              </template>
            </Column>
          </DataTable>

          <!-- Ranking agregado por producto -->
          <DataTable
            v-else-if="view === 'summary'"
            :value="summaryRows"
            stripedRows
            responsiveLayout="scroll"
            :loading="loadingPreview"
            class="text-sm"
          >
            <Column field="sku" header="SKU" style="min-width: 130px">
              <template #body="{ data }">
                <span v-if="data.sku">{{ data.sku }}</span>
                <span v-else class="text-secondary-400">-</span>
              </template>
            </Column>
            <Column field="product_name" header="Producto" style="min-width: 240px"></Column>
            <Column field="product_quantity" header="Cantidad Vendida" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-medium">{{ formatNumber(data.product_quantity) }}</span>
              </template>
            </Column>
            <Column field="order_count" header="Pedidos" style="min-width: 90px"></Column>
            <Column field="product_discount" header="Descuento" style="min-width: 110px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_discount) }}
              </template>
            </Column>
            <Column field="product_total" header="Monto Total" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-bold">{{ data.currency }} {{ formatNumber(data.product_total) }}</span>
              </template>
            </Column>
            <Column v-if="chargesTax" field="product_total_net" :header="`Venta sin ${taxLabel}`" style="min-width: 130px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_total_net) }}
              </template>
            </Column>
            <Column field="product_cost_subtotal" :header="chargesTax ? `Costo sin ${taxLabel}` : 'Costo'" style="min-width: 120px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_cost_subtotal) }}
              </template>
            </Column>
            <Column field="product_profit" header="Ganancia" style="min-width: 110px">
              <template #body="{ data }">
                <span class="font-medium" :class="data.product_profit >= 0 ? 'text-primary' : 'text-red-600'">
                  {{ data.currency }} {{ formatNumber(data.product_profit) }}
                </span>
              </template>
            </Column>
            <Column field="product_margin_pct" header="Margen %" style="min-width: 100px">
              <template #body="{ data }">
                <span :class="data.product_profit >= 0 ? 'text-secondary-700' : 'text-red-600'">
                  {{ formatNumber(data.product_margin_pct) }}%
                </span>
              </template>
            </Column>
          </DataTable>

          <DataTable
            v-else
            :value="detailRows"
            stripedRows
            responsiveLayout="scroll"
            :loading="loadingPreview"
            class="text-sm"
          >
            <Column field="order_code" header="Código Pedido" style="min-width: 120px"></Column>
            <Column field="order_date" header="Fecha" style="min-width: 150px">
              <template #body="{ data }">
                {{ formatDate(data.order_date) }}
              </template>
            </Column>
            <Column field="customer_name" header="Cliente" style="min-width: 180px"></Column>
            <Column field="sku" header="SKU" style="min-width: 130px">
              <template #body="{ data }">
                <span v-if="data.sku">{{ data.sku }}</span>
                <span v-else class="text-secondary-400">-</span>
              </template>
            </Column>
            <Column field="product_name" header="Producto" style="min-width: 200px">
              <template #body="{ data }">
                <div>{{ data.product_name }}</div>
                <div v-if="data.product_variant" class="text-xs text-secondary-500">
                  {{ data.product_variant }}
                </div>
              </template>
            </Column>
            <Column field="product_quantity" header="Cantidad" style="min-width: 90px">
              <template #body="{ data }">
                <span class="font-medium">{{ data.product_quantity }}</span>
              </template>
            </Column>
            <Column field="product_unit_price" header="Precio Unit." style="min-width: 110px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_unit_price) }}
              </template>
            </Column>
            <Column field="product_discount" header="Descuento" style="min-width: 110px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_discount) }}
              </template>
            </Column>
            <Column field="product_total" header="Total Producto" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-medium">{{ data.currency }} {{ formatNumber(data.product_total) }}</span>
              </template>
            </Column>
            <Column v-if="chargesTax" field="product_total_net" :header="`Venta sin ${taxLabel}`" style="min-width: 130px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_total_net) }}
              </template>
            </Column>
            <Column field="product_cost_subtotal" :header="chargesTax ? `Costo sin ${taxLabel}` : 'Costo'" style="min-width: 120px">
              <template #body="{ data }">
                {{ data.currency }} {{ formatNumber(data.product_cost_subtotal) }}
              </template>
            </Column>
            <Column field="product_profit" header="Ganancia" style="min-width: 110px">
              <template #body="{ data }">
                <span class="font-medium" :class="data.product_profit >= 0 ? 'text-primary' : 'text-red-600'">
                  {{ data.currency }} {{ formatNumber(data.product_profit) }}
                </span>
              </template>
            </Column>
            <Column field="product_margin_pct" header="Margen %" style="min-width: 100px">
              <template #body="{ data }">
                <span :class="data.product_profit >= 0 ? 'text-secondary-700' : 'text-red-600'">
                  {{ formatNumber(data.product_margin_pct) }}%
                </span>
              </template>
            </Column>
            <Column field="promotion_name" header="Promoción" style="min-width: 150px">
              <template #body="{ data }">
                <span v-if="data.promotion_name" class="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded">
                  {{ data.promotion_name }}
                </span>
                <span v-else class="text-secondary-400">-</span>
              </template>
            </Column>
            <Column field="payment_status" header="Estado Pago" style="min-width: 120px">
              <template #body="{ data }">
                <AppBadge :severity="getPaymentStatusSeverity(data.payment_status)">
                  {{ data.payment_status }}
                </AppBadge>
              </template>
            </Column>
            <Column field="total" header="Total Pedido" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-bold">{{ data.currency }} {{ formatNumber(data.total) }}</span>
              </template>
            </Column>
          </DataTable>
        </div>

        <div v-if="hasMore" class="mt-4 p-4 bg-primary/5 border border-primary/20 rounded-lg">
          <div class="flex items-start gap-3">
            <i class="pi pi-info-circle text-primary mt-1"></i>
            <div>
              <p class="text-sm text-secondary-700 font-medium mb-1">
                Esta es una vista previa de los primeros {{ previewData.length }} registros
              </p>
              <p class="text-sm text-primary">
                El reporte completo contiene {{ totalCount }} registros. Usa el botón "Exportar" para descargar todos los datos.
              </p>
            </div>
          </div>
        </div>
      </template>
    </Card>

    <!-- Empty State -->
    <AppEmptyState
      v-if="!loadingPreview && previewData.length === 0 && filtersApplied"
      title="No se encontraron resultados"
      description="Intenta ajustar los filtros de búsqueda"
      icon="pi pi-search"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useToast } from 'primevue/usetoast'
import Card from 'primevue/card'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import SelectButton from 'primevue/selectbutton'
import AutoComplete from 'primevue/autocomplete'
import { AppBadge, AppEmptyState } from '@/components/ui'
import ReportFiltersCard from '@/components/reports/ReportFiltersCard.vue'
import ExportButton from '@/components/reports/ExportButton.vue'
import { reportsApi } from '@/api/reports.api'
import { useStoreConfigStore } from '@/stores/store-config.store'
import TaxRegimeConfirmBanner from '@/components/products/TaxRegimeConfirmBanner.vue'
import { productsApi } from '@/api/products.api'
import type {
  ReportFilters,
  ProductSalesReportRow,
  ProductSalesSummaryRow,
  ProductSalesLocationRow,
  ProductSalesView,
  PaymentGateway,
  ExportFormat
} from '@/types/report.types'

const toast = useToast()
const storeConfig = useStoreConfigStore()
const chargesTax = computed(() => storeConfig.chargesTax)
const taxLabel = computed(() => storeConfig.taxLabel)

// State
const filters = ref<ReportFilters>({})
const view = ref<ProductSalesView>('detail')
const viewOptions = [
  { label: 'Detalle por línea', value: 'detail' as const },
  { label: 'Ranking por producto', value: 'summary' as const },
  { label: 'Por ubicación', value: 'location' as const }
]
const viewDescription = computed(() => {
  if (view.value === 'summary') {
    return 'Ranking de productos: una fila por producto, con lo vendido acumulado.'
  }
  if (view.value === 'location') {
    return 'Una fila por producto y provincia de envío. Las ventas sin envío (POS, recojo) salen como "Sin dirección de envío".'
  }
  return 'Detalle: una fila por cada línea de pedido.'
})
const previewData = ref<ProductSalesReportRow[] | ProductSalesSummaryRow[] | ProductSalesLocationRow[]>([])
const detailRows = computed(() => previewData.value as ProductSalesReportRow[])
const summaryRows = computed(() => previewData.value as ProductSalesSummaryRow[])
const locationRows = computed(() => previewData.value as ProductSalesLocationRow[])

// Filtro por producto. Mientras se escribe, el v-model es un string; sólo una
// opción elegida (objeto) cuenta como filtro.
interface ProductOption {
  id: number
  name: string
  sku: string
  label: string
}
const selectedProduct = ref<ProductOption | string | null>(null)
const productSuggestions = ref<ProductOption[]>([])
const selectedProductId = computed(() =>
  selectedProduct.value && typeof selectedProduct.value === 'object'
    ? selectedProduct.value.id
    : undefined
)
// Filtros que se mandan a la API: los de la tarjeta más el producto.
const requestFilters = computed<ReportFilters>(() => ({
  ...filters.value,
  producto_id: selectedProductId.value
}))
const totalCount = ref(0)
const hasMore = ref(false)
const filtersApplied = ref(false)
const loadingPreview = ref(false)
const loadingGateways = ref(false)
const paymentGateways = ref<PaymentGateway[]>([])

// Lifecycle
onMounted(async () => {
  await loadPaymentGateways()
})

// Methods
const loadPaymentGateways = async () => {
  try {
    loadingGateways.value = true
    paymentGateways.value = await reportsApi.getPaymentGateways()
  } catch (error) {
    console.error('Error loading payment gateways:', error)
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudieron cargar las pasarelas de pago',
      life: 3000
    })
  } finally {
    loadingGateways.value = false
  }
}

const searchProducts = async (event: { query: string }) => {
  if (event.query.trim().length < 2) {
    productSuggestions.value = []
    return
  }

  try {
    const response = await productsApi.getProducts({ search: event.query.trim(), limit: 15 })
    productSuggestions.value = response.data.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      label: p.sku ? `${p.name} (${p.sku})` : p.name
    }))
  } catch (error) {
    console.error('Error searching products:', error)
    productSuggestions.value = []
  }
}

// Elegir o quitar el producto recarga la vista previa si ya había una.
const handleProductChange = async () => {
  if (filtersApplied.value) {
    await handleApplyFilters()
  }
}

const handleUpdateFilters = (newFilters: ReportFilters) => {
  filters.value = newFilters
}

// Cambiar de modo recarga la vista previa sólo si ya había una: si no, se deja
// que el usuario aplique filtros como siempre.
const handleViewChange = async () => {
  previewData.value = []

  if (filtersApplied.value) {
    await handleApplyFilters()
  }
}

const handleApplyFilters = async () => {
  try {
    loadingPreview.value = true
    filtersApplied.value = true

    const response = await reportsApi.getProductSalesReportPreview(requestFilters.value, view.value)

    previewData.value = response.data
    totalCount.value = response.total_count
    hasMore.value = response.has_more

    if (response.data.length === 0) {
      toast.add({
        severity: 'info',
        summary: 'Sin resultados',
        detail: 'No se encontraron datos con los filtros aplicados',
        life: 3000
      })
    }
  } catch (error) {
    console.error('Error loading report preview:', error)
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudo cargar la vista previa del reporte',
      life: 3000
    })
  } finally {
    loadingPreview.value = false
  }
}

const handleExport = async (format: ExportFormat) => {
  try {
    toast.add({
      severity: 'info',
      summary: 'Generando reporte',
      detail: 'Por favor espera mientras se genera el archivo...',
      life: 3000
    })

    const blob = await reportsApi.exportProductSalesReport(requestFilters.value, format, view.value)

    // Generate filename
    const dateFrom = filters.value.date_from?.replace(/-/g, '') || ''
    const dateTo = filters.value.date_to?.replace(/-/g, '') || ''
    const extension = format === 'csv' ? 'csv' : 'xlsx'
    const slug =
      view.value === 'summary'
        ? 'productos_vendidos'
        : view.value === 'location'
          ? 'ventas_por_ubicacion'
          : 'ventas_productos'
    const filename = `reporte_${slug}_${dateFrom}_${dateTo}.${extension}`

    reportsApi.downloadFile(blob, filename)

    toast.add({
      severity: 'success',
      summary: 'Exportación exitosa',
      detail: 'El reporte se ha descargado correctamente',
      life: 3000
    })
  } catch (error) {
    console.error('Error exporting report:', error)
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudo exportar el reporte',
      life: 3000
    })
  }
}

// Helpers
const formatDate = (dateString: string): string => {
  const date = new Date(dateString)
  return new Intl.DateTimeFormat('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

const formatNumber = (value: number): string => {
  return new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value)
}

const getPaymentStatusSeverity = (status: string): 'success' | 'warning' | 'danger' | 'info' => {
  if (status === 'Aprobado') return 'success'
  if (status === 'Pendiente') return 'warning'
  if (status === 'Rechazado') return 'danger'
  return 'info'
}
</script>
