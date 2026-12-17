<template>
  <div class="space-y-4">
    <div class="flex justify-between flex-wrap gap-3 items-center">
      <h1 class="text-2xl font-bold text-gray-900">Documentos de Facturación</h1>
      <div class="flex gap-2">
        <Button
          label="Excel"
          icon="pi pi-file-excel"
          outlined
          :loading="documentsStore.isExporting"
          :disabled="documentsStore.pagination.total === 0"
          @click="exportDocs('xlsx')"
        />
        <Button
          label="CSV"
          icon="pi pi-download"
          outlined
          :loading="documentsStore.isExporting"
          :disabled="documentsStore.pagination.total === 0"
          @click="exportDocs('csv')"
        />
        <Button
          label="Emitir Comprobante"
          icon="pi pi-plus"
          @click="$router.push('/billing/manual/emit')"
        />
      </div>
    </div>

    <!-- Filtros -->
    <div class="bg-white border border-gray-200 rounded-lg p-4">
      <div class="flex flex-col md:flex-row md:items-end gap-3">
        <div class="flex-1">
          <label class="block text-sm font-medium text-gray-700 mb-1">Buscar</label>
          <InputText
            v-model="localFilters.search"
            placeholder="Orden, serie, correlativo, cliente o documento"
            class="w-full"
            @keyup.enter="applyFilters"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
          <Dropdown
            v-model="localFilters.document_type"
            :options="documentTypeOptions"
            option-label="label"
            option-value="value"
            placeholder="Todos"
            class="w-full md:w-40"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Desde</label>
          <input
            v-model="localFilters.date_from"
            type="date"
            class="p-inputtext p-component w-full md:w-auto"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Hasta</label>
          <input
            v-model="localFilters.date_to"
            type="date"
            class="p-inputtext p-component w-full md:w-auto"
          />
        </div>

        <div class="flex gap-2">
          <Button label="Filtrar" icon="pi pi-search" @click="applyFilters" />
          <Button
            label="Limpiar"
            icon="pi pi-filter-slash"
            outlined
            :disabled="!hasActiveFilters"
            @click="clearFilters"
          />
        </div>
      </div>
    </div>

    <!-- Messages -->
    <Message v-if="documentsStore.error" severity="error" @close="documentsStore.clearMessages()">
      {{ documentsStore.error }}
    </Message>

    <Message v-if="documentsStore.successMessage" severity="success" @close="documentsStore.clearMessages()">
      {{ documentsStore.successMessage }}
    </Message>

    <!-- Documents List -->
    <div class="bg-white rounded-lg shadow">
      <DataTable
        :value="documentsStore.documents"
        :loading="documentsStore.isLoading"
        striped-rows
        responsive-layout="scroll"
        :paginator="true"
        :rows="documentsStore.pagination.limit"
        :total-records="documentsStore.pagination.total"
        lazy
        @page="onPage"
        paginator-template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
        :rows-per-page-options="[10, 20, 50]"
        current-page-report-template="Mostrando {first} a {last} de {totalRecords} documentos"
      >
        <template #empty>
          <div class="text-center py-8 text-gray-500">
            No se encontraron documentos emitidos
          </div>
        </template>

        <!-- Móvil: una tarjeta por comprobante (mismo patrón que OrdersListView).
             XML y CDR quedan en el detalle. -->
        <Column header="" class="md:hidden">
          <template #body="{ data }">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-2 min-w-0">
                  <Tag
                    :value="data.document_type"
                    :severity="data.document_type === 'Factura' ? 'info' : 'success'"
                  />
                  <span class="font-mono font-medium truncate">{{ data.serie }}-{{ data.correlative }}</span>
                </span>
                <span class="font-semibold shrink-0">{{ currencySymbol }} {{ parseFloat(data.total).toFixed(2) }}</span>
              </div>
              <p class="text-sm text-gray-900 truncate">
                {{ data.customer_name }}
                <span v-if="data.customer_document" class="font-mono text-xs text-gray-500">· {{ data.customer_document }}</span>
              </p>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs text-gray-500">
                  {{ formatDate(data.emission_date) }} ·
                  <router-link v-if="data.order_code" :to="`/orders/${data.id}`" class="text-primary font-medium">
                    {{ data.order_code }}
                  </router-link>
                  <template v-else>Manual</template>
                </span>
                <div class="flex items-center shrink-0">
                  <Button
                    v-if="data.files?.pdf"
                    icon="pi pi-file-pdf"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    aria-label="Descargar PDF"
                    @click="downloadFile(data.files.pdf)"
                  />
                  <Button
                    v-else-if="!data.files?.xml && data.provider_id === 1"
                    icon="pi pi-file-pdf"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    aria-label="Recuperar PDF (sistema anterior)"
                    :loading="legacyLoadingKey === `${data.id}-pdf`"
                    @click="handleLegacyDownload(data, 'pdf')"
                  />
                  <Button
                    v-if="data.customer_email"
                    icon="pi pi-envelope"
                    severity="info"
                    text
                    rounded
                    size="small"
                    :aria-label="`Enviar por email a ${data.customer_email}`"
                    :loading="sendingEmailKey === emailKey(data)"
                    @click="handleSendEmail(data)"
                  />
                  <Button
                    icon="pi pi-eye"
                    severity="info"
                    text
                    rounded
                    size="small"
                    aria-label="Ver detalle"
                    @click="viewDetail(data)"
                  />
                </div>
              </div>
            </div>
          </template>
        </Column>

        <Column field="order_code" header="Origen" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <template v-if="data.order_code">
              <router-link
                :to="`/orders/${data.id}`"
                class="text-primary hover:underline font-medium"
              >
                {{ data.order_code }}
              </router-link>
            </template>
            <template v-else>
              <Tag value="Manual" severity="secondary" class="text-xs" />
            </template>
          </template>
        </Column>

        <Column field="document_type" header="Tipo" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <Tag
              :value="data.document_type"
              :severity="data.document_type === 'Factura' ? 'info' : 'success'"
            />
          </template>
        </Column>

        <Column field="serie" header="Serie" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <span class="font-mono font-medium">{{ data.serie }}</span>
          </template>
        </Column>

        <Column field="correlative" header="Correlativo" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <span class="font-mono font-medium">{{ data.correlative }}</span>
          </template>
        </Column>

        <Column field="customer_name" header="Cliente" :sortable="true" class="hidden md:table-cell" />

        <Column field="customer_document" header="Documento" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <span class="font-mono text-sm">{{ data.customer_document }}</span>
          </template>
        </Column>

        <Column field="total" header="Total" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            <span class="font-medium">{{ currencySymbol }} {{ parseFloat(data.total).toFixed(2) }}</span>
          </template>
        </Column>

        <Column field="emission_date" header="Fecha" :sortable="true" class="hidden md:table-cell">
          <template #body="{ data }">
            {{ formatDate(data.emission_date) }}
          </template>
        </Column>

        <Column header="Archivos" class="hidden md:table-cell">
          <template #body="{ data }">
            <div class="flex gap-2 items-center">
              <Button
                v-if="data.files?.pdf"
                icon="pi pi-file-pdf"
                severity="danger"
                text
                rounded
                size="small"
                v-tooltip.top="'Descargar PDF'"
                @click="downloadFile(data.files.pdf)"
              />
              <Button
                v-if="data.files?.xml"
                icon="pi pi-file"
                severity="info"
                text
                rounded
                size="small"
                v-tooltip.top="'Descargar XML'"
                @click="downloadFile(data.files.xml)"
              />
              <template v-if="!data.files?.pdf && !data.files?.xml">
                <template v-if="data.provider_id === 1">
                  <Button
                    icon="pi pi-file-pdf"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    :loading="legacyLoadingKey === `${data.id}-pdf`"
                    v-tooltip.top="'Recuperar PDF (sistema anterior)'"
                    @click="handleLegacyDownload(data, 'pdf')"
                  />
                  <Button
                    icon="pi pi-file"
                    severity="info"
                    text
                    rounded
                    size="small"
                    :loading="legacyLoadingKey === `${data.id}-xml`"
                    v-tooltip.top="'Recuperar XML (sistema anterior)'"
                    @click="handleLegacyDownload(data, 'xml')"
                  />
                </template>
                <span v-else class="text-gray-400 text-sm">Sin archivos</span>
              </template>
            </div>
          </template>
        </Column>

        <Column header="CDR" :sortable="false" class="hidden md:table-cell">
          <template #body="{ data }">
            <Button
              v-if="data.files?.cdr"
              icon="pi pi-check-circle"
              severity="success"
              text
              rounded
              size="small"
              v-tooltip.top="'Descargar CDR (constancia SUNAT)'"
              @click="downloadFile(data.files.cdr)"
            />
            <span v-else class="text-gray-400 text-sm">—</span>
          </template>
        </Column>

        <Column header="Acciones" class="hidden md:table-cell">
          <template #body="{ data }">
            <div class="flex gap-2">
              <Button
                v-if="data.customer_email"
                icon="pi pi-envelope"
                severity="info"
                text
                rounded
                :loading="sendingEmailKey === emailKey(data)"
                v-tooltip.top="`Enviar por email a ${data.customer_email}`"
                @click="handleSendEmail(data)"
              />
              <Button
                icon="pi pi-eye"
                severity="info"
                text
                rounded
                v-tooltip.top="'Ver Detalle'"
                @click="viewDetail(data)"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useBillingDocumentsStore } from '@/stores/billingDocuments.store'
import { useOrdersStore } from '@/stores/orders.store'
import { useToast } from 'primevue/usetoast'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import Dropdown from 'primevue/dropdown'
import type { BillingDocumentFilters } from '@/types/billing.types'
import { useFormatters } from '@/composables/useFormatters'

const { currencySymbol } = useFormatters()

const router = useRouter()
const documentsStore = useBillingDocumentsStore()
const ordersStore = useOrdersStore()
const toast = useToast()
// Los ids de órdenes y de comprobantes manuales viven en tablas distintas y
// pueden colisionar, así que el spinner se identifica por source+id.
const sendingEmailKey = ref<string | null>(null)
const emailKey = (row: any) => `${row?.source ?? 'order'}-${row?.id}`
const legacyLoadingKey = ref<string | null>(null)

const localFilters = ref<BillingDocumentFilters>({
  search: '',
  document_type: '',
  date_from: '',
  date_to: ''
})

const documentTypeOptions = [
  { label: 'Todos', value: '' },
  { label: 'Factura', value: 'factura' },
  { label: 'Boleta', value: 'boleta' }
]

const hasActiveFilters = computed(() =>
  !!(localFilters.value.search || localFilters.value.document_type ||
     localFilters.value.date_from || localFilters.value.date_to)
)

onMounted(() => {
  // El store sobrevive a la navegación, los inputs no: al volver al listado
  // (p.ej. tras emitir un comprobante) se recargaba con los filtros de la
  // consulta anterior mientras la barra de filtros se veía vacía, así que el
  // comprobante recién emitido parecía no haberse guardado. Reflejar los
  // filtros vigentes en los inputs.
  localFilters.value = { ...documentsStore.filters }
  documentsStore.fetchDocuments(documentsStore.pagination.limit, documentsStore.pagination.offset)
})

const applyFilters = () => {
  documentsStore.applyFilters({
    search: localFilters.value.search?.trim() || '',
    document_type: localFilters.value.document_type || '',
    date_from: localFilters.value.date_from || '',
    date_to: localFilters.value.date_to || ''
  })
}

const clearFilters = () => {
  localFilters.value = { search: '', document_type: '', date_from: '', date_to: '' }
  documentsStore.clearFilters()
}

const exportDocs = async (format: 'csv' | 'xlsx') => {
  await documentsStore.exportDocuments(format)
  if (documentsStore.error) {
    toast.add({
      severity: 'error',
      summary: 'Error al exportar',
      detail: documentsStore.error,
      life: 5000
    })
  }
}

const onPage = (event: any) => {
  const offset = event.first
  const limit = event.rows
  documentsStore.fetchDocuments(limit, offset)
}

const formatDate = (dateString: string) => {
  if (!dateString) return '-'

  // Parse date string directly to avoid timezone issues.
  // Los comprobantes con orden traen DATE ("YYYY-MM-DD") y los manuales
  // DATETIME ("YYYY-MM-DD HH:MM:SS"); sin recortar la hora el manual se
  // renderizaba como "03 09:03:01/08/2026".
  const parts = dateString.split(/[ T]/)[0].split('-')
  if (parts.length === 3) {
    const year = parts[0]
    const month = parts[1]
    const day = parts[2]
    return `${day}/${month}/${year}`
  }

  // Fallback for dates with time (DATETIME format)
  const date = new Date(dateString)
  return date.toLocaleDateString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const downloadFile = (url: string) => {
  window.open(url, '_blank')
}

const handleLegacyDownload = async (doc: any, type: 'pdf' | 'xml') => {
  const key = `${doc.id}-${type}`
  try {
    legacyLoadingKey.value = key
    await documentsStore.downloadLegacyDocument(doc.id, type, `${doc.serie}-${doc.correlative}`)
  } catch {
    toast.add({
      severity: 'error',
      summary: 'No se pudo recuperar',
      detail: 'El comprobante no pudo recuperarse del proveedor anterior. Intenta más tarde.',
      life: 5000
    })
  } finally {
    legacyLoadingKey.value = null
  }
}

const viewDetail = (row: any) => {
  // Los comprobantes manuales (source='manual') se resuelven en billing_documents;
  // se pasa el source como query para que el detalle consulte la fuente correcta.
  const query = row?.source === 'manual' ? { source: 'manual' } : undefined
  router.push({ path: `/billing/documents/${row.id}`, query })
}

const handleSendEmail = async (document: any) => {
  if (!document.customer_email) {
    toast.add({
      severity: 'warn',
      summary: 'Sin Email',
      detail: 'Este documento no tiene un email de cliente asociado',
      life: 3000
    })
    return
  }

  try {
    sendingEmailKey.value = emailKey(document)

    // Los manuales no tienen orden: su id es billing_document_id y el endpoint
    // de órdenes apuntaría a una venta ajena (o a un 404).
    if (document.source === 'manual') {
      await documentsStore.sendManualDocumentEmail(document.id)
    } else {
      await ordersStore.resendInvoiceEmail(document.id)
    }

    toast.add({
      severity: 'success',
      summary: 'Email Enviado',
      detail: `Comprobante enviado a ${document.customer_email}`,
      life: 3000
    })
  } catch (error: any) {
    toast.add({
      severity: 'error',
      summary: 'Error al Enviar',
      detail: error.response?.data?.message || error.message || 'No se pudo enviar el email',
      life: 5000
    })
  } finally {
    sendingEmailKey.value = null
  }
}
</script>

<style scoped>
/* Bajo md la tabla muestra solo la columna-tarjeta: sin encabezado, y con
   layout fijo para que la tarjeta tome el ancho disponible (en auto, un texto
   con truncate ensancha la celda a su largo completo y la tarjeta se corta). */
@media (max-width: 767px) {
  :deep(.p-datatable-thead) {
    display: none;
  }

  :deep(.p-datatable-table) {
    table-layout: fixed;
  }
}
</style>
