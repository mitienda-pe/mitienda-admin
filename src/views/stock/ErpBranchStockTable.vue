<script setup lang="ts">
/**
 * Stock por almacén de una tienda con NetSuite, en solo lectura.
 *
 * El stock lo escribe la sincronización de NetSuite (cada hora), así que aquí
 * no se edita: se consulta. Sirve para ver qué falta en cada almacén — el
 * checkout no deja comprar con envío a un distrito si el almacén de su zona no
 * tiene stock del carrito.
 */
import { ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dropdown from 'primevue/dropdown'
import AppBadge from '@/components/ui/AppBadge.vue'
import {
  branchStockApi,
  type ErpBranchStockAlmacen,
  type ErpBranchStockItem
} from '@/api/branch-stock.api'

const props = defineProps<{
  initialAlmacenes: ErpBranchStockAlmacen[]
  initialItems: ErpBranchStockItem[]
  initialTotal: number
  initialPerPage: number
  initialSyncedAt: string | null
}>()

const toast = useToast()

const almacenes = ref<ErpBranchStockAlmacen[]>(props.initialAlmacenes)
const rows = ref<ErpBranchStockItem[]>(props.initialItems)
const totalRecords = ref(props.initialTotal)
const perPage = ref(props.initialPerPage)
const syncedAt = ref<string | null>(props.initialSyncedAt)
const loading = ref(false)
const search = ref('')
const page = ref(1)
const sinStockEn = ref<number | null>(null)

let searchTimer: ReturnType<typeof setTimeout> | null = null

const filterOptions = ref([
  { label: 'Todos los productos', value: null as number | null },
  ...props.initialAlmacenes.map((a) => ({ label: `Sin stock en ${a.nombre}`, value: a.id as number | null }))
])

async function load() {
  loading.value = true
  try {
    const res = await branchStockApi.erp({
      search: search.value || undefined,
      page: page.value,
      sin_stock_en: sinStockEn.value
    })
    const data = res.data
    if (!data || !data.erp) return
    almacenes.value = data.almacenes
    rows.value = data.items
    totalRecords.value = data.pagination.total_items
    perPage.value = data.pagination.per_page
    syncedAt.value = data.synced_at
  } catch (e: unknown) {
    const anyE = e as { response?: { data?: { message?: string } } }
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: anyE?.response?.data?.message || 'No se pudo cargar el stock',
      life: 4000
    })
  } finally {
    loading.value = false
  }
}

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    load()
  }, 350)
}

function onFilterChange() {
  page.value = 1
  load()
}

function onPage(e: { page: number }) {
  page.value = e.page + 1
  load()
}

function stockOf(item: ErpBranchStockItem, almacenId: number): number {
  return item.stock_almacenes[String(almacenId)] ?? 0
}

function formatSync(value: string | null): string {
  if (!value) return 'sin datos'
  const d = new Date(value.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
}

</script>

<template>
  <div class="space-y-4">
    <div class="bg-white rounded-lg shadow-sm p-4 flex flex-wrap items-end gap-4">
      <div class="flex-1 min-w-[200px]">
        <label class="block text-sm font-medium text-gray-700 mb-1">Buscar producto</label>
        <span class="p-input-icon-left w-full">
          <i class="pi pi-search" />
          <input
            v-model="search"
            type="text"
            placeholder="Nombre o SKU"
            class="w-full border border-gray-300 rounded-md px-3 py-2 pl-9 text-sm"
            @input="onSearchInput"
          />
        </span>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Mostrar</label>
        <Dropdown
          v-model="sinStockEn"
          :options="filterOptions"
          optionLabel="label"
          optionValue="value"
          class="w-64"
          @change="onFilterChange"
        />
      </div>
      <div class="text-xs text-gray-500 pb-2">
        Última sincronización con NetSuite: <span class="font-medium">{{ formatSync(syncedAt) }}</span>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm">
      <DataTable
        :value="rows"
        :loading="loading"
        :paginator="true"
        :rows="perPage"
        :totalRecords="totalRecords"
        :lazy="true"
        stripedRows
        class="p-datatable-sm"
        responsiveLayout="scroll"
        @page="onPage"
      >
        <template #empty>
          <div class="py-8 text-center text-gray-500">No hay productos para mostrar.</div>
        </template>
        <Column header="SKU" style="min-width: 110px">
          <template #body="{ data }">
            <span class="text-sm text-gray-600">{{ data.sku || '—' }}</span>
          </template>
        </Column>
        <Column header="Producto" style="min-width: 240px">
          <template #body="{ data }">
            <div class="flex items-center gap-2">
              <span class="text-sm">{{ data.nombre }}</span>
              <AppBadge v-if="!data.publicado" variant="neutral" size="small">no publicado</AppBadge>
              <AppBadge v-if="data.tiene_variantes" variant="info" size="small">variantes</AppBadge>
            </div>
          </template>
        </Column>
        <Column
          v-for="a in almacenes"
          :key="a.id"
          :header="a.nombre"
          style="min-width: 120px"
          bodyClass="text-right"
          headerClass="text-right"
        >
          <template #body="{ data }">
            <span v-if="data.stock_ilimitado" class="text-sm text-gray-400">∞</span>
            <span
              v-else
              class="text-sm"
              :class="stockOf(data, a.id) <= 0 ? 'text-red-600 font-semibold' : 'text-gray-800'"
            >
              {{ stockOf(data, a.id) }}
            </span>
          </template>
        </Column>
        <Column header="Total" style="min-width: 90px" bodyClass="text-right" headerClass="text-right">
          <template #body="{ data }">
            <span class="text-sm text-gray-600">{{ data.stock_ilimitado ? '∞' : data.stock_total }}</span>
          </template>
        </Column>
      </DataTable>
    </div>

    <p class="text-xs text-gray-500">
      El stock de cada almacén viene de NetSuite y se actualiza cada hora; se corrige en NetSuite, no aquí.
      Un pedido con envío a domicilio solo se acepta si el almacén que atiende el distrito tiene stock de todo el carrito.
    </p>
  </div>
</template>
