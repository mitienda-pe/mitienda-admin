<script setup lang="ts">
/**
 * Compras de mercadería: ingreso de stock CON costo, proveedor y comprobante.
 *
 * - "Guardar y recibir" (lo común: la mercadería ya llegó) suma el stock y
 *   recalcula el costo promedio de cada producto en un paso.
 * - "Guardar borrador" deja la compra sin tocar stock ni costo, editable.
 * - Anular una recibida saca el stock y deshace el costo; el API se niega si
 *   lo que entró ya se vendió.
 *
 * Los costos se guardan SIN IGV. El comerciante puede tipearlos con IGV y el
 * API los separa con la tasa del país de la tienda.
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dropdown from 'primevue/dropdown'
import Dialog from 'primevue/dialog'
import Calendar from 'primevue/calendar'
import InputSwitch from 'primevue/inputswitch'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppErrorState from '@/components/ui/AppErrorState.vue'
import InventoryLineItems, { type InventoryLine } from '@/components/inventory/InventoryLineItems.vue'
import { useFormatters } from '@/composables/useFormatters'
import { useStoreConfigStore } from '@/stores/store-config.store'
import type { Warehouse } from '@/api/inventory.api'
import {
  purchasesApi,
  suppliersApi,
  PURCHASE_DOCUMENT_LABELS,
  PURCHASE_STATUS_LABELS,
  type Purchase,
  type PurchaseDetail,
  type PurchaseDocumentType,
  type PurchaseShortage,
  type PurchaseStatus,
  type Supplier
} from '@/api/purchases.api'

const toast = useToast()
const route = useRoute()
const { formatCurrency } = useFormatters()
const storeConfig = useStoreConfigStore()

const taxLabel = computed(() => storeConfig.taxLabel)
// Tienda que no cobra IGV (Nuevo RUS / sin RUC): no recupera el de sus
// compras, así que no se separa y el costo es lo que pagó (el API usa tasa 0).
const chargesTax = computed(() => storeConfig.chargesTax)
const taxRate = computed(() => (chargesTax.value ? storeConfig.taxRatePercent / 100 : 0))
const costSuffix = computed(() => (chargesTax.value ? ` (sin ${taxLabel.value})` : ''))

// ─── Listado ───
const loading = ref(false)
const loadError = ref<string | null>(null)
const purchases = ref<Purchase[]>([])
const page = ref(1)
const perPage = ref(25)
const totalRecords = ref(0)

const filtroEstado = ref<PurchaseStatus | null>(null)
const filtroProveedor = ref<number | null>(null)
const filtroRango = ref<Date[] | null>(null)
const filtroTexto = ref('')

const estados = (Object.keys(PURCHASE_STATUS_LABELS) as PurchaseStatus[]).map((v) => ({
  label: PURCHASE_STATUS_LABELS[v],
  value: v
}))
const comprobantes = (Object.keys(PURCHASE_DOCUMENT_LABELS) as PurchaseDocumentType[]).map((v) => ({
  label: PURCHASE_DOCUMENT_LABELS[v],
  value: v
}))

const suppliers = ref<Supplier[]>([])
const warehouses = ref<Warehouse[]>([])
const defaultWarehouse = ref<number | null>(null)

// ─── Formulario ───
const formVisible = ref(false)
const editingId = ref<number | null>(null)
const guardando = ref(false)
const fProveedor = ref<number | null>(null)
const fAlmacen = ref<number | null>(null)
const fTipoDoc = ref<PurchaseDocumentType | null>('factura')
const fSerie = ref('')
const fNumero = ref('')
const fFecha = ref<Date>(new Date())
const fIncluyeIgv = ref(true)
const fNota = ref('')
const fLineas = ref<InventoryLine[]>([])

// ─── Proveedor rápido ───
const supplierVisible = ref(false)
const sNombre = ref('')
const sTipoDoc = ref<'RUC' | 'DNI' | 'CE' | 'OTRO'>('RUC')
const sNumero = ref('')
const sGuardando = ref(false)

// ─── Detalle / anulación ───
const detalleVisible = ref(false)
const detalle = ref<PurchaseDetail | null>(null)
const cargandoDetalle = ref(false)
const procesando = ref(false)
const anularVisible = ref(false)
const anularMotivo = ref('')
const faltantes = ref<PurchaseShortage[]>([])

function toIsoDate(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

function formatFecha(fecha: string | null): string {
  if (!fecha) return ''
  const [y, m, d] = fecha.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function documento(p: Pick<Purchase, 'comprobante_tipo' | 'comprobante_serie' | 'comprobante_numero'>): string {
  const num = [p.comprobante_serie, p.comprobante_numero].filter(Boolean).join('-')
  const tipo = p.comprobante_tipo ? PURCHASE_DOCUMENT_LABELS[p.comprobante_tipo] : ''
  return [tipo, num].filter(Boolean).join(' ') || 'Sin comprobante'
}

function estadoVariant(estado: PurchaseStatus): 'success' | 'warning' | 'neutral' {
  return estado === 'recibida' ? 'success' : estado === 'borrador' ? 'warning' : 'neutral'
}

function extractMessage(e: unknown, fallback: string): string {
  if (typeof e === 'object' && e !== null) {
    const anyE = e as { response?: { data?: { message?: string; messages?: Record<string, string> } }; message?: string }
    const messages = anyE.response?.data?.messages
    const first = messages ? Object.values(messages)[0] : undefined
    return first || anyE.response?.data?.message || anyE.message || fallback
  }
  return fallback
}

/** Montos que verá el API, para mostrarlos antes de guardar. */
const preview = computed(() => {
  let subtotal = 0
  for (const l of fLineas.value) {
    const costo = l.costo ?? 0
    const sinIgv = fIncluyeIgv.value ? costo / (1 + taxRate.value) : costo
    subtotal += sinIgv * l.cantidad
  }
  const igv = subtotal * taxRate.value
  return { subtotal, igv, total: subtotal + igv }
})

const lineasSinCosto = computed(() => fLineas.value.filter((l) => l.costo == null).length)

const puedeGuardar = computed(
  () => fLineas.value.length > 0 && lineasSinCosto.value === 0 && !guardando.value
)

async function loadPurchases() {
  loading.value = true
  loadError.value = null
  try {
    const [desde, hasta] = filtroRango.value ?? []
    const res = await purchasesApi.list({
      estado: filtroEstado.value,
      proveedor_id: filtroProveedor.value,
      desde: desde ? toIsoDate(desde) : null,
      hasta: hasta ? toIsoDate(hasta) : desde ? toIsoDate(desde) : null,
      q: filtroTexto.value.trim() || null,
      page: page.value,
      per_page: perPage.value
    })
    purchases.value = res.data?.items ?? []
    totalRecords.value = res.data?.pagination?.total_items ?? 0
  } catch (e: unknown) {
    loadError.value = extractMessage(e, 'No se pudieron cargar las compras')
  } finally {
    loading.value = false
  }
}

async function loadSuppliers() {
  try {
    const res = await suppliersApi.list()
    suppliers.value = res.data ?? []
  } catch {
    suppliers.value = []
  }
}

async function loadWarehouses() {
  try {
    const res = await purchasesApi.warehouses()
    warehouses.value = res.data?.items ?? []
    defaultWarehouse.value = res.data?.default_id || warehouses.value[0]?.id || null
  } catch {
    warehouses.value = []
  }
}

function aplicarFiltros() {
  page.value = 1
  loadPurchases()
}

function limpiarFiltros() {
  filtroEstado.value = null
  filtroProveedor.value = null
  filtroRango.value = null
  filtroTexto.value = ''
  aplicarFiltros()
}

function onPage(e: { page: number; rows: number }) {
  page.value = e.page + 1
  perPage.value = e.rows
  loadPurchases()
}

// ─── Formulario ───

function nuevaCompra() {
  editingId.value = null
  fProveedor.value = null
  fAlmacen.value = defaultWarehouse.value
  fTipoDoc.value = 'factura'
  fSerie.value = ''
  fNumero.value = ''
  fFecha.value = new Date()
  fIncluyeIgv.value = true
  fNota.value = ''
  fLineas.value = []
  formVisible.value = true
}

function editarBorrador(d: PurchaseDetail) {
  editingId.value = d.id
  fProveedor.value = d.proveedor_id
  fAlmacen.value = d.almacen_id || defaultWarehouse.value
  fTipoDoc.value = d.comprobante_tipo
  fSerie.value = d.comprobante_serie ?? ''
  fNumero.value = d.comprobante_numero ?? ''
  const [y, m, dd] = d.fecha_emision.split('-').map(Number)
  fFecha.value = new Date(y, m - 1, dd)
  // Los costos guardados están sin IGV: se editan así para no redondear dos veces.
  fIncluyeIgv.value = false
  fNota.value = d.nota ?? ''
  fLineas.value = d.lineas.map((l) => ({
    producto_id: l.producto_id,
    productoatributo_id: l.productoatributo_id,
    nombre: l.producto ?? `#${l.producto_id}`,
    variante: '',
    sku: l.sku ?? '',
    cantidad: l.cantidad,
    costo: l.costo_unitario
  }))
  detalleVisible.value = false
  formVisible.value = true
}

async function guardar(recibir: boolean) {
  if (!puedeGuardar.value) return
  guardando.value = true
  const payload = {
    proveedor_id: fProveedor.value,
    almacen_id: fAlmacen.value,
    comprobante_tipo: fTipoDoc.value,
    comprobante_serie: fSerie.value.trim() || null,
    comprobante_numero: fNumero.value.trim() || null,
    fecha_emision: toIsoDate(fFecha.value),
    precios_incluyen_igv: fIncluyeIgv.value,
    nota: fNota.value.trim() || null,
    items: fLineas.value.map((l) => ({
      producto_id: l.producto_id,
      productoatributo_id: l.productoatributo_id || undefined,
      cantidad: l.cantidad,
      costo_unitario: l.costo ?? 0
    }))
  }
  try {
    let compra: PurchaseDetail | undefined
    if (editingId.value) {
      compra = (await purchasesApi.update(editingId.value, payload)).data
      if (recibir && compra) {
        compra = (await purchasesApi.receive(compra.id)).data
      }
    } else {
      compra = (await purchasesApi.create({ ...payload, recibir })).data
    }
    toast.add({
      severity: 'success',
      summary: recibir ? 'Compra recibida' : 'Borrador guardado',
      detail: recibir
        ? 'El stock y el costo promedio de los productos quedaron actualizados.'
        : 'El stock no cambia hasta que la recibas.',
      life: 4000
    })
    formVisible.value = false
    await loadPurchases()
    if (compra) await verDetalle(compra.id)
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'No se pudo guardar', detail: extractMessage(e, 'Error al guardar la compra'), life: 6000 })
  } finally {
    guardando.value = false
  }
}

// ─── Proveedor rápido ───

function nuevoProveedor() {
  sNombre.value = ''
  sTipoDoc.value = 'RUC'
  sNumero.value = ''
  supplierVisible.value = true
}

async function guardarProveedor() {
  if (!sNombre.value.trim()) return
  sGuardando.value = true
  try {
    const res = await suppliersApi.create({
      nombre: sNombre.value.trim(),
      tipo_documento: sNumero.value.trim() ? sTipoDoc.value : null,
      numero_documento: sNumero.value.trim() || null,
      contacto: null,
      telefono: null,
      email: null,
      nota: null
    })
    await loadSuppliers()
    if (res.data) fProveedor.value = res.data.id
    supplierVisible.value = false
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'No se pudo crear', detail: extractMessage(e, 'Error al crear el proveedor'), life: 5000 })
  } finally {
    sGuardando.value = false
  }
}

// ─── Detalle ───

async function verDetalle(id: number) {
  detalleVisible.value = true
  cargandoDetalle.value = true
  detalle.value = null
  try {
    detalle.value = (await purchasesApi.get(id)).data ?? null
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'Error', detail: extractMessage(e, 'No se pudo cargar la compra'), life: 4000 })
    detalleVisible.value = false
  } finally {
    cargandoDetalle.value = false
  }
}

async function recibir() {
  if (!detalle.value) return
  procesando.value = true
  try {
    detalle.value = (await purchasesApi.receive(detalle.value.id)).data ?? detalle.value
    toast.add({ severity: 'success', summary: 'Compra recibida', detail: 'El stock y el costo promedio quedaron actualizados.', life: 4000 })
    await loadPurchases()
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'No se pudo recibir', detail: extractMessage(e, 'Error al recibir la compra'), life: 5000 })
  } finally {
    procesando.value = false
  }
}

function pedirAnulacion() {
  anularMotivo.value = ''
  faltantes.value = []
  anularVisible.value = true
}

async function anular() {
  if (!detalle.value) return
  procesando.value = true
  faltantes.value = []
  try {
    detalle.value = (await purchasesApi.void(detalle.value.id, anularMotivo.value.trim() || undefined)).data ?? detalle.value
    anularVisible.value = false
    toast.add({ severity: 'success', summary: 'Compra anulada', life: 3000 })
    await loadPurchases()
  } catch (e: unknown) {
    const data = (e as { response?: { data?: { data?: { faltantes?: PurchaseShortage[] } } } }).response?.data?.data
    if (data?.faltantes?.length) {
      faltantes.value = data.faltantes
    } else {
      toast.add({ severity: 'error', summary: 'No se pudo anular', detail: extractMessage(e, 'Error al anular la compra'), life: 5000 })
    }
  } finally {
    procesando.value = false
  }
}

function nombreLinea(productoId: number, varianteId: number): string {
  const l = detalle.value?.lineas.find((x) => x.producto_id === productoId && x.productoatributo_id === varianteId)
  return l?.producto ?? `#${productoId}`
}

onMounted(async () => {
  await Promise.all([loadPurchases(), loadSuppliers(), loadWarehouses()])
  const id = Number(route.query.id)
  if (Number.isFinite(id) && id > 0) await verDetalle(id)
})
</script>

<template>
  <div class="md:p-6">
    <div class="mb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-gray-800">
          Compras
        </h1>
        <p class="text-sm text-gray-500 mt-1">
          Registra la mercadería que compras con su costo. Al recibir una compra se suma el stock y se
          actualiza el costo promedio de cada producto{{ costSuffix }}.
        </p>
      </div>
      <div class="flex gap-2 shrink-0">
        <AppButton
          label="Proveedores"
          icon="pi pi-users"
          variant="outlined"
          @click="$router.push('/purchases/suppliers')"
        />
        <AppButton
          label="Nueva compra"
          icon="pi pi-plus"
          @click="nuevaCompra"
        />
      </div>
    </div>

    <AppErrorState
      v-if="loadError && !purchases.length"
      :message="loadError"
      @retry="loadPurchases"
    />

    <template v-else>
      <!-- Filtros -->
      <div class="bg-white rounded-lg shadow-sm p-4 mb-4 flex flex-wrap gap-3 items-end">
        <div class="w-40">
          <label class="block text-xs font-medium text-gray-600 mb-1">Estado</label>
          <Dropdown
            v-model="filtroEstado"
            :options="estados"
            option-label="label"
            option-value="value"
            placeholder="Todos"
            show-clear
            class="w-full"
            @change="aplicarFiltros"
          />
        </div>
        <div class="w-56">
          <label class="block text-xs font-medium text-gray-600 mb-1">Proveedor</label>
          <Dropdown
            v-model="filtroProveedor"
            :options="suppliers"
            option-label="nombre"
            option-value="id"
            placeholder="Todos"
            filter
            show-clear
            class="w-full"
            @change="aplicarFiltros"
          />
        </div>
        <div class="w-64">
          <label class="block text-xs font-medium text-gray-600 mb-1">Fecha de emisión</label>
          <Calendar
            v-model="filtroRango"
            selection-mode="range"
            date-format="dd/mm/yy"
            placeholder="Todo el periodo"
            show-icon
            class="w-full"
            @date-select="aplicarFiltros"
          />
        </div>
        <div class="w-56">
          <AppInput
            v-model="filtroTexto"
            label="Buscar"
            placeholder="N.º de comprobante o proveedor"
            @keyup.enter="aplicarFiltros"
          />
        </div>
        <AppButton
          label="Buscar"
          variant="outlined"
          @click="aplicarFiltros"
        />
        <AppButton
          label="Limpiar"
          variant="text"
          @click="limpiarFiltros"
        />
      </div>

      <div class="bg-white rounded-lg shadow-sm">
        <DataTable
          :value="purchases"
          :loading="loading"
          lazy
          paginator
          :rows="perPage"
          :rows-per-page-options="[25, 50, 100]"
          :total-records="totalRecords"
          :first="(page - 1) * perPage"
          data-key="id"
          responsive-layout="scroll"
          row-hover
          class="cursor-pointer"
          @page="onPage"
          @row-click="(e) => verDetalle(e.data.id)"
        >
          <template #empty>
            <div class="py-8">
              <AppEmptyState
                title="Todavía no registras compras"
                description="Cuando compres mercadería, regístrala acá para sumar el stock y llevar el costo de tus productos."
                icon="pi-shopping-cart"
              />
            </div>
          </template>

          <Column
            header="Fecha"
            style="width: 110px"
          >
            <template #body="{ data }">
              <span class="text-sm text-gray-600">{{ formatFecha(data.fecha_emision) }}</span>
            </template>
          </Column>
          <Column header="Proveedor">
            <template #body="{ data }">
              <p class="text-sm text-gray-800">
                {{ data.proveedor ?? 'Sin proveedor' }}
              </p>
              <p
                v-if="data.proveedor_documento"
                class="text-xs text-gray-500"
              >
                {{ data.proveedor_documento }}
              </p>
            </template>
          </Column>
          <Column header="Comprobante">
            <template #body="{ data }">
              <span class="text-sm text-gray-700">{{ documento(data) }}</span>
            </template>
          </Column>
          <Column
            v-if="warehouses.length > 1"
            header="Almacén"
          >
            <template #body="{ data }">
              <span class="text-sm text-gray-700">{{ data.almacen ?? '—' }}</span>
            </template>
          </Column>
          <Column
            header="Unidades"
            style="width: 100px"
          >
            <template #body="{ data }">
              <span class="text-sm text-gray-700">{{ data.unidades_total }}</span>
            </template>
          </Column>
          <Column
            header="Total"
            style="width: 130px"
          >
            <template #body="{ data }">
              <span class="text-sm font-semibold text-gray-800">{{ formatCurrency(data.total) }}</span>
            </template>
          </Column>
          <Column
            header="Estado"
            style="width: 120px"
          >
            <template #body="{ data }">
              <AppBadge
                :variant="estadoVariant(data.estado)"
                :label="PURCHASE_STATUS_LABELS[data.estado as PurchaseStatus]"
                size="small"
              />
            </template>
          </Column>
        </DataTable>
      </div>
    </template>

    <!-- Nueva / editar compra -->
    <Dialog
      :draggable="false"
      v-model:visible="formVisible"
      modal
      :header="editingId ? `Editar compra #${editingId}` : 'Nueva compra'"
      :style="{ width: '880px' }"
      :breakpoints="{ '960px': '95vw' }"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="md:col-span-2">
            <label class="block text-xs font-medium text-gray-600 mb-1">Proveedor (opcional)</label>
            <div class="flex gap-2">
              <Dropdown
                v-model="fProveedor"
                :options="suppliers"
                option-label="nombre"
                option-value="id"
                placeholder="Elegir proveedor"
                filter
                show-clear
                class="flex-1"
              />
              <AppButton
                icon="pi pi-plus"
                variant="outlined"
                aria-label="Nuevo proveedor"
                @click="nuevoProveedor"
              />
            </div>
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">Fecha de emisión</label>
            <Calendar
              v-model="fFecha"
              date-format="dd/mm/yy"
              :max-date="new Date()"
              show-icon
              class="w-full"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">Comprobante</label>
            <Dropdown
              v-model="fTipoDoc"
              :options="comprobantes"
              option-label="label"
              option-value="value"
              placeholder="Sin comprobante"
              show-clear
              class="w-full"
            />
          </div>
          <AppInput
            v-model="fSerie"
            label="Serie"
            placeholder="F001"
          />
          <AppInput
            v-model="fNumero"
            label="Número"
            placeholder="00001234"
          />
          <div v-if="warehouses.length > 1">
            <label class="block text-xs font-medium text-gray-600 mb-1">Almacén que recibe</label>
            <Dropdown
              v-model="fAlmacen"
              :options="warehouses"
              option-label="nombre"
              option-value="id"
              class="w-full"
            />
          </div>
        </div>

        <div
          v-if="chargesTax"
          class="flex items-center gap-2"
        >
          <InputSwitch
            v-model="fIncluyeIgv"
            input-id="incluye-igv"
          />
          <label
            for="incluye-igv"
            class="text-sm text-gray-700"
          >
            Los costos que tipeo incluyen {{ taxLabel }} ({{ storeConfig.taxRatePercent }} %)
          </label>
        </div>

        <InventoryLineItems
          v-model="fLineas"
          :almacen-id="fAlmacen"
          source="purchases"
          with-cost
          :cost-label="!chargesTax ? 'Costo' : fIncluyeIgv ? `Costo con ${taxLabel}` : `Costo sin ${taxLabel}`"
          :check-available="false"
        />
        <p
          v-if="lineasSinCosto > 0"
          class="text-xs text-amber-700"
        >
          Falta el costo en {{ lineasSinCosto }} línea(s). Si fue un obsequio, pon 0.
        </p>

        <div class="flex justify-end">
          <dl class="text-sm w-64 space-y-1">
            <div class="flex justify-between">
              <dt class="text-gray-500">
                Subtotal
              </dt><dd>{{ formatCurrency(preview.subtotal) }}</dd>
            </div>
            <div
              v-if="chargesTax"
              class="flex justify-between"
            >
              <dt class="text-gray-500">
                {{ taxLabel }}
              </dt><dd>{{ formatCurrency(preview.igv) }}</dd>
            </div>
            <div class="flex justify-between font-semibold text-gray-800 border-t pt-1">
              <dt>Total</dt><dd>{{ formatCurrency(preview.total) }}</dd>
            </div>
          </dl>
        </div>

        <AppInput
          v-model="fNota"
          label="Nota (opcional)"
          placeholder="Ej.: pedido semanal"
        />
      </div>

      <template #footer>
        <AppButton
          label="Cancelar"
          variant="text"
          @click="formVisible = false"
        />
        <AppButton
          label="Guardar borrador"
          variant="outlined"
          :disabled="!puedeGuardar"
          :loading="guardando"
          @click="guardar(false)"
        />
        <AppButton
          label="Guardar y recibir"
          icon="pi pi-check"
          :disabled="!puedeGuardar"
          :loading="guardando"
          @click="guardar(true)"
        />
      </template>
    </Dialog>

    <!-- Proveedor rápido -->
    <Dialog
      :draggable="false"
      v-model:visible="supplierVisible"
      modal
      header="Nuevo proveedor"
      :style="{ width: '420px' }"
    >
      <div class="space-y-3">
        <AppInput
          v-model="sNombre"
          label="Nombre o razón social"
          required
        />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">Documento</label>
            <Dropdown
              v-model="sTipoDoc"
              :options="['RUC', 'DNI', 'CE', 'OTRO']"
              class="w-full"
            />
          </div>
          <div class="sm:col-span-2">
            <AppInput
              v-model="sNumero"
              label="Número (opcional)"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <AppButton
          label="Cancelar"
          variant="text"
          @click="supplierVisible = false"
        />
        <AppButton
          label="Crear"
          :disabled="!sNombre.trim()"
          :loading="sGuardando"
          @click="guardarProveedor"
        />
      </template>
    </Dialog>

    <!-- Detalle -->
    <Dialog
      :draggable="false"
      v-model:visible="detalleVisible"
      modal
      :header="detalle ? `Compra #${detalle.id}` : 'Compra'"
      :style="{ width: '820px' }"
      :breakpoints="{ '900px': '95vw' }"
    >
      <div
        v-if="cargandoDetalle || !detalle"
        class="py-10 text-center text-gray-500"
      >
        <i class="pi pi-spin pi-spinner text-2xl" />
      </div>

      <div
        v-else
        class="space-y-4"
      >
        <div class="flex flex-wrap items-center gap-3">
          <AppBadge
            :variant="estadoVariant(detalle.estado)"
            :label="PURCHASE_STATUS_LABELS[detalle.estado]"
          />
          <span class="text-sm text-gray-600">{{ documento(detalle) }} · {{ formatFecha(detalle.fecha_emision) }}</span>
          <span class="text-sm text-gray-600">{{ detalle.proveedor ?? 'Sin proveedor' }}</span>
          <span
            v-if="warehouses.length > 1 && detalle.almacen"
            class="text-sm text-gray-600"
          >→ {{ detalle.almacen }}</span>
        </div>

        <p
          v-if="detalle.estado === 'borrador'"
          class="text-sm text-amber-700 bg-amber-50 rounded p-2"
        >
          Borrador: todavía no suma stock ni cambia costos.
        </p>
        <p
          v-if="detalle.estado === 'anulada'"
          class="text-sm text-gray-600 bg-gray-50 rounded p-2"
        >
          Anulada<span v-if="detalle.anulada_motivo">: {{ detalle.anulada_motivo }}</span>
        </p>

        <DataTable
          :value="detalle.lineas"
          data-key="id"
          size="small"
          responsive-layout="scroll"
        >
          <Column header="Producto">
            <template #body="{ data }">
              <p class="text-sm text-gray-800">
                {{ data.producto ?? `#${data.producto_id}` }}
              </p>
              <p class="text-xs text-gray-500">
                {{ data.sku || 'sin SKU' }}
              </p>
            </template>
          </Column>
          <Column
            header="Cant."
            style="width: 70px"
          >
            <template #body="{ data }">
              <span class="text-sm">{{ data.cantidad }}</span>
            </template>
          </Column>
          <Column
            :header="`Costo unit.${costSuffix}`"
            style="width: 140px"
          >
            <template #body="{ data }">
              <span class="text-sm">{{ formatCurrency(data.costo_unitario) }}</span>
            </template>
          </Column>
          <Column
            header="Subtotal"
            style="width: 120px"
          >
            <template #body="{ data }">
              <span class="text-sm">{{ formatCurrency(data.subtotal) }}</span>
            </template>
          </Column>
          <Column
            v-if="detalle.estado !== 'borrador'"
            header="Costo promedio"
            style="width: 170px"
          >
            <template #body="{ data }">
              <span
                v-if="data.costo_resultante != null"
                class="text-xs text-gray-600"
              >
                {{ data.costo_anterior != null ? formatCurrency(data.costo_anterior) : 'sin costo' }}
                <i class="pi pi-arrow-right text-[10px]" />
                <strong class="text-gray-800">{{ formatCurrency(data.costo_resultante) }}</strong>
              </span>
            </template>
          </Column>
        </DataTable>

        <div class="flex justify-end">
          <dl class="text-sm w-64 space-y-1">
            <div class="flex justify-between">
              <dt class="text-gray-500">
                Subtotal
              </dt><dd>{{ formatCurrency(detalle.subtotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-gray-500">
                {{ taxLabel }}
              </dt><dd>{{ formatCurrency(detalle.igv) }}</dd>
            </div>
            <div class="flex justify-between font-semibold text-gray-800 border-t pt-1">
              <dt>Total</dt><dd>{{ formatCurrency(detalle.total) }}</dd>
            </div>
          </dl>
        </div>
        <p
          v-if="detalle.nota"
          class="text-sm text-gray-600"
        >
          Nota: {{ detalle.nota }}
        </p>
      </div>

      <template #footer>
        <template v-if="detalle">
          <AppButton
            v-if="detalle.estado !== 'anulada'"
            label="Anular"
            variant="danger"
            :disabled="procesando"
            @click="pedirAnulacion"
          />
          <AppButton
            v-if="detalle.estado === 'borrador'"
            label="Editar"
            variant="outlined"
            :disabled="procesando"
            @click="editarBorrador(detalle)"
          />
          <AppButton
            v-if="detalle.estado === 'borrador'"
            label="Recibir"
            icon="pi pi-check"
            :loading="procesando"
            @click="recibir"
          />
        </template>
        <AppButton
          label="Cerrar"
          variant="text"
          @click="detalleVisible = false"
        />
      </template>
    </Dialog>

    <!-- Anular -->
    <Dialog
      :draggable="false"
      v-model:visible="anularVisible"
      modal
      header="Anular compra"
      :style="{ width: '480px' }"
    >
      <div class="space-y-3">
        <p class="text-sm text-gray-700">
          <template v-if="detalle?.estado === 'recibida'">
            Se va a sacar del stock lo que entró con esta compra y el costo promedio vuelve a como estaba.
          </template>
          <template v-else>
            El borrador queda anulado. No cambia stock ni costos.
          </template>
        </p>
        <AppInput
          v-model="anularMotivo"
          label="Motivo (opcional)"
          placeholder="Ej.: se cargó dos veces"
        />
        <div
          v-if="faltantes.length"
          class="text-sm text-red-700 bg-red-50 rounded p-3"
        >
          <p class="font-medium mb-1">
            No se puede anular: ya salió parte de lo que entró.
          </p>
          <ul class="list-disc pl-5">
            <li
              v-for="f in faltantes"
              :key="`${f.producto_id}:${f.productoatributo_id}`"
            >
              {{ nombreLinea(f.producto_id, f.productoatributo_id) }}: entraron {{ f.requerido }}, quedan {{ f.disponible }}
            </li>
          </ul>
          <p class="mt-2">
            Si hay que corregir, ajusta el stock del producto en vez de anular la compra.
          </p>
        </div>
      </div>
      <template #footer>
        <AppButton
          label="Cancelar"
          variant="text"
          @click="anularVisible = false"
        />
        <AppButton
          label="Anular compra"
          variant="danger"
          :loading="procesando"
          @click="anular"
        />
      </template>
    </Dialog>
  </div>
</template>
