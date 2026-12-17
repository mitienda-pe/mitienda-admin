<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useShippingConfigStore } from '@/stores/shipping-config.store'
import { useShippingZonesStore } from '@/stores/shipping-zones.store'
import { useStoreInfoStore } from '@/stores/store-info.store'
import { storeToRefs } from 'pinia'
import InputSwitch from 'primevue/inputswitch'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import RadioButton from 'primevue/radiobutton'
import Dropdown from 'primevue/dropdown'
import { AppButton, AppErrorState, UnsavedChangesBar } from '@/components/ui'
import ShippingScheduleEditor from '@/components/shipping/ShippingScheduleEditor.vue'
import BlockedDatesEditor from '@/components/shipping/BlockedDatesEditor.vue'
import { useToast } from 'primevue/usetoast'
import apiClient from '@/api/axios'
import { useFormatters } from '@/composables/useFormatters'

const { currencyIso } = useFormatters()

const store = useShippingConfigStore()
const { draftConfig, isLoading, isSaving, error, hasChanges } = storeToRefs(store)
const storeInfoStore = useStoreInfoStore()
const { addresses } = storeToRefs(storeInfoStore)
const zonesStore = useShippingZonesStore()
const { zones, isLoading: zonesLoading } = storeToRefs(zonesStore)
const toast = useToast()

// "Recojo en tienda" sólo se puede habilitar si hay al menos una dirección
// publicada marcada como punto de recojo. El backend valida lo mismo, pero
// bloqueamos en UI para evitar el viaje al servidor y guiar al usuario.
// Usamos coerción numérica porque MySQLi devuelve TINYINT como string ('1').
const hasPickupPoint = computed(() =>
  addresses.value.some(a => Number(a.tiendadireccion_swpublicado) === 1 && Number(a.tiendadireccion_swalmacen) === 1)
)
const canEnableStorePickup = computed(() =>
  hasPickupPoint.value || draftConfig.value.swRecojoEnTienda
)

// Service type cutoff configs
interface ServiceTypeConfig {
  service_type_id: number
  service_type_code: string
  service_type_nombre: string
  hora_corte: string | null
  config_activo: number
}
const serviceTypeConfigs = ref<ServiceTypeConfig[]>([])
const originalServiceTypeConfigs = ref<string>('')
const serviceTypeConfigsChanged = computed(() => {
  return JSON.stringify(serviceTypeConfigs.value) !== originalServiceTypeConfigs.value
})

async function loadServiceTypeConfigs() {
  try {
    const response = await apiClient.get('/shipping-service-types/config')
    if (response.data?.success && response.data.data) {
      serviceTypeConfigs.value = response.data.data
      originalServiceTypeConfigs.value = JSON.stringify(response.data.data)
    }
  } catch {
    // silently fail
  }
}

function updateServiceTypeConfig(serviceTypeId: number, field: string, value: any) {
  const idx = serviceTypeConfigs.value.findIndex(c => c.service_type_id === serviceTypeId)
  if (idx >= 0) {
    (serviceTypeConfigs.value[idx] as any)[field] = value
  }
}

async function saveServiceTypeConfigs() {
  try {
    const response = await apiClient.put('/shipping-service-types/config', {
      configs: serviceTypeConfigs.value.map(c => ({
        service_type_id: c.service_type_id,
        hora_corte: c.hora_corte || null,
        config_activo: c.config_activo,
      }))
    })
    if (response.data?.success) {
      originalServiceTypeConfigs.value = JSON.stringify(serviceTypeConfigs.value)
      toast.add({ severity: 'success', summary: 'Hora de corte guardada', life: 3000 })
    }
  } catch {
    toast.add({ severity: 'error', summary: 'Error guardando hora de corte', life: 3000 })
  }
}

// Load service type configs when toggle is enabled
watch(() => draftConfig.value.swServiciosEnvio, (enabled) => {
  if (enabled && serviceTypeConfigs.value.length === 0) {
    loadServiceTypeConfigs()
  }
})

// El reparto gratis puede limitarse a una zona de reparto
// (tiendageneral_zonarepartogratis): fuera de ella el envío se cobra aunque la
// compra supere el monto mínimo. El panel legacy siempre expuso esta opción; el
// backend (FreeShippingPolicy) y el storefront la respetan, pero aquí no se
// veía, así que las tiendas migradas no podían leerla ni corregirla.
// 0 / null = todos los distritos con cobertura.
const zonesLoaded = ref(false)

const freeShippingZone = computed({
  get: () => draftConfig.value.zonaRepartoGratis ?? 0,
  set: (value: number) => store.updateField('zonaRepartoGratis', value || null)
})

// Una zona eliminada (soft delete) deja la referencia colgando y el beneficio
// apagado para todos, sin aviso. Se detecta para poder decirlo en pantalla.
const missingFreeShippingZone = computed(() => {
  const current = draftConfig.value.zonaRepartoGratis ?? 0
  return zonesLoaded.value && current > 0 && !zones.value.some(z => z.id === current)
})

const freeShippingZoneOptions = computed(() => {
  const options = [{ label: 'Todos los distritos con cobertura', value: 0 }]
  for (const zone of zones.value) {
    const count = zone.ubigeoCount === 1 ? '1 ubicación' : `${zone.ubigeoCount} ubicaciones`
    options.push({ label: `${zone.name} (${count})`, value: zone.id })
  }
  if (missingFreeShippingZone.value) {
    options.push({
      label: `Zona eliminada (#${draftConfig.value.zonaRepartoGratis})`,
      value: draftConfig.value.zonaRepartoGratis as number
    })
  }
  return options
})

// Al apagar "Reparto gratis", limpiar el monto mínimo para no dejar un valor
// huérfano que el storefront podría leer ignorando el switch (mostraba "Te
// faltan S/ X para envío gratis" pese a estar desactivado). El backend también
// lo normaliza, pero esto mantiene el draft consistente con lo que se guardará.
watch(() => draftConfig.value.swRepartoGratis, (enabled) => {
  if (!enabled) {
    draftConfig.value.montoRepartoGratis = 0
  }
})

const daysOptions = Array.from({ length: 11 }, (_, i) => ({
  label: i === 0 ? 'Mismo día (hoy)' : i === 1 ? '1 día' : `${i} días`,
  value: i
}))

function dayLabel(days: number): string {
  if (days === 0) return 'hoy mismo'
  if (days === 1) return 'mañana'
  if (days === 2) return 'pasado mañana'
  return `dentro de ${days} días`
}

// Explica la regla con los valores actuales: el corte corre la primera fecha un día.
function cutoffHint(cutoff: string | null, days: number, what: string): string {
  if (!cutoff) return 'Sin corte: la anticipación se cuenta igual a cualquier hora'
  return `Antes de las ${cutoff}, primera ${what}: ${dayLabel(days)}. Desde las ${cutoff}: ${dayLabel(days + 1)}.`
}

async function handleSave() {
  const ok = await store.saveConfig()
  if (ok) {
    toast.add({
      severity: 'success',
      summary: 'Guardado',
      detail: 'Configuración de envío actualizada',
      life: 3000
    })
  } else {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: store.error || 'No se pudo guardar',
      life: 5000
    })
  }
}

onMounted(async () => {
  if (!store.isLoaded) {
    await store.fetchConfig()
  }
  if (draftConfig.value.swServiciosEnvio) {
    loadServiceTypeConfigs()
  }
  // Cargar direcciones para saber si hay puntos de recojo configurados
  await storeInfoStore.fetchAddresses()
  // Zonas de reparto: alimentan el selector de "¿dónde aplica el envío gratis?"
  await zonesStore.fetchZones()
  zonesLoaded.value = true
})

// Si dejan de existir puntos de recojo mientras la pantalla está abierta
// (poco probable, pero posible) y el toggle estaba encendido, lo apagamos
// para dejar el draft coherente con lo que el backend permitiría guardar.
watch(hasPickupPoint, (has) => {
  if (!has && draftConfig.value.swRecojoEnTienda) {
    store.updateField('swRecojoEnTienda', false)
  }
})
</script>

<template>
  <div class="max-w-4xl mx-auto md:p-6 space-y-6">
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Configuración de Envío</h1>
        <p class="text-sm text-gray-500 mt-1">
          Configura los métodos de entrega, horarios y opciones de envío
        </p>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="isLoading" class="flex justify-center py-20">
      <i class="pi pi-spinner pi-spin text-4xl text-primary" />
    </div>

    <!-- Error -->
    <AppErrorState v-else-if="error && !store.isLoaded" :message="error" @retry="store.fetchConfig" />

    <!-- Content -->
    <template v-else>
      <!-- Card 1: Métodos de Entrega -->
      <div class="bg-white rounded-lg border border-gray-200 p-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Métodos de Entrega</h2>

        <div class="space-y-4">
          <!-- Envío a domicilio -->
          <div class="flex items-center justify-between py-2">
            <div>
              <p class="font-medium text-gray-900">Envío a domicilio</p>
              <p class="text-sm text-gray-500">
                Permite a tus clientes recibir pedidos en su dirección
              </p>
            </div>
            <InputSwitch
              v-model="draftConfig.swEntregaADomicilio"
            />
          </div>

          <!-- Recojo en tienda -->
          <div class="py-2 border-t border-gray-100">
            <div class="flex items-center justify-between">
              <div>
                <p class="font-medium text-gray-900">Recojo en tienda</p>
                <p class="text-sm text-gray-500">
                  Permite a tus clientes recoger pedidos en tu local
                </p>
              </div>
              <InputSwitch
                v-model="draftConfig.swRecojoEnTienda"
                :disabled="!canEnableStorePickup"
              />
            </div>
            <div v-if="draftConfig.swRecojoEnTienda" class="mt-3">
              <label class="block text-sm font-medium text-gray-900 mb-1">
                Cómo se llama en el checkout
              </label>
              <InputText
                v-model="draftConfig.labelRecojoEnTienda"
                placeholder="Recojo en tienda"
                maxlength="60"
                class="w-full md:w-80"
              />
              <p class="mt-1 text-sm text-gray-500">
                Déjalo vacío para usar "Recojo en tienda". Si el punto es un almacén o el local
                de un operador logístico, aquí puedes llamarlo como corresponde
                (por ejemplo "Recojo en almacén").
              </p>
            </div>
            <div
              v-if="!hasPickupPoint"
              class="mt-2 flex items-start gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800"
            >
              <i class="pi pi-info-circle mt-0.5" />
              <p v-if="draftConfig.swRecojoEnTienda">
                El recojo está activado, pero <strong>no aparece en el checkout</strong> porque
                ninguna dirección está marcada como punto de recojo. Aparecerá en cuanto marques una.
                <router-link
                  :to="{ name: 'store-addresses' }"
                  class="text-primary hover:underline font-medium"
                >
                  Ir a Direcciones de la tienda
                </router-link>
              </p>
              <p v-else>
                Para habilitar esta opción primero debes marcar al menos una dirección como
                <strong>punto de recojo</strong>.
                <router-link
                  :to="{ name: 'store-addresses' }"
                  class="text-primary hover:underline font-medium"
                >
                  Ir a Direcciones de la tienda
                </router-link>
              </p>
            </div>
          </div>

          <!-- Pago en destino (placeholder) -->
          <div class="flex items-center justify-between py-2 border-t border-gray-100 opacity-50">
            <div>
              <p class="font-medium text-gray-900">
                <i class="pi pi-lock text-sm mr-1" />
                Pago en destino (próximamente)
              </p>
              <p class="text-sm text-gray-500">
                Permite a tus clientes pagar al recibir el pedido
              </p>
            </div>
            <InputSwitch :modelValue="false" disabled />
          </div>
        </div>
      </div>

      <!-- Card 2: Configuración de Envío a Domicilio -->
      <div
        v-if="draftConfig.swEntregaADomicilio"
        class="bg-white rounded-lg border border-gray-200 p-6 space-y-6"
      >
        <h2 class="text-lg font-semibold text-gray-900">Configuración de Envío a Domicilio</h2>

        <!-- Habilitar despacho -->
        <div class="flex items-center justify-between">
          <div>
            <p class="font-medium text-gray-900">Habilitar despacho</p>
            <p class="text-sm text-gray-500">
              Activa la gestión de estados de envío para los pedidos
            </p>
          </div>
          <InputSwitch v-model="draftConfig.swHabilitarEstadoEnvio" />
        </div>

        <!-- Reparto gratis -->
        <div class="border-t border-gray-100 pt-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-gray-900">Reparto gratis</p>
              <p class="text-sm text-gray-500">
                Ofrece envío gratuito para compras superiores a un monto
              </p>
            </div>
            <InputSwitch v-model="draftConfig.swRepartoGratis" />
          </div>
          <div v-if="draftConfig.swRepartoGratis" class="mt-3 ml-4 space-y-3">
            <div class="max-w-xs">
              <label class="block text-sm text-secondary-700 mb-1">Monto mínimo para envío gratis</label>
              <InputNumber
                v-model="draftConfig.montoRepartoGratis"
                mode="currency"
                :currency="currencyIso"
                currencyDisplay="narrowSymbol"
                locale="es-PE"
                :minFractionDigits="2"
                :min="0"
                class="w-full"
              />
            </div>
            <div class="max-w-xs">
              <label class="block text-sm text-secondary-700 mb-1">¿Dónde aplica?</label>
              <Dropdown
                v-model="freeShippingZone"
                :options="freeShippingZoneOptions"
                optionLabel="label"
                optionValue="value"
                :loading="zonesLoading"
                class="w-full"
              />
              <p class="text-xs text-gray-500 mt-1">
                Limita el envío gratis a una
                <router-link to="/shipping/zones" class="underline">zona de reparto</router-link>.
                Fuera de esa zona el envío se cobra aunque la compra supere el monto mínimo.
              </p>
              <p v-if="missingFreeShippingZone" class="text-xs text-amber-700 mt-1">
                <i class="pi pi-exclamation-triangle mr-1" />
                La zona configurada ya no existe, así que nadie recibe envío gratis.
                Elige una zona vigente o cámbialo a "Todos los distritos con cobertura".
              </p>
            </div>
          </div>
        </div>

        <!-- Tipos de servicio de envío -->
        <div class="border-t border-gray-100 pt-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-gray-900">Tipos de servicio de envío</p>
              <p class="text-sm text-gray-500">
                Permite configurar tarifas diferenciadas por tipo de servicio (Estándar, Express, Mismo día, etc.)
              </p>
            </div>
            <InputSwitch v-model="draftConfig.swServiciosEnvio" />
          </div>
          <div v-if="draftConfig.swServiciosEnvio" class="mt-3 ml-4 space-y-3">
            <div class="bg-primary/5 border border-primary/20 rounded-lg p-3">
              <p class="text-sm text-primary">
                <i class="pi pi-info-circle mr-1" />
                Configura las tarifas por tipo de servicio en
                <router-link to="/shipping/rates" class="underline font-medium">Tarifas de envío</router-link>.
              </p>
            </div>

            <!-- Hora de corte por tipo de servicio -->
            <div v-if="serviceTypeConfigs.length > 0">
              <p class="font-medium text-gray-900 mb-2">Hora de corte por tipo de servicio</p>
              <p class="text-xs text-gray-500 mb-3">
                Después de esta hora, el tipo de servicio no estará disponible para compra
              </p>
              <div class="space-y-2">
                <div
                  v-for="stc in serviceTypeConfigs"
                  :key="stc.service_type_id"
                  class="flex items-center gap-4 p-2 border border-gray-100 rounded"
                >
                  <span class="text-sm font-medium w-32">{{ stc.service_type_nombre }}</span>
                  <input
                    type="time"
                    :value="stc.hora_corte || ''"
                    @input="updateServiceTypeConfig(stc.service_type_id, 'hora_corte', ($event.target as HTMLInputElement).value || null)"
                    class="border border-gray-300 rounded px-2 py-1 text-sm w-28"
                    placeholder="Sin corte"
                  />
                  <span v-if="stc.hora_corte === '00:00'" class="text-xs text-amber-600">
                    Con 00:00 este servicio nunca está disponible
                  </span>
                  <span v-else class="text-xs text-gray-400">{{ stc.hora_corte ? '' : 'Sin corte (siempre disponible)' }}</span>
                </div>
              </div>
              <AppButton
                variant="secondary"
                size="small"
                class="mt-2"
                :disabled="!serviceTypeConfigsChanged"
                @click="saveServiceTypeConfigs"
              >
                <i class="pi pi-save mr-1" />
                Guardar hora de corte
              </AppButton>
            </div>

            <!-- Promesa de entrega en la tienda -->
            <div class="flex items-center justify-between pt-2">
              <div>
                <p class="font-medium text-gray-900">Mostrar promesa de entrega</p>
                <p class="text-sm text-gray-500">
                  En la ficha del producto y en el checkout: "Pide antes de las 14:00 y recíbelo hoy".
                  Solo para Express, Mismo día y Día siguiente que tengan hora de corte.
                </p>
              </div>
              <InputSwitch v-model="draftConfig.swPromesaEntrega" />
            </div>
          </div>
        </div>

        <!-- Cálculo de costo de envío -->
        <div class="border-t border-gray-100 pt-4">
          <p class="font-medium text-gray-900 mb-1">Como aplicar el precio de envío</p>
          <p class="text-sm text-gray-500 mb-3">
            Determina como se calcula el costo de envío cuando el carrito tiene varios productos
          </p>
          <div class="space-y-3 ml-4">
            <div class="flex items-start gap-2">
              <RadioButton
                v-model="draftConfig.envioporProducto"
                :value="0"
                inputId="envio-single"
                class="mt-0.5"
              />
              <div>
                <label for="envio-single" class="text-sm font-medium cursor-pointer">Precio único por destino</label>
                <p class="text-xs text-gray-500">
                  Se aplica la tarifa de envío del destino seleccionado, sin importar cuántos productos tenga el carrito
                </p>
              </div>
            </div>
            <div class="flex items-start gap-2">
              <RadioButton
                v-model="draftConfig.envioporProducto"
                :value="1"
                inputId="envio-highest"
                class="mt-0.5"
              />
              <div>
                <label for="envio-highest" class="text-sm font-medium cursor-pointer">Calcular precio mayor</label>
                <p class="text-xs text-gray-500">
                  Cada producto tiene un factor de envío distinto y se aplica la tarifa más alta del carrito
                </p>
              </div>
            </div>
            <div class="flex items-start gap-2">
              <RadioButton
                v-model="draftConfig.envioporProducto"
                :value="2"
                inputId="envio-sum"
                class="mt-0.5"
              />
              <div>
                <label for="envio-sum" class="text-sm font-medium cursor-pointer">Calcular sumatoria por productos</label>
                <p class="text-xs text-gray-500">
                  Cada producto tiene un factor de envío distinto y se suman las tarifas de todos los productos en el carrito
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Horario de envío -->
        <div class="border-t border-gray-100 pt-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-gray-900">Mostrar horario de envío</p>
              <p class="text-sm text-gray-500">
                Muestra los días y horarios disponibles para entrega
              </p>
            </div>
            <InputSwitch v-model="draftConfig.swMostrarHorarioEnvio" />
          </div>
          <div v-if="draftConfig.swMostrarHorarioEnvio" class="mt-4 ml-4">
            <ShippingScheduleEditor
              :modelValue="draftConfig.horarioEnvio"
              @update:modelValue="store.updateField('horarioEnvio', $event)"
            />
          </div>
        </div>

        <!-- Formato de fecha -->
        <div class="border-t border-gray-100 pt-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                Formato de selección de fecha
              </label>
              <Dropdown
                v-model="draftConfig.tipoMostrarFecha"
                :options="[
                  { label: 'Desplegable (lista)', value: 1 },
                  { label: 'Calendario', value: 2 }
                ]"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                Días mínimos de anticipación
              </label>
              <Dropdown
                v-model="draftConfig.swRepartoHoy"
                :options="daysOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
          </div>
          <div class="mt-4">
            <label class="block text-sm font-medium text-secondary-700 mb-1">
              Hora de corte
            </label>
            <div class="flex items-center gap-3">
              <input
                type="time"
                :value="draftConfig.horaCorteEnvio || ''"
                class="border border-gray-300 rounded px-2 py-1 text-sm w-32"
                @input="store.updateField('horaCorteEnvio', ($event.target as HTMLInputElement).value || null)"
              />
              <span class="text-xs text-gray-500">{{ cutoffHint(draftConfig.horaCorteEnvio, draftConfig.swRepartoHoy, 'entrega') }}</span>
            </div>
          </div>
        </div>

        <!-- Días bloqueados -->
        <div class="border-t border-gray-100 pt-4">
          <p class="font-medium text-gray-900 mb-1">Días bloqueados</p>
          <p class="text-sm text-gray-500 mb-3">
            Fechas en las que no se realizan entregas ni recojos en tienda
          </p>
          <BlockedDatesEditor
            :modelValue="draftConfig.diasBloqueados"
            @update:modelValue="store.updateField('diasBloqueados', $event)"
          />
        </div>
      </div>

      <!-- Card 3: Configuración de Recojo en Tienda -->
      <div
        v-if="draftConfig.swRecojoEnTienda"
        class="bg-white rounded-lg border border-gray-200 p-6 space-y-6"
      >
        <h2 class="text-lg font-semibold text-gray-900">Configuración de Recojo en Tienda</h2>

        <!-- Horario de recojo -->
        <div>
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-gray-900">Mostrar horario de recojo</p>
              <p class="text-sm text-gray-500">
                Muestra los días y horarios disponibles para recojo
              </p>
            </div>
            <InputSwitch v-model="draftConfig.swMostrarHorarioRecojoTienda" />
          </div>
          <div v-if="draftConfig.swMostrarHorarioRecojoTienda" class="mt-4 ml-4">
            <ShippingScheduleEditor
              :modelValue="draftConfig.horarioRecojoTienda"
              @update:modelValue="store.updateField('horarioRecojoTienda', $event)"
            />
          </div>
        </div>

        <!-- Formato de fecha y días -->
        <div class="border-t border-gray-100 pt-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                Formato de selección de fecha
              </label>
              <Dropdown
                v-model="draftConfig.tipoMostrarFechaRecojoTienda"
                :options="[
                  { label: 'Desplegable (lista)', value: 1 },
                  { label: 'Calendario', value: 2 }
                ]"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">
                Días mínimos de anticipación
              </label>
              <Dropdown
                v-model="draftConfig.swRecojoTiendaHoy"
                :options="daysOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
          </div>
          <div class="mt-4">
            <label class="block text-sm font-medium text-secondary-700 mb-1">
              Hora de corte
            </label>
            <div class="flex items-center gap-3">
              <input
                type="time"
                :value="draftConfig.horaCorteRecojoTienda || ''"
                class="border border-gray-300 rounded px-2 py-1 text-sm w-32"
                @input="store.updateField('horaCorteRecojoTienda', ($event.target as HTMLInputElement).value || null)"
              />
              <span class="text-xs text-gray-500">{{ cutoffHint(draftConfig.horaCorteRecojoTienda, draftConfig.swRecojoTiendaHoy, 'recojo') }}</span>
            </div>
          </div>
        </div>

        <!-- Plazo máximo -->
        <div class="border-t border-gray-100 pt-4">
          <label class="block text-sm font-medium text-secondary-700 mb-1">
            Plazo máximo para recojo (días)
          </label>
          <p class="text-sm text-gray-500 mb-2">
            Número de días que el cliente tiene para recoger su pedido
          </p>
          <InputNumber
            v-model="draftConfig.plazoMaximoRecojoTienda"
            :min="1"
            :max="90"
            suffix=" días"
            class="w-40"
          />
        </div>
      </div>

    </template>

    <UnsavedChangesBar
      :dirty="hasChanges"
      :loading="isSaving"
      save-label="Guardar configuración"
      @save="handleSave"
    />
  </div>
</template>
