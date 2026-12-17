<script setup lang="ts">
import { onMounted, computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useOrdersStore } from '@/stores/orders.store'
import { useStoreInfoStore } from '@/stores/store-info.store'
import { useBadgeCountsStore } from '@/stores/badge-counts.store'
import { useFormatters } from '@/composables/useFormatters'
import { useOrderDownloads, printableFromOrder, type PrintableOrder } from '@/composables/useOrderDownloads'
import { isAttendableService, useServiceAttended } from '@/composables/useServiceAttended'
import ShippingLabelDialog from '@/components/orders/ShippingLabelDialog.vue'
import DarwinConversationCard from '@/components/orders/DarwinConversationCard.vue'
import { useToast } from 'primevue/usetoast'
import { useReadOnly } from '@/composables/useReadOnly'
import { useConfirm } from 'primevue/useconfirm'
import { useAuthStore } from '@/stores/auth.store'
import Button from 'primevue/button'
import Card from 'primevue/card'
import ProgressSpinner from 'primevue/progressspinner'
import Timeline from 'primevue/timeline'
import Menu from 'primevue/menu'
import Dialog from 'primevue/dialog'
import Textarea from 'primevue/textarea'
import Checkbox from 'primevue/checkbox'
import AppInput from '@/components/ui/AppInput.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import EmitDocumentDialog from '@/components/billing/EmitDocumentDialog.vue'
import DeliveryMap from '@/components/map/DeliveryMap.vue'
import FraudRiskCard from '@/components/fraud/FraudRiskCard.vue'
import StarRating from '@/components/reviews/StarRating.vue'
import PluginSlot from '@/components/plugins/PluginSlot.vue'
import OrderPaymentComments from './components/OrderPaymentComments.vue'
import OrderPaymentHistory from './components/OrderPaymentHistory.vue'
import OrderAbonos from './components/OrderAbonos.vue'
import OrderNotificationsCard from './components/OrderNotificationsCard.vue'
import { ordersApi, type GatewayStatusResult } from '@/api/orders.api'
import { reviewsApi } from '@/api/reviews.api'
import { fulfillmentApi } from '@/api/fulfillment.api'
import { billingApi } from '@/api/billing.api'
import type { BillingStatus } from '@/types/billing.types'
import type { OrderItemReview } from '@/types/review.types'
import type { FulfillmentProvider } from '@/types/fulfillment.types'
import apiClient from '@/api/axios'
import type { Order, OrderStatus, OrderIntegration, OrderIntegrationAttempt } from '@/types/order.types'
import type { SenderInfo } from '@/types/store.types'

const route = useRoute()
const router = useRouter()
const ordersStore = useOrdersStore()
const badgeCountsStore = useBadgeCountsStore()
const storeInfoStore = useStoreInfoStore()
const authStore = useAuthStore()
const toast = useToast()

/**
 * Un usuario con Ventas en solo lectura consulta el pedido pero no lo mueve:
 * nada de confirmar o rechazar el pago, anular, emitir comprobante, reenviar
 * correos ni tocar la nota interna. La API rechaza igual (WriteAccessGuard);
 * esto es para no ofrecer botones que van a rebotar.
 */
const { readOnly, canEdit } = useReadOnly()
const confirm = useConfirm()
const { formatCurrency, formatDate, formatTime, formatDateTime, formatDateTimeWithSeconds } = useFormatters()
const { downloadPDF, downloadTicket, downloadPickingList, downloadCSV } = useOrderDownloads()

const orderId = Number(route.params.id)
const showEmitDialog = ref(false)
const billingStatus = ref<BillingStatus | null>(null)
const isSendingEmail = ref(false)
const isDebugLoading = ref(false)
const debugPaymentData = ref<any>(null)
const debugPaymentError = ref<string | null>(null)
const downloadMenu = ref()
const senderInfo = ref<SenderInfo | undefined>(undefined)
const showLabelDialog = ref(false)
const labelPrintable = ref<PrintableOrder | null>(null)
const orderReviews = ref<OrderItemReview[]>([])

// Fulfillment state
const fulfillmentProvider = ref<FulfillmentProvider | null>(null)
const isSendingToFulfillment = ref(false)

// Payment status actions
const isUpdatingPayment = ref(false)

// Olva redispatch state
const isRetryingOlva = ref(false)

// Consulta directa a la pasarela. Nace de las ventas con pago asíncrono
// (PagoEfectivo, agentes, billeteras) cuyo webhook nunca llegó: quedan en
// "pendiente" con el dinero ya cobrado, y hasta ahora la única salida era
// aprobarlas desde el panel legacy, que no dispara el pipeline de venta pagada.
const isCheckingGateway = ref(false)
const gatewayStatus = ref<GatewayStatusResult | null>(null)

// 'created' (estado 9) también se puede confirmar: es donde quedan los cobros
// asíncronos —PagoEfectivo, agentes, billeteras— cuyo webhook no llegó. El
// dinero puede estar cobrado hace días; sin esto no habría forma de aprobarlos.
const PAYABLE_STATUSES = ['pending', 'created']

const canConfirmPayment = computed(() => {
  return canEdit.value && PAYABLE_STATUSES.includes(order.value?.status ?? '')
})

// "Motivo del rechazo" solo en ventas que no se cobraron. Los campos de error de
// la pasarela quedan con texto aunque después se pague (nota de la confirmación,
// un intento fallido previo), y en una venta pagada se leía como rechazo.
const UNPAID_STATUSES = ['created', 'pending', 'cancelled', 'expired']
const showRejectionReason = computed(() => {
  const o = order.value
  if (!o || !UNPAID_STATUSES.includes(o.status ?? '')) return false
  return Boolean(o.gateway_error_user || o.gateway_error_store || o.status === 'cancelled')
})

// También en pagadas: una venta confirmada a mano tiene que poder contrastarse
// con la pasarela. Es solo lectura; el API no habilita aprobar si ya está pagada.
const canCheckGateway = computed(() => {
  return [...PAYABLE_STATUSES, 'paid'].includes(order.value?.status ?? '')
})

const canRejectPayment = computed(() => {
  return canEdit.value && order.value?.status === 'pending'
})

const canMarkAsChargeback = computed(() => {
  return canEdit.value && order.value?.status === 'paid' && order.value?.payment_method === 'credit_card'
})

// Anulación. El API solo acepta ventas pagadas (estado 1): las pendientes se
// resuelven con "Rechazar" y las ya anuladas no se re-anulan.
const showVoidDialog = ref(false)
const voidMotivo = ref('')
const voidPassword = ref('')
const voidError = ref<string | null>(null)
const isVoiding = ref(false)

const canVoidOrder = computed(() => canEdit.value && order.value?.status === 'paid')

// Pedido de solo servicios pagado y sin cerrar: no hay nada que despachar, se
// cierra como "Servicio atendido" (estado 34 del despacho).
const canMarkAttended = computed(() => canEdit.value && !!order.value && isAttendableService(order.value))
const { isSaving: isMarkingAttended, markAttended } = useServiceAttended()
const showAttendDialog = ref(false)
const notifyAttended = ref(false)

async function handleMarkAttended() {
  if (!order.value) return
  const orderId = order.value.id
  try {
    const { success } = await markAttended([orderId], notifyAttended.value)
    if (success === 0) throw new Error('El pedido no cambió de estado')
    toast.add({ severity: 'success', summary: 'Servicio atendido', detail: 'El pedido quedó como atendido', life: 3000 })
    showAttendDialog.value = false
    await ordersStore.fetchOrder(orderId)
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err?.response?.data?.messages?.error || 'No se pudo marcar el pedido como atendido. Recarga la página por si otro usuario ya lo cerró.',
      life: 5000
    })
  }
}

const canSubmitVoid = computed(() =>
  voidMotivo.value.trim().length >= 3 && voidPassword.value.length > 0
)

function openVoidDialog() {
  voidMotivo.value = ''
  voidPassword.value = ''
  voidError.value = null
  showVoidDialog.value = true
}

async function handleVoidOrder() {
  if (!order.value || isVoiding.value || !canSubmitVoid.value) return
  isVoiding.value = true
  voidError.value = null
  try {
    const result = await ordersStore.voidOrder(order.value.id, {
      motivo: voidMotivo.value.trim(),
      password: voidPassword.value
    })
    showVoidDialog.value = false
    voidPassword.value = ''

    // La venta ya quedó anulada; lo que puede haber fallado es la cancelación en
    // el almacén (típicamente porque ya despachó). Eso se avisa como warning, no
    // como error: no hay nada que reintentar acá, se resuelve con el proveedor.
    const wmsFailed = result?.wms_cancel && !result.wms_cancel.success
    const detalles = [
      // Si había comprobante, el backend encola la baja ante SUNAT y devuelve
      // el mensaje que corresponde mostrarle al vendedor.
      result?.billing_void_message,
      result?.wms_cancel?.message
    ].filter(Boolean)

    toast.add({
      severity: wmsFailed ? 'warn' : 'success',
      summary: wmsFailed ? 'Venta anulada, revisa el almacén' : 'Venta anulada',
      detail: detalles.length ? detalles.join(' · ') : 'Se repuso el stock y la venta quedó anulada',
      life: wmsFailed ? 12000 : 8000
    })
  } catch (err: any) {
    voidError.value = err?.response?.data?.messages?.error
      || err?.response?.data?.message
      || err?.message
      || 'No se pudo anular la venta'
  } finally {
    isVoiding.value = false
  }
}

const voidInfo = computed(() => {
  if (order.value?.status !== 'voided') return null
  const raw = order.value?.gateway_error_user || order.value?.gateway_error_store
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    // 'anulacion_pos' (app POS) y 'anulacion_web' (este botón) comparten forma.
    if (parsed?.tipo === 'anulacion_pos' || parsed?.tipo === 'anulacion_web') {
      return {
        motivo: parsed.motivo as string | undefined,
        fecha: parsed.fecha as string | undefined,
        empleadoNombre: parsed.empleado_nombre as string | null | undefined,
      }
    }
  } catch {
    // raw is not JSON — fall through
  }
  return null
})

/**
 * En POS, `authorization_number` guarda el código de autorización para tarjeta,
 * pero el número de operación para depósito bancario y QR (ver PaymentModal.vue).
 */
function authorizationLabel(method?: string): string {
  return method === 'banco' || method === 'qr' ? 'N° de operación' : 'Autorización'
}

// --- Nota interna de la tienda (campo legacy tiendaventa_observaciontienda) ---
const isEditingStoreNotes = ref(false)
const storeNotesDraft = ref('')
const isSavingStoreNotes = ref(false)

function startEditStoreNotes() {
  storeNotesDraft.value = order.value?.store_notes ?? ''
  isEditingStoreNotes.value = true
}

function cancelEditStoreNotes() {
  isEditingStoreNotes.value = false
  storeNotesDraft.value = ''
}

async function saveStoreNotes() {
  if (!order.value || isSavingStoreNotes.value) return
  isSavingStoreNotes.value = true
  try {
    const response = await ordersApi.updateStoreNotes(order.value.id, storeNotesDraft.value.trim())
    if (!response.success) throw new Error('No se pudo guardar la nota')
    order.value.store_notes = response.data?.store_notes ?? storeNotesDraft.value.trim()
    isEditingStoreNotes.value = false
    toast.add({ severity: 'success', summary: 'Nota guardada', life: 3000 })
  } catch (err: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: err.message || 'No se pudo guardar la nota', life: 5000 })
  } finally {
    isSavingStoreNotes.value = false
  }
}

async function handleCheckGateway() {
  if (!order.value || isCheckingGateway.value) return
  isCheckingGateway.value = true
  gatewayStatus.value = null
  try {
    const response = await ordersApi.getGatewayStatus(order.value.id)
    if (!response.success || !response.data) throw new Error('No se pudo consultar la pasarela')
    gatewayStatus.value = response.data
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.message || 'No se pudo consultar la pasarela',
      life: 5000
    })
  } finally {
    isCheckingGateway.value = false
  }
}

/**
 * Confirma la orden con el id de transacción que devolvió la pasarela, para que
 * la venta quede trazable hasta el cobro. Pasa por el mismo endpoint que el
 * botón "Confirmar pago", así que emite `order.paid` con todo lo que cuelga de
 * él (comprobante, WMS/ERP, ficha de cliente, fidelidad).
 */
async function handleApproveFromGateway() {
  const lookup = gatewayStatus.value?.lookup
  // Sin monto informado la API no habilita aprobar; se confirma con "Confirmar pago".
  if (!order.value || !lookup?.transaction_id || lookup.amount === null || isUpdatingPayment.value) return

  const confirmed = window.confirm(
    `Se confirmará el pedido con el pago ${lookup.transaction_id} por ` +
    `${formatCurrency(lookup.amount)} verificado en ${gatewayStatus.value?.gateway.name}. ¿Continuar?`
  )
  if (!confirmed) return

  isUpdatingPayment.value = true
  try {
    const response = await ordersApi.confirmPaymentWithTransaction(order.value.id, {
      transaction_id: lookup.transaction_id,
      payment_notes: `Confirmado tras consultar ${gatewayStatus.value?.gateway.name}: ${lookup.status}`
    })
    if (!response.success) throw new Error('No se pudo confirmar el pago')

    gatewayStatus.value = null
    await ordersStore.fetchOrder(order.value.id)
    toast.add({
      severity: 'success',
      summary: 'Pago confirmado',
      detail: 'El pedido fue marcado como pagado con el pago verificado en la pasarela',
      life: 4000
    })
  } catch (err: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: err.message || 'No se pudo confirmar el pago', life: 5000 })
  } finally {
    isUpdatingPayment.value = false
  }
}

async function handleConfirmPayment() {
  if (!order.value || isUpdatingPayment.value) return
  isUpdatingPayment.value = true
  try {
    await ordersStore.updateOrderStatus(order.value.id, 'paid')
    toast.add({ severity: 'success', summary: 'Pago confirmado', detail: 'El pedido fue marcado como pagado', life: 3000 })
  } catch (err: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: err.message || 'No se pudo confirmar el pago', life: 5000 })
  } finally {
    isUpdatingPayment.value = false
  }
}

const abonosRef = ref<InstanceType<typeof OrderAbonos> | null>(null)

async function handleRejectPayment() {
  if (!order.value || isUpdatingPayment.value) return
  if (!window.confirm('¿Estás seguro de rechazar este pago? El pedido será marcado como cancelado.')) return
  isUpdatingPayment.value = true
  try {
    await ordersStore.updateOrderStatus(order.value.id, 'cancelled')
    toast.add({ severity: 'warn', summary: 'Pago rechazado', detail: 'El pedido fue marcado como rechazado', life: 3000 })
  } catch (err: any) {
    // 409 abonos_sin_resolver: el pedido tiene pagos parciales y hay que decir
    // antes qué pasó con ese dinero. Se abre directamente ese diálogo.
    if (
      err?.response?.data?.messages?.error_tipo === 'abonos_sin_resolver' &&
      await abonosRef.value?.resolveBeforeCancel()
    ) return
    const detail = err?.response?.data?.messages?.mensaje || err.message || 'No se pudo rechazar el pago'
    toast.add({ severity: 'error', summary: 'Error', detail, life: 6000 })
  } finally {
    isUpdatingPayment.value = false
  }
}

// Contracargo. Antes era un window.confirm() y bastó un clic de más para
// bloquear a un comprador legítimo en todas las tiendas (venta 893899). Ahora
// el diálogo muestra qué dice la pasarela y pide motivo y contraseña.
const showChargebackDialog = ref(false)
const chargebackMotivo = ref('')
const chargebackPassword = ref('')
const chargebackError = ref<string | null>(null)
const isMarkingChargeback = ref(false)
const isCheckingChargebackGateway = ref(false)
const chargebackGateway = ref<GatewayStatusResult | null>(null)
const chargebackGatewayError = ref<string | null>(null)
// OrderPaymentComments carga al montar: se remonta para mostrar el motivo.
const paymentCommentsKey = ref(0)

const canSubmitChargeback = computed(() =>
  chargebackMotivo.value.trim().length >= 10 && chargebackPassword.value.length > 0
)

/** Qué dijo la pasarela, en una línea, o null si no se pudo saber. */
const chargebackGatewayVerdict = computed(() => {
  const status = chargebackGateway.value
  if (!status) return null
  const lookup = status.lookup
  if (!status.gateway.supported || !lookup || lookup.error || !lookup.found) {
    return { reported: null as boolean | null, text: status.message || 'No se pudo consultar la pasarela.' }
  }
  if (lookup.is_chargeback) {
    return { reported: true, text: `${status.gateway.name} reporta el contracargo (estado "${lookup.status}").` }
  }
  return {
    reported: false,
    text: `${status.gateway.name} NO reporta contracargo: el cobro figura como "${lookup.status}".`
  }
})

async function openChargebackDialog() {
  if (!order.value) return
  chargebackMotivo.value = ''
  chargebackPassword.value = ''
  chargebackError.value = null
  chargebackGateway.value = null
  chargebackGatewayError.value = null
  showChargebackDialog.value = true

  isCheckingChargebackGateway.value = true
  try {
    const response = await ordersApi.getGatewayStatus(order.value.id)
    if (!response.success || !response.data) throw new Error('No se pudo consultar la pasarela')
    chargebackGateway.value = response.data
  } catch (err: any) {
    chargebackGatewayError.value = err?.message || 'No se pudo consultar la pasarela'
  } finally {
    isCheckingChargebackGateway.value = false
  }
}

async function handleMarkAsChargeback() {
  if (!order.value || isMarkingChargeback.value || !canSubmitChargeback.value) return
  isMarkingChargeback.value = true
  chargebackError.value = null
  try {
    const result = await ordersStore.markChargeback(order.value.id, {
      motivo: chargebackMotivo.value.trim(),
      password: chargebackPassword.value
    })
    showChargebackDialog.value = false
    chargebackPassword.value = ''
    paymentCommentsKey.value++
    toast.add({
      severity: 'warn',
      summary: 'Contracargo registrado',
      detail: result?.gateway_summary
        ? `La venta fue marcada como contracargo. ${result.gateway_summary}.`
        : 'La venta fue marcada como contracargo',
      life: 8000
    })
  } catch (err: any) {
    chargebackError.value = err?.response?.data?.messages?.error
      || err?.response?.data?.message
      || err?.message
      || 'No se pudo registrar el contracargo'
  } finally {
    isMarkingChargeback.value = false
  }
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text)
  toast.add({ severity: 'info', summary: 'Copiado', life: 1500 })
}

// Store name for documents
const storeName = computed(() => authStore.selectedStore?.name || 'Mi Tienda')

// True when the order is assigned to Olva Courier (courier_id = 9)
const isOlvaOrder = computed(() => order.value?.shipping_details?.courier_id === 9)

// Download menu items (computed so reacts a cambios en el order)
// Cuando la orden es Olva, la "Etiqueta de Envío" generica se reemplaza por
// la "Etiqueta Olva" que trae barcode Code 128 y los datos especificos.
const downloadMenuItems = computed(() => {
  return [
    {
      label: 'Descargar PDF',
      icon: 'pi pi-file-pdf',
      command: () => handleDownloadPDF()
    },
    {
      label: 'Descargar CSV',
      icon: 'pi pi-file-excel',
      command: () => handleDownloadCSV()
    },
    { separator: true },
    {
      label: 'Ticket (80mm)',
      icon: 'pi pi-receipt',
      command: () => handleDownloadTicket()
    },
    {
      label: 'Picking List',
      icon: 'pi pi-box',
      command: () => handleDownloadPickingList()
    },
    isOlvaOrder.value
      ? {
          label: 'Etiqueta Olva',
          icon: 'pi pi-print',
          command: () => handleDownloadOlvaLabel(),
        }
      : {
          label: 'Etiqueta de Envío',
          icon: 'pi pi-tag',
          command: () => handleDownloadShippingLabel(),
        },
  ]
})

// Download handlers
const handleDownloadPDF = () => {
  if (!order.value) return
  downloadPDF(order.value, storeName.value)
  toast.add({
    severity: 'success',
    summary: 'Descarga iniciada',
    detail: 'El PDF se está descargando',
    life: 2000
  })
}

const handleDownloadCSV = () => {
  if (!order.value) return
  downloadCSV(order.value)
  toast.add({
    severity: 'success',
    summary: 'Descarga iniciada',
    detail: 'El CSV se está descargando',
    life: 2000
  })
}

const handleDownloadTicket = () => {
  if (!order.value) return
  downloadTicket(order.value, storeName.value)
  toast.add({
    severity: 'success',
    summary: 'Descarga iniciada',
    detail: 'El ticket se está descargando',
    life: 2000
  })
}

const handleDownloadPickingList = () => {
  if (!order.value) return
  downloadPickingList(printableFromOrder(order.value), storeName.value)
  toast.add({
    severity: 'success',
    summary: 'Descarga iniciada',
    detail: 'El picking list se está descargando',
    life: 2000
  })
}

const handleOlvaRedispatch = async () => {
  if (!order.value || isRetryingOlva.value) return
  isRetryingOlva.value = true
  try {
    const response = await apiClient.post(`/orders/${order.value.id}/olva-redispatch`)
    const data = response.data?.data
    if (data?.success) {
      toast.add({
        severity: 'success',
        summary: 'Envío creado',
        detail: `Olva asignó el tracking ${data.tracking_code}`,
        life: 4000,
      })
      // Reload order data so the UI reflects the new tracking_code
      await ordersStore.fetchOrder(order.value.id)
    } else {
      toast.add({
        severity: 'error',
        summary: 'No se pudo crear el envío',
        detail: data?.error || 'Olva rechazó la solicitud',
        life: 6000,
      })
    }
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.message
        || err.response?.data?.messages?.error
        || err.message
        || 'No se pudo reintentar el envío',
      life: 6000,
    })
  } finally {
    isRetryingOlva.value = false
  }
}

const handleDownloadOlvaLabel = async () => {
  if (!order.value) return
  try {
    const response = await apiClient.get(`/orders/${order.value.id}/olva-label`, {
      responseType: 'blob',
    })
    const blob = new Blob([response.data], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    // Disparar descarga directa con el filename del header (o uno por defecto)
    const filename = extractFilename(response.headers?.['content-disposition'])
      || `etiqueta-olva-${order.value.order_number || order.value.id}.pdf`
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    toast.add({
      severity: 'success',
      summary: 'Etiqueta descargada',
      detail: `Se descargó ${filename}`,
      life: 2500,
    })
  } catch (err: any) {
    // Si el backend devuelve un error JSON, viene como blob — hay que decodificarlo
    let detail = 'No se pudo generar la etiqueta de Olva'
    if (err.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text()
        const parsed = JSON.parse(text)
        detail = parsed.messages?.error || parsed.message || detail
      } catch {
        // not JSON, dejar default
      }
    } else {
      detail = err.response?.data?.messages?.error
        || err.response?.data?.message
        || detail
    }
    toast.add({ severity: 'error', summary: 'Error', detail, life: 5000 })
  }
}

function extractFilename(header?: string): string | null {
  if (!header) return null
  const match = header.match(/filename="?([^"]+)"?/i)
  return match ? match[1] : null
}

const handleDownloadShippingLabel = () => {
  if (!order.value) return
  labelPrintable.value = printableFromOrder(order.value)
  showLabelDialog.value = true
}

const toggleDownloadMenu = (event: Event) => {
  downloadMenu.value.toggle(event)
}

onMounted(async () => {
  ordersStore.clearCurrentOrder()
  await ordersStore.fetchOrder(orderId)

  // Abrir la venta la marca como vista (sale de negrita en el listado).
  // No bloquea: si falla, sigue en negrita y se reintenta la próxima vez.
  if (ordersStore.currentOrder?.viewed === false) {
    ordersApi
      .setViewed(orderId)
      .then(() => badgeCountsStore.fetchCounts())
      .catch(() => {})
  }

  // Load sender info, order reviews, fulfillment provider and billing mode in parallel
  await Promise.all([
    loadSenderInfo(),
    loadOrderReviews(),
    loadFulfillmentProvider(),
    loadBillingStatus(),
  ])
})

// Modo de facturación (auto/manual/delegada) para condicionar el botón
// "Emitir Comprobante". Non-blocking: si falla, el botón queda habilitado
// (comportamiento previo) y el backend valida igual.
const loadBillingStatus = async () => {
  try {
    const response = await billingApi.getStatus()
    if (response.success && response.data) {
      billingStatus.value = response.data
    }
  } catch (err) {
    // Non-critical, silently fail
  }
}

const loadOrderReviews = async () => {
  try {
    const response = await reviewsApi.getOrderReviews(orderId)
    if (response.success && response.data) {
      orderReviews.value = response.data
    }
  } catch (err) {
    // Non-critical, silently fail
  }
}

const getProductReview = (productId: number) => {
  return orderReviews.value.find((r) => r.product_id === productId)
}

// Fulfillment
const loadFulfillmentProvider = async () => {
  try {
    const response = await fulfillmentApi.getProvider()
    if (response.data) {
      fulfillmentProvider.value = response.data
    }
  } catch (err) {
    // Non-critical, silently fail
  }
}

const fulfillmentStatus = computed(() => {
  const status = order.value?.fulfillment?.status
  if (!status || status === 'unknown') return null
  const map: Record<string, { label: string; icon: string; bgClass: string; textClass: string }> = {
    not_sent: { label: 'No enviado', icon: 'pi-inbox', bgClass: 'bg-gray-100', textClass: 'text-gray-600' },
    sent: { label: 'Enviado', icon: 'pi-check-circle', bgClass: 'bg-green-100', textClass: 'text-green-700' },
    error: { label: 'Error', icon: 'pi-times-circle', bgClass: 'bg-red-100', textClass: 'text-red-700' },
    processing: { label: 'Procesando', icon: 'pi-spin pi-spinner', bgClass: 'bg-yellow-100', textClass: 'text-yellow-700' },
  }
  return map[status] || null
})

const handleSendToFulfillment = async (force = false, confirmedAbsent = false) => {
  if (!order.value || isSendingToFulfillment.value) return
  isSendingToFulfillment.value = true
  try {
    const response = await fulfillmentApi.sendToFulfillment(order.value.id, force, confirmedAbsent)
    if (response.data?.success) {
      toast.add({ severity: 'success', summary: 'Orden enviada', detail: response.data.message, life: 4000 })
      // Reload order to reflect updated status
      await ordersStore.fetchOrder(orderId)
    } else if (response.data?.needs_confirmation) {
      // El envío anterior se cortó sin respuesta: el pedido pudo crearse en el
      // almacén y reenviarlo lo despacharía dos veces.
      confirm.require({
        header: 'Revisa el almacén antes de reenviar',
        message: `${response.data.message} ¿Confirmas que el pedido NO está en el almacén?`,
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'No está, reenviar',
        rejectLabel: 'Cancelar',
        accept: () => handleSendToFulfillment(force, true)
      })
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: response.data?.message || 'No se pudo enviar la orden', life: 5000 })
    }
  } catch (err: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: err.message || 'Error al enviar al almacén', life: 5000 })
  } finally {
    isSendingToFulfillment.value = false
  }
}

// Load sender info (store info + sender address)
const loadSenderInfo = async () => {
  try {
    // Fetch store info and sender address in parallel
    const [, senderAddress] = await Promise.all([
      storeInfoStore.fetchInfo(),
      storeInfoStore.getSenderAddress()
    ])

    const info = storeInfoStore.info

    if (info) {
      senderInfo.value = {
        businessName: info.tienda_razonsocial || '',
        commercialName: info.tienda_nombre_comercial || '',
        ruc: info.tienda_ruc || '',
        phone: info.tienda_telefonocelular1 || info.tienda_telefonofijo1 || '',
        address: senderAddress?.tiendadireccion_direccion || '',
        district: senderAddress?.tiendadireccion_dist || '',
        province: senderAddress?.tiendadireccion_prov || '',
        department: senderAddress?.tiendadireccion_dpto || ''
      }
    }
  } catch (error) {
    console.error('Error loading sender info:', error)
    // Use fallback with store name
    senderInfo.value = {
      businessName: storeName.value,
      commercialName: storeName.value,
      ruc: '',
      phone: '',
      address: ''
    }
  }
}

const order = computed<Order | null>(() => {
  const currentOrder = ordersStore.currentOrder

  return currentOrder
})

// Solo estados de PAGO (no estados de envío)
// pending = 2 (pendiente), paid = 1 (confirmado), cancelled = 0 (rechazado)
const statusConfig = computed(() => {
  if (!order.value) return null

  const configs: Record<OrderStatus, { label: string; bgClass: string; textClass: string; iconClass: string }> = {
    created: {
      label: 'Sin pago iniciado',
      bgClass: 'bg-gray-100',
      textClass: 'text-gray-800',
      iconClass: 'pi-circle'
    },
    pending: {
      label: 'Pendiente',
      bgClass: 'bg-yellow-100',
      textClass: 'text-yellow-800',
      iconClass: 'pi-clock'
    },
    paid: {
      label: 'Pagado',
      bgClass: 'bg-green-100',
      textClass: 'text-green-800',
      iconClass: 'pi-check-circle'
    },
    cancelled: {
      label: 'Rechazado',
      bgClass: 'bg-red-100',
      textClass: 'text-red-800',
      iconClass: 'pi-times-circle'
    },
    voided: {
      label: 'Anulado',
      bgClass: 'bg-red-100',
      textClass: 'text-red-800',
      iconClass: 'pi-ban'
    },
    expired: {
      label: 'Expirado',
      bgClass: 'bg-gray-100',
      textClass: 'text-gray-800',
      iconClass: 'pi-hourglass'
    },
    chargeback: {
      label: 'Contracargo',
      bgClass: 'bg-red-100',
      textClass: 'text-red-800',
      iconClass: 'pi-exclamation-triangle'
    },
    refunded: {
      label: 'Reembolsado',
      bgClass: 'bg-orange-100',
      textClass: 'text-orange-800',
      iconClass: 'pi-replay'
    },
    // Fallbacks (no deberían usarse con el backend actual)
    processing: {
      label: 'Procesando',
      bgClass: 'bg-primary/10',
      textClass: 'text-primary',
      iconClass: 'pi-spin pi-spinner'
    },
    shipped: {
      label: 'Enviado',
      bgClass: 'bg-purple-100',
      textClass: 'text-purple-800',
      iconClass: 'pi-truck'
    },
    delivered: {
      label: 'Entregado',
      bgClass: 'bg-green-100',
      textClass: 'text-green-800',
      iconClass: 'pi-check'
    }
  }

  return configs[order.value.status] || configs.pending
})

// Mapeo de tiendaestado_id a icono + color para el timeline
// Se basa en la tabla `tiendasestados` (modulo Despacho)
const SHIPPING_STATE_VISUAL: Record<number, { icon: string; color: string }> = {
  30: { icon: 'pi pi-clock', color: '#9E9E9E' },         // Pago pendiente
  31: { icon: 'pi pi-check-circle', color: '#2196F3' },   // Pago confirmado
  32: { icon: 'pi pi-box', color: '#FF9800' },            // Preparando producto
  33: { icon: 'pi pi-truck', color: '#3F51B5' },          // En camino
  34: { icon: 'pi pi-check', color: '#4CAF50' },          // Entregado
  35: { icon: 'pi pi-times-circle', color: '#F44336' },   // Rechazado
  36: { icon: 'pi pi-times-circle', color: '#F44336' },   // Cancelado
  37: { icon: 'pi pi-undo', color: '#E91E63' },           // Devuelto
  38: { icon: 'pi pi-refresh', color: '#FF9800' },        // Re-programado
  39: { icon: 'pi pi-shopping-bag', color: '#00B2A6' },   // Orden lista para retiro
}

const timelineEvents = computed(() => {
  if (!order.value) return []

  // Eventos crudos con sortDate (ISO/datetime string) — formateamos a render
  const raw: Array<{
    status: string
    sortDate: string
    icon: string
    color: string
    observacion?: string | null
  }> = []

  const status = order.value.status
  const history = order.value.shipping_history ?? []
  const hasInHistory = (id: number) => history.some(ev => ev.tiendaestado_id === id)

  // 1) Pedido creado — siempre. No se loguea en tiendasestadosdespacho.
  //
  //    El estado 30 ("Pago pendiente" / "Solicitud de pedido recibida") describe
  //    ESTE mismo momento y, desde que se corrigió su fecha, cae en el mismo
  //    instante exacto. Se colapsan en una sola entrada — abajo el estado 30 se
  //    omite — y solo se rescata su observación, que sí puede traer texto.
  const estado30 = history.find(ev => ev.tiendaestado_id === 30)

  raw.push({
    status: 'Pedido creado',
    sortDate: order.value.created_at,
    icon: 'pi pi-shopping-cart',
    color: '#9C27B0',
    observacion: estado30?.observacion ?? null,
  })

  // 2) Pago confirmado — sintetizar si el status lo indica y no esta en historial.
  //    Cubre el caso de la version actual del sistema que marca tiendaventa_pagado=1
  //    pero no inserta en tiendasestadosdespacho.
  const isPaid = status === 'paid' || status === 'shipped' || status === 'delivered'
  if (isPaid && !hasInHistory(31)) {
    raw.push({
      status: 'Pago confirmado',
      sortDate: order.value.paid_at || order.value.created_at,
      icon: 'pi pi-check-circle',
      color: '#2196F3',
    })
  }

  // 3) Eventos reales de tiendasestadosdespacho (Pago confirmado si esta
  //    logueado, y todos los estados de despacho del courier). El 30 se omite:
  //    ya se mostro arriba como "Pedido creado".
  for (const ev of history) {
    if (ev.tiendaestado_id === 30) continue

    const visual = SHIPPING_STATE_VISUAL[ev.tiendaestado_id] || {
      icon: 'pi pi-circle-fill',
      color: '#607D8B',
    }
    raw.push({
      status: ev.status || `Estado ${ev.tiendaestado_id}`,
      sortDate: ev.date,
      icon: visual.icon,
      color: visual.color,
      observacion: ev.observacion,
    })
  }

  // 4) Cancelado — sintetizar si aplica y no esta en historial.
  if (status === 'cancelled' && !hasInHistory(36) && !hasInHistory(35)) {
    raw.push({
      status: 'Pedido cancelado',
      sortDate: order.value.paid_at || order.value.created_at,
      icon: 'pi pi-times-circle',
      color: '#F44336',
    })
  }

  // 5) Sincronizacion con el ERP/WMS: solo el ultimo intento de cada proveedor.
  //    Una orden reprocesada varias veces tiene un intento por vez, y listarlos
  //    todos tapa los estados de despacho, que es lo que se viene a mirar.
  const ultimoPorProveedor = new Map<string, OrderIntegrationAttempt>()
  for (const intento of order.value.integration_attempts ?? []) {
    ultimoPorProveedor.set(intento.provider, intento)
  }
  for (const intento of ultimoPorProveedor.values()) {
    const ok = intento.status === 'success'
    raw.push({
      status: ok ? `Sincronizado con ${intento.name}` : `Error al sincronizar con ${intento.name}`,
      sortDate: intento.at,
      icon: ok ? 'pi pi-sync' : 'pi pi-exclamation-triangle',
      color: ok ? '#00b2a6' : '#F44336',
      observacion: intento.error_message,
    })
  }

  // Ordenar cronologicamente. Las strings tipo "2026-04-30 12:25:00" o ISO
  // ordenan correctamente por comparacion lexicografica.
  raw.sort((a, b) => a.sortDate.localeCompare(b.sortDate))

  // Formatear fecha al render. Con segundos: el pago suele caer en el mismo
  // minuto que la creacion del pedido y si no, los eventos se ven iguales.
  return raw.map(ev => ({
    status: ev.status,
    date: formatDateTimeWithSeconds(ev.sortDate),
    icon: ev.icon,
    color: ev.color,
    observacion: ev.observacion,
  }))
})

// Tarifa de envío elegida por el comprador (Express, Mismo día, etc.).
// Solo existe en tiendas con tipos de servicio habilitados.
const shippingServiceType = computed(() => order.value?.shipping_details?.service_type ?? null)

// El envío se muestra siempre que la orden lleve despacho, incluso con costo 0
// (envío gratis). Antes se ocultaba con `> 0` y desaparecía del resumen.
// Se excluyen retiros en tienda y ventas POS sin dirección, donde una línea
// "Envío: Gratis" sería ruido: ahí simplemente no hubo despacho.
const hasShippingCost = computed(() => {
  const cost = order.value?.shipping_cost
  if (cost === null || cost === undefined) return false
  if (cost > 0) return true
  // Recojo en tienda: no hubo envío aunque la orden guarde una dirección.
  if (order.value?.shipping_details?.is_pickup) return false
  return Boolean(order.value?.shipping_details?.address || shippingServiceType.value)
})

const shippingCostLabel = computed(() => {
  const cost = order.value?.shipping_cost ?? 0
  return cost > 0 ? formatCurrency(cost) : 'Gratis'
})

// Tiempo de envío de la tarifa del destino ("3 días", "6 horas").
const DELIVERY_TIME_UNITS = {
  days: ['día', 'días'],
  hours: ['hora', 'horas'],
  minutes: ['minuto', 'minutos'],
} as const

const deliveryTime = computed(() => order.value?.shipping_details?.delivery_time ?? null)

const deliveryTimeLabel = computed(() => {
  const time = deliveryTime.value
  if (!time) return ''
  const [singular, plural] = DELIVERY_TIME_UNITS[time.unit]
  return `${time.value} ${time.value === 1 ? singular : plural}`
})

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

// Fecha prometida: la que programó el comprador o, si no eligió, pago + tiempo
// de envío. Con horas/minutos se muestra también la hora.
const promisedDelivery = computed(() => order.value?.shipping_details?.promised_delivery ?? null)

const promisedDeliveryLabel = computed(() => {
  const promise = promisedDelivery.value
  if (!promise) return ''
  if (promise.datetime) return formatDateTime(promise.datetime)
  if (promise.date) {
    const [y, m, d] = promise.date.split('-').map(Number)
    const weekday = WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7]
    return `${weekday} ${formatDate(promise.date)}`
  }
  if (promise.weekday) return `El ${WEEKDAYS[promise.weekday - 1]}`
  return ''
})

const promisedDeliveryHint = computed(() => {
  const promise = promisedDelivery.value
  if (!promise) return ''
  if (promise.source === 'scheduled') return 'Programada por el comprador'
  const base = promise.base === 'payment' ? 'el pago' : 'la venta (aún sin pagar)'
  const estimated = deliveryTime.value?.source === 'current_rate' ? ' · estimada con la tarifa actual' : ''
  return `Calculada desde ${base}${estimated}`
})

// Subtotal de productos + envío (antes de promociones a nivel de orden)
const subtotalAntesPromociones = computed(() => {
  if (!order.value?.items) return 0

  // Suma de productos con sus descuentos individuales + envío
  const productosTotal = order.value.items.reduce((sum, item) => {
    const itemTotal = item.price * item.quantity
    const itemDiscount = getItemDiscount(item.id)
    return sum + (itemTotal - itemDiscount)
  }, 0)

  return productosTotal + (order.value?.shipping_cost || 0)
})

// Tax rate derived from order items (igv_percent) with 18% fallback
const taxRatePercent = computed(() => {
  if (!order.value?.items?.length) return 18
  const firstWithIgv = order.value.items.find((item: any) => item.igv_percent != null)
  return firstWithIgv ? Number(firstWithIgv.igv_percent) : 18
})

const taxRate = computed(() => taxRatePercent.value / 100)

// Subtotal sin IGV. Se prioriza el desglose del backend (OrderTransformer), que
// calcula el IGV solo sobre la porción gravada (ítems no exonerados + envío) según
// la afectación tributaria de cada producto. Recalcular total/1.18 en el cliente
// aplicaba IGV sobre el total general (mal para catálogos exonerados, ej: librerías).
// Para ventas POS con redondeo se mantiene el cálculo histórico sobre el total redondeado.
const subtotalSinIGV = computed(() => {
  if (!order.value) return 0

  if (roundingAmount.value === 0 && order.value.subtotal != null) {
    return Number(order.value.subtotal)
  }

  const totalConIGV = roundingAmount.value !== 0 ? totalAfterRounding.value : order.value.total
  return totalConIGV / (1 + taxRate.value)
})

// IGV: usa el monto calculado por el backend cuando está disponible.
const igv = computed(() => {
  if (roundingAmount.value === 0 && order.value?.tax != null) {
    return Number(order.value.tax)
  }
  return subtotalSinIGV.value * taxRate.value
})

const roundingAmount = computed(() => {
  if (!order.value) return 0

  // Buscar rounding_amount en el objeto order
  if (order.value.rounding_amount !== undefined && order.value.rounding_amount !== null) {
    return order.value.rounding_amount
  }

  return 0
})

const totalAfterRounding = computed(() => {
  if (!order.value) return 0

  // Si existe total_after_rounding, usarlo directamente
  if (order.value.total_after_rounding !== undefined && order.value.total_after_rounding !== null) {
    return order.value.total_after_rounding
  }

  // Si hay redondeo pero no total_after_rounding, calcularlo
  const rounding = roundingAmount.value
  if (rounding !== 0) {
    return order.value.total + rounding
  }

  // Si no hay redondeo, devolver el total normal
  return order.value.total
})

const totalPayments = computed(() => {
  if (!order.value?.payments || order.value.payments.length === 0) return 0
  return order.value.payments.reduce((sum, payment) => sum + parseFloat(payment.amount || '0'), 0)
})

// ProntoPaga: intentos de cobro de la venta (uno por método elegido).
const GATEWAY_ATTEMPT_METHODS: Record<string, string> = {
  tarjeta: 'Tarjeta',
  qr: 'QR',
  pagoefectivo: 'PagoEfectivo',
  codigo_bcp: 'Código de pago BCP',
}
const GATEWAY_ATTEMPT_STATUS: Record<string, { label: string; class: string }> = {
  success: { label: 'Pagado', class: 'bg-green-100 text-green-800' },
  new: { label: 'Creado', class: 'bg-gray-100 text-gray-700' },
  created: { label: 'Iniciado', class: 'bg-yellow-100 text-yellow-800' },
  pending: { label: 'Pendiente', class: 'bg-yellow-100 text-yellow-800' },
  rejected: { label: 'Rechazado', class: 'bg-red-100 text-red-800' },
  canceled: { label: 'Cancelado', class: 'bg-red-100 text-red-800' },
  expired: { label: 'Vencido', class: 'bg-gray-100 text-gray-700' },
  error: { label: 'No se creó', class: 'bg-red-100 text-red-800' },
}
const gatewayAttempts = computed(() => order.value?.gateway_attempts ?? [])
function attemptStatus(status: string) {
  return GATEWAY_ATTEMPT_STATUS[status] ?? { label: status || '—', class: 'bg-gray-100 text-gray-700' }
}

// Promociones que tocan una línea. Puede haber varias: una promo V2 con el mismo
// producto en dos efectos genera dos filas para la misma línea (y el comprador
// pagó la suma). Tomar solo la primera ocultaba parte del descuento cobrado.
const getItemPromotions = (itemId: number) => {
  if (!order.value?.promotions) return []
  return order.value.promotions.filter(promo => promo.order_item_id === itemId)
}

// Descuento total de una línea (suma de todas sus promociones)
const getItemDiscount = (itemId: number): number => {
  const total = getItemPromotions(itemId)
    .reduce((sum, promo) => sum + (Number(promo.discount_amount) || 0), 0)
  return Math.round(total * 100) / 100
}

// Effective discount percentage for an item line.
// NOTE: do NOT use promotion.discount_value directly: for V2 promotions the API
// returns discount_value equal to the soles amount (not a percentage), so showing
// it with a "%" prints e.g. "25.74%" for a S/25.74 (16%) discount. Derive the real
// rate from the amount over the line's gross value instead — correct for V1, V2 and
// fixed-amount promotions alike.
const getItemDiscountPercent = (itemId: number): number | null => {
  const item = order.value?.items.find(i => i.id === itemId)
  const discount = getItemDiscount(itemId)
  if (!item || discount <= 0) return null
  const gross = item.price * item.quantity
  if (gross <= 0) return null
  return Math.round((discount / gross) * 100)
}

// Check if item is bonificado (100% discount - free item from promotion like 2x1)
const isItemBonificado = (itemId: number): boolean => {
  const discount = getItemDiscount(itemId)
  if (discount <= 0) return false

  // If discount equals the item price, it's bonificado
  const item = order.value?.items.find(i => i.id === itemId)
  if (!item) return false

  const itemTotal = item.price * item.quantity
  return discount >= itemTotal
}

// Get order-level promotions (not linked to specific items)
const orderLevelPromotions = computed(() => {
  if (!order.value?.promotions) return []
  return order.value.promotions.filter(promo => !promo.order_item_id)
})

const goBack = () => {
  router.push('/orders')
}

const handleEmitSuccess = () => {
  toast.add({
    severity: 'success',
    summary: 'Comprobante Emitido',
    detail: 'El comprobante se ha emitido exitosamente',
    life: 3000
  })
  // Optionally refresh the order to show updated billing status
  ordersStore.fetchOrder(orderId)
}

const hasEmittedDocument = computed(() => {
  // Check if order has an emitted billing document
  return order.value?.billing_document && order.value.billing_document.status === 1
})

const canEmitDocument = computed(() => {
  // Can emit if order exists, is paid, has customer info, and NO document emitted yet
  return canEdit.value &&
         order.value &&
         order.value.status === 'paid' &&
         order.value.customer &&
         !hasEmittedDocument.value
})

// Tipo de comprobante solicitado por el cliente (deriva de documento_id_facturacion):
// doc_id=2 (RUC) => Factura (1); cualquier otro => Boleta (2). Misma lógica que el API.
const requestedDocumentType = computed<1 | 2>(() => {
  const docId = order.value?.customer?.doc_id ?? 0
  const docType = (order.value?.customer?.document_type || '').toUpperCase()
  return (docId === 2 || docType === 'RUC') ? 1 : 2
})
const requestedDocumentLabel = computed(() => requestedDocumentType.value === 1 ? 'Factura' : 'Boleta')
const requestedHasValidRuc = computed(() => /^\d{11}$/.test((order.value?.customer?.document_number || '').trim()))

// Color del badge de cliente. El backend manda el code; acá solo se elige el
// tono, de menos a más fidelidad: gris → turquesa → verde.
const customerSegmentVariant = computed<'neutral' | 'info' | 'success'>(() => {
  switch (order.value?.customer_segment?.code) {
    case 'frecuente':
      return 'success'
    case 'recurrente':
      return 'info'
    default:
      return 'neutral'
  }
})

// El botón se deshabilita cuando la facturación está delegada al ERP (NetSuite
// emite por su sync) o no hay proveedor configurado. En modo auto o manual con
// proveedor queda habilitado (la emisión manual sirve también de override).
const emitDisabled = computed(() => {
  const s = billingStatus.value
  if (!s) return false
  return s.delegated || !s.provider_configured
})

const emitDisabledReason = computed(() => {
  const s = billingStatus.value
  if (!s) return ''
  if (s.delegated) return 'La facturación está delegada al ERP; el comprobante se emite automáticamente.'
  if (!s.provider_configured) return 'Configura un proveedor de facturación electrónica para emitir comprobantes.'
  return ''
})

const canSendEmail = computed(() => {
  // Can send email if order is paid and has a valid customer email
  return canEdit.value &&
         order.value &&
         order.value.status === 'paid' &&
         order.value.customer?.email &&
         order.value.customer.email.includes('@')
})

const erpSyncData = computed(() => {
  if (!order.value?.tiendaventa_mensaje_notif_erp) return null

  try {
    const parsed = JSON.parse(order.value.tiendaventa_mensaje_notif_erp)
    return parsed
  } catch (e) {
    console.error('Error parsing ERP message:', e)
    return null
  }
})

const erpPayloadData = computed(() => {
  const orderData = order.value as any
  if (!orderData?.tiendaventa_payload_notif_erp) return null

  try {
    const parsed = JSON.parse(orderData.tiendaventa_payload_notif_erp)
    return parsed
  } catch (e) {
    console.error('Error parsing ERP payload:', e)
    return null
  }
})

// ─── Integraciones (Contanet, Mintsoft, Urbano, Flexy, Niux) ────────────────
// NetSuite queda fuera: ya tiene su propio card con invoice id, documento y
// pagos aplicados. Mostrarlo acá sería repetir lo mismo con menos detalle.
const integrations = computed(() =>
  (order.value?.integrations ?? []).filter(i => i.provider !== 'netsuite')
)

const integrationChipClass = (status: string) => {
  if (status === 'synced') return 'bg-green-100 text-green-800'
  if (status === 'error') return 'bg-red-100 text-red-800'
  if (status === 'pending') return 'bg-amber-100 text-amber-800'
  // Morado y no rojo: rojo se lee como "falló, reintentá", y acá reintentar
  // duplica la venta en el ERP. Tiene que verse distinto de un error.
  if (status === 'review') return 'bg-purple-100 text-purple-800'
  return 'bg-gray-100 text-gray-700'
}

const integrationChipIcon = (status: string) => {
  if (status === 'synced') return 'pi-check-circle'
  if (status === 'error') return 'pi-times-circle'
  if (status === 'pending') return 'pi-clock'
  if (status === 'review') return 'pi-exclamation-triangle'
  return 'pi-question-circle'
}

const integrationDetail = ref<{ name: string; message: string | null; payload: string | null } | null>(null)

const openIntegrationDetail = (integration: { name: string; message: string | null; payload: string | null }) => {
  integrationDetail.value = {
    name: integration.name,
    message: integration.message,
    payload: integration.payload,
  }
}

// ─── Reenvío manual a la integración ───────────────────────────────────────
// `order.paid` se entrega una sola vez: si el ERP no contestó, la venta queda
// sin sincronizar y hasta ahora solo se rescataba por CLI o esperando al cron
// diario. El backend lo encola y contesta enseguida — un envío puede tardar
// casi un minuto si el proveedor cuelga— así que acá se recarga la orden unas
// veces hasta que aparece el intento nuevo.
const retryingProvider = ref<string | null>(null)

/** Cuándo volver a mirar, en segundos desde que se encoló. */
const RETRY_POLL_SECONDS = [6, 15, 30, 50]

/**
 * Reenvío forzado: rehace la orden entera en el ERP en vez de completar lo que
 * faltó. No es un "reintentar más fuerte" — es para cuando el comercio anuló el
 * documento del otro lado y hay que emitir uno nuevo. Sobre una venta vigente
 * duplica la contabilidad, así que va en su propio diálogo y pide motivo.
 */
const showForceDialog = ref(false)
const forceIntegration = ref<OrderIntegration | null>(null)
const forceReason = ref('')
const forceError = ref('')
const isForcing = ref(false)

/** Mismo mínimo que exige el backend: un motivo de trámite no sirve de auditoría. */
const FORCE_REASON_MIN = 10

const canSubmitForce = computed(() => forceReason.value.trim().length >= FORCE_REASON_MIN)

const openForceResend = (integration: OrderIntegration) => {
  forceIntegration.value = integration
  forceReason.value = ''
  forceError.value = ''
  showForceDialog.value = true
}

const handleForceResend = async () => {
  const integration = forceIntegration.value
  if (!integration || !canSubmitForce.value) return

  isForcing.value = true
  forceError.value = ''
  const intentosAntes = order.value?.integration_attempts?.length ?? 0

  try {
    const response = await ordersApi.retryIntegration(orderId, integration.provider, {
      force: true,
      reason: forceReason.value.trim()
    })
    if (!response.success) throw new Error(response.message || 'No se pudo encolar el reenvío')

    showForceDialog.value = false
    retryingProvider.value = integration.provider
    toast.add({
      severity: 'warn',
      summary: 'Reenvío forzado encolado',
      detail: response.message || `Se está registrando la venta completa en ${integration.name}.`,
      life: 6000
    })

    await esperarResultadoDelReenvio(intentosAntes)
  } catch (err: any) {
    forceError.value = err.response?.data?.messages?.error
      || err.response?.data?.message
      || err.message
      || 'No se pudo reenviar la orden'
  } finally {
    isForcing.value = false
    retryingProvider.value = null
  }
}

const handleRetryIntegration = (integration: OrderIntegration) => {
  confirm.require({
    header: `Reenviar a ${integration.name}`,
    message: `Se va a volver a enviar esta venta a ${integration.name}. Si el envío anterior había entrado a medias, la integración retoma desde donde se cortó.`,
    icon: 'pi pi-refresh',
    acceptLabel: 'Reenviar',
    rejectLabel: 'Cancelar',
    accept: async () => {
      retryingProvider.value = integration.provider
      const intentosAntes = order.value?.integration_attempts?.length ?? 0

      try {
        const response = await ordersApi.retryIntegration(orderId, integration.provider)
        if (!response.success) throw new Error(response.message || 'No se pudo encolar el reenvío')

        toast.add({
          severity: 'info',
          summary: 'Reenvío encolado',
          detail: response.message || `La venta se está reenviando a ${integration.name}.`,
          life: 5000
        })

        await esperarResultadoDelReenvio(intentosAntes)
      } catch (err: any) {
        toast.add({
          severity: 'error',
          summary: 'No se pudo reenviar',
          detail: err.response?.data?.messages?.error
            || err.response?.data?.message
            || err.message
            || 'No se pudo reenviar la orden',
          life: 6000
        })
      } finally {
        retryingProvider.value = null
      }
    }
  })
}

/**
 * Recarga la orden hasta que el worker registre el intento. Se corta al primer
 * intento nuevo; si no aparece —el ERP tardando más que la última espera— la
 * pantalla queda igual y basta recargarla, no se inventa un resultado.
 */
const esperarResultadoDelReenvio = async (intentosAntes: number) => {
  let esperado = 0
  for (const segundo of RETRY_POLL_SECONDS) {
    await new Promise(resolve => setTimeout(resolve, (segundo - esperado) * 1000))
    esperado = segundo

    await ordersStore.fetchOrder(orderId)
    if ((order.value?.integration_attempts?.length ?? 0) > intentosAntes) {
      return
    }
  }
}

/** Intenta indentar el JSON del ERP; si no es JSON, lo muestra tal cual. */
const prettyJson = (raw: string | null): string => {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

/**
 * El card de NetSuite se dibuja solo si la orden no tiene otra integración.
 *
 * `tiendaventa_estado_notif_erp` y su mensaje son una sola columna compartida:
 * la escribe la integración que haya corrido. Si la escribió Contanet o el WMS,
 * este card estaba mostrando esa respuesta rotulada como "Respuesta de NetSuite"
 * y, peor, la marcaba en rojo — porque el 1 que para NetSuite es error, para los
 * demás es éxito.
 *
 * `integrations` ya viene sin NetSuite, así que una tienda que solo usa NetSuite
 * lo tiene vacío y sigue viendo su card igual que siempre.
 */
const showNetsuiteCard = computed(() =>
  integrations.value.length === 0 &&
  Boolean(erpSyncData.value || order.value?.tiendaventa_mensaje_notif_erp)
)

// Estado de NetSuite tal como lo resuelve el backend (`erp_sync`), en vez de
// releer el código crudo acá con la convención invertida.
const erpSyncStatus = computed(() => {
  const status = order.value?.erp_sync?.status

  if (status === 'synced') {
    return {
      label: 'Exitoso',
      severity: 'success',
      icon: 'pi-check-circle',
      bgClass: 'bg-green-100',
      textClass: 'text-green-800'
    }
  }

  if (status === 'error') {
    return {
      label: 'Error',
      severity: 'danger',
      icon: 'pi-times-circle',
      bgClass: 'bg-red-100',
      textClass: 'text-red-800'
    }
  }

  return null
})

const erpPaymentIds = computed(() => {
  if (!erpSyncData.value || !erpSyncData.value.payment_ids) return []
  return erpSyncData.value.payment_ids
})

const netsuiteDocumentNumber = computed(() => {
  // Try erp_sync first (new clean field), then erpSyncData (parsed JSON)
  return order.value?.erp_sync?.netsuite_document_number
    || erpSyncData.value?.netsuite_document_number
    || null
})

const netsuiteInvoiceId = computed(() => {
  return order.value?.erp_sync?.netsuite_invoice_id
    || erpSyncData.value?.invoice_id
    || erpSyncData.value?.netsuite_invoice_id
    || null
})

// Orden de Venta (modo sales_order): el ID interno de NetSuite y el código con
// el que la tienda la nombra ("OV-646045"). El código lo guarda el sync desde
// set-2026; en las órdenes anteriores llega null y solo se muestra el ID, hasta
// que corra `netsuite:backfill-so-tranid`.
const netsuiteSalesOrderId = computed(() => {
  return order.value?.erp_sync?.netsuite_salesorder_id
    || erpSyncData.value?.salesorder_id
    || null
})

const netsuiteSalesOrderCode = computed(() => {
  return order.value?.erp_sync?.netsuite_salesorder_tranid
    || erpSyncData.value?.salesorder_tranid
    || null
})

const handleSendInvoiceEmail = async () => {
  if (!order.value) return

  try {
    isSendingEmail.value = true
    await ordersStore.resendInvoiceEmail(orderId)

    toast.add({
      severity: 'success',
      summary: 'Email Enviado',
      detail: `Se ha enviado la factura a ${order.value.customer.email}`,
      life: 3000
    })
  } catch (error: any) {
    toast.add({
      severity: 'error',
      summary: 'Error al Enviar',
      detail: error.response?.data?.message || 'No se pudo enviar el email',
      life: 5000
    })
  } finally {
    isSendingEmail.value = false
  }
}

const downloadDocument = (url: string, _filename: string) => {
  if (!url) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'URL de descarga no disponible',
      life: 3000
    })
    return
  }

  // Open in new tab
  window.open(url, '_blank')
}

const billingDocumentNumber = computed(() => {
  if (!order.value?.billing_document) return ''
  const { serie, correlative } = order.value.billing_document
  return `${serie}-${correlative}`
})

const nsInvoice = computed(() => debugPaymentData.value?.netsuite?.invoice ?? null)
const nsPayments = computed(() => debugPaymentData.value?.netsuite?.payments ?? [])
// Modo sales_order: Orden de Venta + Customer Deposit (prepago) en vez de invoice.
const nsSalesOrder = computed(() => debugPaymentData.value?.netsuite?.salesorder ?? null)
const nsDeposit = computed(() => debugPaymentData.value?.netsuite?.deposit ?? null)
const nsFullyPaid = computed(
  () => nsInvoice.value !== null && Number(nsInvoice.value.foreignamountunpaid) === 0
)

const handleDebugPayments = async () => {
  if (!order.value) return

  try {
    isDebugLoading.value = true
    debugPaymentError.value = null
    debugPaymentData.value = null

    const response = await apiClient.get(`/orders/${orderId}/netsuite-payments`)

    debugPaymentData.value = response.data.data
  } catch (error: any) {
    debugPaymentError.value = error.message || 'Error desconocido'
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: error.message || 'No se pudo consultar el estado de pagos',
      life: 5000
    })
  } finally {
    isDebugLoading.value = false
  }
}

// Reintento manual del sync a NetSuite. El backend es idempotente (no duplica
// la factura si ya existe) y actualiza el estado ERP de la orden.
const isRetryingErpSync = ref(false)

const handleRetryErpSync = async () => {
  if (!order.value || isRetryingErpSync.value) return

  isRetryingErpSync.value = true
  try {
    await apiClient.post(`/netsuite/sync-order/${order.value.id}`)
    toast.add({
      severity: 'success',
      summary: 'Sincronizado',
      detail: 'La orden se sincronizó con NetSuite',
      life: 4000
    })
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'No se pudo sincronizar',
      detail: err?.response?.data?.messages?.error || err.message || 'Error al sincronizar con NetSuite',
      life: 8000
    })
  } finally {
    // Con éxito o error, el estado ERP de la orden cambió: recargar.
    await ordersStore.fetchOrder(order.value.id)
    isRetryingErpSync.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="readOnly"
      class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3"
    >
      <i class="pi pi-eye mt-0.5 text-amber-600"></i>
      <div class="text-sm text-amber-800">
        <p class="font-medium">Solo lectura</p>
        <p>
          Puedes consultar el pedido pero no aprobar pagos, anularlo ni emitir
          comprobantes. Pídele acceso de edición al dueño de la tienda.
        </p>
      </div>
    </div>

    <!-- Header -->
    <div class="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
      <div class="flex items-center gap-2 sm:gap-4 min-w-0">
        <Button
          icon="pi pi-arrow-left"
          text
          rounded
          @click="goBack"
        />
        <div>
          <h1 class="text-3xl font-bold text-gray-900 break-words">
            Pedido #{{ order?.order_number }}
          </h1>
          <p v-if="order" class="text-gray-600 mt-1">
            {{ formatDate(order.created_at) }} a las {{ formatTime(order.created_at) }}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 sm:gap-3">
        <!-- Download Menu -->
        <Button
          v-if="order"
          icon="pi pi-download"
          label="Descargar"
          severity="secondary"
          outlined
          @click="toggleDownloadMenu"
          aria-haspopup="true"
          aria-controls="download_menu"
        />
        <Menu
          ref="downloadMenu"
          id="download_menu"
          :model="downloadMenuItems"
          :popup="true"
        />

        <Button
          v-if="canSendEmail"
          label="Enviar Email"
          icon="pi pi-envelope"
          severity="info"
          :loading="isSendingEmail"
          @click="handleSendInvoiceEmail"
          v-tooltip.left="'Enviar factura por email al cliente'"
        />
        <Button
          v-if="canEmitDocument"
          label="Emitir Comprobante"
          icon="pi pi-file-pdf"
          severity="success"
          :disabled="emitDisabled"
          v-tooltip.left="emitDisabled ? emitDisabledReason : 'Emitir boleta/factura del pedido'"
          @click="showEmitDialog = true"
        />
        <Button
          v-if="canCheckGateway"
          label="Consultar en la pasarela"
          icon="pi pi-search"
          severity="secondary"
          outlined
          :loading="isCheckingGateway"
          v-tooltip.left="'Preguntar a la pasarela si el pago se cobró (útil cuando el webhook no llegó)'"
          @click="handleCheckGateway"
        />
        <Button
          v-if="canConfirmPayment"
          label="Confirmar pago"
          icon="pi pi-check"
          severity="success"
          :loading="isUpdatingPayment"
          @click="handleConfirmPayment"
        />
        <Button
          v-if="canRejectPayment"
          label="Rechazar"
          icon="pi pi-times"
          severity="danger"
          outlined
          :loading="isUpdatingPayment"
          @click="handleRejectPayment"
        />
        <Button
          v-if="canMarkAttended"
          label="Marcar como atendido"
          icon="pi pi-check-circle"
          v-tooltip.left="'El servicio ya se realizó: cierra el pedido como Servicio atendido'"
          @click="notifyAttended = false; showAttendDialog = true"
        />
        <Button
          v-if="canVoidOrder"
          label="Anular venta"
          icon="pi pi-ban"
          severity="danger"
          outlined
          v-tooltip.left="'Anula la venta y repone el stock. No devuelve el dinero en la pasarela.'"
          @click="openVoidDialog"
        />
        <span
          v-if="statusConfig"
          :class="[
            'px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-2',
            statusConfig.bgClass,
            statusConfig.textClass
          ]"
        >
          <i :class="['pi', statusConfig.iconClass]"></i>
          {{ statusConfig.label }}
        </span>
      </div>
    </div>

    <!-- Resultado de la consulta a la pasarela -->
    <div
      v-if="gatewayStatus"
      class="mb-6 rounded-lg border p-4"
      :class="gatewayStatus.can_approve
        ? 'bg-green-50 border-green-200'
        : (gatewayStatus.lookup?.found ? 'bg-yellow-50 border-yellow-200' : 'bg-secondary-50 border-secondary-200')"
    >
      <div class="flex items-start justify-between gap-4 flex-wrap">
        <div class="flex items-start gap-3">
          <i
            class="pi mt-0.5"
            :class="gatewayStatus.can_approve
              ? 'pi-check-circle text-green-600'
              : (gatewayStatus.lookup?.found ? 'pi-exclamation-triangle text-yellow-600' : 'pi-info-circle text-secondary-500')"
          ></i>
          <div>
            <p class="text-sm font-semibold text-secondary-800">
              {{ gatewayStatus.gateway.name || 'Pasarela' }}
            </p>
            <p class="text-sm text-secondary-700">{{ gatewayStatus.message }}</p>

            <dl v-if="gatewayStatus.lookup?.found" class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-secondary-600">
              <div class="flex gap-1">
                <dt class="font-medium">Transacción:</dt>
                <dd class="font-mono">{{ gatewayStatus.lookup.transaction_id }}</dd>
              </div>
              <div class="flex gap-1">
                <dt class="font-medium">Estado:</dt>
                <dd>{{ gatewayStatus.lookup.status }}</dd>
              </div>
              <div class="flex gap-1">
                <dt class="font-medium">Monto cobrado:</dt>
                <dd v-if="gatewayStatus.lookup.amount === null" class="italic text-secondary-500">
                  No informado por la pasarela
                </dd>
                <dd v-else :class="gatewayStatus.lookup.amount_matches === false ? 'text-red-600 font-semibold' : ''">
                  {{ formatCurrency(gatewayStatus.lookup.amount) }}
                </dd>
              </div>
              <div class="flex gap-1">
                <dt class="font-medium">Total del pedido:</dt>
                <dd>{{ formatCurrency(gatewayStatus.order.total) }}</dd>
              </div>
              <div v-if="gatewayStatus.lookup.kind === 'order'" class="flex gap-1">
                <dt class="font-medium">Método:</dt>
                <dd>Pago asíncrono (efectivo/agente/billetera)</dd>
              </div>
            </dl>
          </div>
        </div>

        <Button
          v-if="gatewayStatus.can_approve"
          label="Confirmar con este pago"
          icon="pi pi-check"
          severity="success"
          :loading="isUpdatingPayment"
          @click="handleApproveFromGateway"
        />
      </div>
    </div>

    <!-- Loading -->
    <div v-if="ordersStore.isLoading" class="flex justify-center items-center py-12">
      <ProgressSpinner />
    </div>

    <!-- Error -->
    <div
      v-else-if="ordersStore.error"
      class="bg-red-50 border border-red-200 rounded-lg p-6 text-center"
    >
      <i class="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
      <p class="text-red-700">{{ ordersStore.error }}</p>
      <Button
        label="Volver a pedidos"
        icon="pi pi-arrow-left"
        class="mt-4"
        @click="goBack"
      />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="!order"
      class="bg-white border border-gray-200 rounded-lg p-12 text-center"
    >
      <i class="pi pi-shopping-cart text-6xl text-gray-300 mb-4"></i>
      <h3 class="text-xl font-semibold text-gray-900 mb-2">Pedido no encontrado</h3>
      <p class="text-gray-600 mb-4">El pedido que buscas no existe o ha sido eliminado</p>
      <Button
        label="Volver a pedidos"
        icon="pi pi-arrow-left"
        @click="goBack"
      />
    </div>

    <!-- Contenido del Pedido -->
    <div v-else class="space-y-6">
      <!-- Fila 1: Facturación, Envío, Pago (3 columnas de igual ancho) -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <!-- Facturación -->
        <Card>
          <template #title>
            <div class="flex items-center gap-2">
              <i class="pi pi-file-edit text-primary"></i>
              Facturación
            </div>
          </template>
          <template #content>
            <div class="space-y-3">
              <div v-if="order.customer?.business_name">
                <p class="text-sm text-gray-500">Razón Social</p>
                <p class="font-semibold text-gray-900">{{ order.customer.business_name }}</p>
              </div>
              <div v-else>
                <p class="text-sm text-gray-500">Nombre</p>
                <p class="font-semibold text-gray-900">{{ order.customer?.name || 'N/A' }}</p>
              </div>
              <div v-if="order.customer?.document_type && order.customer?.document_number">
                <p class="text-sm text-gray-500">{{ order.customer.document_type }}</p>
                <p class="font-semibold text-gray-900">{{ order.customer.document_number }}</p>
              </div>
              <div v-if="order.customer?.email">
                <p class="text-sm text-gray-500">Email</p>
                <p class="font-semibold text-gray-900 break-words">{{ order.customer.email }}</p>
              </div>
              <div v-if="order.customer?.phone">
                <p class="text-sm text-gray-500">Teléfono</p>
                <p class="font-semibold text-gray-900">{{ order.customer.phone }}</p>
              </div>
              <div v-if="order.customer?.billing_address?.address_line">
                <p class="text-sm text-gray-500">Dirección de facturación</p>
                <div class="space-y-1">
                  <p class="font-semibold text-gray-900">{{ order.customer.billing_address.address_line }}</p>
                  <p
                    v-if="order.customer.billing_address.district || order.customer.billing_address.province || order.customer.billing_address.department"
                    class="text-gray-900 text-sm"
                  >
                    {{ [order.customer.billing_address.district, order.customer.billing_address.province, order.customer.billing_address.department].filter(Boolean).join(', ') }}
                  </p>
                </div>
              </div>

              <!-- Ficha del cliente: solo cuando la venta quedó asociada a una.
                   Sin ficha no hay historial que enlazar ni que clasificar. -->
              <div
                v-if="order.customer?.id || order.customer_segment"
                class="pt-3 mt-1 border-t border-gray-100 space-y-2"
              >
                <div v-if="order.customer_segment" class="flex items-center gap-2 flex-wrap">
                  <AppBadge
                    :label="order.customer_segment.label"
                    :variant="customerSegmentVariant"
                    size="small"
                  />
                  <span class="text-xs text-gray-500">
                    {{ order.customer_segment.paid_orders }}
                    {{ order.customer_segment.paid_orders === 1 ? 'compra pagada' : 'compras pagadas' }}
                  </span>
                </div>
                <router-link
                  v-if="order.customer?.id"
                  :to="{ name: 'CustomerDetail', params: { id: order.customer.id } }"
                  target="_blank"
                  rel="noopener"
                  class="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1"
                >
                  Ver ficha y compras anteriores
                  <i class="pi pi-external-link text-xs"></i>
                </router-link>
              </div>
            </div>
          </template>
        </Card>

        <!-- Envío -->
        <Card>
          <template #title>
            <div class="flex items-center gap-2">
              <i :class="order.shipping_details?.is_pickup ? 'pi pi-shop' : 'pi pi-map-marker'" class="text-primary"></i>
              {{ order.shipping_details?.is_pickup ? 'Recojo en tienda' : 'Envío' }}
            </div>
          </template>
          <template #content>
            <div class="space-y-3">
              <div
                v-if="order.shipping_details?.is_pickup"
                class="inline-flex items-center gap-2 rounded-md bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
              >
                <i class="pi pi-shop"></i>
                Recojo en tienda
              </div>
              <div v-if="order.shipping_details?.is_pickup && order.shipping_details?.pickup_branch">
                <p class="text-sm text-gray-500">Sucursal de recojo</p>
                <p class="font-semibold text-gray-900">{{ order.shipping_details.pickup_branch.name || 'Sucursal' }}</p>
                <p v-if="order.shipping_details.pickup_branch.address" class="text-gray-900 text-sm">
                  {{ order.shipping_details.pickup_branch.address }}{{ order.shipping_details.pickup_branch.district ? ', ' + order.shipping_details.pickup_branch.district : '' }}
                </p>
                <p v-if="order.shipping_details.pickup_branch.phone" class="text-gray-500 text-sm">
                  Tel: {{ order.shipping_details.pickup_branch.phone }}
                </p>
                <p v-if="order.shipping_details.pickup_branch.reference" class="text-gray-500 text-sm whitespace-pre-line">
                  {{ order.shipping_details.pickup_branch.reference }}
                </p>
              </div>
              <div v-if="order.shipping_details?.recipient_name">
                <p class="text-sm text-gray-500">Destinatario</p>
                <p class="font-semibold text-gray-900">{{ order.shipping_details.recipient_name }}</p>
              </div>
              <div v-if="order.shipping_details?.recipient_phone">
                <p class="text-sm text-gray-500">Teléfono</p>
                <p class="font-semibold text-gray-900">{{ order.shipping_details.recipient_phone }}</p>
              </div>
              <!-- Documento del destinatario: cuando se pidió Factura (a nombre de un
                   RUC), aquí se muestra el DNI real del comprador, preservado por el
                   backend para no perderlo (venta 871467). -->
              <div v-if="order.shipping_details?.doc_number">
                <p class="text-sm text-gray-500">Documento del destinatario</p>
                <p class="font-semibold text-gray-900">
                  {{ order.shipping_details.doc_type ? order.shipping_details.doc_type + ': ' : '' }}{{ order.shipping_details.doc_number }}
                </p>
              </div>
              <div v-if="order.shipping_details?.address">
                <p class="text-sm text-gray-500">Dirección</p>
                <div class="space-y-1">
                  <p class="font-semibold text-gray-900">
                    {{ order.shipping_details.address }}{{ order.shipping_details.address_line2 ? ', ' + order.shipping_details.address_line2 : '' }}
                  </p>
                  <p class="text-gray-900 text-sm">
                    {{ [order.shipping_details.district, order.shipping_details.province, order.shipping_details.department, order.shipping_details.country].filter(Boolean).join(', ') }}{{ order.shipping_details.ubigeo_code ? ' (UBIGEO: ' + order.shipping_details.ubigeo_code + ')' : '' }}
                  </p>
                </div>
              </div>
              <div v-if="order.shipping_details?.reference">
                <p class="text-sm text-gray-500">Referencia de envío</p>
                <p class="text-gray-900">{{ order.shipping_details.reference }}</p>
              </div>
              <div v-if="order.shipping_details?.date_delivered">
                <p class="text-sm text-gray-500">Fecha de entrega</p>
                <p class="text-gray-900">{{ formatDate(order.shipping_details.date_delivered) }}</p>
              </div>
              <div v-if="order.shipping_details?.courier">
                <p class="text-sm text-gray-500">Courier</p>
                <p class="text-gray-900">{{ order.shipping_details.courier }}</p>
              </div>
              <div v-if="shippingServiceType">
                <p class="text-sm text-gray-500">Tipo de servicio</p>
                <p class="text-gray-900 flex items-center gap-2">
                  <i v-if="shippingServiceType.icon" :class="['pi', shippingServiceType.icon, 'text-primary']"></i>
                  {{ shippingServiceType.name }}
                </p>
              </div>
              <div v-if="deliveryTimeLabel">
                <p class="text-sm text-gray-500">Tiempo de envío</p>
                <p class="text-gray-900">
                  {{ deliveryTimeLabel }}
                  <span v-if="deliveryTime?.source === 'current_rate'" class="text-xs text-gray-500">(tarifa actual)</span>
                </p>
              </div>
              <div v-if="promisedDeliveryLabel">
                <p class="text-sm text-gray-500">{{ promisedDelivery?.kind === 'pickup' ? 'Fecha de recojo' : 'Fecha prometida' }}</p>
                <p class="font-semibold text-gray-900 first-letter:uppercase">{{ promisedDeliveryLabel }}</p>
                <p v-if="promisedDelivery?.window" class="text-gray-900 text-sm">{{ promisedDelivery.window }}</p>
                <p class="text-xs text-gray-500">{{ promisedDeliveryHint }}</p>
              </div>
              <div v-if="hasShippingCost">
                <p class="text-sm text-gray-500">Costo de envío</p>
                <p class="text-gray-900">{{ shippingCostLabel }}</p>
              </div>
              <div v-if="order.shipping_details?.tracking_code">
                <p class="text-sm text-gray-500">Código de tracking</p>
                <p class="font-mono font-semibold text-gray-900">{{ order.shipping_details.tracking_code }}</p>
              </div>

              <!-- Olva: error de dispatch + boton reintentar -->
              <div
                v-if="isOlvaOrder && order.shipping_details?.courier_error"
                class="bg-red-50 border border-red-200 rounded-lg p-3"
              >
                <div class="flex items-start gap-2">
                  <i class="pi pi-exclamation-triangle text-red-600 mt-0.5"></i>
                  <div class="flex-1">
                    <p class="text-sm font-semibold text-red-700">No se pudo crear el envío en Olva</p>
                    <p class="text-xs text-red-600 mt-1 break-words">{{ order.shipping_details.courier_error }}</p>
                    <Button
                      label="Reintentar envío Olva"
                      icon="pi pi-refresh"
                      size="small"
                      severity="danger"
                      :loading="isRetryingOlva"
                      class="mt-3"
                      @click="handleOlvaRedispatch"
                    />
                  </div>
                </div>
              </div>

              <!-- Olva: boton crear envio si tiene courier_id pero todavia no hay tracking -->
              <div
                v-else-if="isOlvaOrder && !order.shipping_details?.tracking_code"
                class="bg-yellow-50 border border-yellow-200 rounded-lg p-3"
              >
                <div class="flex items-start gap-2">
                  <i class="pi pi-info-circle text-yellow-600 mt-0.5"></i>
                  <div class="flex-1">
                    <p class="text-sm text-yellow-800">El envío todavía no fue creado en Olva.</p>
                    <Button
                      label="Crear envío Olva"
                      icon="pi pi-send"
                      size="small"
                      :loading="isRetryingOlva"
                      class="mt-3"
                      @click="handleOlvaRedispatch"
                    />
                  </div>
                </div>
              </div>

              <!-- Prueba de entrega (foto Olva) -->
              <div v-if="order.shipping_details?.delivery_proof_url" class="mt-2">
                <p class="text-sm text-gray-500 mb-2">Prueba de entrega</p>
                <a :href="order.shipping_details.delivery_proof_url" target="_blank" rel="noopener" class="inline-block">
                  <img
                    :src="order.shipping_details.delivery_proof_url"
                    alt="Prueba de entrega"
                    class="rounded-lg border border-gray-200 max-w-full hover:opacity-90 transition-opacity"
                    style="max-height: 240px; object-fit: contain;"
                  />
                </a>
                <p class="text-xs text-gray-500 mt-1">Click para abrir tamaño completo</p>
              </div>
            </div>
          </template>
        </Card>

        <!-- Pago -->
        <Card>
            <template #title>
              <div class="flex items-center gap-2">
                <i class="pi pi-credit-card text-primary"></i>
                Pago
              </div>
            </template>
            <template #content>
              <div class="space-y-3">
                <!-- POS payments (one or more) -->
                <div v-if="order.payments && order.payments.length > 0" class="space-y-2">
                  <p class="text-sm text-gray-500 font-medium">{{ order.payments.length > 1 ? 'Métodos de pago utilizados' : 'Método de pago' }}</p>
                  <div
                    v-for="(payment, index) in order.payments"
                    :key="index"
                    class="flex justify-between items-start p-3 bg-gray-50 rounded-lg border border-gray-200"
                  >
                    <div class="flex-1">
                      <p class="font-semibold text-gray-900">{{ payment.method_name }}</p>
                      <div v-if="payment.payment_date" class="mt-1">
                        <p class="text-xs text-gray-500">
                          <i class="pi pi-calendar mr-1"></i>
                          {{ formatDateTime(payment.payment_date) }}
                        </p>
                      </div>
                      <div v-if="payment.authorization_number" class="mt-1">
                        <p class="text-xs text-gray-500">
                          <i class="pi pi-check-circle mr-1"></i>
                          {{ authorizationLabel(payment.method) }}: <span class="font-mono">{{ payment.authorization_number }}</span>
                        </p>
                      </div>
                      <div v-if="payment.reference && payment.reference !== payment.authorization_number" class="mt-1">
                        <p class="text-xs text-gray-500 break-all">
                          Ref: {{ payment.reference }}
                        </p>
                      </div>
                    </div>
                    <div class="text-right">
                      <p class="font-bold text-gray-900">{{ formatCurrency(parseFloat(payment.amount)) }}</p>
                    </div>
                  </div>

                  <!-- Total when multiple payments -->
                  <div v-if="order.payments.length > 1" class="flex justify-between items-center pt-3 border-t-2 border-gray-300">
                    <p class="font-semibold text-gray-900">Total pagado:</p>
                    <p class="font-bold text-lg text-primary">{{ formatCurrency(totalPayments) }}</p>
                  </div>
                </div>

                <!-- Single payment (web sales) -->
                <div v-else-if="order.payment_method">
                  <p class="text-sm text-gray-500">Método de pago</p>
                  <p class="font-semibold text-gray-900 capitalize">{{ order.payment_method }}</p>
                </div>

                <!-- ProntoPaga: intentos de cobro. uid y reference son lo que pide su soporte. -->
                <div v-if="gatewayAttempts.length > 0" class="pt-3 border-t border-gray-200 space-y-2">
                  <p class="text-sm text-gray-500 font-medium">
                    {{ gatewayAttempts.length > 1 ? 'Intentos de cobro en ProntoPaga' : 'Cobro en ProntoPaga' }}
                  </p>
                  <div
                    v-for="attempt in gatewayAttempts"
                    :key="attempt.order"
                    class="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-1"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <p class="font-semibold text-gray-900">
                        {{ GATEWAY_ATTEMPT_METHODS[attempt.method] ?? attempt.method }}
                      </p>
                      <span class="text-xs font-medium px-2 py-0.5 rounded-full" :class="attemptStatus(attempt.status).class">
                        {{ attemptStatus(attempt.status).label }}
                      </span>
                    </div>
                    <p v-if="attempt.created_at" class="text-xs text-gray-500">
                      <i class="pi pi-calendar mr-1"></i>{{ formatDateTime(attempt.created_at) }}
                    </p>
                    <p v-if="attempt.uid" class="text-xs text-gray-500 flex items-center gap-1">
                      ID (uid): <span class="font-mono text-gray-800 break-all">{{ attempt.uid }}</span>
                      <button type="button" class="text-primary hover:opacity-80" title="Copiar uid" aria-label="Copiar uid" @click="copyToClipboard(attempt.uid)">
                        <i class="pi pi-copy text-xs"></i>
                      </button>
                    </p>
                    <p v-if="attempt.reference" class="text-xs text-gray-500 flex items-center gap-1">
                      Referencia: <span class="font-mono text-gray-800 break-all min-w-0">{{ attempt.reference }}</span>
                      <button type="button" class="text-primary hover:opacity-80" title="Copiar referencia" aria-label="Copiar referencia" @click="copyToClipboard(attempt.reference)">
                        <i class="pi pi-copy text-xs"></i>
                      </button>
                    </p>
                    <p v-if="attempt.cip" class="text-xs text-gray-500">
                      Código de pago: <span class="font-mono text-gray-800">{{ attempt.cip }}</span>
                    </p>
                    <p v-if="attempt.error" class="text-xs text-red-600">{{ attempt.error }}</p>
                  </div>
                </div>

                <!-- Motivo de anulación (POS void) -->
                <div
                  v-if="voidInfo"
                  class="mt-3 p-3 rounded-lg border bg-red-50 border-red-200"
                >
                  <p class="text-sm font-semibold mb-1 text-red-700">
                    <i class="pi pi-ban mr-1"></i>
                    Motivo de anulación
                  </p>
                  <p v-if="voidInfo.motivo" class="text-sm text-red-600">
                    {{ voidInfo.motivo }}
                  </p>
                  <p v-if="voidInfo.empleadoNombre || voidInfo.fecha" class="text-xs mt-1 text-gray-500">
                    <span v-if="voidInfo.empleadoNombre">Anulado por {{ voidInfo.empleadoNombre }}</span>
                    <span v-if="voidInfo.empleadoNombre && voidInfo.fecha"> · </span>
                    <span v-if="voidInfo.fecha">{{ voidInfo.fecha }}</span>
                  </p>
                </div>

                <!-- Motivo de rechazo -->
                <div
                  v-else-if="showRejectionReason"
                  class="mt-3 p-3 rounded-lg border"
                  :class="order.status === 'cancelled' ? 'bg-red-50 border-red-200' : 'bg-yellow-50 border-yellow-200'"
                >
                  <p class="text-sm font-semibold mb-1" :class="order.status === 'cancelled' ? 'text-red-700' : 'text-yellow-700'">
                    <i class="pi pi-exclamation-triangle mr-1"></i>
                    Motivo del rechazo
                  </p>
                  <p v-if="order.gateway_error_user" class="text-sm" :class="order.status === 'cancelled' ? 'text-red-600' : 'text-yellow-600'">
                    {{ order.gateway_error_user }}
                  </p>
                  <p v-if="order.gateway_error_store && order.gateway_error_store !== order.gateway_error_user" class="text-xs mt-1 text-gray-500">
                    Detalle: {{ order.gateway_error_store }}
                  </p>
                  <p v-if="!order.gateway_error_user && !order.gateway_error_store" class="text-sm text-red-500 italic">
                    Motivo no disponible
                  </p>
                </div>

                <div v-if="canMarkAsChargeback" class="pt-3 border-t border-gray-200">
                  <Button
                    label="Marcar contracargo"
                    icon="pi pi-exclamation-triangle"
                    severity="danger"
                    outlined
                    size="small"
                    class="w-full"
                    @click="openChargebackDialog"
                  />
                </div>

                <OrderAbonos
                  v-if="order.id"
                  ref="abonosRef"
                  :order-id="order.id"
                  :status="order.status"
                  class="pt-3 border-t border-gray-200"
                  @confirm-payment="handleConfirmPayment"
                />

                <OrderPaymentHistory
                  v-if="order.id"
                  :order-id="order.id"
                  :status="order.status"
                  class="pt-3 border-t border-gray-200"
                />

                <OrderPaymentComments
                  v-if="order.id"
                  :key="paymentCommentsKey"
                  :order-id="order.id"
                  class="pt-3 border-t border-gray-200"
                />
              </div>
            </template>
          </Card>
      </div>

      <!-- Notificaciones (Confirmación de Venta/Pedido): webhook v2 + email vendedor -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <OrderNotificationsCard
          v-if="order.id"
          :order-id="order.id"
          class="lg:col-span-1"
        />
      </div>

      <!-- Observaciones, Referidor y Darwin AI (ancho completo) -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card class="lg:col-span-2">
          <template #title>
            <div class="flex items-center gap-2">
              <i class="pi pi-comment text-primary"></i>
              Observaciones
            </div>
          </template>
          <template #content>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div v-if="order.notes">
                <p class="text-sm text-gray-500 font-medium mb-2">Cliente</p>
                <!-- Suele traer saltos de línea: direcciones alternas, DNI de quien
                     recibe, agencia de transporte. Se respeta el formato original. -->
                <p class="text-gray-900 whitespace-pre-line">{{ order.notes }}</p>
              </div>
              <div>
                <div class="flex items-center justify-between mb-2">
                  <p class="text-sm text-gray-500 font-medium">Tienda (Interno)</p>
                  <Button
                    v-if="!isEditingStoreNotes && canEdit"
                    :label="order.store_notes ? 'Editar' : 'Agregar'"
                    icon="pi pi-pencil"
                    text
                    size="small"
                    @click="startEditStoreNotes"
                  />
                </div>

                <template v-if="isEditingStoreNotes">
                  <Textarea
                    v-model="storeNotesDraft"
                    rows="3"
                    maxlength="5000"
                    class="w-full"
                    placeholder="Ej: N° de operación del depósito o Yape"
                  />
                  <div class="flex gap-2 mt-2">
                    <Button
                      label="Guardar"
                      size="small"
                      :loading="isSavingStoreNotes"
                      @click="saveStoreNotes"
                    />
                    <Button
                      label="Cancelar"
                      size="small"
                      severity="secondary"
                      text
                      :disabled="isSavingStoreNotes"
                      @click="cancelEditStoreNotes"
                    />
                  </div>
                </template>
                <template v-else>
                  <p v-if="order.store_notes" class="text-gray-900 font-semibold whitespace-pre-line">
                    {{ order.store_notes }}
                  </p>
                  <p v-else class="text-gray-400 text-sm italic">Sin observaciones</p>
                </template>

                <p class="text-xs text-gray-400 mt-2">
                  Es el mismo campo del modal "Observaciones" del panel anterior.
                </p>
              </div>
            </div>
          </template>
        </Card>

        <Card v-if="order.referrer_code">
          <template #title>
            <div class="flex items-center gap-2">
              <i class="pi pi-share-alt text-primary"></i>
              Referidor
            </div>
          </template>
          <template #content>
            <div class="space-y-2">
              <p class="text-sm text-gray-500">Código de referido</p>
              <p class="font-semibold text-gray-900 font-mono bg-gray-50 px-3 py-2 rounded">{{ order.referrer_code }}</p>
            </div>
          </template>
        </Card>

        <!-- Conversación de Darwin AI que originó la venta (solo si está vinculada) -->
        <DarwinConversationCard v-if="order.darwin" :darwin="order.darwin" />
      </div>

      <!-- Fila 2: Resumen/Mapa/Timeline y Análisis/Comprobante (2 columnas) -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Columna izquierda (2/3 width) -->
          <div class="lg:col-span-2 space-y-6">
            <!-- Resumen del Pedido -->
            <Card>
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-shopping-cart text-primary"></i>
                  Resumen del Pedido
                </div>
              </template>
              <template #content>
                <!-- Productos - Tabla -->
                <div class="overflow-x-auto -mx-6">
                  <table class="w-full">
                    <thead>
                      <tr class="border-b border-gray-200 bg-gray-50">
                        <th class="px-6 py-3 text-left text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Ítem
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Imagen
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Descripción
                        </th>
                        <th class="px-6 py-3 text-center text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Cant
                        </th>
                        <th class="px-6 py-3 text-right text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Precio Unit
                        </th>
                        <th class="px-6 py-3 text-right text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Dscto
                        </th>
                        <th class="px-6 py-3 text-right text-xs font-semibold text-secondary-700 uppercase tracking-wider">
                          Valor Venta
                        </th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100">
                      <tr
                        v-for="(item, index) in order.items"
                        :key="item.id"
                        class="hover:bg-gray-50"
                      >
                        <!-- Ítem -->
                        <td class="px-6 py-4 text-sm text-gray-700">
                          {{ index + 1 }}
                        </td>

                        <!-- Imagen -->
                        <td class="px-6 py-4">
                          <div class="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <img
                              v-if="item.product_image"
                              :src="item.product_image"
                              :alt="item.product_name"
                              class="w-full h-full object-cover rounded-lg"
                            />
                            <i v-else class="pi pi-image text-xl text-gray-400"></i>
                          </div>
                        </td>

                        <!-- Descripción -->
                        <td class="px-6 py-4">
                          <div class="text-sm">
                            <p class="font-medium text-gray-900">
                              {{ item.product_name }}
                              <span v-if="isItemBonificado(item.id)" class="ml-2 text-xs font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded">
                                BONIFICADO
                              </span>
                              <span v-else-if="getItemDiscountPercent(item.id)" class="ml-2 text-xs font-semibold text-green-700">
                                {{ getItemDiscountPercent(item.id) }}% OFF
                              </span>
                            </p>
                            <p v-if="item.product_variant" class="text-xs text-gray-600 mt-0.5">
                              {{ item.product_variant }}
                            </p>
                            <p v-if="item.variant_sku || item.product_sku" class="text-xs text-gray-500 mt-0.5">
                              SKU: {{ item.variant_sku || item.product_sku }}
                            </p>
                            <div v-if="getProductReview(item.product_id)?.has_review" class="mt-1">
                              <StarRating :rating="getProductReview(item.product_id)!.review!.rating" size="sm" />
                            </div>
                            <p v-else-if="orderReviews.length > 0" class="text-xs text-gray-400 mt-1">
                              Sin opinión
                            </p>
                            <PluginSlot
                              v-if="item.plugin_slug && item.plugin_data"
                              slot-name="backoffice-order-item"
                              :plugin-slug="item.plugin_slug"
                              :plugin-data="item.plugin_data"
                              :plugin-summary="item.plugin_summary"
                            />
                          </div>
                        </td>

                        <!-- Cantidad -->
                        <td class="px-6 py-4 text-center text-sm text-gray-900">
                          {{ item.quantity }}
                        </td>

                        <!-- Precio Unitario -->
                        <td class="px-6 py-4 text-right text-sm">
                          <template v-if="item.original_price && item.original_price > item.price">
                            <div class="flex flex-col items-end">
                              <span class="text-gray-400 line-through text-xs">{{ formatCurrency(item.original_price) }}</span>
                              <span class="text-green-600 font-medium">{{ formatCurrency(item.price) }}</span>
                            </div>
                          </template>
                          <template v-else>
                            <span class="text-gray-900">{{ formatCurrency(item.price) }}</span>
                          </template>
                        </td>

                        <!-- Descuento -->
                        <td class="px-6 py-4 text-right text-sm whitespace-nowrap" :class="getItemDiscount(item.id) > 0 ? 'text-green-700 font-medium' : 'text-gray-400'">
                          <template v-if="isItemBonificado(item.id)">
                            <span>-{{ formatCurrency(item.price * item.quantity) }}</span>
                            <span class="block text-xs">(100%)</span>
                          </template>
                          <template v-else-if="getItemDiscount(item.id) > 0">
                            <span>-{{ formatCurrency(getItemDiscount(item.id)) }}</span>
                            <span v-if="getItemDiscountPercent(item.id)" class="block text-xs text-green-600">({{ getItemDiscountPercent(item.id) }}% OFF)</span>
                          </template>
                          <template v-else>
                            <span>—</span>
                          </template>
                        </td>

                        <!-- Valor Venta -->
                        <td class="px-6 py-4 text-right text-sm font-medium text-gray-900">
                          {{ formatCurrency((item.price * item.quantity) - getItemDiscount(item.id)) }}
                        </td>
                      </tr>

                      <!-- Servicio de Envío como ítem adicional -->
                      <tr v-if="hasShippingCost" class="hover:bg-gray-50 border-t-2 border-gray-200">
                        <!-- Ítem -->
                        <td class="px-6 py-4 text-sm text-gray-700">
                          {{ order.items.length + 1 }}
                        </td>

                        <!-- Imagen -->
                        <td class="px-6 py-4">
                          <div class="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <i class="pi pi-truck text-xl text-primary"></i>
                          </div>
                        </td>

                        <!-- Descripción -->
                        <td class="px-6 py-4">
                          <div class="text-sm">
                            <p class="font-medium text-gray-900">
                              Servicio de Envío<span v-if="shippingServiceType"> — {{ shippingServiceType.name }}</span>
                            </p>
                            <p v-if="order.shipping_details?.courier" class="text-xs text-gray-500 mt-0.5">
                              {{ order.shipping_details.courier }}
                            </p>
                          </div>
                        </td>

                        <!-- Cantidad -->
                        <td class="px-6 py-4 text-center text-sm text-gray-900">
                          1
                        </td>

                        <!-- Precio Unitario -->
                        <td class="px-6 py-4 text-right text-sm text-gray-900">
                          {{ shippingCostLabel }}
                        </td>

                        <!-- Descuento -->
                        <td class="px-6 py-4 text-right text-sm text-gray-400">
                          <span>—</span>
                        </td>

                        <!-- Valor Venta -->
                        <td class="px-6 py-4 text-right text-sm font-medium text-gray-900">
                          {{ shippingCostLabel }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <!-- Totales - Tabla -->
                <div class="mt-6 overflow-x-auto -mx-6">
                  <table class="w-full">
                    <tbody class="divide-y divide-gray-100">
                      <!-- Subtotal antes de promociones de orden -->
                      <tr v-if="orderLevelPromotions.length > 0">
                        <td class="px-6 py-3 text-sm text-gray-700">
                          Subtotal:
                        </td>
                        <td class="px-6 py-3 text-sm text-right font-medium text-gray-900">
                          {{ formatCurrency(subtotalAntesPromociones) }}
                        </td>
                      </tr>

                      <!-- Promociones a nivel de orden (no vinculadas a productos específicos) -->
                      <template v-if="orderLevelPromotions.length > 0">
                        <tr class="bg-green-50">
                          <td colspan="2" class="px-6 py-2 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Promociones aplicadas:
                          </td>
                        </tr>
                        <tr
                          v-for="(promo, index) in orderLevelPromotions"
                          :key="index"
                          class="bg-green-50"
                        >
                          <td class="px-6 py-2 text-sm text-green-700">
                            <i class="pi pi-tag mr-1"></i>
                            {{ promo.name }}
                            <span v-if="promo.code" class="text-xs text-gray-500">({{ promo.code }})</span>
                          </td>
                          <td class="px-6 py-2 text-sm text-right font-medium text-green-700">
                            -{{ formatCurrency(promo.discount_amount) }}
                          </td>
                        </tr>
                      </template>

                      <!-- Descuento de cupón (si existe y es diferente de las promociones) -->
                      <tr v-if="order.coupon_discount && order.coupon_discount > 0" class="bg-green-50">
                        <td class="px-6 py-3 text-sm text-green-700">
                          <i class="pi pi-ticket mr-1"></i>
                          Cupón de descuento
                          <span v-if="order.coupon_code" class="font-mono text-xs ml-1">({{ order.coupon_code }})</span>
                          <span v-if="order.coupon_type === 'percentage'" class="text-xs ml-1">- {{ order.coupon_value }}%</span>
                        </td>
                        <td class="px-6 py-3 text-sm text-right font-medium text-green-700">
                          -{{ formatCurrency(order.coupon_discount) }}
                        </td>
                      </tr>

                      <!-- Descuento total (si no hay promociones detalladas) -->
                      <tr v-if="order.discount && order.discount > 0 && (!order.promotions || order.promotions.length === 0) && (!order.coupon_discount || order.coupon_discount === 0)" class="bg-green-50">
                        <td class="px-6 py-3 text-sm text-green-700">
                          Descuento:
                        </td>
                        <td class="px-6 py-3 text-sm text-right font-medium text-green-700">
                          -{{ formatCurrency(order.discount) }}
                        </td>
                      </tr>

                      <!-- Subtotal sin IGV e IGV: ocultos si la tienda no discrimina IGV -->
                      <tr v-if="order.show_tax_breakdown !== false" class="border-t-2 border-gray-300">
                        <td class="px-6 py-3 text-sm text-gray-700">
                          Subtotal (sin IGV):
                        </td>
                        <td class="px-6 py-3 text-sm text-right font-medium text-gray-900">
                          {{ formatCurrency(subtotalSinIGV) }}
                        </td>
                      </tr>

                      <!-- IGV (18%) -->
                      <tr v-if="order.show_tax_breakdown !== false">
                        <td class="px-6 py-3 text-sm text-gray-700">
                          IGV (18%):
                        </td>
                        <td class="px-6 py-3 text-sm text-right font-medium text-gray-900">
                          {{ formatCurrency(igv) }}
                        </td>
                      </tr>

                      <!-- Con redondeo: distinguir total de venta vs efectivo cobrado -->
                      <template v-if="roundingAmount !== 0">
                        <!-- Total de la venta (monto original, lo que se reporta y factura) -->
                        <tr class="border-t-2 border-gray-300">
                          <td class="px-6 py-3 text-sm font-semibold text-gray-900">
                            Total venta:
                          </td>
                          <td class="px-6 py-3 text-sm text-right font-semibold text-gray-900">
                            {{ formatCurrency(order.total) }}
                          </td>
                        </tr>

                        <!-- Redondeo aplicado -->
                        <tr>
                          <td class="px-6 py-3 text-sm text-gray-700">
                            Redondeo:
                          </td>
                          <td class="px-6 py-3 text-sm text-right font-medium" :class="roundingAmount < 0 ? 'text-red-600' : 'text-green-600'">
                            {{ formatCurrency(roundingAmount) }}
                          </td>
                        </tr>

                        <!-- Efectivo realmente cobrado -->
                        <tr class="border-t-2 border-gray-300 bg-gray-50">
                          <td class="px-6 py-4 text-lg font-bold text-gray-900">
                            Efectivo cobrado <span class="text-xs font-normal text-gray-500">(incl. redondeo)</span>:
                          </td>
                          <td class="px-6 py-4 text-lg text-right font-bold text-primary">
                            {{ formatCurrency(totalAfterRounding) }}
                          </td>
                        </tr>
                      </template>

                      <!-- Sin redondeo: total único -->
                      <tr v-else class="border-t-2 border-gray-300 bg-gray-50">
                        <td class="px-6 py-4 text-lg font-bold text-gray-900">
                          Total a pagar:
                        </td>
                        <td class="px-6 py-4 text-lg text-right font-bold text-primary">
                          {{ formatCurrency(order.total) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </template>
            </Card>

            <!-- Mapa de Ubicación -->
            <Card v-if="order.shipping_details?.latitude && order.shipping_details?.longitude">
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-map text-primary"></i>
                  Mapa de Ubicación
                </div>
              </template>
              <template #content>
                <div class="space-y-3">
                  <DeliveryMap
                    :latitude="order.shipping_details.latitude"
                    :longitude="order.shipping_details.longitude"
                    :address="order.shipping_details.address"
                    height="300px"
                  />
                  <p class="text-gray-500 text-xs font-mono text-center">
                    {{ order.shipping_details.latitude }}, {{ order.shipping_details.longitude }}
                  </p>
                  <a
                    :href="`https://www.google.com/maps?q=${order.shipping_details.latitude},${order.shipping_details.longitude}`"
                    target="_blank"
                    class="text-primary hover:underline text-sm flex items-center justify-center gap-1"
                  >
                    <i class="pi pi-external-link"></i>
                    Ver en Google Maps
                  </a>
                </div>
              </template>
            </Card>

            <!-- Timeline del Pedido -->
            <Card>
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-history text-primary"></i>
                  Historial
                </div>
              </template>
              <template #content>
                <Timeline :value="timelineEvents" align="left">
                  <template #marker="slotProps">
                    <span
                      class="flex w-8 h-8 items-center justify-center text-white rounded-full z-10"
                      :style="{ backgroundColor: slotProps.item.color }"
                    >
                      <i :class="slotProps.item.icon"></i>
                    </span>
                  </template>
                  <template #content="slotProps">
                    <div>
                      <p class="font-semibold text-gray-900">{{ slotProps.item.status }}</p>
                      <p class="text-sm text-gray-500">{{ slotProps.item.date }}</p>
                      <p
                        v-if="slotProps.item.observacion"
                        class="text-xs text-gray-600 mt-1"
                      >
                        {{ slotProps.item.observacion }}
                      </p>
                    </div>
                  </template>
                </Timeline>
              </template>
            </Card>

            <!-- Integraciones (ERP/WMS distintos de NetSuite) -->
            <Card v-if="integrations.length">
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-link text-primary"></i>
                  Integraciones
                </div>
              </template>
              <template #content>
                <div class="divide-y divide-gray-100">
                  <div
                    v-for="integration in integrations"
                    :key="integration.provider"
                    class="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div class="min-w-0">
                      <p class="font-medium text-gray-900">{{ integration.name }}</p>
                      <p v-if="integration.document" class="text-sm text-gray-600 font-mono mt-0.5">
                        {{ integration.document }}
                      </p>
                      <p v-else-if="integration.tracking_code" class="text-sm text-gray-600 font-mono mt-0.5">
                        {{ integration.tracking_code }}
                      </p>
                      <p v-if="integration.last_attempt_at" class="text-xs text-gray-500 mt-0.5">
                        Último intento: {{ formatDateTimeWithSeconds(integration.last_attempt_at) }}
                      </p>
                    </div>
                    <div class="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        :class="[
                          'px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1.5',
                          integrationChipClass(integration.status)
                        ]"
                      >
                        <i :class="['pi', integrationChipIcon(integration.status)]"></i>
                        {{ integration.status_label }}
                      </span>
                      <div class="flex items-center gap-3">
                        <button
                          v-if="integration.message || integration.payload"
                          type="button"
                          class="text-xs text-primary hover:underline"
                          @click="openIntegrationDetail(integration)"
                        >
                          Ver detalle
                        </button>
                        <button
                          v-if="integration.can_retry"
                          type="button"
                          class="text-xs text-primary hover:underline disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                          :disabled="retryingProvider !== null"
                          @click="handleRetryIntegration(integration)"
                        >
                          <i
                            :class="['pi pi-refresh text-[10px]', { 'pi-spin': retryingProvider === integration.provider }]"
                          ></i>
                          {{ retryingProvider === integration.provider ? 'Reenviando…' : 'Reintentar' }}
                        </button>
                        <button
                          v-if="integration.can_force_resend"
                          type="button"
                          class="text-xs text-amber-700 hover:underline disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                          :disabled="retryingProvider !== null"
                          @click="openForceResend(integration)"
                        >
                          <i class="pi pi-replay text-[10px]"></i>
                          Reenviar desde cero
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </Card>

            <!-- Sincronización ERP (NetSuite) -->
            <Card v-if="showNetsuiteCard">
              <template #title>
                <div class="flex items-center justify-between w-full">
                  <div class="flex items-center gap-2">
                    <i class="pi pi-sync text-primary"></i>
                    Sincronización ERP
                  </div>
                  <span
                    v-if="erpSyncStatus"
                    :class="[
                      'px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1.5',
                      erpSyncStatus.bgClass,
                      erpSyncStatus.textClass
                    ]"
                  >
                    <i :class="['pi', erpSyncStatus.icon]"></i>
                    {{ erpSyncStatus.label }}
                  </span>
                </div>
              </template>
              <template #content>
                <div class="space-y-4">
                  <!-- NetSuite Document Number (prominent) -->
                  <div v-if="netsuiteDocumentNumber" class="bg-primary/5 border border-primary/20 rounded-lg p-4">
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-xs text-gray-500 mb-1">Documento NetSuite</p>
                        <p class="font-mono text-lg font-bold text-gray-900">{{ netsuiteDocumentNumber }}</p>
                      </div>
                      <div v-if="netsuiteInvoiceId" class="text-right">
                        <p class="text-xs text-gray-500 mb-1">Invoice ID</p>
                        <p class="font-mono text-sm text-gray-700">{{ netsuiteInvoiceId }}</p>
                      </div>
                    </div>
                  </div>

                  <!-- Invoice ID (when no document number yet) -->
                  <div v-else-if="netsuiteInvoiceId" class="flex items-center gap-3">
                    <div>
                      <p class="text-xs text-gray-500 mb-1">Invoice ID</p>
                      <p class="font-mono text-sm font-semibold text-gray-900">{{ netsuiteInvoiceId }}</p>
                    </div>
                  </div>

                  <!-- Orden de Venta (modo sales_order: no hay invoice) -->
                  <div v-if="netsuiteSalesOrderId" class="bg-primary/5 border border-primary/20 rounded-lg p-4">
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-xs text-gray-500 mb-1">Orden de venta NetSuite</p>
                        <p class="font-mono text-lg font-bold text-gray-900">
                          {{ netsuiteSalesOrderCode || netsuiteSalesOrderId }}
                        </p>
                      </div>
                      <div v-if="netsuiteSalesOrderCode" class="text-right">
                        <p class="text-xs text-gray-500 mb-1">Internal ID</p>
                        <p class="font-mono text-sm text-gray-700">{{ netsuiteSalesOrderId }}</p>
                      </div>
                    </div>
                  </div>

                  <!-- Success/Error Status -->
                  <div v-if="erpSyncData">
                    <div v-if="!erpSyncData.success && erpSyncData.error" class="mb-3">
                      <div class="flex items-center justify-between mb-1">
                        <p class="text-sm text-gray-500">Error</p>
                        <Button
                          v-if="order.erp_sync?.status === 'error'"
                          label="Reintentar sync"
                          icon="pi pi-refresh"
                          size="small"
                          :loading="isRetryingErpSync"
                          @click="handleRetryErpSync"
                        />
                      </div>
                      <div class="bg-red-50 border border-red-200 rounded-lg p-3">
                        <p class="text-sm text-red-800">{{ erpSyncData.error }}</p>
                      </div>
                    </div>

                    <!-- Steps Timeline -->
                    <div v-if="erpSyncData.steps && erpSyncData.steps.length > 0">
                      <p class="text-sm text-gray-500 mb-2">Pasos de sincronización</p>
                      <div class="space-y-2">
                        <div
                          v-for="(step, index) in erpSyncData.steps"
                          :key="index"
                          class="flex items-start gap-2 text-sm"
                        >
                          <i
                            :class="[
                              'pi mt-0.5',
                              step.status === 'success' ? 'pi-check-circle text-green-600' : 'pi-times-circle text-red-600'
                            ]"
                          ></i>
                          <div class="flex-1">
                            <p class="font-medium text-gray-900">{{ step.step }}</p>
                            <p v-if="step.action" class="text-gray-600 text-xs">Acción: {{ step.action }}</p>
                            <p v-if="step.customer_id" class="text-gray-600 text-xs">Customer ID: {{ step.customer_id }}</p>
                            <p v-if="step.message" class="text-gray-600 text-xs">{{ step.message }}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- Failed At -->
                    <div v-if="erpSyncData.failed_at" class="mt-3">
                      <p class="text-sm text-gray-500">Fecha de error</p>
                      <p class="text-gray-900 text-sm">{{ erpSyncData.failed_at }}</p>
                    </div>

                    <!-- Payment IDs / Transactions -->
                    <div v-if="erpPaymentIds.length > 0" class="mt-4">
                      <p class="text-sm text-gray-500 mb-2">Transacciones en NetSuite</p>
                      <div class="space-y-2">
                        <div
                          v-for="(payment, index) in erpPaymentIds"
                          :key="index"
                          class="flex items-start justify-between p-3 rounded-lg border"
                          :class="payment.type === 'journal_entry' ? 'bg-orange-50 border-orange-200' : 'bg-gray-50 border-gray-200'"
                        >
                          <div class="flex-1">
                            <div class="flex items-center gap-2">
                              <p class="font-semibold text-gray-900 text-sm">
                                <span v-if="payment.type === 'journal_entry'">
                                  <i class="pi pi-book text-orange-600 mr-1"></i>
                                  Asiento Contable
                                </span>
                                <span v-else>
                                  <i class="pi pi-credit-card text-primary mr-1"></i>
                                  Pago Cliente
                                </span>
                              </p>
                            </div>
                            <p class="text-xs text-gray-600 mt-1">
                              ID: <span class="font-mono">{{ payment.payment_id }}</span>
                            </p>
                            <p class="text-xs text-gray-600">
                              <span v-if="payment.type === 'journal_entry'" class="text-orange-700 font-medium">
                                Redondeo a favor
                              </span>
                              <span v-else class="capitalize">
                                {{ payment.method === 'efectivo' ? 'Efectivo' : payment.method === 'card' ? 'Tarjeta' : payment.method }}
                              </span>
                            </p>
                          </div>
                          <div class="text-right">
                            <p class="font-bold text-sm" :class="payment.type === 'journal_entry' ? 'text-orange-700' : 'text-gray-900'">
                              {{ formatCurrency(payment.amount) }}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Request Payload (collapsible) -->
                  <details v-if="erpPayloadData" class="mt-3">
                    <summary class="text-sm text-gray-500 cursor-pointer hover:text-gray-700 flex items-center gap-2">
                      <i class="pi pi-arrow-up text-xs"></i>
                      Ver Payload Enviado a NetSuite
                    </summary>
                    <pre class="mt-2 text-xs bg-primary/5 border border-primary/20 rounded p-3 overflow-auto max-h-96">{{ JSON.stringify(erpPayloadData, null, 2) }}</pre>
                  </details>

                  <!-- Response JSON (always visible) -->
                  <div class="mt-3">
                    <p class="text-sm text-gray-500 mb-2">Respuesta de NetSuite</p>
                    <pre class="text-xs bg-gray-50 border border-gray-200 rounded p-3 overflow-auto max-h-96">{{ JSON.stringify(erpSyncData || order.tiendaventa_mensaje_notif_erp, null, 2) }}</pre>
                  </div>

                  <!-- Debug Payment Status -->
                  <div class="mt-4 pt-4 border-t border-gray-200">
                    <div class="flex items-center justify-between mb-3">
                      <p class="text-sm text-gray-500">Verificar estado de pagos en NetSuite</p>
                      <Button
                        label="Consultar Pagos"
                        icon="pi pi-search"
                        severity="secondary"
                        size="small"
                        :loading="isDebugLoading"
                        @click="handleDebugPayments"
                      />
                    </div>

                    <!-- Debug Results -->
                    <div v-if="debugPaymentData" class="space-y-3">
                      <!-- Payment Status Summary -->
                      <div
                        v-if="nsInvoice"
                        class="p-3 rounded-lg border"
                        :class="nsFullyPaid
                          ? 'bg-green-50 border-green-200'
                          : 'bg-yellow-50 border-yellow-200'"
                      >
                        <div class="flex items-center gap-2 mb-2">
                          <i
                            :class="[
                              'pi',
                              nsFullyPaid
                                ? 'pi-check-circle text-green-600'
                                : 'pi-exclamation-circle text-yellow-600'
                            ]"
                          ></i>
                          <span class="font-semibold text-sm">
                            {{ nsFullyPaid ? 'Pagado completamente' : 'Pago pendiente' }}
                          </span>
                          <span class="text-xs text-gray-500">{{ nsInvoice.tranid }} · {{ nsInvoice.status }}</span>
                        </div>
                        <div class="grid grid-cols-3 gap-4 text-sm">
                          <div>
                            <p class="text-gray-500 text-xs">Total Invoice</p>
                            <p class="font-mono font-semibold">{{ formatCurrency(Number(nsInvoice.foreigntotal) || 0) }}</p>
                          </div>
                          <div>
                            <p class="text-gray-500 text-xs">Pagado</p>
                            <p class="font-mono font-semibold text-green-700">{{ formatCurrency(Number(nsInvoice.foreignamountpaid) || 0) }}</p>
                          </div>
                          <div>
                            <p class="text-gray-500 text-xs">Pendiente</p>
                            <p
                              class="font-mono font-semibold"
                              :class="Number(nsInvoice.foreignamountunpaid) > 0 ? 'text-red-600' : 'text-gray-500'"
                            >
                              {{ formatCurrency(Number(nsInvoice.foreignamountunpaid) || 0) }}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div v-else-if="debugPaymentData.netsuite?.error" class="p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p class="text-sm text-red-800">Error consultando NetSuite: {{ debugPaymentData.netsuite.error }}</p>
                      </div>
                      <!-- Modo sales_order: Orden de Venta + prepago (no hay invoice) -->
                      <div v-else-if="nsSalesOrder" class="space-y-3">
                        <div class="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div class="flex items-center gap-2 mb-2">
                            <i class="pi pi-file text-blue-600"></i>
                            <span class="font-semibold text-sm">Orden de Venta (Sales Order)</span>
                            <span class="text-xs text-gray-500">{{ nsSalesOrder.tranid }} · {{ nsSalesOrder.status }}</span>
                          </div>
                          <div class="text-sm">
                            <p class="text-gray-500 text-xs">Total</p>
                            <p class="font-mono font-semibold">{{ formatCurrency(Number(nsSalesOrder.foreigntotal) || 0) }}</p>
                          </div>
                          <p class="text-xs text-gray-500 mt-2">
                            La factura y la guía de remisión las emite el ERP del cliente a partir de esta Orden de Venta.
                          </p>
                        </div>

                        <div v-if="nsDeposit" class="p-3 bg-green-50 border border-green-200 rounded-lg">
                          <div class="flex items-center gap-2 mb-2">
                            <i class="pi pi-check-circle text-green-600"></i>
                            <span class="font-semibold text-sm">Prepago registrado (Customer Deposit)</span>
                            <span class="text-xs text-gray-500">{{ nsDeposit.tranid }}</span>
                          </div>
                          <div class="grid grid-cols-2 gap-4 text-sm">
                            <div>
                              <p class="text-gray-500 text-xs">Monto</p>
                              <p class="font-mono font-semibold text-green-700">{{ formatCurrency(Number(nsDeposit.foreigntotal) || 0) }}</p>
                            </div>
                            <div>
                              <p class="text-gray-500 text-xs">Cuenta contable</p>
                              <p class="text-xs">
                                <span v-for="acc in nsDeposit.accounts || []" :key="acc.account" class="block">{{ acc.account_name }}</span>
                                <span v-if="!(nsDeposit.accounts || []).length">—</span>
                              </p>
                            </div>
                          </div>
                          <p v-if="nsDeposit.memo" class="text-xs text-gray-500 mt-2">{{ nsDeposit.memo }}</p>
                        </div>
                        <div v-else class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                          <p class="text-sm text-yellow-800">Orden de Venta creada, pero sin prepago registrado (Customer Deposit).</p>
                        </div>
                      </div>
                      <div v-else class="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <p class="text-sm text-gray-600">La orden no tiene invoice en NetSuite (sin sync ERP).</p>
                      </div>

                      <!-- NetSuite Payments -->
                      <div v-if="nsPayments.length > 0" class="border border-gray-200 rounded-lg overflow-hidden">
                        <table class="w-full text-sm">
                          <thead class="bg-gray-50 text-xs text-gray-500">
                            <tr>
                              <th class="px-3 py-2 text-left">Pago NetSuite</th>
                              <th class="px-3 py-2 text-left">Memo</th>
                              <th class="px-3 py-2 text-left">Cuenta contable</th>
                              <th class="px-3 py-2 text-right">Monto</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="payment in nsPayments" :key="payment.id" class="border-t border-gray-100">
                              <td class="px-3 py-2 font-mono">{{ payment.tranid }}</td>
                              <td class="px-3 py-2">{{ payment.memo || '—' }}</td>
                              <td class="px-3 py-2 text-xs">
                                <span v-for="account in payment.accounts || []" :key="account.account" class="block">
                                  {{ account.account_name }}
                                </span>
                              </td>
                              <td class="px-3 py-2 text-right font-mono">{{ formatCurrency(Number(payment.foreigntotal) || 0) }}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <!-- Full Debug Response -->
                      <details class="text-sm">
                        <summary class="text-gray-500 cursor-pointer hover:text-gray-700 flex items-center gap-2">
                          <i class="pi pi-code text-xs"></i>
                          Ver respuesta completa
                        </summary>
                        <pre class="mt-2 text-xs bg-gray-50 border border-gray-200 rounded p-3 overflow-auto max-h-64">{{ JSON.stringify(debugPaymentData, null, 2) }}</pre>
                      </details>
                    </div>

                    <!-- Debug Error -->
                    <div v-if="debugPaymentError" class="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p class="text-sm text-red-800">{{ debugPaymentError }}</p>
                    </div>
                  </div>
                </div>
              </template>
            </Card>

            <!-- Fulfillment / WMS -->
            <Card v-if="fulfillmentProvider">
              <template #title>
                <div class="flex items-center justify-between w-full">
                  <div class="flex items-center gap-2">
                    <i class="pi pi-box text-primary"></i>
                    Fulfillment ({{ fulfillmentProvider.name }})
                  </div>
                  <span
                    v-if="fulfillmentStatus"
                    :class="[
                      'px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1.5',
                      fulfillmentStatus.bgClass,
                      fulfillmentStatus.textClass
                    ]"
                  >
                    <i :class="['pi', fulfillmentStatus.icon]"></i>
                    {{ fulfillmentStatus.label }}
                  </span>
                </div>
              </template>
              <template #content>
                <div class="space-y-4">
                  <!-- Tracking code -->
                  <div v-if="order.fulfillment?.tracking_code" class="bg-primary/5 border border-primary/20 rounded-lg p-4">
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-xs text-gray-500 mb-1">Tracking WMS</p>
                        <p class="font-mono text-lg font-bold text-gray-900">{{ order.fulfillment.tracking_code }}</p>
                      </div>
                      <Button
                        icon="pi pi-copy"
                        severity="secondary"
                        size="small"
                        text
                        @click="copyToClipboard(order.fulfillment!.tracking_code!)"
                      />
                    </div>
                  </div>

                  <!-- Error message -->
                  <div v-if="order.fulfillment?.status === 'error' && order.fulfillment?.message" class="bg-red-50 border border-red-200 rounded-lg p-3">
                    <div class="flex items-center gap-2 mb-1">
                      <i class="pi pi-exclamation-triangle text-red-600 text-sm"></i>
                      <span class="text-sm font-medium text-red-800">Error de envío</span>
                    </div>
                    <details>
                      <summary class="text-sm text-red-700 cursor-pointer">Ver detalle del error</summary>
                      <pre class="mt-2 text-xs bg-red-100 rounded p-2 overflow-auto max-h-32">{{ order.fulfillment.message }}</pre>
                    </details>
                  </div>

                  <!-- Send / Retry buttons -->
                  <div class="flex gap-2">
                    <Button
                      v-if="!order.fulfillment?.status || order.fulfillment?.status === 'not_sent'"
                      label="Enviar al almacén"
                      icon="pi pi-send"
                      size="small"
                      :loading="isSendingToFulfillment"
                      @click="handleSendToFulfillment(false)"
                      class="w-full"
                    />
                    <Button
                      v-else-if="order.fulfillment?.status === 'error'"
                      label="Reintentar envío"
                      icon="pi pi-refresh"
                      severity="warning"
                      size="small"
                      :loading="isSendingToFulfillment"
                      @click="handleSendToFulfillment(true)"
                      class="w-full"
                    />
                    <Button
                      v-else-if="order.fulfillment?.status === 'sent'"
                      label="Reenviar"
                      icon="pi pi-refresh"
                      severity="secondary"
                      size="small"
                      text
                      :loading="isSendingToFulfillment"
                      @click="handleSendToFulfillment(true)"
                    />
                  </div>

                  <!-- Link to WMS management view -->
                  <div class="pt-2 border-t border-gray-200">
                    <router-link
                      to="/fulfillment"
                      class="text-sm text-primary hover:underline flex items-center gap-1"
                    >
                      <i class="pi pi-external-link text-xs"></i>
                      Ver gestión de fulfillment
                    </router-link>
                  </div>
                </div>
              </template>
            </Card>
          </div>

          <!-- Columna derecha (1/3 width) -->
          <div class="space-y-6">
            <!-- Análisis de Riesgo de Fraude -->
            <FraudRiskCard :order-id="orderId" />

            <!-- Comprobante solicitado por el cliente (antes de emitir) -->
            <Card v-if="!hasEmittedDocument && order">
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-receipt text-primary"></i>
                  Comprobante solicitado
                </div>
              </template>
              <template #content>
                <div class="space-y-2">
                  <div>
                    <p class="text-sm text-gray-500">Tipo</p>
                    <p class="font-semibold text-gray-900">{{ requestedDocumentLabel }}</p>
                  </div>
                  <div v-if="order.customer?.document_number">
                    <p class="text-sm text-gray-500">Receptor</p>
                    <p class="text-gray-900">{{ order.customer.document_type || 'Doc' }} {{ order.customer.document_number }}</p>
                  </div>
                  <div v-if="order.customer?.business_name">
                    <p class="text-sm text-gray-500">Razón social</p>
                    <p class="text-gray-900">{{ order.customer.business_name }}</p>
                  </div>
                  <div
                    v-if="requestedDocumentType === 1 && !requestedHasValidRuc"
                    class="flex gap-2 bg-red-50 border border-red-200 rounded-lg p-2 mt-1"
                  >
                    <i class="pi pi-times-circle text-red-600 mt-0.5"></i>
                    <p class="text-sm text-red-800">Se solicitó Factura pero el receptor no tiene RUC de 11 dígitos.</p>
                  </div>
                </div>
              </template>
            </Card>

            <!-- Comprobante Emitido -->
            <Card v-if="hasEmittedDocument">
              <template #title>
                <div class="flex items-center gap-2">
                  <i class="pi pi-file-pdf text-primary"></i>
                  Comprobante Emitido
                </div>
              </template>
              <template #content>
                <div class="space-y-3">
                  <div>
                    <p class="text-sm text-gray-500">Número de comprobante</p>
                    <p class="font-semibold text-gray-900 font-mono">{{ billingDocumentNumber }}</p>
                  </div>
                  <!-- Estado SUNAT: pendiente (resumen diario boletas) vs aceptado -->
                  <div v-if="order.billing_document?.source === 'nubefact'">
                    <p class="text-sm text-gray-500">Estado SUNAT</p>
                    <span
                      v-if="order.billing_document?.sunat_pending"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800"
                      v-tooltip.top="'El comprobante ya está emitido; SUNAT lo acepta vía el resumen diario (normalmente al día siguiente). Se actualizará automáticamente.'"
                    >
                      <i class="pi pi-clock text-[10px]"></i>
                      Pendiente SUNAT
                    </span>
                    <span
                      v-else
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800"
                    >
                      <i class="pi pi-check-circle text-[10px]"></i>
                      Aceptado por SUNAT
                    </span>
                  </div>
                  <div v-if="order.billing_document?.source" class="flex items-center gap-1.5">
                    <p class="text-sm text-gray-500">Emitido por</p>
                    <span
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                      :class="order.billing_document.source === 'netsuite'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-green-100 text-green-800'"
                    >
                      {{ order.billing_document.source === 'netsuite' ? 'NetSuite' : 'Nubefact' }}
                    </span>
                  </div>
                  <div v-if="order.billing_document?.billing_date">
                    <p class="text-sm text-gray-500">Fecha de emisión</p>
                    <p class="text-gray-900">{{ formatDate(order.billing_document.billing_date) }}</p>
                  </div>

                  <!-- Download Buttons (solo disponibles para Nubefact) -->
                  <div class="flex flex-col gap-2 pt-2">
                    <Button
                      v-if="order.billing_document?.pdf_url"
                      label="Descargar PDF"
                      icon="pi pi-file-pdf"
                      severity="danger"
                      outlined
                      size="small"
                      class="w-full"
                      @click="downloadDocument(order.billing_document.pdf_url!, 'comprobante.pdf')"
                    />
                    <Button
                      v-if="order.billing_document?.xml_url"
                      label="Descargar XML"
                      icon="pi pi-file"
                      severity="info"
                      outlined
                      size="small"
                      class="w-full"
                      @click="downloadDocument(order.billing_document.xml_url!, 'comprobante.xml')"
                    />
                    <p
                      v-if="order.billing_document?.source === 'netsuite' && !order.billing_document?.pdf_url"
                      class="text-xs text-gray-400 italic"
                    >
                      El PDF y XML están disponibles en NetSuite
                    </p>
                    <Button
                      v-if="order.billing_document?.source !== 'netsuite' && !order.billing_document?.pdf_url && !order.billing_document?.xml_url"
                      label="Ver Comprobante"
                      icon="pi pi-eye"
                      severity="secondary"
                      outlined
                      size="small"
                      class="w-full"
                      @click="$router.push(`/billing/documents/${order.id}`)"
                    />
                  </div>
                </div>
              </template>
            </Card>
          </div>
        </div>
      </div>

    <!-- Emit Document Dialog -->
    <EmitDocumentDialog
      v-if="order"
      v-model:visible="showEmitDialog"
      :order-id="order.id"
      :order-number="order.order_number"
      :order-total="order.total"
      :requested-type="requestedDocumentType"
      :requested-doc-type="order.customer?.document_type"
      :requested-doc-number="order.customer?.document_number"
      :requested-business-name="order.customer?.business_name"
      @success="handleEmitSuccess"
    />

    <ShippingLabelDialog
      v-model:visible="showLabelDialog"
      :order="labelPrintable"
      :sender-info="senderInfo"
    />

    <Dialog
      :visible="integrationDetail !== null"
      modal
      :header="integrationDetail?.name ?? 'Integración'"
      :style="{ width: '46rem' }"
      :breakpoints="{ '960px': '90vw' }"
      @update:visible="integrationDetail = null"
    >
      <div v-if="integrationDetail" class="space-y-4">
        <div v-if="integrationDetail.message">
          <p class="text-xs text-gray-500 mb-1">Respuesta del ERP</p>
          <pre class="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs overflow-x-auto whitespace-pre-wrap break-words">{{ prettyJson(integrationDetail.message) }}</pre>
        </div>
        <div v-if="integrationDetail.payload">
          <p class="text-xs text-gray-500 mb-1">Payload enviado</p>
          <pre class="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs overflow-x-auto whitespace-pre-wrap break-words">{{ prettyJson(integrationDetail.payload) }}</pre>
        </div>
      </div>
    </Dialog>

    <!-- Cierre de un pedido de servicios -->
    <Dialog
      v-model:visible="showAttendDialog"
      modal
      header="Marcar como atendido"
      :style="{ width: '28rem' }"
      :breakpoints="{ '640px': '92vw' }"
    >
      <div class="space-y-4">
        <p class="text-gray-700">
          El pedido quedará como "Servicio atendido". Hazlo cuando el servicio ya se haya realizado.
        </p>
        <label class="flex items-start gap-2 text-sm text-gray-700">
          <Checkbox v-model="notifyAttended" binary input-id="notify-attended-detail" />
          <span>Avisar al cliente por correo que su servicio fue atendido</span>
        </label>
      </div>
      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="showAttendDialog = false" />
        <Button label="Marcar como atendido" icon="pi pi-check" :loading="isMarkingAttended" @click="handleMarkAttended" />
      </template>
    </Dialog>

    <!-- Anulación de la venta -->
    <Dialog
      v-model:visible="showVoidDialog"
      modal
      header="Anular venta"
      :style="{ width: '32rem' }"
      :breakpoints="{ '640px': '90vw' }"
      :closable="!isVoiding"
    >
      <div class="space-y-4">
        <div class="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p class="text-sm font-semibold text-amber-800 mb-1">
            <i class="pi pi-exclamation-triangle mr-1"></i>
            Esta acción no se puede deshacer
          </p>
          <ul class="text-sm text-amber-700 list-disc pl-5 space-y-0.5">
            <li>La venta pasa a <strong>Anulada</strong> y deja de contar en tus reportes.</li>
            <li>Se repone el stock de los productos.</li>
            <li v-if="hasEmittedDocument">Se solicita la baja del comprobante ante SUNAT.</li>
            <li><strong>No</strong> se devuelve el dinero: el reembolso se hace en la pasarela.</li>
            <li v-if="order?.erp_sync?.status === 'synced'">
              Se intenta cancelar el pedido en el almacén. Si ya fue despachado te avisamos:
              eso se resuelve con el proveedor.
            </li>
          </ul>
        </div>

        <div>
          <label class="block text-sm font-medium text-secondary-700 mb-2">
            Motivo <span class="text-red-500">*</span>
          </label>
          <Textarea
            v-model="voidMotivo"
            rows="3"
            maxlength="500"
            class="w-full"
            placeholder="Ej: el cliente canceló la compra antes del despacho"
            :disabled="isVoiding"
          />
          <p class="text-xs text-gray-500 mt-1">Queda registrado en el detalle de la venta.</p>
        </div>

        <AppInput
          v-model="voidPassword"
          type="password"
          label="Tu contraseña"
          required
          placeholder="Contraseña de tu usuario"
          :disabled="isVoiding"
          @keyup.enter="handleVoidOrder"
        />

        <p v-if="voidError" class="text-sm text-red-600">
          <i class="pi pi-times-circle mr-1"></i>{{ voidError }}
        </p>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          text
          :disabled="isVoiding"
          @click="showVoidDialog = false"
        />
        <Button
          label="Anular venta"
          icon="pi pi-ban"
          severity="danger"
          :loading="isVoiding"
          :disabled="!canSubmitVoid"
          @click="handleVoidOrder"
        />
      </template>
    </Dialog>

    <!-- Contracargo -->
    <Dialog
      v-model:visible="showChargebackDialog"
      modal
      header="Marcar contracargo"
      :style="{ width: '32rem' }"
      :breakpoints="{ '640px': '90vw' }"
      :closable="!isMarkingChargeback"
    >
      <div class="space-y-4">
        <div class="rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p class="text-xs font-medium text-gray-500 uppercase mb-1">Qué dice la pasarela</p>
          <p v-if="isCheckingChargebackGateway" class="text-sm text-gray-600">
            <i class="pi pi-spin pi-spinner mr-1"></i>Consultando la pasarela…
          </p>
          <p v-else-if="chargebackGatewayError" class="text-sm text-gray-600">
            {{ chargebackGatewayError }}
          </p>
          <p
            v-else-if="chargebackGatewayVerdict"
            class="text-sm"
            :class="chargebackGatewayVerdict.reported === false ? 'text-red-700 font-semibold' : 'text-gray-700'"
          >
            <i
              v-if="chargebackGatewayVerdict.reported === false"
              class="pi pi-exclamation-circle mr-1"
            ></i>
            {{ chargebackGatewayVerdict.text }}
          </p>
          <p
            v-if="chargebackGatewayVerdict?.reported === false"
            class="text-xs text-gray-600 mt-1"
          >
            Márcala solo si el banco o la pasarela te notificaron el contracargo por otro medio.
          </p>
        </div>

        <div class="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p class="text-sm font-semibold text-amber-800 mb-1">
            <i class="pi pi-exclamation-triangle mr-1"></i>
            Esto bloquea al comprador en todas las tiendas
          </p>
          <ul class="text-sm text-amber-700 list-disc pl-5 space-y-0.5">
            <li>La venta pasa a <strong>Contracargo</strong>.</li>
            <li>
              El correo, documento y teléfono del comprador
              <template v-if="order?.customer?.email">({{ order.customer.email }})</template>
              no podrán comprar en <strong>ninguna tienda de la plataforma</strong> durante 18 meses.
            </li>
            <li>Tu nombre y el motivo quedan registrados en los comentarios del pago.</li>
          </ul>
        </div>

        <div>
          <label class="block text-sm font-medium text-secondary-700 mb-2">
            Motivo <span class="text-red-500">*</span>
          </label>
          <Textarea
            v-model="chargebackMotivo"
            rows="3"
            maxlength="500"
            class="w-full"
            placeholder="Ej: OpenPay notificó el contracargo por correo el 15/10, caso 12345"
            :disabled="isMarkingChargeback"
          />
          <p class="text-xs text-gray-500 mt-1">Mínimo 10 caracteres.</p>
        </div>

        <AppInput
          v-model="chargebackPassword"
          type="password"
          label="Tu contraseña"
          required
          placeholder="Contraseña de tu usuario"
          :disabled="isMarkingChargeback"
          @keyup.enter="handleMarkAsChargeback"
        />

        <p v-if="chargebackError" class="text-sm text-red-600">
          <i class="pi pi-times-circle mr-1"></i>{{ chargebackError }}
        </p>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          text
          :disabled="isMarkingChargeback"
          @click="showChargebackDialog = false"
        />
        <Button
          label="Marcar contracargo"
          icon="pi pi-exclamation-triangle"
          severity="danger"
          :loading="isMarkingChargeback"
          :disabled="!canSubmitChargeback || isCheckingChargebackGateway"
          @click="handleMarkAsChargeback"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showForceDialog"
      modal
      header="Reenviar desde cero"
      :style="{ width: '32rem' }"
      :breakpoints="{ '640px': '90vw' }"
      :closable="!isForcing"
    >
      <div class="space-y-4">
        <div class="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p class="text-sm font-semibold text-amber-800 mb-1">
            <i class="pi pi-exclamation-triangle mr-1"></i>
            Esto registra la venta otra vez, completa
          </p>
          <ul class="text-sm text-amber-700 list-disc pl-5 space-y-0.5">
            <li>
              Se vuelven a enviar <strong>todos</strong> los pasos: cliente, venta,
              inventario y cobranza.
            </li>
            <li>
              Si el documento anterior <strong>sigue vigente</strong> en
              {{ forceIntegration?.name }}, va a quedar <strong>duplicado</strong> en la
              contabilidad.
            </li>
            <li>
              Usalo solo si ya verificaste que el documento fue
              <strong>anulado o eliminado</strong> del lado del ERP.
            </li>
          </ul>
        </div>

        <div
          v-if="forceIntegration?.document"
          class="rounded-lg border border-secondary-200 bg-secondary-50 p-3 text-sm text-secondary-700"
        >
          Documento que tenemos registrado:
          <strong>{{ forceIntegration.document }}</strong>
        </div>

        <div>
          <label class="block text-sm font-medium text-secondary-700 mb-2">
            Motivo <span class="text-red-500">*</span>
          </label>
          <Textarea
            v-model="forceReason"
            rows="3"
            maxlength="255"
            class="w-full"
            placeholder="Ej: el documento 00025002 fue anulado en Contanet el 12/09, hay que emitir uno nuevo"
            :disabled="isForcing"
          />
          <p class="text-xs text-gray-500 mt-1">
            Queda en el historial de intentos junto con tu usuario. Mínimo
            {{ FORCE_REASON_MIN }} caracteres.
          </p>
        </div>

        <p v-if="forceError" class="text-sm text-red-600">
          <i class="pi pi-times-circle mr-1"></i>{{ forceError }}
        </p>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          text
          :disabled="isForcing"
          @click="showForceDialog = false"
        />
        <Button
          label="Reenviar desde cero"
          icon="pi pi-replay"
          severity="warning"
          :loading="isForcing"
          :disabled="!canSubmitForce"
          @click="handleForceResend"
        />
      </template>
    </Dialog>
  </div>
</template>
