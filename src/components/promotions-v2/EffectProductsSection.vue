<template>
  <div class="rounded-lg bg-white shadow">
    <div class="flex items-center justify-between border-b border-gray-200 px-5 py-4">
      <div class="flex items-center gap-2">
        <i class="pi pi-box text-primary"></i>
        <div>
          <h3 class="text-sm font-semibold text-gray-900">Productos del efecto</h3>
          <p class="text-xs text-gray-500">
            {{ effectLabel }} — {{ linkedProducts.length }} producto(s) vinculados
          </p>
        </div>
      </div>
      <button
        class="inline-flex items-center rounded-md bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
        @click="showDialog = true"
      >
        <i class="pi pi-link mr-1"></i> Gestionar productos
      </button>
    </div>

    <!-- Aviso: productos rebajados en la tienda que no activan la promoción -->
    <div v-if="uncoveredIds.length > 0" class="border-b border-amber-200 bg-amber-50 px-5 py-3">
      <div class="flex items-start gap-2 text-xs text-amber-700">
        <i class="pi pi-exclamation-triangle mt-0.5"></i>
        <div class="flex-1">
          <p>
            <strong>{{ uncoveredIds.length }} producto(s)</strong> se muestran con descuento en la tienda,
            pero no están en la condición "El carrito contiene productos". Si el cliente compra solo
            esos, el checkout cobra el precio completo.
          </p>
          <p v-if="uncoveredNames.length > 0" class="mt-1 text-amber-600">
            {{ uncoveredNames.join(', ') }}{{ uncoveredIds.length > uncoveredNames.length ? '…' : '' }}
          </p>
          <button
            class="mt-2 inline-flex items-center rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            :disabled="isSyncingCondition"
            @click="addUncoveredToConditions"
          >
            <i class="pi mr-1" :class="isSyncingCondition ? 'pi-spinner pi-spin' : 'pi-plus'"></i>
            Agregarlos a la condición
          </button>
        </div>
      </div>
    </div>

    <!-- Aviso: regalo no entregable (todos los productos con variantes/sin stock) -->
    <div v-if="noDeliverableGift" class="border-b border-amber-200 bg-amber-50 px-5 py-3">
      <p class="flex items-start gap-2 text-xs text-amber-700">
        <i class="pi pi-exclamation-triangle mt-0.5"></i>
        <span>
          Ningún producto vinculado puede entregarse como regalo (todos tienen variantes o no
          tienen stock). El motor no agregará ningún regalo. Vincula un producto sin variantes y con stock.
        </span>
      </p>
    </div>

    <!-- Linked products preview -->
    <div v-if="linkedProducts.length === 0" class="px-5 py-6 text-center">
      <p class="text-sm text-gray-400">Sin productos vinculados. Haz clic en "Gestionar productos" para agregar.</p>
    </div>
    <div v-else class="divide-y divide-gray-100">
      <div
        v-for="product in linkedProducts.slice(0, 10)"
        :key="product.id"
        class="flex items-center justify-between px-5 py-2.5"
      >
        <div class="flex items-center gap-3 min-w-0">
          <img
            v-if="product.image"
            :src="product.image"
            class="h-8 w-8 rounded object-cover flex-shrink-0"
            alt=""
          />
          <div class="h-8 w-8 rounded bg-gray-100 flex-shrink-0 flex items-center justify-center" v-else>
            <i class="pi pi-image text-xs text-gray-400"></i>
          </div>
          <div class="min-w-0">
            <p class="text-sm font-medium text-gray-900 truncate">{{ product.name }}</p>
            <p class="text-xs text-gray-500">SKU: {{ product.sku || '-' }}</p>
          </div>
        </div>
        <span
          v-if="isGiftEffect && !isDeliverableGift(product)"
          class="inline-flex flex-shrink-0 items-center rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700"
          :title="`No se entregará como regalo: ${giftIneligibleReason(product)}`"
        >
          No entregable · {{ giftIneligibleReason(product) }}
        </span>
      </div>
      <div v-if="linkedProducts.length > 10" class="px-5 py-2 text-center">
        <p class="text-xs text-gray-400">y {{ linkedProducts.length - 10 }} producto(s) más...</p>
      </div>
    </div>

    <!-- Link Dialog -->
    <Dialog
      v-model:visible="showDialog"
      :modal="true"
      header="Vincular productos al efecto"
      :style="{ width: '900px', maxWidth: '95vw' }"
      :closable="!isSaving"
    >
      <!-- Loading -->
      <div v-if="isLoading" class="flex justify-center py-12">
        <i class="pi pi-spinner pi-spin text-4xl text-primary"></i>
      </div>

      <!-- Two panels -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Left: Available products -->
        <div class="rounded-lg border overflow-hidden">
          <div class="bg-gray-50 px-4 py-3 border-b">
            <h3 class="text-sm font-semibold text-gray-700">Productos disponibles</h3>
            <p class="text-xs text-gray-400 mt-0.5">
              {{ searchUnlinked ? `${unlinkedProducts.length} resultado(s)` : `${unlinkedProducts.length} productos más recientes` }}
            </p>
          </div>

          <div class="p-3 border-b">
            <input
              v-model="searchUnlinked"
              type="text"
              placeholder="Buscar por nombre, SKU o código de barras..."
              class="block w-full rounded-md border-gray-300 text-sm shadow-sm focus:border-primary focus:ring-primary"
              @input="debouncedSearch"
            />
            <div v-if="unlinkedProducts.length > 0" class="flex justify-end mt-2">
              <button
                v-if="selectedUnlinked.length < unlinkedProducts.length"
                type="button"
                class="text-xs text-primary hover:underline"
                @click="selectedUnlinked = unlinkedProducts.map(p => p.id)"
              >
                Seleccionar todos ({{ unlinkedProducts.length }})
              </button>
              <button
                v-else
                type="button"
                class="text-xs text-gray-500 hover:underline"
                @click="selectedUnlinked = []"
              >
                Deseleccionar todos
              </button>
            </div>
          </div>

          <div class="h-80 overflow-y-auto">
            <div v-if="isSearching" class="flex justify-center py-12">
              <i class="pi pi-spinner pi-spin text-2xl text-primary"></i>
            </div>
            <div v-else-if="unlinkedProducts.length === 0" class="p-4 text-center text-gray-400">
              <i class="pi pi-inbox mb-2 text-2xl"></i>
              <p class="text-sm">{{ searchUnlinked ? 'Sin resultados' : 'No hay productos disponibles' }}</p>
            </div>
            <div v-else class="divide-y">
              <label
                v-for="product in unlinkedProducts"
                :key="product.id"
                class="flex cursor-pointer items-center gap-3 p-3 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  :checked="selectedUnlinked.includes(product.id)"
                  @change="toggleSelection(selectedUnlinked, product.id)"
                  class="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-medium text-gray-900 truncate">{{ product.name }}</p>
                  <p class="text-xs text-gray-500">SKU: {{ product.sku || '-' }}</p>
                </div>
              </label>
            </div>

            <p v-if="hasMoreResults" class="border-t bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Hay más productos que coinciden. Afina la búsqueda para verlos.
            </p>
          </div>

          <div class="flex items-center justify-between border-t bg-gray-50 px-4 py-3">
            <span class="text-sm text-gray-500">{{ selectedUnlinked.length }} seleccionados</span>
            <button
              class="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
              :disabled="selectedUnlinked.length === 0 || isSaving"
              @click="linkSelected"
            >
              Agregar <i class="pi pi-arrow-right ml-1"></i>
            </button>
          </div>
        </div>

        <!-- Right: Linked products -->
        <div class="rounded-lg border overflow-hidden">
          <div class="bg-primary/5 px-4 py-3 border-b">
            <h3 class="text-sm font-semibold text-primary">Productos vinculados</h3>
            <p class="text-xs text-primary/70 mt-0.5">{{ linkedProducts.length }} productos en este efecto</p>
          </div>

          <div class="p-3 border-b">
            <input
              v-model="searchLinked"
              type="text"
              placeholder="Buscar vinculados..."
              class="block w-full rounded-md border-gray-300 text-sm shadow-sm focus:border-primary focus:ring-primary"
            />
            <div v-if="filteredLinked.length > 0" class="flex justify-end mt-2">
              <button
                v-if="selectedLinked.length < filteredLinked.length"
                type="button"
                class="text-xs text-primary hover:underline"
                @click="selectedLinked = filteredLinked.map(p => p.id)"
              >
                Seleccionar todos ({{ filteredLinked.length }})
              </button>
              <button
                v-else
                type="button"
                class="text-xs text-gray-500 hover:underline"
                @click="selectedLinked = []"
              >
                Deseleccionar todos
              </button>
            </div>
          </div>

          <div class="h-80 overflow-y-auto">
            <div v-if="filteredLinked.length === 0" class="p-4 text-center text-gray-400">
              <i class="pi pi-inbox mb-2 text-2xl"></i>
              <p class="text-sm">{{ searchLinked ? 'Sin resultados' : 'No hay productos vinculados' }}</p>
            </div>
            <div v-else class="divide-y">
              <label
                v-for="product in filteredLinked"
                :key="product.id"
                class="flex cursor-pointer items-center gap-3 p-3 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  :checked="selectedLinked.includes(product.id)"
                  @change="toggleSelection(selectedLinked, product.id)"
                  class="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-medium text-gray-900 truncate">{{ product.name }}</p>
                  <p class="text-xs text-gray-500">SKU: {{ product.sku || '-' }}</p>
                </div>
              </label>
            </div>
          </div>

          <div class="flex items-center justify-between border-t bg-gray-50 px-4 py-3">
            <button
              class="inline-flex items-center rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              :disabled="selectedLinked.length === 0 || isSaving"
              @click="unlinkSelected"
            >
              <i class="pi pi-arrow-left mr-1"></i> Quitar
            </button>
            <span class="text-sm text-gray-500">{{ selectedLinked.length }} seleccionados</span>
          </div>
        </div>
      </div>

      <template #footer>
        <button
          class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          @click="showDialog = false"
          :disabled="isSaving"
        >
          Cerrar
        </button>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import { useToast } from 'primevue/usetoast'
import { productsApi } from '@/api/products.api'
import { usePromotionV2Store } from '@/stores/promotion-v2.store'
import { useFormatters } from '@/composables/useFormatters'
import type { PromotionV2Condition } from '@/types/promotion-v2.types'
import { conditionProductIds } from '@/config/promotion-v2-config-schemas'

const { currencySymbol } = useFormatters()

interface ProductItem {
  id: number
  sku: string
  name: string
  image?: string
  stock: number
  unlimitedStock: boolean
  hasVariants: boolean
}

const props = defineProps<{
  promotionId: number
  effect: {
    effect_id: number
    type: string
    config: Record<string, any> | null
  }
  conditions: PromotionV2Condition[]
}>()

const toast = useToast()
const store = usePromotionV2Store()

const effectLabel = computed(() => {
  const config = props.effect.config || {}
  if (props.effect.type === 'percentage_discount_product') {
    return `${config.percentage || 0}% descuento`
  }
  if (props.effect.type === 'fixed_discount_product') {
    const amount = Number(config.amount || 0)
    return amount ? `${currencySymbol.value} ${amount.toFixed(2)} desc. x unidad` : 'Descuento fijo por producto'
  }
  if (props.effect.type === 'override_price') {
    // El config guarda soles (campo currency), no centavos.
    const price = Number(config.new_price || 0)
    return price ? `Precio especial: ${currencySymbol.value} ${price.toFixed(2)}` : 'Precio especial'
  }
  if (props.effect.type === 'gift_product') {
    return `${config.gift_quantity || 1} unidad(es) gratis`
  }
  if (props.effect.type === 'buy_x_pay_y') {
    return `Lleva ${config.buy_quantity || '?'}, paga ${config.pay_quantity || '?'}`
  }
  return props.effect.type
})

// Tope de resultados por búsqueda en el panel izquierdo. Es una página del API,
// no el catálogo: si se llena avisamos que hay más (`hasMoreResults`).
const SEARCH_LIMIT = 50

const showDialog = ref(false)
const isLoading = ref(false)
const isSearching = ref(false)
const isSaving = ref(false)
// Productos vinculados, resueltos por ID contra el API. Antes salían de filtrar
// una página de 1000 productos, así que en catálogos grandes los más antiguos
// no aparecían ni en el listado ni en el buscador.
const linkedProducts = ref<ProductItem[]>([])
// Resultados del panel izquierdo: una página del API, no el catálogo entero.
const searchResults = ref<ProductItem[]>([])
const searchUnlinked = ref('')
const searchLinked = ref('')
const selectedUnlinked = ref<number[]>([])
const selectedLinked = ref<number[]>([])

const productIds = computed<number[]>(() =>
  props.effect.config?.product_ids || []
)

// Cuántos pidió la última búsqueda: SEARCH_LIMIT + los ya vinculados, porque
// esos se descartan en el cliente. Con un tope fijo de 50, un efecto con 50
// productos recientes vinculados dejaba el panel vacío (cupón 1740).
const lastRequestedLimit = ref(SEARCH_LIMIT)
const hasMoreResults = computed(() => searchResults.value.length >= lastRequestedLimit.value)

// Productos rebajados que no activan la promo. La vitrina rebaja todo producto
// del efecto, pero el checkout exige además cada condición "El carrito contiene
// productos": un producto ausente de una de ellas se cobra a precio de lista si
// va solo en el carrito (venta WEB113996401BE, tienda 11399). El API ya arrastra
// la condición cuando es espejo del efecto; esto cubre las que ya divergieron.
// El regalo queda fuera: la vitrina no lo muestra como rebaja.
const productConditions = computed(() =>
  props.conditions.filter(c => c.type === 'cart_contains_product')
)

const uncoveredIds = computed<number[]>(() => {
  // El NxM tampoco rebaja en vitrina ni necesita condición: el efecto ya exige
  // las N unidades.
  if (isGiftEffect.value || props.effect.type === 'buy_x_pay_y') return []
  return productIds.value.filter(id =>
    productConditions.value.some(c => !conditionProductIds(c.config).includes(Number(id)))
  )
})

const uncoveredNames = computed(() =>
  linkedProducts.value
    .filter(p => uncoveredIds.value.includes(p.id))
    .slice(0, 5)
    .map(p => p.name)
)

const isSyncingCondition = ref(false)

async function addUncoveredToConditions() {
  isSyncingCondition.value = true
  try {
    for (const condition of productConditions.value) {
      const current = conditionProductIds(condition.config)
      const missing = productIds.value.map(Number).filter(id => !current.includes(id))
      if (missing.length === 0) continue
      const { product_id: _legacy, ...config } = condition.config || {}
      await store.editRule(props.promotionId, 'conditions', condition.condition_id, {
        type: condition.type,
        config: { ...config, product_ids: [...current, ...missing] },
      })
    }
  } finally {
    isSyncingCondition.value = false
  }
}

// Elegibilidad de regalo: el motor (PromotionV2GiftResolver) NO entrega productos
// con variantes ni sin stock. Solo aplica al efecto gift_product; en %/precio
// especial las variantes/stock no descalifican. Es un aviso aproximado: el flag
// de variantes del listado (producto_sw_preciofijo==0) casi siempre coincide con
// el conteo real de variantes que usa el resolver.
const isGiftEffect = computed(() => props.effect.type === 'gift_product')

function isDeliverableGift(p: ProductItem): boolean {
  if (p.hasVariants) return false
  if (!p.unlimitedStock && p.stock <= 0) return false
  return true
}

function giftIneligibleReason(p: ProductItem): string {
  if (p.hasVariants) return 'tiene variantes'
  if (!p.unlimitedStock && p.stock <= 0) return 'sin stock'
  return ''
}

// Solo evaluamos elegibilidad cuando ya cargaron los productos, para no mostrar
// un falso "no entregable" mientras linkedProducts está vacío.
const noDeliverableGift = computed(() =>
  isGiftEffect.value &&
  !isLoading.value &&
  linkedProducts.value.length > 0 &&
  linkedProducts.value.every(p => !isDeliverableGift(p))
)

// El panel izquierdo ya viene filtrado del servidor; aquí solo sacamos los que
// ya están vinculados para que no aparezcan en ambas columnas.
const unlinkedProducts = computed(() =>
  searchResults.value.filter(p => !productIds.value.includes(p.id))
)

// Los vinculados sí están completos en memoria (se piden por ID), así que el
// buscador de la derecha puede filtrar en el cliente sin perder nada.
const filteredLinked = computed(() => {
  if (!searchLinked.value) return linkedProducts.value
  const q = searchLinked.value.toLowerCase()
  return linkedProducts.value.filter(p =>
    p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)
  )
})

function toggleSelection(list: number[], id: number) {
  const index = list.indexOf(id)
  if (index >= 0) {
    list.splice(index, 1)
  } else {
    list.push(id)
  }
}

function toProductItem(p: any): ProductItem {
  return {
    id: p.id,
    name: p.name,
    sku: p.sku || '',
    image: p.images?.[0]?.url || null,
    stock: typeof p.stock === 'number' ? p.stock : Number(p.stock) || 0,
    unlimitedStock: !!p.unlimited_stock,
    hasVariants: !!p.has_variation_attributes,
  }
}

// Los vinculados se piden por ID: el efecto puede apuntar a productos viejos que
// no entran en ninguna primera página del catálogo.
async function loadLinkedProducts() {
  const ids = productIds.value
  if (ids.length === 0) {
    linkedProducts.value = []
    return
  }

  isLoading.value = true
  try {
    const response = await productsApi.getProducts({ ids, limit: ids.length })
    linkedProducts.value = (response.data || []).map(toProductItem)
  } catch {
    linkedProducts.value = []
  } finally {
    isLoading.value = false
  }
}

// Token para descartar respuestas que llegan fuera de orden: con debounce corto
// una búsqueda lenta puede aterrizar después de otra más nueva.
let searchToken = 0

async function searchAvailableProducts() {
  const token = ++searchToken
  const term = searchUnlinked.value.trim()

  const limit = SEARCH_LIMIT + productIds.value.length

  isSearching.value = true
  try {
    const response = await productsApi.getProducts({
      search: term || undefined,
      limit,
      page: 1,
    })
    if (token !== searchToken) return
    lastRequestedLimit.value = limit
    searchResults.value = (response.data || []).map(toProductItem)
  } catch {
    if (token !== searchToken) return
    searchResults.value = []
  } finally {
    if (token === searchToken) isSearching.value = false
  }
}

let searchTimeout: ReturnType<typeof setTimeout> | null = null

function debouncedSearch() {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(searchAvailableProducts, 400)
}

async function updateProductIds(newIds: number[]) {
  isSaving.value = true
  try {
    const updatedConfig = {
      ...props.effect.config,
      product_ids: newIds,
    }
    await store.editRule(
      props.promotionId,
      'effects',
      props.effect.effect_id,
      { type: props.effect.type, config: updatedConfig }
    )
    return true
  } catch {
    // P. ej. el producto ya está en otro efecto de la promo: el motor sumaría
    // ambos descuentos, así que el API lo rechaza y aquí se explica por qué.
    toast.add({
      severity: 'error',
      summary: 'No se guardaron los productos',
      detail: store.error || 'Error al actualizar el efecto',
      life: 8000,
    })
    return false
  } finally {
    isSaving.value = false
  }
}

async function linkSelected() {
  const newIds = [...productIds.value, ...selectedUnlinked.value]
  if (await updateProductIds(newIds)) selectedUnlinked.value = []
}

async function unlinkSelected() {
  const newIds = productIds.value.filter(id => !selectedLinked.value.includes(id))
  if (await updateProductIds(newIds)) selectedLinked.value = []
}

// Load products when dialog opens
watch(showDialog, (visible) => {
  if (visible) {
    selectedUnlinked.value = []
    selectedLinked.value = []
    searchUnlinked.value = ''
    searchLinked.value = ''
    searchAvailableProducts()
  }
})

// Los vinculados se recargan solos al montar y cada vez que cambia el efecto
// (agregar, quitar, o una edición hecha desde otra parte de la pantalla).
watch(productIds, loadLinkedProducts, { immediate: true, deep: true })
</script>
