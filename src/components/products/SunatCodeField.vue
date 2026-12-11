<script setup lang="ts">
/**
 * Código de producto SUNAT (Catálogo N.° 25) en la ficha de producto.
 *
 * Desde el 01-01-2027 SUNAT rechaza la boleta o factura cuyo código no existe en
 * el catálogo (ERR-3496). Sin código, el comprobante sale sin el campo, que es
 * opcional: por eso el campo nunca es obligatorio aquí.
 *
 * El catálogo usa el vocabulario de UNSPSC ("Computadores notebook", no
 * "laptop"), así que además del buscador se ofrecen sugerencias a partir del
 * nombre del producto, palabra por palabra.
 */
import { ref, watch } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import AppButton from '@/components/ui/AppButton.vue'
import { sunatCatalogApi } from '@/api/sunat-catalog.api'
import type { SunatCatalogProduct } from '@/types/sunat-catalog.types'

interface Props {
  modelValue?: string | null
  /** Nombre del producto, para sugerir códigos. */
  productName?: string
  /** Error del backend para `sunat_code` (422). */
  error?: string
  inputId?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: null,
  productName: '',
  error: '',
  inputId: 'sunat-code'
})

const emit = defineEmits<{
  'update:modelValue': [value: string | null]
}>()

// ── Código elegido ──
const selected = ref<SunatCatalogProduct | null>(null)
const selectedMissing = ref(false) // guardado pero no existe en el catálogo
const loadingSelected = ref(false)
const editing = ref(false)

watch(
  () => props.modelValue,
  async code => {
    selectedMissing.value = false
    if (!code) {
      selected.value = null
      return
    }
    if (selected.value?.code === code) return
    loadingSelected.value = true
    try {
      selected.value = await sunatCatalogApi.find(code)
      selectedMissing.value = selected.value === null
    } catch {
      // Sin red no se puede mostrar la ruta; el código sigue guardado.
      selected.value = { code, description: '', class: { code: '', name: '' }, family: { code: '', name: '' }, segment: { code: '', name: '' } }
    } finally {
      loadingSelected.value = false
    }
  },
  { immediate: true }
)

const choose = (item: SunatCatalogProduct) => {
  selected.value = item
  selectedMissing.value = false
  editing.value = false
  query.value = ''
  suggestions.value = []
  suggestedFor.value = ''
  emit('update:modelValue', item.code)
}

const clear = () => {
  selected.value = null
  selectedMissing.value = false
  editing.value = false
  emit('update:modelValue', null)
}

// ── Buscador ──
const query = ref<string | SunatCatalogProduct>('')
const results = ref<SunatCatalogProduct[]>([])
const searching = ref(false)
const searchError = ref('')

const search = async (event: { query: string }) => {
  const q = event.query.trim()
  if (q.length < 2) {
    results.value = []
    return
  }
  searching.value = true
  searchError.value = ''
  try {
    results.value = await sunatCatalogApi.search(q, 30)
  } catch {
    results.value = []
    searchError.value = 'No se pudo buscar en el catálogo. Intenta de nuevo.'
  } finally {
    searching.value = false
  }
}

const onSelect = (event: { value: SunatCatalogProduct }) => choose(event.value)

// ── Sugerencias por nombre ──
const suggestions = ref<SunatCatalogProduct[]>([])
const suggesting = ref(false)
const suggestedFor = ref('')

const STOPWORDS = new Set(['para', 'con', 'sin', 'del', 'los', 'las', 'una', 'unos', 'unas', 'por', 'pack', 'x'])

/**
 * Prueba el nombre completo y después cada palabra (de la más larga a la más
 * corta) hasta juntar algunas opciones. El nombre entero casi nunca calza con
 * el catálogo; una palabra suelta ("camiseta", "arroz") a veces sí.
 */
const suggest = async () => {
  const name = props.productName.trim()
  if (!name) return
  suggesting.value = true
  suggestedFor.value = name
  const found = new Map<string, SunatCatalogProduct>()
  try {
    const words = name
      .toLowerCase()
      .replace(/[^\p{L}\s]/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !STOPWORDS.has(w))
      .sort((a, b) => b.length - a.length)
    const terms = [name, ...new Set(words)].slice(0, 5)
    for (const term of terms) {
      for (const item of await sunatCatalogApi.search(term, 8)) {
        if (!found.has(item.code)) found.set(item.code, item)
      }
      if (found.size >= 8) break
    }
    suggestions.value = [...found.values()].slice(0, 8)
  } catch {
    suggestions.value = []
    searchError.value = 'No se pudo buscar en el catálogo. Intenta de nuevo.'
  } finally {
    suggesting.value = false
  }
}

const path = (item: SunatCatalogProduct) =>
  [item.segment.name, item.family.name, item.class.name].filter(Boolean).join(' › ')
</script>

<template>
  <div>
    <label :for="inputId" class="block text-xs font-medium text-secondary-600 mb-1">
      Código de producto SUNAT
    </label>

    <!-- Código elegido -->
    <div
      v-if="modelValue && !editing"
      class="rounded-lg border p-3"
      :class="selectedMissing || error ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-gray-50'"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-sm text-secondary-800">
            <span class="font-mono font-semibold">{{ modelValue }}</span>
            <span v-if="selected?.description"> · {{ selected.description }}</span>
            <span v-else-if="loadingSelected" class="text-gray-400"> · cargando…</span>
          </p>
          <p v-if="selected && path(selected)" class="text-xs text-gray-500 mt-0.5 truncate" :title="path(selected)">
            {{ path(selected) }}
          </p>
          <p v-if="selectedMissing" class="text-xs text-red-600 mt-1">
            Este código no está en el Catálogo N.° 25. Desde enero de 2027 SUNAT rechazaría el comprobante:
            elige otro o quítalo.
          </p>
        </div>
        <div class="flex gap-1 shrink-0">
          <AppButton variant="text" size="small" label="Cambiar" class="whitespace-nowrap" @click="editing = true" />
          <AppButton variant="text" size="small" label="Quitar" class="whitespace-nowrap" @click="clear" />
        </div>
      </div>
    </div>

    <!-- Buscador -->
    <div v-else>
      <AutoComplete
        v-model="query"
        :input-id="inputId"
        :suggestions="results"
        option-label="description"
        placeholder="Busca por nombre o código (p. ej. camisa, arroz, 4321)"
        class="w-full"
        input-class="w-full"
        :delay="300"
        :min-length="2"
        :loading="searching"
        @complete="search"
        @item-select="onSelect"
      >
        <template #option="{ option }">
          <div class="flex flex-col min-w-0 py-0.5">
            <span class="text-sm text-gray-800">
              <span class="font-mono text-xs text-gray-500 mr-1">{{ option.code }}</span>
              {{ option.description }}
            </span>
            <span class="text-xs text-gray-500 truncate">{{ option.class.name }}</span>
          </div>
        </template>
        <template #empty>
          <div class="px-3 py-2 text-sm text-gray-500">
            Sin resultados. El catálogo usa nombres genéricos: prueba con otra palabra (p. ej. "computador" en vez de
            "laptop").
          </div>
        </template>
      </AutoComplete>

      <!-- Con `label` y no por slot: el slot reemplaza el interior del botón de
           PrimeVue (se pierde el ícono y el texto se parte en varias líneas). -->
      <div class="flex flex-wrap items-center gap-2 mt-2">
        <AppButton
          v-if="productName.trim()"
          variant="outlined"
          size="small"
          icon="pi pi-sparkles"
          label="Sugerir según el nombre"
          class="whitespace-nowrap"
          :loading="suggesting"
          @click="suggest"
        />
        <AppButton
          v-if="editing"
          variant="text"
          size="small"
          label="Cancelar"
          class="whitespace-nowrap"
          @click="editing = false"
        />
      </div>

      <div v-if="suggestions.length" class="mt-1 border border-gray-200 rounded-lg divide-y">
        <p class="px-3 py-1.5 text-xs text-gray-500 truncate" :title="suggestedFor">
          Sugerencias para «{{ suggestedFor }}»
        </p>
        <button
          v-for="item in suggestions"
          :key="item.code"
          type="button"
          class="w-full text-left px-3 py-2 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
          @click="choose(item)"
        >
          <span class="block text-sm text-gray-800">
            <span class="font-mono text-xs text-gray-500 mr-1">{{ item.code }}</span>
            {{ item.description }}
          </span>
          <span class="block text-xs text-gray-500 truncate">{{ path(item) }}</span>
        </button>
      </div>
      <p v-else-if="suggestedFor && !suggesting" class="text-xs text-gray-500 mt-1 break-words">
        No hay sugerencias para «{{ suggestedFor }}». Busca con una palabra más general.
      </p>
    </div>

    <p v-if="error" class="text-xs text-red-600 mt-1">{{ error }}</p>
    <p v-else-if="searchError" class="text-xs text-red-600 mt-1">{{ searchError }}</p>
    <p class="text-xs text-gray-500 mt-1">
      Catálogo N.° 25 de SUNAT. Va en la boleta y la factura; desde enero de 2027 SUNAT rechaza códigos que no existen.
      Si lo dejas vacío, el comprobante sale sin él.
    </p>
  </div>
</template>
