<script setup lang="ts">
/**
 * Carga masiva de movimientos desde un CSV (sku, cantidad, costo). Dos pasos:
 * vista previa (el API resuelve SKUs y valida, sin escribir) y confirmación
 * (aplica las filas válidas como un solo movimiento en el kardex).
 */
import { computed, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import { useToast } from 'primevue/usetoast'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormatters } from '@/composables/useFormatters'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { parseCsvString } from '@/utils/csv-helpers'
import { apiErrorMessage } from '@/utils/api-error'
import {
  inventoryApi,
  type ManualMovementType,
  type MovementImportResult,
  type MovementImportRow,
  type Warehouse
} from '@/api/inventory.api'

const props = defineProps<{
  visible: boolean
  warehouses: Warehouse[]
  defaultWarehouse: number | null
  tipos: Array<{ label: string; value: ManualMovementType; hint: string }>
}>()

const emit = defineEmits<{
  'update:visible': [boolean]
  imported: []
}>()

const toast = useToast()
const storeConfig = useStoreConfigStore()
const { formatCurrency } = useFormatters()

const tipo = ref<ManualMovementType>('entrada')
const almacen = ref<number | null>(null)
const motivo = ref('')
const fileName = ref('')
const rows = ref<MovementImportRow[]>([])
const fileError = ref<string | null>(null)
const preview = ref<MovementImportResult | null>(null)
const loading = ref(false)

const MAX_ROWS = 1000

const costNote = computed(() =>
  storeConfig.chargesTax ? `sin ${storeConfig.taxLabel}` : 'tal como lo pagaste'
)

watch(
  () => props.visible,
  (v) => {
    if (!v) return
    tipo.value = 'entrada'
    almacen.value = props.defaultWarehouse
    motivo.value = ''
    fileName.value = ''
    rows.value = []
    fileError.value = null
    preview.value = null
  }
)

// Cambiar tipo o almacén invalida la vista previa (el costo solo vale en ingresos).
watch([tipo, almacen], () => {
  preview.value = null
})

function downloadTemplate() {
  const csv = '﻿sku,cantidad,costo\nABC-001,10,12.50\nABC-002,5,\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'plantilla-movimientos.csv'
  a.click()
  URL.revokeObjectURL(url)
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  preview.value = null
  rows.value = []
  fileError.value = null
  if (!file) return
  fileName.value = file.name

  const { headers, rows: parsed } = parseCsvString(await file.text())
  if (!headers.includes('sku') || !headers.includes('cantidad')) {
    fileError.value = 'El archivo debe tener las columnas "sku" y "cantidad" (y "costo", opcional).'
    return
  }
  if (parsed.length === 0) {
    fileError.value = 'El archivo no tiene filas.'
    return
  }
  if (parsed.length > MAX_ROWS) {
    fileError.value = `Máximo ${MAX_ROWS} filas por archivo; este tiene ${parsed.length}.`
    return
  }
  // parseCsvString salta las filas vacías: el número de línea se aproxima
  // al orden; se usa solo para ubicar errores.
  rows.value = parsed.map((r, i) => ({
    linea: i + 2,
    sku: r.sku ?? '',
    cantidad: r.cantidad ?? '',
    costo: r.costo ?? ''
  }))
}

async function run(dryRun: boolean) {
  if (!almacen.value || rows.value.length === 0) return
  loading.value = true
  try {
    const res = await inventoryApi.importMovements({
      tipo: tipo.value,
      almacen_id: almacen.value,
      motivo: motivo.value.trim() || undefined,
      dry_run: dryRun,
      rows: rows.value
    })
    if (dryRun) {
      preview.value = res.data ?? null
      return
    }
    toast.add({
      severity: 'success',
      summary: 'Movimientos registrados',
      detail: `${res.data?.aplicados ?? 0} línea(s) aplicadas al kardex.`,
      life: 4000
    })
    emit('imported')
    emit('update:visible', false)
  } catch (e) {
    toast.add({
      severity: 'error',
      summary: 'No se pudo procesar',
      detail: apiErrorMessage(e, 'Revisa el archivo e inténtalo de nuevo'),
      life: 5000
    })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    :draggable="false"
    header="Importar movimientos desde CSV"
    :style="{ width: '680px' }"
    :breakpoints="{ '768px': '95vw' }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Tipo de movimiento</label>
          <Dropdown
            v-model="tipo"
            :options="tipos"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Almacén</label>
          <Dropdown
            v-model="almacen"
            :options="warehouses"
            option-label="nombre"
            option-value="id"
            placeholder="Selecciona un almacén"
            class="w-full"
          />
        </div>
      </div>

      <AppInput
        v-model="motivo"
        label="Motivo"
        placeholder="Ej: inventario inicial, devolución de proveedor..."
        :maxlength="191"
      />

      <div class="rounded-lg border border-gray-200 p-3 text-sm text-gray-600">
        Columnas: <strong>sku</strong> (de la variante, o del producto si no tiene variantes),
        <strong>cantidad</strong> (entero mayor a 0)<template v-if="tipo === 'entrada'"> y <strong>costo</strong>
          unitario, opcional, {{ costNote }}: si lo indicas se recalcula el costo promedio</template>.
        <button
          type="button"
          class="text-primary hover:underline ml-1"
          @click="downloadTemplate"
        >
          Descargar plantilla
        </button>
      </div>

      <div>
        <input
          type="file"
          accept=".csv,text/csv"
          class="block w-full text-sm text-gray-600 file:mr-3 file:rounded file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-white"
          @change="onFile"
        />
        <p
          v-if="fileError"
          class="text-xs text-red-600 mt-1"
        >
          {{ fileError }}
        </p>
        <p
          v-else-if="rows.length"
          class="text-xs text-gray-500 mt-1"
        >
          {{ fileName }}: {{ rows.length }} fila(s).
        </p>
      </div>

      <div
        v-if="preview"
        class="space-y-2"
      >
        <p class="text-sm">
          <span class="font-semibold text-primary">{{ preview.validas.length }}</span> línea(s) listas
          <template v-if="preview.errores.length">
            · <span class="font-semibold text-red-600">{{ preview.errores.length }}</span> con error (no se aplican)
          </template>
        </p>
        <div
          v-if="preview.errores.length"
          class="max-h-40 overflow-y-auto rounded border border-red-100 bg-red-50 p-2 text-xs text-red-700"
        >
          <p
            v-for="e in preview.errores"
            :key="`${e.linea}-${e.sku}`"
          >
            Fila {{ e.linea }}<template v-if="e.sku"> ({{ e.sku }})</template>: {{ e.mensaje }}
          </p>
        </div>
        <div
          v-if="preview.validas.length"
          class="max-h-48 overflow-y-auto rounded border border-gray-200 text-xs"
        >
          <table class="w-full">
            <thead class="bg-gray-50 text-gray-500">
              <tr>
                <th class="text-left px-2 py-1">
                  SKU
                </th>
                <th class="text-left px-2 py-1">
                  Producto
                </th>
                <th class="text-right px-2 py-1">
                  Cantidad
                </th>
                <th
                  v-if="tipo === 'entrada'"
                  class="text-right px-2 py-1"
                >
                  Costo
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="l in preview.validas"
                :key="l.linea"
                class="border-t border-gray-100"
              >
                <td class="px-2 py-1">
                  {{ l.sku }}
                </td>
                <td class="px-2 py-1 truncate max-w-[16rem]">
                  {{ l.nombre }}
                </td>
                <td class="px-2 py-1 text-right">
                  {{ l.cantidad }}
                </td>
                <td
                  v-if="tipo === 'entrada'"
                  class="px-2 py-1 text-right"
                >
                  {{ l.costo != null ? formatCurrency(l.costo) : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <template #footer>
      <AppButton
        label="Cancelar"
        variant="outlined"
        @click="emit('update:visible', false)"
      />
      <AppButton
        v-if="!preview"
        label="Revisar archivo"
        :disabled="!rows.length || !almacen"
        :loading="loading"
        @click="run(true)"
      />
      <AppButton
        v-else
        :label="`Registrar ${preview.validas.length} línea(s)`"
        :disabled="!preview.validas.length"
        :loading="loading"
        @click="run(false)"
      />
    </template>
  </Dialog>
</template>
