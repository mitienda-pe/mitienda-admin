<template>
  <div class="max-w-6xl">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-3xl font-bold text-secondary">Elige tu plan</h1>
        <p v-if="headline" class="text-sm text-secondary-500 mt-1">{{ headline }}</p>
      </div>
      <router-link to="/store/subscription" class="text-sm text-primary hover:underline flex items-center gap-1">
        <i class="pi pi-arrow-left text-xs"></i>
        Volver a Suscripción
      </router-link>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-20">
      <ProgressSpinner />
    </div>

    <AppErrorState v-else-if="loadError" :message="loadError" @retry="load" />

    <!-- Pagado -->
    <div v-else-if="result && result.status === 'paid'" class="bg-white rounded-lg shadow p-8 text-center max-w-xl mx-auto">
      <div class="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
        <i class="pi pi-check text-2xl"></i>
      </div>
      <h2 class="text-2xl font-bold text-secondary mb-2">¡Listo! Tu plan {{ result.plan?.plan_name }} está activo</h2>
      <p v-if="result.plan?.upgrade" class="text-secondary-600 mb-1">
        Pagaste {{ money(result.plan.price) }} por la diferencia. Ya puedes usar todo lo del plan {{ result.plan.plan_name }}.
      </p>
      <p v-else-if="result.plan" class="text-secondary-600 mb-1">
        {{ intervalLabel(result.plan.interval) }} · {{ money(result.plan.price) }}
      </p>
      <p v-if="result.plan" class="text-sm text-secondary-500 mb-6">
        Vigente del {{ formatDate(result.plan.starts_at) }} al {{ formatDate(result.plan.expires_at) }}.
        Te enviaremos el comprobante a tu correo.
      </p>
      <AppButton
        v-if="result.plan?.upgrade && requestedModule && moduleRoute"
        :label="`Ir a ${requestedModule.name}`"
        icon="pi pi-arrow-right"
        @click="router.push(moduleRoute)"
      />
      <AppButton v-else label="Ir al inicio" icon="pi pi-home" @click="router.push('/dashboard')" />
    </div>

    <!-- Cobrado pero no activado -->
    <div v-else-if="result && result.status === 'paid_not_activated'" class="bg-white rounded-lg shadow p-8 max-w-xl mx-auto">
      <h2 class="text-xl font-bold text-secondary mb-2 flex items-center gap-2">
        <i class="pi pi-clock text-amber-500"></i>
        Recibimos tu pago
      </h2>
      <p class="text-secondary-600 mb-4">{{ result.message }}</p>
      <a :href="whatsappUrl(`Hola, pagué mi plan pero no se activó. Código de pago: ${result.charge_id ?? ''}`)" target="_blank" rel="noopener"
         class="inline-flex items-center gap-2 text-primary font-medium hover:underline">
        <i class="pi pi-whatsapp"></i> Escribir a soporte
      </a>
    </div>

    <template v-else-if="catalog">
      <!-- No disponible para esta tienda -->
      <div v-if="!showGrid" class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <p class="text-secondary-700 mb-4">{{ catalog.blocked_message }}</p>
        <a v-if="catalog.blocked_reason !== 'auto_renew' && catalog.blocked_reason !== 'already_paid_ahead'"
           :href="whatsappUrl('Hola, quiero activar un plan para mi tienda')" target="_blank" rel="noopener"
           class="inline-flex items-center gap-2 text-primary font-medium hover:underline">
          <i class="pi pi-whatsapp"></i> Escribir a Ventas
        </a>
      </div>

      <template v-else>
        <!-- Paso 1: plan -->
        <div v-if="!selected">
          <!-- Viene del candado de un módulo -->
          <div
            v-if="requestedModule && requiredPlan"
            class="mb-6 rounded-lg border border-primary/30 bg-primary/5 p-4 flex gap-3"
          >
            <i class="pi pi-lock-open text-primary text-lg mt-0.5"></i>
            <div>
              <p class="font-medium text-secondary">
                Para usar <strong>{{ requestedModule.name }}</strong> necesitas el plan {{ requiredPlan.name }}<template v-if="!isTopPlan(requiredPlan)"> o superior</template>.
              </p>
              <p v-if="upgradeFor(requiredPlan)" class="text-sm text-secondary-600 mt-1">
                Súbete hoy pagando solo la diferencia por los {{ upgradeFor(requiredPlan)!.remaining_days }} días que te quedan:
                <strong>{{ money(upgradeFor(requiredPlan)!.price) }}</strong>. Tu fecha de renovación no cambia.
              </p>
            </div>
          </div>

          <p v-if="noticeMessage" class="mb-6 text-sm text-secondary-600 bg-gray-50 rounded-lg p-3 flex gap-2">
            <i class="pi pi-info-circle mt-0.5"></i>{{ noticeMessage }}
          </p>

          <div class="flex flex-wrap items-center gap-3 mb-6">
            <div class="inline-flex rounded-lg border border-gray-200 bg-white p-1" role="tablist" aria-label="Frecuencia de pago">
              <button
                v-for="opt in intervalOptions"
                :key="opt.value"
                type="button"
                role="tab"
                :aria-selected="interval === opt.value"
                class="px-4 py-1.5 text-sm font-medium rounded-md transition-colors"
                :class="interval === opt.value ? 'bg-primary text-white' : 'text-secondary-600 hover:text-secondary'"
                @click="interval = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
            <span v-if="catalog.program_discount" class="text-sm font-medium text-primary">
              <i class="pi pi-gift mr-1"></i>
              {{ catalog.program_discount.program }}: {{ catalog.program_discount.percent }}% de descuento en el plan anual
            </span>
            <span v-else-if="annualSavings > 0" class="text-sm text-secondary-500">
              Con el plan anual ahorras hasta {{ annualSavings }}%
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div
              v-for="plan in visiblePlans"
              :key="plan.plan_id"
              class="bg-white rounded-lg shadow p-5 flex flex-col border-2"
              :class="plan.plan_id === highlightedPlanId ? 'border-primary' : 'border-transparent'"
            >
              <div class="flex items-center justify-between mb-2 min-h-[1.5rem]">
                <h2 class="text-lg font-bold text-secondary">{{ plan.name }}</h2>
                <AppBadge v-if="isCurrentPlan(plan)" label="Tu plan" variant="info" />
                <AppBadge v-else-if="requestedModule && plan.plan_id === highlightedPlanId" :label="`Incluye ${requestedModule.name}`" variant="success" />
                <AppBadge v-else-if="plan.plan_id === highlightedPlanId" label="Recomendado" variant="success" />
              </div>

              <template v-if="optionFor(plan)">
                <p class="text-3xl font-bold text-secondary">
                  {{ money(optionFor(plan)!.price) }}
                  <span class="text-sm font-normal text-secondary-500">/ {{ interval === 'annual' ? 'año' : 'mes' }}</span>
                </p>
                <p v-if="interval === 'annual'" class="text-xs text-secondary-500 mt-1 min-h-[1rem]">
                  <span v-if="optionFor(plan)!.list_price > optionFor(plan)!.price" class="line-through mr-1">{{ money(optionFor(plan)!.list_price) }}</span>
                  Equivale a {{ money(optionFor(plan)!.price / 12) }} al mes
                </p>
                <p v-else class="text-xs text-secondary-500 mt-1 min-h-[1rem]">&nbsp;</p>
              </template>

              <div class="flex-1">
                <ul class="mt-4 space-y-2 text-sm text-secondary-600">
                  <li class="flex gap-2"><i class="pi pi-check text-primary text-xs mt-1"></i>{{ itemsLabel(plan.items) }}</li>
                  <li v-if="plan.users > 0" class="flex gap-2"><i class="pi pi-check text-primary text-xs mt-1"></i>{{ plan.users }} {{ plan.users === 1 ? 'usuario' : 'usuarios' }}</li>
                  <li v-else class="flex gap-2"><i class="pi pi-check text-primary text-xs mt-1"></i>Usuarios ilimitados</li>
                  <li class="flex gap-2"><i class="pi pi-check text-primary text-xs mt-1"></i>{{ pagesLabel(plan.pages) }}</li>
                </ul>

                <template v-if="addedModules(plan).length">
                  <p class="text-xs font-semibold uppercase tracking-wide text-secondary-400 mt-4 mb-2">
                    {{ previousPlan(plan) ? `Todo lo de ${previousPlan(plan)!.name}, más:` : 'Incluye:' }}
                  </p>
                  <ul class="space-y-1.5 text-sm text-secondary-600">
                    <li
                      v-for="m in shownModules(plan)"
                      :key="m.code"
                      class="flex gap-2"
                      :class="m.code === moduleCode ? 'font-semibold text-primary' : ''"
                    >
                      <i class="pi pi-check text-primary text-xs mt-1"></i>{{ m.name }}
                    </li>
                    <li v-if="addedModules(plan).length > shownModules(plan).length" class="text-xs text-secondary-400 pl-5">
                      y {{ addedModules(plan).length - shownModules(plan).length }} más
                    </li>
                  </ul>
                </template>
              </div>

              <template v-if="upgradeFor(plan)">
                <AppButton
                  class="mt-5"
                  block
                  :variant="plan.plan_id === highlightedPlanId ? 'primary' : 'outlined'"
                  :label="`Subir a ${plan.name} · ${money(upgradeFor(plan)!.price)}`"
                  @click="chooseUpgrade(plan)"
                />
                <p class="text-xs text-secondary-500 mt-2 text-center">
                  Diferencia por {{ upgradeFor(plan)!.remaining_days }} días
                </p>
              </template>
              <p v-else-if="isCurrentPlan(plan) && !catalog.available" class="mt-5 text-center text-sm text-secondary-500 py-2">
                Tu plan actual
              </p>
              <a
                v-else-if="!catalog.available || !canChoose(plan)"
                :href="whatsappUrl(changePlanMessage(plan))"
                target="_blank"
                rel="noopener"
                class="mt-5 inline-flex justify-center items-center gap-2 rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5"
              >
                <i class="pi pi-whatsapp"></i> Cambiar a {{ plan.name }}
              </a>
              <AppButton
                v-else
                class="mt-5"
                block
                :variant="plan.plan_id === RECOMMENDED_PLAN_ID ? 'primary' : 'outlined'"
                :label="isCurrentPlan(plan) ? 'Renovar' : `Elegir ${plan.name}`"
                :disabled="!optionFor(plan)"
                @click="choose(plan)"
              />
            </div>
          </div>

          <p v-if="catalog.current && !catalog.current.can_change_plan && !catalog.upgrade?.available" class="text-sm text-secondary-500 mt-6">
            Para cambiar de plan antes de que venza el actual, escríbenos y te pasamos hoy mismo.
          </p>
          <p class="text-sm text-secondary-500 mt-2">
            ¿Quieres comparar todas las funciones?
            <a href="https://mitienda.pe/planes" target="_blank" rel="noopener" class="text-primary hover:underline">Ver la comparación de planes</a>.
          </p>
        </div>

        <!-- Paso 2: datos y pago -->
        <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="lg:col-span-2 bg-white rounded-lg shadow p-6">
            <h2 class="text-lg font-semibold text-secondary mb-1">Datos para tu comprobante</h2>
            <p class="text-sm text-secondary-500 mb-5">Te enviaremos la boleta o factura electrónica a este correo.</p>

            <div class="inline-flex rounded-lg border border-gray-200 bg-white p-1 mb-5" role="tablist" aria-label="Tipo de comprobante">
              <button
                v-for="opt in receiptOptions"
                :key="opt.value"
                type="button"
                role="tab"
                :aria-selected="receipt === opt.value"
                class="px-4 py-1.5 text-sm font-medium rounded-md transition-colors"
                :class="receipt === opt.value ? 'bg-primary text-white' : 'text-secondary-600 hover:text-secondary'"
                @click="receipt = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AppInput
                v-model="billing.document_number"
                :label="receipt === 'factura' ? 'RUC' : 'DNI'"
                :placeholder="receipt === 'factura' ? '11 dígitos' : '8 dígitos'"
                required
                :error="errors.document_number"
              />
              <AppInput
                v-if="receipt === 'factura'"
                v-model="billing.business_name"
                label="Razón social"
                required
                :error="errors.business_name"
              />
              <template v-else>
                <AppInput v-model="billing.first_name" label="Nombres" required :error="errors.first_name" />
                <AppInput v-model="billing.last_name" label="Apellidos" />
              </template>
              <AppInput v-model="billing.email" type="email" label="Correo" required :error="errors.email" />
            </div>

            <p v-if="payError" class="mt-5 text-sm text-red-600 flex items-start gap-2" role="alert">
              <i class="pi pi-exclamation-circle mt-0.5"></i>{{ payError }}
            </p>

            <div class="mt-6 flex flex-wrap items-center gap-3">
              <AppButton
                :label="paying ? 'Procesando…' : `Pagar ${money(selectedOption!.price)} con tarjeta`"
                icon="pi pi-credit-card"
                :loading="paying"
                :disabled="paying"
                @click="pay"
              />
              <AppButton label="Cambiar de plan" variant="text" :disabled="paying" @click="selected = null" />
            </div>

            <p class="text-xs text-secondary-500 mt-4">
              Pago seguro procesado por Culqi. ¿Prefieres Yape o transferencia?
              <a :href="whatsappUrl(`Hola, quiero pagar el plan ${selected.name} ${intervalLabel(interval).toLowerCase()} por Yape o transferencia`)"
                 target="_blank" rel="noopener" class="text-primary hover:underline">Escríbenos</a>
              y lo activamos por ti.
            </p>
          </div>

          <!-- Resumen -->
          <div class="bg-white rounded-lg shadow p-6 h-fit">
            <h2 class="text-lg font-semibold text-secondary mb-4">Resumen</h2>
            <template v-if="selectedUpgrade">
              <div class="flex justify-between text-sm mb-1">
                <span class="text-secondary-600">Cambio a plan {{ selected.name }}</span>
                <span class="font-medium text-secondary">{{ money(selectedUpgrade.price) }}</span>
              </div>
              <p class="text-xs text-secondary-500">
                Diferencia de tarifa por los {{ selectedUpgrade.remaining_days }} días que quedan de tu período.
              </p>
            </template>
            <div v-else class="flex justify-between text-sm mb-2">
              <span class="text-secondary-600">Plan {{ selected.name }} · {{ intervalLabel(interval) }}</span>
              <span class="font-medium text-secondary">{{ money(selectedOption!.list_price) }}</span>
            </div>
            <div v-if="!selectedUpgrade && selectedOption!.list_price > selectedOption!.price" class="flex justify-between text-sm mb-2 text-primary">
              <span>Descuento {{ catalog.program_discount?.program }}</span>
              <span>−{{ money(selectedOption!.list_price - selectedOption!.price) }}</span>
            </div>
            <div class="border-t border-gray-100 mt-3 pt-3 flex justify-between">
              <span class="font-semibold text-secondary">Total</span>
              <span class="text-xl font-bold text-secondary">{{ money(selectedOption!.price) }}</span>
            </div>
            <p class="text-xs text-secondary-500 mt-1">Incluye IGV.</p>
            <p v-if="selectedUpgrade" class="text-xs text-secondary-600 bg-gray-50 rounded p-3 mt-4">
              El plan {{ selected.name }} se activa al instante y tu plan sigue venciendo el {{ formatDate(selectedUpgrade.expires_at) }}.
              Desde esa renovación pagas la tarifa de {{ selected.name }}.
            </p>
            <p v-else-if="startsLaterNote" class="text-xs text-secondary-600 bg-gray-50 rounded p-3 mt-4">
              {{ startsLaterNote }}
            </p>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ProgressSpinner from 'primevue/progressspinner'
import { AppBadge, AppButton, AppErrorState, AppInput } from '@/components/ui'
import { planPurchaseApi } from '@/api/plan-purchase.api'
import type { PlanPurchaseCatalog, PlanPurchaseResult, PurchasablePlan, PlanBillingData, PlanPriceOption } from '@/api/plan-purchase.api'
import { MODULE_ROUTE_MAP } from '@/config/plan-modules.config'
import { usePlanStore } from '@/stores/plan.store'
import { useBroadcastsStore } from '@/stores/broadcasts.store'
import { buildSupportWhatsAppUrl } from '@/config/support'
import { prepare3DS, openCardCheckout, authenticate3DS } from '@/utils/culqiPay'
import { trackEvent, logInfo, logError } from '@/utils/analytics'

type Interval = 'monthly' | 'annual'
type Receipt = 'boleta' | 'factura'

/** Small: el plan que más se vende y el que mencionan las llamadas de Ventas. */
const RECOMMENDED_PLAN_ID = 2

const router = useRouter()
const route = useRoute()
const planStore = usePlanStore()
const broadcastsStore = useBroadcastsStore()

const loading = ref(true)
const loadError = ref<string | null>(null)
const catalog = ref<PlanPurchaseCatalog | null>(null)

const interval = ref<Interval>('monthly')
const selected = ref<PurchasablePlan | null>(null)
/** true = subir de plan ya pagando la diferencia; false = compra o renovación */
const upgrading = ref(false)
const receipt = ref<Receipt>('boleta')
const billing = reactive<PlanBillingData>({
  document_number: '',
  business_name: '',
  first_name: '',
  last_name: '',
  email: '',
  phone: ''
})
const errors = reactive<Partial<Record<keyof PlanBillingData, string>>>({})

const paying = ref(false)
const payError = ref<string | null>(null)
const result = ref<PlanPurchaseResult | null>(null)

const intervalOptions: { value: Interval; label: string }[] = [
  { value: 'monthly', label: 'Mensual' },
  { value: 'annual', label: 'Anual' }
]
const receiptOptions: { value: Receipt; label: string }[] = [
  { value: 'boleta', label: 'Boleta (DNI)' },
  { value: 'factura', label: 'Factura (RUC)' }
]

const visiblePlans = computed(() => (catalog.value?.plans ?? []).filter(p => optionFor(p)))

const selectedUpgrade = computed(() => (selected.value && upgrading.value ? upgradeFor(selected.value) : null))

const selectedOption = computed<PlanPriceOption | null>(() => {
  if (!selected.value) return null
  if (selectedUpgrade.value) {
    return { plandetalle_id: 0, price: selectedUpgrade.value.price, list_price: selectedUpgrade.value.price }
  }
  return optionFor(selected.value)
})

/** Módulo que pidió el candado (`?modulo=`), si lo trae algún plan. */
const moduleCode = computed(() => (typeof route.query.modulo === 'string' ? route.query.modulo : ''))

const requestedModule = computed(() => {
  if (!moduleCode.value) return null
  for (const p of catalog.value?.plans ?? []) {
    const m = (p.modules ?? []).find(mod => mod.code === moduleCode.value)
    if (m) return m
  }
  return null
})

/** El plan más chico que incluye el módulo pedido. */
const requiredPlan = computed(() =>
  requestedModule.value
    ? visiblePlans.value.find(p => (p.modules ?? []).some(m => m.code === moduleCode.value)) ?? null
    : null
)

const highlightedPlanId = computed(() => requiredPlan.value?.plan_id ?? RECOMMENDED_PLAN_ID)

const moduleRoute = computed(() => MODULE_ROUTE_MAP[moduleCode.value]?.[0] ?? null)

/** Hay planes que mostrar aunque no pueda comprar aquí: al menos los compara y escribe a Ventas. */
const showGrid = computed(() => !!catalog.value && catalog.value.blocked_reason !== 'no_plan' && visiblePlans.value.length > 0)

/** Por qué no puede comprar o subir aquí, sin tapar la página. */
const noticeMessage = computed(() => {
  const c = catalog.value
  if (!c) return null
  if (c.upgrade?.available) return null
  return c.upgrade?.blocked_message ?? (c.available ? null : c.blocked_message)
})

/** Mayor ahorro del anual frente a 12 meses, para el texto del selector. */
const annualSavings = computed(() => {
  let best = 0
  for (const p of catalog.value?.plans ?? []) {
    if (!p.monthly || !p.annual) continue
    const pct = Math.round((1 - p.annual.price / (p.monthly.price * 12)) * 100)
    best = Math.max(best, pct)
  }
  return best
})

const headline = computed(() => {
  const current = catalog.value?.current
  if (!current) return 'Elige el plan que mejor se adapte a tu negocio.'
  const date = formatDate(current.expires_at)
  const expired = current.expires_at < todayIso()
  if (current.is_trial) {
    return expired
      ? `Tu prueba gratis terminó el ${date}. Elige un plan para reactivar tu tienda.`
      : `Tu prueba gratis termina el ${date}. Elige un plan para seguir vendiendo sin interrupciones.`
  }
  return expired
    ? `Tu plan ${current.plan_name} venció el ${date}. Renuévalo para reactivar tu tienda.`
    : `Tu plan ${current.plan_name} vence el ${date}. Renueva o cambia de plan.`
})

/** Si el plan vigente aún no vence, el nuevo arranca ese día: el comercio no pierde días. */
const startsLaterNote = computed(() => {
  const current = catalog.value?.current
  if (!current || current.expires_at < todayIso()) return null
  return current.is_trial
    ? `Tu plan empieza el ${formatDate(current.expires_at)}, cuando termina tu prueba gratis: no pierdes ningún día.`
    : `El nuevo período empieza el ${formatDate(current.expires_at)}, cuando vence tu plan actual.`
})

watch(receipt, () => clearErrors())

function optionFor(plan: PurchasablePlan) {
  return interval.value === 'annual' ? plan.annual : plan.monthly
}

function upgradeFor(plan: PurchasablePlan) {
  return catalog.value?.upgrade?.options.find(o => o.plan_id === plan.plan_id) ?? null
}

function isTopPlan(plan: PurchasablePlan) {
  const plans = visiblePlans.value
  return plans.length > 0 && plans[plans.length - 1].plan_id === plan.plan_id
}

function previousPlan(plan: PurchasablePlan) {
  const plans = visiblePlans.value
  const i = plans.findIndex(p => p.plan_id === plan.plan_id)
  return i > 0 ? plans[i - 1] : null
}

/** Lo que este plan agrega sobre el anterior (o todo, en el primero). */
function addedModules(plan: PurchasablePlan) {
  const prev = previousPlan(plan)
  const prevCodes = new Set((prev?.modules ?? []).map(m => m.code))
  return (plan.modules ?? []).filter(m => !prevCodes.has(m.code))
}

const MODULES_SHOWN = 6

/** Los primeros del plan, con el módulo pedido siempre a la vista. */
function shownModules(plan: PurchasablePlan) {
  const list = addedModules(plan)
  const wanted = list.find(m => m.code === moduleCode.value)
  const rest = list.filter(m => m !== wanted)
  return (wanted ? [wanted, ...rest] : rest).slice(0, MODULES_SHOWN)
}

function changePlanMessage(plan: PurchasablePlan) {
  return requestedModule.value
    ? `Hola, quiero cambiar mi plan a ${plan.name} para usar ${requestedModule.value.name}`
    : `Hola, quiero cambiar mi plan a ${plan.name}`
}

function isCurrentPlan(plan: PurchasablePlan) {
  const current = catalog.value?.current
  return !!current && !current.is_trial && current.plan_id === plan.plan_id
}

/** Con un plan pagado vigente solo se renueva el mismo; el cambio lo hace Ventas. */
function canChoose(plan: PurchasablePlan) {
  const current = catalog.value?.current
  return !current || current.can_change_plan || current.plan_id === plan.plan_id
}

function chooseUpgrade(plan: PurchasablePlan) {
  upgrading.value = true
  selected.value = plan
  payError.value = null
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function choose(plan: PurchasablePlan) {
  upgrading.value = false
  selected.value = plan
  payError.value = null
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

async function load() {
  loading.value = true
  loadError.value = null
  try {
    const res = await planPurchaseApi.getCatalog()
    if (!res.success || !res.data) throw new Error(res.message || 'No pudimos cargar los planes.')
    catalog.value = res.data
    const d = res.data.billing_defaults
    if (d) {
      Object.assign(billing, d)
      receipt.value = /^\d{11}$/.test(d.document_number) ? 'factura' : 'boleta'
    }
    if (res.data.program_discount) interval.value = 'annual'
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : 'No pudimos cargar los planes.'
  } finally {
    loading.value = false
  }
}

function clearErrors() {
  for (const k of Object.keys(errors) as (keyof PlanBillingData)[]) delete errors[k]
}

function validate(): boolean {
  clearErrors()
  const doc = billing.document_number.replace(/\s+/g, '')
  if (receipt.value === 'factura') {
    if (!/^(10|15|17|20)\d{9}$/.test(doc)) errors.document_number = 'Ingresa un RUC válido de 11 dígitos'
    if (!billing.business_name.trim()) errors.business_name = 'Ingresa la razón social'
  } else {
    if (!/^\d{8}$/.test(doc)) errors.document_number = 'Ingresa un DNI válido de 8 dígitos'
    if (!billing.first_name.trim()) errors.first_name = 'Ingresa tu nombre'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billing.email.trim())) errors.email = 'Ingresa un correo válido'
  return Object.keys(errors).length === 0
}

function billingPayload(): PlanBillingData {
  const doc = billing.document_number.replace(/\s+/g, '')
  return receipt.value === 'factura'
    ? { document_number: doc, business_name: billing.business_name.trim(), first_name: '', last_name: '', email: billing.email.trim(), phone: billing.phone }
    : { document_number: doc, business_name: '', first_name: billing.first_name.trim(), last_name: billing.last_name.trim(), email: billing.email.trim(), phone: billing.phone }
}

async function pay() {
  if (!selected.value || !selectedOption.value || !catalog.value) return
  payError.value = null
  if (!validate()) return

  const publicKey = catalog.value.culqi_public_key
  if (!publicKey) {
    payError.value = 'El pago con tarjeta no está disponible en este momento. Escríbenos y te ayudamos.'
    return
  }

  paying.value = true
  try {
    const option = selectedOption.value
    const fingerprint = await prepare3DS(publicKey)
    const checkout = await openCardCheckout({
      publicKey,
      title: selectedUpgrade.value
        ? `Cambio a plan ${selected.value.name}`
        : `Plan ${selected.value.name} ${intervalLabel(interval.value).toLowerCase()}`,
      amount: option.price,
      currency: catalog.value.currency,
      email: billing.email.trim()
    })
    if (!checkout.ok) {
      if (checkout.message) payError.value = checkout.message
      return
    }

    const base = {
      ...(selectedUpgrade.value
        ? { upgrade: true, plan_id: selected.value.plan_id }
        : { plandetalle_id: option.plandetalle_id }),
      token: checkout.token,
      device_finger_print_id: fingerprint,
      billing: billingPayload()
    }

    let res = await planPurchaseApi.pay(base)

    if (res.status === 'needs_3ds') {
      const auth = await authenticate3DS({
        publicKey,
        token: checkout.token,
        amountCents: Math.round(option.price * 100),
        currency: catalog.value.currency,
        email: checkout.email || billing.email.trim()
      })
      if (!auth.ok) {
        payError.value = auth.message
        return
      }
      res = await planPurchaseApi.pay({ ...base, authentication_3DS: auth.parameters })
    }

    if (res.status === 'paid' || res.status === 'paid_not_activated') {
      result.value = res
      trackEvent('plan_purchased', {
        plan_name: selected.value.name,
        plan_id: selected.value.plan_id,
        interval: interval.value,
        is_upgrade: !!selectedUpgrade.value,
        amount: option.price,
        currency: catalog.value.currency,
        receipt_type: receipt.value,
        activated: res.status === 'paid'
      })
      logInfo('plan purchase completed', {
        plan_id: selected.value.plan_id,
        interval: interval.value,
        activated: res.status === 'paid'
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
      // El plan, los módulos y los avisos de "tu prueba terminó" cambian.
      void planStore.refreshPlan()
      void broadcastsStore.fetchActive()
      return
    }

    logError('plan purchase not completed', { status: res.status })
    payError.value = res.message || 'No se pudo procesar el pago. Intenta con otra tarjeta.'
    if (res.status === 'blocked') await load()
  } catch {
    payError.value = 'Ocurrió un problema al procesar el pago. Intenta nuevamente.'
  } finally {
    paying.value = false
  }
}

function money(amount: number): string {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: catalog.value?.currency || 'PEN',
    minimumFractionDigits: 2
  }).format(amount)
}

function intervalLabel(i: Interval) {
  return i === 'annual' ? 'Anual' : 'Mensual'
}

function itemsLabel(items: number) {
  return items === 0 || items >= 99999 ? 'Productos ilimitados' : `Hasta ${items} productos`
}

function pagesLabel(pages: number) {
  return pages === 0 ? 'Páginas ilimitadas' : `${pages} ${pages === 1 ? 'página' : 'páginas'} de contenido`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

function whatsappUrl(message: string) {
  return buildSupportWhatsAppUrl(message)
}

onMounted(load)
</script>
