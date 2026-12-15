<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCatalogStore } from '@/stores/catalog.store'
import { useGammaStore } from '@/stores/gamma.store'
import { useProductTypeStore } from '@/stores/product-type.store'
import { productManagementApi } from '@/api/product-management.api'
import { productsApi } from '@/api/products.api'
import { prepareProductPhoto } from '@/utils/productPhoto'
import { isNarrowViewport } from '@/utils/deviceClass'
import { umamiTrack } from '@/utils/umami'
import { trackEvent } from '@/utils/analytics'
import { usePlanStore } from '@/stores/plan.store'
import { useStoreConfigStore } from '@/stores/store-config.store'
import CostInput from '@/components/products/CostInput.vue'
import { useOnboarding } from '@/composables/useOnboarding'
import QuotaBanner from '@/components/plan/QuotaBanner.vue'
import ProductAiQuickStart from '@/components/products/ProductAiQuickStart.vue'
import type { AiProductDraft } from '@/utils/aiProductDraft'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Dropdown from 'primevue/dropdown'
import SelectButton from 'primevue/selectbutton'
import ProductCategoryTree from '@/components/products/ProductCategoryTree.vue'
import Checkbox from 'primevue/checkbox'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import type { ProductCreatePayload } from '@/types/product.types'
import SunatCodeField from '@/components/products/SunatCodeField.vue'
import { useFormatters } from '@/composables/useFormatters'

const { currencyIso, currencySymbol } = useFormatters()

const router = useRouter()
const route = useRoute()
// Llegó desde "Crear con IA" (pantalla de productos vacía): foco en la caja de IA.
const aiAutofocus = route.query.ai === '1'
const catalogStore = useCatalogStore()
const gammaStore = useGammaStore()
const productTypeStore = useProductTypeStore()
const planStore = usePlanStore()
const storeConfigStore = useStoreConfigStore()
const { resumeTourIfPending } = useOnboarding()
const toast = useToast()

const saving = ref(false)

// ── Pantalla angosta (celular) ──
// Ahí el formulario muestra solo lo necesario para el primer producto (foto,
// nombre, precio, stock, descripción, categorías) y el resto va en "Más
// opciones". En computadora se ve todo, como siempre.
const narrow = isNarrowViewport()
const showAdvanced = ref(!narrow)
// Campos que viven en "Más opciones": si uno tiene error, se abre.
const ADVANCED_FIELDS = ['sku', 'barcode', 'price_without_tax', 'cost', 'min_purchase_qty', 'max_purchase_qty', 'brand_id', 'gamma_id', 'order', 'tax_affectation', 'sunat_code']

// ── Foto (opcional) ──
// Se sube después de crear el producto, con el mismo endpoint de la ficha.
// En el celular el selector ofrece cámara o galería.
const photoFile = ref<File | null>(null)
const photoPreview = ref<string | null>(null)
const photoError = ref<string | null>(null)
const preparingPhoto = ref(false)
const photoInput = ref<HTMLInputElement | null>(null)

const clearPhotoPreview = () => {
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
  photoPreview.value = null
}

const onPhotoSelected = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  photoError.value = null
  preparingPhoto.value = true
  try {
    const prepared = await prepareProductPhoto(file)
    if (!prepared.ok) {
      photoError.value = prepared.error
      umamiTrack('producto_foto_rechazada')
      return
    }
    clearPhotoPreview()
    photoFile.value = prepared.file
    photoPreview.value = URL.createObjectURL(prepared.file)
  } finally {
    preparingPhoto.value = false
  }
}

const removePhoto = () => {
  clearPhotoPreview()
  photoFile.value = null
  photoError.value = null
}

onUnmounted(clearPhotoPreview)

// SKU availability check
type SkuStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error'
const skuStatus = ref<SkuStatus>('idle')
let skuCheckTimer: ReturnType<typeof setTimeout> | null = null
let skuCheckSeq = 0

const form = ref<ProductCreatePayload>({
  name: '',
  product_type_id: 1, // 1 = físico (por defecto)
  sku: '',
  barcode: '',
  price: undefined,
  price_without_tax: undefined,
  cost: null,
  tax_affectation: 1,
  icbper: false, // Bolsa plástica afecta a ICBPER (Ley 30884)
  sunat_code: null,
  igv_percent: storeConfigStore.taxRatePercent,
  stock: undefined,
  unlimited_stock: false,
  max_purchase_qty: 0,
  min_purchase_qty: 0,
  description: '',
  description_short: '',
  brand_id: null,
  gamma_id: null,
  categories: [],
  published: true,
  published_pos: true,
  order: undefined,
})

const errors = ref<Record<string, string>>({})

// Tipo seleccionado y su capacidad de envío. Un servicio (requires_shipping=false)
// no necesita stock ni envío; ocultamos esos campos y lo marcamos ilimitado.
const selectedType = computed(() => productTypeStore.getById(form.value.product_type_id))
const requiresShipping = computed(() => selectedType.value?.requires_shipping ?? true)

// Límite de compra por producto: solo se ofrece si la tienda lo tiene encendido
// en Configuración.
const purchaseLimitEnabled = computed(() => storeConfigStore.draftConfig.sw_limitarproducto === 1)

watch(requiresShipping, (needsShipping) => {
  if (!needsShipping) {
    // Servicio: sin control de stock. Lo dejamos ilimitado por defecto.
    form.value.unlimited_stock = true
  }
})

// Margen estimado = (precio de venta - costo de compra) / precio de venta
// Precio y costo SIN impuesto: el costo se guarda sin IGV desde 2026-12-14,
// y el precio de un producto gravado lo incluye.
const estimatedMargin = computed(() => {
  const price = Number(form.value.price ?? 0)
  const cost = Number(form.value.cost ?? 0)
  if (!price || !cost || cost <= 0) return null
  const rate = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
  const priceNet = form.value.tax_affectation === 1 && storeConfigStore.chargesTax ? price / (1 + rate) : price
  return Math.round(((priceNet - cost) / priceNet) * 100)
})

const taxAffectationOptions = computed(() => [
  { label: `Gravado (con ${storeConfigStore.taxLabel})`, value: 1 },
  { label: 'Exonerado', value: 2 },
  { label: 'Inafecto', value: 3 },
])

// El country config puede llegar después de montar el form (lo carga
// DashboardLayout). En Perú la tasa sigue al país; fuera de Perú se conserva la
// elegida si es una tasa legal del país.
watch(() => storeConfigStore.taxRatePercent, (rate) => {
  form.value.igv_percent = storeConfigStore.isPeru ? rate : storeConfigStore.resolveTaxPercent(form.value.igv_percent)
})

// Tasa reducida por producto (fuera de Perú, p. ej. 1% en protectores solares de
// Costa Rica). Solo aplica a productos gravados.
const showTaxRateSelector = computed(() =>
  !storeConfigStore.isPeru && storeConfigStore.taxRateOptions.length > 1 && form.value.tax_affectation === 1)
const taxRateSelectOptions = computed(() =>
  storeConfigStore.taxRateOptions.map((rate, i) => ({ label: i === 0 ? `${rate}% (general)` : `${rate}%`, value: rate })))
const onTaxRateChange = () => {
  if (form.value.price != null) onPriceChange(form.value.price)
}

// ── Gamma cascading ──
const gammaOptions = computed(() => gammaStore.gammasByBrand || [])

const handleBrandChange = async () => {
  form.value.gamma_id = null
  gammaStore.clearGammasByBrand()
  if (form.value.brand_id) {
    await gammaStore.fetchByBrand(form.value.brand_id)
  }
}

// ── Price auto-calculation ──
const onPriceChange = (value: number | null) => {
  form.value.price = value ?? undefined
  if (form.value.tax_affectation === 1 && value != null) {
    const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
    form.value.price_without_tax = parseFloat((value / (1 + igv)).toFixed(8))
  } else if (form.value.tax_affectation !== 1 && value != null) {
    form.value.price_without_tax = value
  }
}

const onPriceWithoutTaxChange = (value: number | null) => {
  form.value.price_without_tax = value ?? undefined
  if (form.value.tax_affectation === 1 && value != null) {
    const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
    form.value.price = parseFloat((value * (1 + igv)).toFixed(2))
  } else if (form.value.tax_affectation !== 1 && value != null) {
    form.value.price = value
  }
}

const onTaxAffectationChange = () => {
  if (form.value.tax_affectation === 1) {
    if (form.value.price != null) {
      const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
      form.value.price_without_tax = parseFloat((form.value.price / (1 + igv)).toFixed(8))
    }
  } else {
    if (form.value.price != null) {
      form.value.price_without_tax = form.value.price
    }
  }
}

onMounted(async () => {
  umamiTrack('producto_alta_abierta', { celular: narrow })
  if (catalogStore.categories.length === 0 || catalogStore.brands.length === 0) {
    await catalogStore.fetchAll()
  }
  productTypeStore.fetchTypes()
  if (!storeConfigStore.isLoaded) {
    storeConfigStore.fetchConfig()
  }
  resumeTourIfPending()
})

// Debounced SKU availability check
watch(() => form.value.sku, (newSku) => {
  if (skuCheckTimer) clearTimeout(skuCheckTimer)
  errors.value.sku = ''
  const sku = (newSku || '').trim()
  if (!sku) {
    skuStatus.value = 'idle'
    return
  }
  skuStatus.value = 'checking'
  const seq = ++skuCheckSeq
  skuCheckTimer = setTimeout(async () => {
    try {
      const res = await productManagementApi.checkSkuAvailability(sku)
      if (seq !== skuCheckSeq) return
      if (res.success && res.data) {
        skuStatus.value = res.data.available ? 'available' : 'taken'
      } else {
        skuStatus.value = 'error'
      }
    } catch {
      if (seq !== skuCheckSeq) return
      skuStatus.value = 'error'
    }
  }, 400)
})

// Borrador de "Crear con IA": llena lo que trajo y deja el resto como está.
const applyAiDraft = (draft: AiProductDraft) => {
  form.value.name = draft.name
  if (draft.description_short) form.value.description_short = draft.description_short
  if (draft.price != null) onPriceChange(draft.price)
  errors.value = {}
}

const openAdvancedIfNeeded = () => {
  if (Object.keys(errors.value).some(field => ADVANCED_FIELDS.includes(field))) showAdvanced.value = true
}

const validate = (): boolean => {
  errors.value = {}

  if (!form.value.name || form.value.name.trim().length < 3) {
    errors.value.name = 'El nombre debe tener al menos 3 caracteres'
  }

  if (form.value.price != null && form.value.price < 0) {
    errors.value.price = 'El precio no puede ser negativo'
  }

  if (form.value.stock != null && form.value.stock < 0) {
    errors.value.stock = 'El stock no puede ser negativo'
  }

  if (form.value.description_short && form.value.description_short.length > 360) {
    errors.value.description_short = 'La descripción no puede exceder 360 caracteres'
  }

  // Un mínimo mayor que el tope deja el producto imposible de comprar. El API
  // también lo rechaza; acá se avisa antes, junto al campo.
  const minQty = form.value.min_purchase_qty ?? 0
  const maxQty = form.value.max_purchase_qty ?? 0
  if (maxQty > 0 && minQty > maxQty) {
    errors.value.min_purchase_qty = `La cantidad mínima no puede ser mayor que la máxima (${maxQty})`
  }

  if (skuStatus.value === 'taken') {
    errors.value.sku = 'Este SKU ya está en uso en tu tienda'
  }

  openAdvancedIfNeeded()
  return Object.keys(errors.value).length === 0
}

const handleSave = async () => {
  if (!validate()) {
    umamiTrack('producto_alta_invalida', { campos: Object.keys(errors.value).join(',') })
    return
  }

  try {
    saving.value = true
    const response = await productManagementApi.createProduct(form.value)
    if (response.success && response.data) {
      const productId = response.data.id
      let photoFailed = false
      if (photoFile.value) {
        try {
          const uploaded = await productsApi.uploadImage(productId, photoFile.value)
          photoFailed = !uploaded.success
        } catch {
          photoFailed = true
        }
      }
      toast.add(photoFailed
        ? {
            severity: 'warn',
            summary: 'Producto creado sin foto',
            detail: `"${form.value.name}" se creó, pero la foto no se pudo subir. Agrégala desde la ficha del producto.`,
            life: 6000,
          }
        : {
            severity: 'success',
            summary: 'Producto creado',
            detail: `"${form.value.name}" se creó correctamente`,
            life: 3000,
          })
      umamiTrack('producto_creado', { con_foto: !!photoFile.value && !photoFailed, celular: narrow })
      trackEvent('product_created', { has_photo: !!photoFile.value && !photoFailed, is_mobile: narrow })
      // `nuevo=1`: la ficha ofrece agregar otro producto.
      router.push({ name: 'ProductDetail', params: { id: productId }, query: { nuevo: '1' } })
    } else {
      toast.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo crear el producto',
        life: 5000,
      })
    }
  } catch (err: any) {
    const data = err.response?.data
    // API may return { messages: { field: msg, ... } } for validation errors
    const fieldMessages = data?.messages
    if (fieldMessages && typeof fieldMessages === 'object') {
      for (const [field, msg] of Object.entries(fieldMessages)) {
        errors.value[field] = String(msg)
      }
      if (fieldMessages.sku) {
        skuStatus.value = 'taken'
      }
      openAdvancedIfNeeded()
      const detail = Object.values(fieldMessages).join(' · ')
      toast.add({ severity: 'error', summary: 'Error', detail, life: 5000 })
    } else {
      const detail = data?.message || 'Error al crear el producto'
      toast.add({ severity: 'error', summary: 'Error', detail, life: 5000 })
    }
    if (err.response?.status === 403 && data?.quota) {
      planStore.refreshPlan()
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="max-w-2xl">
    <!-- Header -->
    <div class="flex items-center gap-4 mb-6">
      <Button
        icon="pi pi-arrow-left"
        text
        rounded
        severity="secondary"
        @click="router.push({ name: 'Products' })"
      />
      <h1 class="text-3xl font-bold text-secondary">Nuevo Producto</h1>
    </div>

    <!-- Quota Banner -->
    <QuotaBanner
      v-if="planStore.quotas && planStore.quotas.max_products > 0"
      :current="planStore.quotas.current_products"
      :max="planStore.quotas.max_products"
      resource-label="productos"
    />

    <ProductAiQuickStart :autofocus="aiAutofocus" @draft="applyAiDraft" />

    <div class="bg-white rounded-lg shadow p-4 sm:p-6 space-y-5">
      <!-- Foto (opcional): se sube al crear el producto -->
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Foto del producto</label>
        <input
          ref="photoInput"
          type="file"
          accept="image/*"
          class="hidden"
          @change="onPhotoSelected"
        />
        <div v-if="photoPreview" class="flex items-center gap-4">
          <img :src="photoPreview" alt="Foto del producto" class="w-24 h-24 object-cover rounded-lg border border-gray-200" />
          <div class="flex flex-col items-start gap-1">
            <Button label="Cambiar foto" icon="pi pi-refresh" size="small" text @click="photoInput?.click()" />
            <Button label="Quitar" icon="pi pi-trash" size="small" text severity="secondary" @click="removePhoto" />
          </div>
        </div>
        <button
          v-else
          type="button"
          class="w-full flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 py-6 text-gray-500 hover:border-primary hover:text-primary transition-colors"
          :disabled="preparingPhoto"
          @click="photoInput?.click()"
        >
          <i :class="preparingPhoto ? 'pi pi-spin pi-spinner' : 'pi pi-camera'" class="text-2xl"></i>
          <span class="text-sm font-medium">{{ narrow ? 'Tomar o elegir una foto' : 'Elegir una foto' }}</span>
          <span class="text-xs text-gray-400">Mínimo 600×600 px. Puedes agregar más fotos después.</span>
        </button>
        <small v-if="photoError" class="block text-red-500 mt-1">{{ photoError }}</small>
      </div>

      <!-- Nombre -->
      <div data-tour="product-name">
        <label for="name" class="block text-sm font-medium text-gray-700 mb-1">
          Nombre del producto <span class="text-red-500">*</span>
        </label>
        <InputText
          id="name"
          v-model="form.name"
          placeholder="Ej: Polo basico algodon"
          class="w-full"
          :class="{ 'p-invalid': errors.name }"
        />
        <small v-if="errors.name" class="text-red-500">{{ errors.name }}</small>
      </div>

      <!-- Tipo de producto (físico / servicio) -->
      <div v-if="productTypeStore.publicTypes.length > 1">
        <label class="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
        <SelectButton
          v-model="form.product_type_id"
          :options="productTypeStore.publicTypes"
          optionLabel="name"
          optionValue="id"
          :allowEmpty="false"
          aria-labelledby="product-type"
        />
        <small class="block text-gray-500 mt-1">
          {{ requiresShipping
            ? 'Producto físico: requiere stock y envío.'
            : 'Servicio: sin stock ni envío. El cliente recibe un código/QR de canje.' }}
        </small>
      </div>

      <!-- SKU + Barcode -->
      <div v-show="showAdvanced" data-tour="product-sku" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="sku" class="block text-sm font-medium text-gray-700 mb-1">
            SKU
          </label>
          <div class="relative">
            <InputText
              id="sku"
              v-model="form.sku"
              placeholder="Se genera automaticamente"
              class="w-full"
              :class="{
                'p-invalid': errors.sku || skuStatus === 'taken',
              }"
            />
            <span
              v-if="skuStatus !== 'idle' && form.sku"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-sm"
              :class="{
                'text-gray-400': skuStatus === 'checking',
                'text-green-600': skuStatus === 'available',
                'text-red-500': skuStatus === 'taken' || skuStatus === 'error',
              }"
            >
              <i v-if="skuStatus === 'checking'" class="pi pi-spin pi-spinner" />
              <i v-else-if="skuStatus === 'available'" class="pi pi-check-circle" />
              <i v-else-if="skuStatus === 'taken'" class="pi pi-times-circle" />
              <i v-else-if="skuStatus === 'error'" class="pi pi-exclamation-triangle" />
            </span>
          </div>
          <small
            v-if="skuStatus === 'taken'"
            class="text-red-500"
          >Este SKU ya está en uso en tu tienda</small>
          <small
            v-else-if="skuStatus === 'available'"
            class="text-green-600"
          >SKU disponible</small>
          <small
            v-else-if="skuStatus === 'error'"
            class="text-red-500"
          >No se pudo verificar el SKU</small>
          <small
            v-else-if="errors.sku"
            class="text-red-500"
          >{{ errors.sku }}</small>
          <small v-else class="text-gray-400">Codigo unico del producto</small>
        </div>
        <div>
          <label for="barcode" class="block text-sm font-medium text-gray-700 mb-1">
            Codigo de barras
          </label>
          <InputText
            id="barcode"
            v-model="form.barcode"
            placeholder="Ej: 7501234567890"
            class="w-full"
          />
        </div>
      </div>

      <!-- Precios e Impuestos -->
      <div data-tour="product-prices" class="border-t border-gray-100 pt-4">
        <h3 class="text-sm font-semibold text-gray-700 mb-3">Precios e Impuestos</h3>

        <!-- Afectación, tasa, ICBPER y código SUNAT: van en "Más opciones" en el celular -->
        <div v-show="showAdvanced">
        <!-- Afectacion IGV -->
        <div class="mb-4">
          <label for="tax" class="block text-sm font-medium text-gray-700 mb-1">
            Afectacion {{ storeConfigStore.taxLabel }}
          </label>
          <Dropdown
            id="tax"
            v-model="form.tax_affectation"
            :options="taxAffectationOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full md:w-64"
            @change="onTaxAffectationChange"
          />
        </div>

        <div v-if="showTaxRateSelector" class="mb-4">
          <label for="tax-rate" class="block text-sm font-medium text-gray-700 mb-1">
            Tasa de {{ storeConfigStore.taxLabel }}
          </label>
          <Dropdown
            id="tax-rate"
            v-model="form.igv_percent"
            :options="taxRateSelectOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full md:w-64"
            @change="onTaxRateChange"
          />
          <small class="block text-gray-500 mt-1">
            <template v-if="storeConfigStore.countryConfig?.iso2 === 'CR'">
              General 13%. Los protectores solares registrados ante el Ministerio de Salud que no dañan los arrecifes van al 1% (Ley 10548).
            </template>
            <template v-else>General {{ storeConfigStore.taxRatePercent }}%.</template>
          </small>
        </div>

        <!-- ICBPER (Ley 30884). NO dispara onTaxAffectationChange: el tributo va
             encima del IGV y no altera price_without_tax. -->
        <div v-if="storeConfigStore.isPeru" class="mb-4 flex items-start gap-2">
          <Checkbox inputId="icbper" v-model="form.icbper" :binary="true" />
          <label for="icbper" class="cursor-pointer">
            <span class="block text-sm font-medium text-gray-700">Bolsa plástica (ICBPER)</span>
            <span class="block text-xs text-gray-500">Cobra S/ 0.50 por unidad además del IGV (Ley N.° 30884).</span>
          </label>
        </div>

        <!-- Código de producto SUNAT (Catálogo N.° 25): va en la boleta y la factura. -->
        <div v-if="storeConfigStore.isPeru" class="mb-4">
          <SunatCodeField v-model="form.sunat_code" input-id="sunat-code" :product-name="form.name" />
        </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <!-- Precio con IGV -->
          <div>
            <label for="price" class="block text-sm font-medium text-gray-700 mb-1">
              Precio con {{ storeConfigStore.taxLabel }} ({{ currencySymbol }})
            </label>
            <InputNumber
              id="price"
              :modelValue="form.price"
              @update:modelValue="onPriceChange"
              mode="currency"
              :currency="currencyIso"
              currencyDisplay="narrowSymbol"
              locale="es-PE"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              class="w-full"
              :class="{ 'p-invalid': errors.price }"
            />
            <small v-if="errors.price" class="text-red-500">{{ errors.price }}</small>
          </div>

          <!-- Precio sin IGV -->
          <div v-show="showAdvanced">
            <label for="price-no-tax" class="block text-sm font-medium text-gray-700 mb-1">
              Precio sin {{ storeConfigStore.taxLabel }} ({{ currencySymbol }})
            </label>
            <InputNumber
              id="price-no-tax"
              :modelValue="form.price_without_tax"
              @update:modelValue="onPriceWithoutTaxChange"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="8"
              class="w-full"
            />
            <small class="text-gray-400">Hasta 8 decimales</small>
          </div>
        </div>

        <!-- Costo de compra (para calcular ganancia) -->
        <div v-show="showAdvanced" class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div>
            <label for="cost" class="block text-sm font-medium text-gray-700 mb-1">
              Costo de compra<template v-if="storeConfigStore.chargesTax"> (sin {{ storeConfigStore.taxLabel }})</template>
            </label>
            <CostInput
              v-model="form.cost"
              input-id="cost"
              :taxable="form.tax_affectation === 1"
              :rate-percent="form.igv_percent"
            />
            <small class="text-gray-400">
              Lo que te cuesta el producto. Se usa para calcular tu ganancia (no se muestra al cliente).
              Si registras compras, se actualiza solo con el costo promedio.
            </small>
          </div>
          <div v-if="estimatedMargin !== null" class="flex items-end pb-6">
            <span class="text-sm text-gray-600">
              Margen estimado: <span class="font-semibold text-primary">{{ estimatedMargin }}%</span>
            </span>
          </div>
        </div>
      </div>

      <!-- Stock (no aplica a servicios: stock ilimitado) -->
      <div v-if="requiresShipping" data-tour="product-stock" class="border-t border-gray-100 pt-4">
        <h3 class="text-sm font-semibold text-gray-700 mb-3">Stock</h3>
        <div class="flex items-center gap-4">
          <div class="flex-1 max-w-[200px]">
            <InputNumber
              id="stock"
              v-model="form.stock"
              :min="0"
              :useGrouping="false"
              :disabled="form.unlimited_stock"
              class="w-full"
              :class="{ 'p-invalid': errors.stock }"
            />
            <small v-if="errors.stock" class="text-red-500">{{ errors.stock }}</small>
          </div>
          <div class="flex items-center gap-2">
            <Checkbox
              id="unlimited"
              v-model="form.unlimited_stock"
              :binary="true"
            />
            <label for="unlimited" class="text-sm text-gray-700 cursor-pointer">
              Stock ilimitado
            </label>
          </div>
        </div>
      </div>

      <!-- Cantidad mínima de compra: siempre disponible, es del producto -->
      <div v-show="showAdvanced" class="border-t border-gray-100 pt-4">
        <h3 class="text-sm font-semibold text-gray-700 mb-3">Cantidad mínima de compra</h3>
        <div class="flex items-center gap-3">
          <InputNumber
            id="min-purchase"
            v-model="form.min_purchase_qty"
            :min="0"
            :max="9999"
            :useGrouping="false"
            class="max-w-[120px]"
          />
          <span class="text-sm text-gray-500">unidades por compra (0 = sin mínimo)</span>
        </div>
        <p v-if="errors.min_purchase_qty" class="text-xs text-red-500 mt-1">{{ errors.min_purchase_qty }}</p>
      </div>

      <!-- Cantidad máxima de compra (si la tienda usa límite por producto) -->
      <div v-if="purchaseLimitEnabled" v-show="showAdvanced" class="border-t border-gray-100 pt-4">
        <h3 class="text-sm font-semibold text-gray-700 mb-3">Cantidad máxima de compra</h3>
        <div class="flex items-center gap-3">
          <InputNumber
            id="max-purchase"
            v-model="form.max_purchase_qty"
            :min="0"
            :max="9999"
            :useGrouping="false"
            class="max-w-[120px]"
          />
          <span class="text-sm text-gray-500">unidades por compra (0 = sin límite)</span>
        </div>
      </div>

      <!-- Descripcion corta -->
      <div>
        <label for="desc-short" class="block text-sm font-medium text-gray-700 mb-1">
          Descripción
        </label>
        <Textarea
          id="desc-short"
          v-model="form.description_short"
          rows="3"
          class="w-full"
          :maxlength="360"
          placeholder="Descripción breve del producto..."
          :class="{ 'p-invalid': errors.description_short }"
        />
        <div class="flex justify-between mt-1">
          <small v-if="errors.description_short" class="text-red-500">{{ errors.description_short }}</small>
          <small v-else class="text-gray-400">Máximo 360 caracteres</small>
          <small :class="(form.description_short?.length || 0) > 360 ? 'text-red-500' : 'text-gray-400'">
            {{ form.description_short?.length || 0 }}/360
          </small>
        </div>
      </div>

      <!-- Marca + Gamma -->
      <div v-show="showAdvanced" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="brand" class="block text-sm font-medium text-gray-700 mb-1">
            Marca
          </label>
          <Dropdown
            id="brand"
            v-model="form.brand_id"
            :options="catalogStore.brands"
            optionLabel="name"
            optionValue="id"
            placeholder="Seleccionar marca"
            showClear
            class="w-full"
            @change="handleBrandChange"
          />
        </div>
        <div>
          <label for="gamma" class="block text-sm font-medium text-gray-700 mb-1">
            Gamma (sub-marca)
          </label>
          <Dropdown
            id="gamma"
            v-model="form.gamma_id"
            :options="gammaOptions"
            optionLabel="tiendagamma_nombre"
            optionValue="tiendagamma_id"
            placeholder="Seleccionar gamma"
            showClear
            class="w-full"
            :disabled="!form.brand_id || gammaOptions.length === 0"
          />
          <small v-if="form.brand_id && gammaOptions.length === 0" class="text-gray-500">
            Sin gammas para esta marca
          </small>
        </div>
      </div>

      <!-- Categorias -->
      <div data-tour="product-categories">
        <label class="block text-sm font-medium text-gray-700 mb-1">
          Categorias
        </label>
        <div class="border border-gray-300 rounded-md max-h-64 overflow-y-auto">
          <ProductCategoryTree
            v-model="form.categories"
            :categories="catalogStore.categories"
          />
        </div>
      </div>

      <!-- Publicado + Orden -->
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div class="flex items-center gap-2">
          <Checkbox
            id="published"
            v-model="form.published"
            :binary="true"
          />
          <label for="published" class="text-sm font-medium text-gray-700 cursor-pointer">
            Publicar en Web
          </label>
        </div>
        <div class="flex items-center gap-2">
          <Checkbox
            id="published_pos"
            v-model="form.published_pos"
            :binary="true"
          />
          <label for="published_pos" class="text-sm font-medium text-gray-700 cursor-pointer">
            Publicar en POS
          </label>
        </div>
        <div v-show="showAdvanced" class="flex items-center gap-2">
          <label for="order" class="text-sm font-medium text-gray-700">Orden:</label>
          <InputNumber
            id="order"
            v-model="form.order"
            :min="0"
            :max="2147483647"
            :useGrouping="false"
            class="w-20"
          />
        </div>
      </div>

      <!-- Más opciones (solo en pantallas angostas; en computadora se ve todo) -->
      <Button
        v-if="narrow"
        :label="showAdvanced ? 'Menos opciones' : 'Más opciones: SKU, impuestos, costo, marca…'"
        :icon="showAdvanced ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
        text
        size="small"
        class="!px-0"
        @click="showAdvanced = !showAdvanced"
      />

      <!-- Actions -->
      <div data-tour="product-save" class="flex flex-wrap items-center gap-3 pt-4 border-t border-gray-100">
        <Button
          label="Crear Producto"
          icon="pi pi-check"
          :loading="saving"
          :disabled="!planStore.canAddProduct() || skuStatus === 'taken' || skuStatus === 'checking'"
          @click="handleSave"
        />
        <Button
          label="Cancelar"
          severity="secondary"
          outlined
          @click="router.push({ name: 'Products' })"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
:deep(.p-tree) {
  padding: 0;
}

:deep(.p-tree .p-treenode-children) {
  padding-left: 1.5rem;
}
</style>
