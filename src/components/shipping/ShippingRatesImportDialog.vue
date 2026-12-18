<script setup lang="ts">
import { ref, computed } from 'vue'
import Dialog from 'primevue/dialog'
import FileUpload from 'primevue/fileupload'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { shippingApi } from '@/api/shipping.api'
import { normalizeCsvHeader, parseCsvNumber, parseCsvString } from '@/utils/csv-helpers'
import { formatPrice } from '@/types/shipping.types'
import { useStoreConfigStore } from '@/stores/store-config.store'
import type {
  CountryCode,
  ShippingRateImportAction,
  ShippingRateImportResult,
  ShippingRateImportRow
} from '@/types/shipping.types'

const props = defineProps<{
  visible: boolean
  countryCode: CountryCode
  countryName: string
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  imported: []
}>()

const toast = useToast()
const storeConfig = useStoreConfigStore()

const step = ref<1 | 2 | 3>(1)
const analyzing = ref(false)
const confirming = ref(false)
const selectedFile = ref<File | null>(null)
const parsedRows = ref<ShippingRateImportRow[]>([])
const preview = ref<ShippingRateImportResult | null>(null)
const result = ref<ShippingRateImportResult | null>(null)

const actionTag: Record<ShippingRateImportAction, { label: string; severity: string }> = {
  crear: { label: 'Crear', severity: 'success' },
  actualizar: { label: 'Actualizar', severity: 'info' },
  sin_cambios: { label: 'Sin cambios', severity: 'secondary' },
  ignorar: { label: 'Sin precio', severity: 'secondary' },
  error: { label: 'Error', severity: 'danger' }
}

// Solo se listan las filas que dicen algo: las de "sin precio" de una
// plantilla con todo el país serían miles de filas de ruido.
const visibleRows = computed(() => (preview.value?.filas ?? []).filter(f => f.accion !== 'ignorar'))

const toApply = computed(() => (preview.value?.resumen.crear ?? 0) + (preview.value?.resumen.actualizar ?? 0))

// Cabecera normalizada => campo. Acepta lo que exporta la propia pantalla y
// los nombres más comunes de un archivo armado a mano.
const HEADER_FIELDS: Record<string, keyof Omit<ShippingRateImportRow, 'linea'>> = {
  ubigeo: 'ubigeo',
  codigo_ubigeo: 'ubigeo',
  cod_ubigeo: 'ubigeo',
  codigo_de_ubigeo: 'ubigeo',
  ubigeo_code: 'ubigeo',
  codigo: 'ubigeo',
  precio: 'precio',
  price: 'precio',
  tarifa: 'precio',
  precio_envio: 'precio',
  precio_de_envio: 'precio',
  tiempo: 'tiempo',
  tiempo_entrega: 'tiempo',
  tiempo_de_entrega: 'tiempo',
  unidad: 'unidad',
  unidad_tiempo: 'unidad',
  unidad_de_tiempo: 'unidad'
}

function onFileSelect(event: { files: File[] }) {
  selectedFile.value = event.files[0] ?? null
}

async function analyze() {
  if (!selectedFile.value) return

  const text = await selectedFile.value.text()
  const { headers, rows, delimiter } = parseCsvString(text)

  const fieldByHeader = new Map<string, keyof Omit<ShippingRateImportRow, 'linea'>>()
  for (const h of headers) {
    const field = HEADER_FIELDS[normalizeCsvHeader(h)]
    if (field && ![...fieldByHeader.values()].includes(field)) fieldByHeader.set(h, field)
  }
  const found = new Set(fieldByHeader.values())
  const missing = (['ubigeo', 'precio'] as const).filter(f => !found.has(f))
  if (missing.length) {
    toast.add({
      severity: 'error',
      summary: 'Faltan columnas',
      detail: `El archivo necesita las columnas: ${missing.join(', ')}`,
      life: 6000
    })
    return
  }
  if (rows.length === 0) {
    toast.add({ severity: 'warn', summary: 'El archivo no trae filas', life: 4000 })
    return
  }

  parsedRows.value = rows.map((row, i) => {
    const out: ShippingRateImportRow = { linea: i + 2, ubigeo: '', precio: '', tiempo: '', unidad: '' }
    for (const [header, field] of fieldByHeader) out[field] = row[header] ?? ''
    // Con ";" (Excel en español) la coma es decimal: "12,50" → "12.5".
    // Si no se entiende se manda tal cual para que el servidor lo marque.
    if (out.precio !== '') {
      const n = parseCsvNumber(out.precio, delimiter)
      if (!Number.isNaN(n)) out.precio = String(n)
    }
    return out
  })

  analyzing.value = true
  try {
    const res = await shippingApi.importRates(props.countryCode, parsedRows.value, true)
    if (res.success && res.data) {
      preview.value = res.data
      step.value = 2
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.message, life: 5000 })
    }
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || err.response?.data?.message || 'No se pudo analizar el archivo',
      life: 5000
    })
  } finally {
    analyzing.value = false
  }
}

async function confirmImport() {
  confirming.value = true
  try {
    const res = await shippingApi.importRates(props.countryCode, parsedRows.value, false)
    if (res.success && res.data) {
      result.value = res.data
      step.value = 3
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.message, life: 5000 })
    }
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || err.response?.data?.message || 'No se pudo importar',
      life: 5000
    })
  } finally {
    confirming.value = false
  }
}

function close() {
  if (step.value === 3) emit('imported')
  step.value = 1
  selectedFile.value = null
  parsedRows.value = []
  preview.value = null
  result.value = null
  emit('update:visible', false)
}
</script>

<template>
  <Dialog
    :visible="visible"
    :modal="true"
    :draggable="false"
    :header="`Importar tarifas · ${countryName}`"
    class="w-full md:w-[820px]"
    @update:visible="close"
  >
    <!-- Paso 1: archivo -->
    <div v-if="step === 1" class="space-y-4">
      <p class="text-sm text-gray-600">
        Sube un CSV con una fila por ubicación. Se crean las tarifas nuevas y se actualizan las que ya
        existen; antes de guardar verás qué pasará con cada fila.
      </p>

      <div class="text-xs text-gray-600 bg-gray-50 rounded p-3 space-y-2">
        <p class="font-semibold">Columnas:</p>
        <ul class="space-y-1 list-disc list-inside">
          <li><strong>ubigeo</strong>: obligatorio. El código de la ubicación, el mismo que ves en la columna <em>Código</em> (p. ej. 150101).</li>
          <li><strong>precio</strong>: obligatorio. Es el precio final que paga el cliente<template v-if="storeConfig.chargesTax">, con {{ storeConfig.taxLabel }} incluido</template>. Si lo dejas vacío, la fila se ignora.</li>
          <li><strong>tiempo</strong>: opcional, número entero (por defecto 1).</li>
          <li><strong>unidad</strong>: opcional, <code>dias</code>, <code>horas</code> o <code>minutos</code> (por defecto días).</li>
        </ul>
        <p>
          Las demás columnas (nombres de la ubicación) son solo de referencia. Para partir de un archivo listo,
          usa <strong>Exportar → Plantilla con todas las ubicaciones</strong>.
        </p>
        <p>Importar no elimina tarifas: las que no estén en el archivo se quedan como están.</p>
      </div>

      <FileUpload
        mode="basic"
        accept=".csv,text/csv"
        :maxFileSize="5000000"
        :auto="false"
        chooseLabel="Seleccionar archivo CSV"
        class="w-full"
        @select="onFileSelect"
      />

      <p v-if="selectedFile" class="text-sm text-gray-700">
        <i class="pi pi-file mr-1"></i>
        {{ selectedFile.name }}
        <span class="text-gray-400">({{ (selectedFile.size / 1024).toFixed(1) }} KB)</span>
      </p>
    </div>

    <!-- Paso 2: vista previa -->
    <div v-else-if="step === 2 && preview" class="space-y-4">
      <div class="flex flex-wrap gap-3 text-sm">
        <div class="bg-green-50 rounded px-3 py-2">
          <span class="text-green-700 font-semibold">{{ preview.resumen.crear }}</span>
          <span class="text-green-600 ml-1">nuevas</span>
        </div>
        <div class="bg-primary/5 rounded px-3 py-2">
          <span class="text-primary font-semibold">{{ preview.resumen.actualizar }}</span>
          <span class="text-primary ml-1">a actualizar</span>
        </div>
        <div class="bg-gray-50 rounded px-3 py-2">
          <span class="font-semibold">{{ preview.resumen.sin_cambios }}</span>
          <span class="text-gray-500 ml-1">sin cambios</span>
        </div>
        <div class="bg-gray-50 rounded px-3 py-2">
          <span class="font-semibold">{{ preview.resumen.ignoradas }}</span>
          <span class="text-gray-500 ml-1">sin precio</span>
        </div>
        <div class="bg-red-50 rounded px-3 py-2">
          <span class="text-red-700 font-semibold">{{ preview.resumen.errores }}</span>
          <span class="text-red-600 ml-1">con error</span>
        </div>
      </div>

      <Message v-if="preview.resumen.errores > 0" severity="warn" :closable="false" class="text-sm">
        Las filas con error no se importan. Corrígelas en el archivo y vuelve a subirlo, o continúa solo con las válidas.
      </Message>
      <Message v-if="toApply === 0" severity="info" :closable="false" class="text-sm">
        No hay tarifas nuevas ni cambios que guardar.
      </Message>

      <DataTable
        :value="visibleRows"
        :paginator="visibleRows.length > 12"
        :rows="12"
        dataKey="linea"
        size="small"
        class="text-sm"
        scrollable
        scrollHeight="340px"
        stripedRows
      >
        <Column field="linea" header="Línea" style="width: 70px" />
        <Column field="ubigeo" header="Código" style="width: 100px">
          <template #body="{ data }">
            <span class="font-mono text-xs">{{ data.ubigeo || '—' }}</span>
          </template>
        </Column>
        <Column field="nombre" header="Ubicación" style="min-width: 150px">
          <template #body="{ data }">{{ data.nombre || '—' }}</template>
        </Column>
        <Column header="Precio" style="min-width: 130px">
          <template #body="{ data }">
            <template v-if="data.precio !== null">
              <span
                v-if="data.accion === 'actualizar' && data.precio_actual !== null && data.precio_actual !== data.precio"
                class="text-gray-400 line-through mr-1"
              >{{ formatPrice(data.precio_actual, countryCode) }}</span>
              <span>{{ formatPrice(data.precio, countryCode) }}</span>
            </template>
            <span v-else class="text-gray-400">—</span>
          </template>
        </Column>
        <Column header="Tiempo" style="width: 100px">
          <template #body="{ data }">
            <span v-if="data.tiempo !== null">{{ data.tiempo }} {{ data.unidad }}</span>
            <span v-else class="text-gray-400">—</span>
          </template>
        </Column>
        <Column header="Acción" style="width: 120px">
          <template #body="{ data }">
            <Tag :value="actionTag[data.accion as ShippingRateImportAction].label" :severity="actionTag[data.accion as ShippingRateImportAction].severity" />
          </template>
        </Column>
        <Column field="mensaje" header="Detalle" style="min-width: 160px">
          <template #body="{ data }">
            <span class="text-gray-500 text-xs">{{ data.mensaje }}</span>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Paso 3: resultado -->
    <div v-else-if="step === 3 && result" class="text-center py-6">
      <i class="pi pi-check-circle text-5xl text-green-500 mb-4"></i>
      <h3 class="text-xl font-semibold text-gray-900 mb-2">Importación completada</h3>
      <p class="text-gray-600">
        Se crearon <strong>{{ result.resumen.crear }}</strong> tarifas y se actualizaron
        <strong>{{ result.resumen.actualizar }}</strong>.
        <template v-if="result.resumen.errores > 0">
          <strong>{{ result.resumen.errores }}</strong> filas con error no se importaron.
        </template>
      </p>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <template v-if="step === 1">
          <Button label="Cancelar" severity="secondary" text @click="close" />
          <Button label="Revisar archivo" icon="pi pi-search" :loading="analyzing" :disabled="!selectedFile" @click="analyze" />
        </template>
        <template v-else-if="step === 2">
          <Button label="Atrás" severity="secondary" text :disabled="confirming" @click="step = 1" />
          <Button
            :label="`Guardar ${toApply} tarifas`"
            icon="pi pi-check"
            :loading="confirming"
            :disabled="toApply === 0"
            @click="confirmImport"
          />
        </template>
        <template v-else>
          <Button label="Cerrar" @click="close" />
        </template>
      </div>
    </template>
  </Dialog>
</template>
