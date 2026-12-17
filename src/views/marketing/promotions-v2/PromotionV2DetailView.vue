<template>
  <div class="promotion-v2-detail-view">
    <!-- Loading -->
    <div v-if="store.isLoading && !promotion" class="flex justify-center py-12">
      <i class="pi pi-spinner pi-spin text-4xl text-primary"></i>
    </div>

    <!-- Error -->
    <div v-else-if="store.error && !promotion" class="rounded-lg bg-red-50 p-6 text-center">
      <i class="pi pi-exclamation-triangle mb-2 text-3xl text-red-400"></i>
      <p class="text-sm text-red-600">{{ store.error }}</p>
      <button class="mt-3 text-sm font-medium text-primary hover:underline" @click="loadPromotion">
        Reintentar
      </button>
    </div>

    <!-- Content -->
    <template v-else-if="promotion">
      <!-- Header -->
      <div class="mb-6 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button
            class="rounded-md p-1 text-gray-400 hover:text-gray-600"
            @click="router.push(listRoute)"
          >
            <i class="pi pi-arrow-left text-lg"></i>
          </button>
          <div>
            <h1 class="text-2xl font-bold text-gray-900">{{ promotion.name }}</h1>
            <p v-if="promotion.description" class="mt-1 text-sm text-gray-500">
              {{ promotion.description }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span
            class="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold"
            :class="STATUS_META[promotion.status].badgeClass"
          >
            <i :class="STATUS_META[promotion.status].icon"></i>
            {{ STATUS_META[promotion.status].label }}
          </span>
          <button
            class="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            @click="openEditDialog()"
          >
            <i class="pi pi-pencil mr-1"></i> Editar
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <!-- Main Content -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Activations -->
          <RuleSection
            title="Activación"
            description="Cómo se activa la promoción"
            icon="pi pi-bolt"
            :rules="promotion.activations || []"
            :type-labels="ACTIVATION_TYPE_LABELS"
            :valid-types="ACTIVATION_TYPES"
            id-field="activation_id"
            rule-category="activations"
            :max-rules="1"
            @add="data => store.addRule(promotion!.promotions_v2_id, 'activations', data)"
            @update="(id, data) => store.editRule(promotion!.promotions_v2_id, 'activations', id, data)"
            @delete="id => store.removeRule(promotion!.promotions_v2_id, 'activations', id)"
          />

          <!-- Conditions -->
          <RuleSection
            title="Condiciones"
            description="Qué debe cumplirse para aplicar"
            icon="pi pi-filter"
            :rules="promotion.conditions || []"
            :type-labels="CONDITION_TYPE_LABELS"
            :valid-types="CONDITION_TYPES"
            id-field="condition_id"
            rule-category="conditions"
            @add="data => store.addRule(promotion!.promotions_v2_id, 'conditions', data)"
            @update="(id, data) => store.editRule(promotion!.promotions_v2_id, 'conditions', id, data)"
            @delete="id => store.removeRule(promotion!.promotions_v2_id, 'conditions', id)"
          />

          <div
            v-if="productConditions.length > 1"
            class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            <p>
              <i class="pi pi-exclamation-triangle mr-1"></i>
              Hay {{ productConditions.length }} condiciones "Carrito contiene producto" y
              <strong>todas deben cumplirse a la vez</strong>: la promoción solo se aplica si el
              carrito trae un producto de cada una. Si basta con cualquiera de ellos, únelas en
              una sola condición.
            </p>
            <button
              type="button"
              class="mt-2 inline-flex items-center rounded-md bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-200 disabled:opacity-50"
              :disabled="isMergingConditions"
              @click="mergeProductConditions"
            >
              <i class="pi mr-1" :class="isMergingConditions ? 'pi-spinner pi-spin' : 'pi-link'"></i>
              Unir en una condición
            </button>
          </div>

          <!-- Effects -->
          <RuleSection
            title="Efectos"
            description="Qué descuento o beneficio se aplica"
            icon="pi pi-gift"
            :rules="promotion.effects || []"
            :type-labels="EFFECT_TYPE_LABELS"
            :valid-types="EFFECT_TYPES"
            id-field="effect_id"
            rule-category="effects"
            @add="data => notifyRuleError(store.addRule(promotion!.promotions_v2_id, 'effects', data))"
            @update="(id, data) => notifyRuleError(store.editRule(promotion!.promotions_v2_id, 'effects', id, data))"
            @delete="id => store.removeRule(promotion!.promotions_v2_id, 'effects', id)"
          />

          <!-- Effect Products (for product-level effects) -->
          <EffectProductsSection
            v-for="effect in productEffects"
            :key="effect.effect_id"
            :promotion-id="promotion.promotions_v2_id"
            :effect="effect"
            :conditions="promotion.conditions || []"
          />

          <!-- Constraints -->
          <RuleSection
            title="Restricciones"
            description="Límites de uso de la promoción"
            icon="pi pi-lock"
            :rules="promotion.constraints || []"
            :type-labels="CONSTRAINT_TYPE_LABELS"
            :valid-types="CONSTRAINT_TYPES"
            id-field="constraint_id"
            rule-category="constraints"
            @add="data => store.addRule(promotion!.promotions_v2_id, 'constraints', data)"
            @update="(id, data) => store.editRule(promotion!.promotions_v2_id, 'constraints', id, data)"
            @delete="id => store.removeRule(promotion!.promotions_v2_id, 'constraints', id)"
          />

          <!-- Coupons (solo visible cuando hay activación tipo cupón) -->
          <CouponsSection
            v-if="hasCouponActivation"
            :coupons="promotion.coupons || []"
            :promotion-id="promotion.promotions_v2_id"
          />
        </div>

        <!-- Sidebar -->
        <div class="space-y-6">
          <!-- Status Card -->
          <div class="rounded-lg bg-white p-5 shadow">
            <h3 class="mb-4 text-sm font-semibold text-gray-900 uppercase tracking-wider">Estado</h3>
            <div class="space-y-3">
              <button
                v-for="st in availableStatuses"
                :key="st.value"
                class="flex w-full items-center rounded-md px-3 py-2 text-sm transition-colors"
                :class="promotion.status === st.value
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-gray-600 hover:bg-gray-100'"
                @click="handleStatusChange(st.value)"
              >
                <i :class="st.icon" class="mr-2"></i>
                {{ st.label }}
              </button>
            </div>
          </div>

          <!-- Info Card -->
          <div class="rounded-lg bg-white p-5 shadow">
            <h3 class="mb-4 text-sm font-semibold text-gray-900 uppercase tracking-wider">Detalles</h3>
            <dl class="space-y-3 text-sm">
              <div>
                <dt class="text-gray-500">Prioridad</dt>
                <dd class="font-medium text-gray-900">{{ promotion.priority }}</dd>
              </div>
              <!-- Fila "Acumulable" oculta desde 2026-05-26: política sin
                   stacking. Se muestra siempre el mejor descuento; el flag
                   sigue persistido pero ignorado en evaluación. -->

              <div v-if="promotion.exclusive_group">
                <dt class="text-gray-500">Grupo exclusivo</dt>
                <dd class="font-medium text-gray-900">{{ promotion.exclusive_group }}</dd>
              </div>
              <div>
                <dt class="text-gray-500">Inicio</dt>
                <dd class="font-medium text-gray-900">{{ formatDate(promotion.starts_at) }}</dd>
              </div>
              <div>
                <dt class="text-gray-500">Fin</dt>
                <dd class="font-medium text-gray-900">
                  {{ promotion.ends_at ? formatDate(promotion.ends_at) : 'Sin fecha fin' }}
                </dd>
              </div>
              <div>
                <dt class="text-gray-500">Creada</dt>
                <dd class="font-medium text-gray-900">{{ formatDate(promotion.created_at) }}</dd>
              </div>
            </dl>
          </div>

          <!-- Danger Zone -->
          <div class="rounded-lg border border-red-200 bg-red-50 p-5">
            <h3 class="mb-2 text-sm font-semibold text-red-800">Zona peligrosa</h3>
            <p class="mb-3 text-xs text-red-600">Eliminar esta promoción y todas sus reglas asociadas.</p>
            <button
              class="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
              @click="confirmDelete"
            >
              <i class="pi pi-trash mr-1"></i> Eliminar promoción
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Edit Dialog -->
    <Dialog
      v-model:visible="showEditDialog"
      :modal="true"
      header="Editar Promoción"
      :style="{ width: '500px' }"
    >
      <div class="space-y-4" v-if="editForm">
        <div>
          <label class="mb-1 block text-sm font-medium text-secondary-700">Nombre</label>
          <InputText v-model="editForm.name" class="w-full" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-secondary-700">Descripción</label>
          <Textarea v-model="editForm.description" :rows="3" class="w-full" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="mb-1 block text-sm font-medium text-secondary-700">Prioridad</label>
            <InputNumber v-model="editForm.priority" :min="0" class="w-full" inputClass="w-full" />
          </div>
          <div>
            <label class="mb-1 block text-sm font-medium text-secondary-700">Grupo exclusivo</label>
            <InputText v-model="editForm.exclusive_group" placeholder="Opcional" class="w-full" />
          </div>
        </div>
        <!-- "Acumulable" sólo se ofrece en cupones: en una promoción automática
             el motor sigue ignorando el flag (política 2026-05-26). En modo
             promoción el campo viaja igual en el form para no pisar el valor
             existente de promos antiguas. -->
        <div v-if="isCouponMode" class="rounded-md border border-gray-200 p-4">
          <label class="flex items-start gap-3">
            <input
              v-model="editForm.stackable"
              type="checkbox"
              class="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
            />
            <span>
              <span class="block text-sm font-medium text-secondary-700">Acumulable</span>
              <span class="block text-xs text-gray-500">
                El cupón se suma a la promoción automática vigente en vez de competir con ella. El
                descuento se calcula sobre el monto que queda después de esa promoción.
              </span>
            </span>
          </label>

          <div v-if="editForm.stackable" class="mt-4 border-t border-gray-100 pt-4">
            <label class="mb-1 block text-sm font-medium text-secondary-700">
              Tope de descuento total (%)
            </label>
            <InputNumber
              v-model="editForm.max_cart_discount_pct"
              :min="1"
              :max="100"
              placeholder="Sin tope"
              class="w-full"
              inputClass="w-full"
            />
            <p class="mt-1 text-xs text-gray-400">
              Si el descuento sumado supera el tope, se recorta el cupón — nunca la promoción que el
              cliente ya veía.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="mb-1 block text-sm font-medium text-secondary-700">Fecha inicio</label>
            <Calendar
              v-model="editStartsDate"
              :showTime="true"
              :showIcon="true"
              dateFormat="dd/mm/yy"
              class="w-full"
            />
          </div>
          <div>
            <label class="mb-1 block text-sm font-medium text-secondary-700">Fecha fin</label>
            <Calendar
              v-model="editEndsDate"
              :showTime="true"
              :showIcon="true"
              dateFormat="dd/mm/yy"
              placeholder="Sin fecha fin"
              class="w-full"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <Button label="Cancelar" severity="secondary" @click="showEditDialog = false" />
        <Button label="Guardar" @click="handleEdit" />
      </template>
    </Dialog>

    <!-- Delete Confirmation -->
    <Dialog
      v-model:visible="showDeleteDialog"
      :modal="true"
      header="Confirmar eliminación"
      :style="{ width: '400px' }"
    >
      <p class="text-sm text-gray-600">
        ¿Estás seguro de que deseas eliminar <strong>{{ promotion?.name }}</strong>?
        Se eliminarán todas las reglas, cupones y datos asociados.
      </p>
      <template #footer>
        <Button label="Cancelar" severity="secondary" @click="showDeleteDialog = false" />
        <Button label="Eliminar" severity="danger" @click="handleDelete" />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Dialog from 'primevue/dialog'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Calendar from 'primevue/calendar'
import { usePromotionV2Store } from '@/stores/promotion-v2.store'
import { useFormatters } from '@/composables/useFormatters'
import RuleSection from '@/components/promotions-v2/RuleSection.vue'
import CouponsSection from '@/components/promotions-v2/CouponsSection.vue'
import EffectProductsSection from '@/components/promotions-v2/EffectProductsSection.vue'
import { buyXPayYUsesProducts, conditionProductIds } from '@/config/promotion-v2-config-schemas'
import {
  STATUS_META,
  ACTIVATION_TYPE_LABELS,
  CONDITION_TYPE_LABELS,
  EFFECT_TYPE_LABELS,
  CONSTRAINT_TYPE_LABELS,
} from '@/types/promotion-v2.types'
import type { PromotionV2Status, UpdatePromotionV2Data } from '@/types/promotion-v2.types'

interface EditFormData {
  name: string
  description: string
  priority: number
  stackable: boolean
  max_cart_discount_pct: number | undefined
  exclusive_group: string
  starts_at: string
  ends_at: string
}

const ACTIVATION_TYPES = Object.keys(ACTIVATION_TYPE_LABELS)
const CONDITION_TYPES = Object.keys(CONDITION_TYPE_LABELS)
const EFFECT_TYPES = Object.keys(EFFECT_TYPE_LABELS)
const CONSTRAINT_TYPES = Object.keys(CONSTRAINT_TYPE_LABELS)

const router = useRouter()
const route = useRoute()
const store = usePromotionV2Store()
const toast = useToast()

// RuleSection emite sin esperar: sin esto, un rechazo del API (p. ej. un
// producto repetido en dos efectos) se perdía en silencio.
function notifyRuleError(pending: Promise<unknown>) {
  pending.catch(() => {
    toast.add({ severity: 'error', summary: 'No se guardó el efecto', detail: store.error || undefined, life: 8000 })
  })
}
const { formatDate } = useFormatters()

// 'coupon' → ruta /marketing/coupons (mod_cupones, Small+). Define la URL de back
// y a qué prefix API se hacen las llamadas (via store.mode).
const isCouponMode = computed(() => route.meta.mode === 'coupon')
const listRoute = computed(() => (isCouponMode.value ? '/marketing/coupons' : '/marketing/promotions-v2'))

const promotion = computed(() => store.currentPromotion)

const hasCouponActivation = computed(() =>
  (promotion.value?.activations || []).some((a: any) => a.type === 'coupon')
)

const PRODUCT_EFFECT_TYPES = ['percentage_discount_product', 'fixed_discount_product', 'override_price', 'gift_product', 'buy_x_pay_y']

// "Lleva N, paga M" por categoría o marca no vincula productos.
const productEffects = computed(() =>
  (promotion.value?.effects || []).filter((e: any) =>
    PRODUCT_EFFECT_TYPES.includes(e.type)
    && (e.type !== 'buy_x_pay_y' || buyXPayYUsesProducts(e.config))
  )
)

// Varias condiciones de producto se evalúan con AND: exigen un producto de cada
// una en el mismo carrito. Casi siempre el vendedor quiso "cualquiera de estos"
// (promo 1437, tienda 21335: la vitrina rebajaba y el checkout cobraba lista).
const productConditions = computed(() =>
  (promotion.value?.conditions || []).filter((c: any) => c.type === 'cart_contains_product')
)

const isMergingConditions = ref(false)

async function mergeProductConditions() {
  const [first, ...rest] = productConditions.value
  if (!first || rest.length === 0) return
  const promotionId = promotion.value!.promotions_v2_id
  const productIds = [...new Set(productConditions.value.flatMap((c: any) => conditionProductIds(c.config)))]
  const quantity = Math.min(...productConditions.value.map((c: any) => Number(c.config?.quantity ?? 1)))
  isMergingConditions.value = true
  try {
    const config = { ...(first.config || {}) }
    delete config.product_id
    await store.editRule(promotionId, 'conditions', first.condition_id, {
      type: first.type,
      config: { ...config, quantity, product_ids: productIds },
    })
    for (const condition of rest) {
      await store.removeRule(promotionId, 'conditions', condition.condition_id)
    }
  } finally {
    isMergingConditions.value = false
  }
}

const showEditDialog = ref(false)
const showDeleteDialog = ref(false)
const editForm = ref<EditFormData>({
  name: '',
  description: '',
  priority: 0,
  stackable: false,
  max_cart_discount_pct: undefined,
  exclusive_group: '',
  starts_at: '',
  ends_at: '',
})
const editStartsDate = ref<Date | null>(null)
const editEndsDate = ref<Date | null>(null)

const availableStatuses = [
  { value: 'draft' as const, label: 'Borrador', icon: 'pi pi-file' },
  { value: 'scheduled' as const, label: 'Programada', icon: 'pi pi-calendar' },
  { value: 'active' as const, label: 'Activa', icon: 'pi pi-check-circle' },
  { value: 'paused' as const, label: 'Pausada', icon: 'pi pi-pause' },
  // 'expired' is system-managed and should not be manually selectable
]

async function handleStatusChange(status: PromotionV2Status) {
  if (!promotion.value || promotion.value.status === status) return
  await store.changeStatus(promotion.value.promotions_v2_id, status)
}

function parseDate(str: string | null): Date | null {
  if (!str) return null
  return new Date(str.replace(' ', 'T'))
}

function formatDateForApi(date: Date | null): string | undefined {
  if (!date) return undefined
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d} ${h}:${min}:00`
}

function openEditDialog() {
  if (!promotion.value) return
  editForm.value = {
    name: promotion.value.name,
    description: promotion.value.description || '',
    priority: promotion.value.priority,
    stackable: !!promotion.value.stackable,
    max_cart_discount_pct: promotion.value.max_cart_discount_pct ?? undefined,
    exclusive_group: promotion.value.exclusive_group || '',
    starts_at: promotion.value.starts_at || '',
    ends_at: promotion.value.ends_at || '',
  }
  editStartsDate.value = parseDate(promotion.value.starts_at)
  editEndsDate.value = parseDate(promotion.value.ends_at)
  showEditDialog.value = true
}

async function handleEdit() {
  if (!promotion.value) return
  const data: UpdatePromotionV2Data = {
    name: editForm.value.name,
    description: editForm.value.description || undefined,
    priority: editForm.value.priority,
    stackable: editForm.value.stackable ? 1 : 0,
    // Dejar de ser acumulable borra el tope: sin stacking no hay nada que topar.
    max_cart_discount_pct: editForm.value.stackable
      ? (editForm.value.max_cart_discount_pct ?? null)
      : null,
    exclusive_group: editForm.value.exclusive_group || undefined,
    starts_at: formatDateForApi(editStartsDate.value),
    ends_at: formatDateForApi(editEndsDate.value),
  }
  await store.modifyPromotion(promotion.value.promotions_v2_id, data)
  showEditDialog.value = false
}

function confirmDelete() {
  showDeleteDialog.value = true
}

async function handleDelete() {
  if (!promotion.value) return
  await store.removePromotion(promotion.value.promotions_v2_id)
  router.push(listRoute.value)
}

async function loadPromotion() {
  const id = Number(route.params.id)
  if (id) {
    await store.fetchPromotion(id)
  }
}

onMounted(() => {
  // setMode antes de cargar para que fetchPromotion use el prefix correcto (/coupons o /promotions-v2)
  store.setMode(isCouponMode.value ? 'coupon' : 'promotion')
  loadPromotion()
})
</script>
