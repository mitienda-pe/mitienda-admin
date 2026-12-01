<template>
  <div>
    <!-- Header -->
    <div class="flex items-center gap-4 mb-6">
      <Button
        icon="pi pi-arrow-left"
        text
        rounded
        severity="secondary"
        @click="router.push('/shipping/couriers')"
      />
      <img :src="urbanerLogo" alt="Urbaner" class="w-10 h-10 object-contain" />
      <div>
        <h1 class="text-2xl font-bold text-secondary">Urbaner</h1>
        <p class="text-sm text-secondary-400 mt-1">Configuración de credenciales y servicios</p>
      </div>
    </div>

    <!-- Status Banner -->
    <div
      v-if="store.currentConfig"
      class="rounded-lg p-4 mb-6 flex items-center gap-3"
      :class="isConfigured ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'"
    >
      <i
        class="pi text-lg"
        :class="isConfigured ? 'pi-check-circle text-green-600' : 'pi-info-circle text-yellow-600'"
      ></i>
      <span :class="isConfigured ? 'text-green-700' : 'text-yellow-700'">
        {{ isConfigured ? 'Courier configurado y activo' : 'Courier sin configurar — completa los campos para activarlo' }}
      </span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Main Form -->
      <div class="lg:col-span-2">
        <div class="bg-white rounded-lg shadow p-6 space-y-6">
          <!-- API Key -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">API Key</label>
            <Password
              v-model="form.api_key"
              class="w-full"
              :feedback="false"
              toggleMask
              placeholder="Ingresa tu API Key de Urbaner"
              inputClass="w-full"
            />
          </div>

          <!-- Environment -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">Entorno</label>
            <SelectButton
              v-model="form.environment"
              :options="environmentOptions"
              optionLabel="label"
              optionValue="value"
              :allowEmpty="false"
            />
          </div>

          <Divider />

          <!-- Services -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">Servicios habilitados</label>
            <div class="flex flex-wrap gap-4">
              <div v-for="svc in availableServices" :key="svc.id" class="flex items-center gap-2">
                <Checkbox
                  v-model="selectedServiceIds"
                  :value="svc.id"
                  :inputId="`svc-${svc.id}`"
                />
                <label :for="`svc-${svc.id}`" class="text-sm text-secondary-700">{{ svc.name }}</label>
              </div>
            </div>
          </div>

          <!-- Vehicle Type -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-2">Tipo de vehículo</label>
            <div class="flex flex-wrap gap-4">
              <div v-for="vehicle in vehicleOptions" :key="vehicle.id" class="flex items-center gap-2">
                <RadioButton
                  v-model="form.vehicle_type"
                  :value="String(vehicle.id)"
                  :inputId="`veh-${vehicle.id}`"
                />
                <label :for="`veh-${vehicle.id}`" class="text-sm text-secondary-700">{{ vehicle.name }}</label>
              </div>
            </div>
          </div>

          <Divider />

          <!-- Sender Info -->
          <h3 class="text-lg font-semibold text-secondary-700">Datos del remitente</h3>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Nombre</label>
              <InputText v-model="form.sender_name" class="w-full" placeholder="Nombre del remitente" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Email</label>
              <InputText v-model="form.sender_email" class="w-full" placeholder="email@ejemplo.com" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Teléfono</label>
              <InputText v-model="form.sender_phone" class="w-full" placeholder="999999999" />
            </div>
          </div>

          <Divider />

          <!-- Origin Address -->
          <h3 class="text-lg font-semibold text-secondary-700">Dirección de origen</h3>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="md:col-span-2">
              <label class="block text-sm font-medium text-secondary-700 mb-1">Dirección</label>
              <InputText v-model="form.origin_address" class="w-full" placeholder="Av. Ejemplo 123, Lima" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Interior / Piso</label>
              <InputText v-model="form.origin_interior" class="w-full" placeholder="Piso 2, Oficina 201" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Referencia</label>
              <InputText v-model="form.origin_reference" class="w-full" placeholder="Frente al parque" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Latitud</label>
              <InputText v-model="form.latitude" class="w-full" placeholder="-12.0464" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Longitud</label>
              <InputText v-model="form.longitude" class="w-full" placeholder="-77.0428" />
            </div>
            <div class="md:col-span-2">
              <label class="block text-sm font-medium text-secondary-700 mb-1">Punto de recojo en el mapa</label>
              <CoordinatePicker
                v-model:latitude="form.latitude"
                v-model:longitude="form.longitude"
              />
            </div>
          </div>

          <Divider />

          <!-- Actions -->
          <div class="flex justify-between">
            <Button
              v-if="isConfigured"
              label="Eliminar Configuración"
              icon="pi pi-trash"
              severity="danger"
              text
              :loading="store.isSaving"
              @click="handleDelete"
            />
            <div class="flex gap-2 ml-auto">
              <Button
                label="Cancelar"
                text
                severity="secondary"
                @click="router.push('/shipping/couriers')"
              />
            </div>
          </div>
        </div>

        <!-- Tarifa del courier en el checkout -->
        <CourierCheckoutQuoteCard
          ref="quoteCard"
          class="mt-6"
          code="urbaner"
          courier-name="Urbaner"
          :service-options="quoteServiceOptions"
          :origin-filled="originFilled"
          @update:draft="quoteDraft = $event"
        />

        <!-- Price Simulator -->
        <div class="bg-white rounded-lg shadow p-6 mt-6" v-if="isConfigured">
          <h3 class="text-lg font-semibold text-secondary-700 mb-1">Simulador de precio</h3>
          <p class="text-sm text-secondary-500 mb-4">
            Marca un destino para ver cuánto cobra Urbaner y cuánto pagaría tu cliente con la
            configuración de arriba (aunque todavía no la hayas guardado).
          </p>
          <CoordinatePicker
            v-model:latitude="simDestLat"
            v-model:longitude="simDestLng"
            class="mb-4"
          />
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Latitud destino</label>
              <InputText v-model="simDestLat" class="w-full" placeholder="-12.1200" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Longitud destino</label>
              <InputText v-model="simDestLng" class="w-full" placeholder="-77.0300" />
            </div>
          </div>
          <Button
            label="Calcular Precio"
            icon="pi pi-calculator"
            :loading="isSimulating"
            @click="handleSimulate"
          />
          <div v-if="simQuote" class="mt-4">
            <div v-if="simQuote.ok" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="rounded-lg p-4 bg-secondary-50">
                <p class="text-xs text-secondary-500">Urbaner cobra</p>
                <p class="text-xl font-semibold text-secondary-700">{{ formatCurrency(simQuote.amount_courier) }}</p>
              </div>
              <div class="rounded-lg p-4 bg-primary-50">
                <p class="text-xs text-secondary-500">Tu cliente paga</p>
                <p class="text-xl font-semibold text-primary-700">{{ formatCurrency(simQuote.amount_charged) }}</p>
              </div>
              <div class="rounded-lg p-4 bg-secondary-50">
                <p class="text-xs text-secondary-500">
                  {{ simQuote.difference < 0 ? 'Tú subsidias' : 'Diferencia a tu favor' }}
                </p>
                <p
                  class="text-xl font-semibold"
                  :class="simQuote.difference < 0 ? 'text-orange-600' : 'text-secondary-700'"
                >
                  {{ formatCurrency(Math.abs(simQuote.difference)) }}
                </p>
              </div>
            </div>
            <p v-if="simQuote.ok && simQuote.distance_m" class="text-xs text-secondary-400 mt-2">
              {{ (simQuote.distance_m / 1000).toFixed(1) }} km de recorrido
            </p>
            <div v-if="!simQuote.ok" class="rounded-lg p-3 bg-yellow-50 border border-yellow-200 text-sm text-yellow-700">
              Urbaner no devolvió un precio para el servicio elegido ({{ simQuote.error }}).
              En el checkout se cobraría tu tarifa por distrito.
            </div>
          </div>
          <details v-if="simResult" class="mt-4">
            <summary class="text-xs text-secondary-400 cursor-pointer">Respuesta completa de Urbaner</summary>
            <pre class="mt-2 p-3 text-xs text-secondary-700 bg-secondary-50 rounded-lg whitespace-pre-wrap">{{ JSON.stringify(simResult, null, 2) }}</pre>
          </details>
        </div>
      </div>

      <!-- Sidebar -->
      <div>
        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-lg font-semibold text-secondary-700 mb-3">Sobre Urbaner</h3>
          <p class="text-sm text-secondary-500 mb-4">
            Urbaner es un servicio de courier para envíos Express, Same Day y Next Day
            en Lima y ciudades principales del Perú.
          </p>
          <h4 class="text-sm font-semibold text-secondary-700 mb-2">Pasos para configurar</h4>
          <ol class="text-sm text-secondary-500 space-y-2 list-decimal list-inside">
            <li>Crea una cuenta en Urbaner</li>
            <li>Obtén tu API Key desde el panel de Urbaner</li>
            <li>Ingresa la API Key en esta configuración</li>
            <li>Selecciona los servicios y tipo de vehículo</li>
            <li>Ingresa los datos de remitente y dirección de origen</li>
          </ol>

          <Divider />

          <h4 class="text-sm font-semibold text-secondary-700 mb-2">Servicios disponibles</h4>
          <ul class="text-sm text-secondary-500 space-y-1">
            <li><strong>Express:</strong> Entrega en ~2 horas</li>
            <li><strong>Same Day:</strong> Entrega el mismo día</li>
            <li><strong>Next Day:</strong> Entrega al día siguiente</li>
          </ul>

          <Divider />

          <h4 class="text-sm font-semibold text-secondary-700 mb-2">Vehículos</h4>
          <ul class="text-sm text-secondary-500 space-y-1">
            <li><strong>Bicicleta:</strong> Paquetes pequeños</li>
            <li><strong>Moto:</strong> Paquetes medianos</li>
            <li><strong>Auto:</strong> Paquetes grandes</li>
          </ul>
        </div>
      </div>
    </div>

    <UnsavedChangesBar
      :dirty="isDirty"
      :loading="store.isSaving"
      :save-label="isConfigured ? 'Actualizar' : 'Guardar'"
      @save="handleSave"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCourierProvidersStore } from '@/stores/courier-providers.store'
import { useDirtyForm } from '@/composables/useDirtyForm'
import { useToast } from 'primevue/usetoast'
import urbanerLogo from '@/assets/images/urbaner-logo.png'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import SelectButton from 'primevue/selectbutton'
import Checkbox from 'primevue/checkbox'
import RadioButton from 'primevue/radiobutton'
import Divider from 'primevue/divider'
import { UnsavedChangesBar } from '@/components/ui'
import CoordinatePicker from '@/components/map/CoordinatePicker.vue'
import CourierCheckoutQuoteCard from '@/components/shipping/CourierCheckoutQuoteCard.vue'
import { courierProvidersApi } from '@/api/courier-providers.api'
import { useFormatters } from '@/composables/useFormatters'
import type { CourierQuoteConfig, CourierQuotePreview } from '@/types/courier-provider.types'

const router = useRouter()
const store = useCourierProvidersStore()
const toast = useToast()
const { formatCurrency } = useFormatters()

const environmentOptions = [
  { label: 'Producción', value: 'produccion' },
  { label: 'Prueba (Sandbox)', value: 'prueba' },
]

const availableServices = [
  { id: 1, name: 'Express' },
  { id: 2, name: 'Same Day' },
  { id: 3, name: 'Next Day' },
]

const vehicleOptions = [
  { id: 1, name: 'Bicicleta' },
  { id: 2, name: 'Moto' },
  { id: 3, name: 'Auto' },
]

const form = ref({
  api_key: '',
  environment: 'produccion',
  vehicle_type: '2',
  sender_name: '',
  sender_email: '',
  sender_phone: '',
  origin_address: '',
  origin_interior: '',
  origin_reference: '',
  latitude: '',
  longitude: '',
})

const selectedServiceIds = ref<number[]>([1, 2, 3])

const { isDirty, reset: resetDirty } = useDirtyForm(() => ({
  form: form.value,
  selectedServiceIds: selectedServiceIds.value
}))

// Simulator
const simDestLat = ref('')
const simDestLng = ref('')
const isSimulating = ref(false)
const simResult = ref<unknown>(null)
const simQuote = ref<CourierQuotePreview | null>(null)

// Tarifa del courier en el checkout
const quoteCard = ref<InstanceType<typeof CourierCheckoutQuoteCard> | null>(null)
const quoteDraft = ref<CourierQuoteConfig | null>(null)
const quoteServiceOptions = availableServices.map(svc => ({ value: String(svc.id), label: svc.name }))
const originFilled = computed(() => {
  const lat = parseFloat(form.value.latitude)
  const lng = parseFloat(form.value.longitude)
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)
})

const isConfigured = computed(() => store.currentConfig?.courier?.configured ?? false)

// Populate form when config loads
watch(() => store.currentConfig, (config) => {
  if (config?.credentials) {
    const c = config.credentials
    form.value.api_key = (c.api_key as string) || ''
    form.value.environment = (c.environment as string) || 'produccion'
    form.value.vehicle_type = (c.vehicle_type as string) || '2'
    form.value.sender_name = (c.sender_name as string) || ''
    form.value.sender_email = (c.sender_email as string) || ''
    form.value.sender_phone = (c.sender_phone as string) || ''
    form.value.origin_address = (c.origin_address as string) || ''
    form.value.origin_interior = (c.origin_interior as string) || ''
    form.value.origin_reference = (c.origin_reference as string) || ''
    form.value.latitude = (c.latitude as string) || ''
    form.value.longitude = (c.longitude as string) || ''

    // Parse services JSON
    try {
      const servicesData = JSON.parse((c.services as string) || '{}')
      if (servicesData.servicios) {
        selectedServiceIds.value = servicesData.servicios
          .filter((s: { estado: string | number }) => s.estado === '1' || s.estado === 1)
          .map((s: { id: number | string }) => Number(s.id))
      }
    } catch {
      selectedServiceIds.value = [1, 2, 3]
    }
  }
  resetDirty()
}, { immediate: true })

function buildServicesJson(): string {
  const servicios = availableServices.map((svc) => ({
    id: svc.id,
    tipo: svc.name.replace(' ', ''),
    estado: selectedServiceIds.value.includes(svc.id) ? '1' : '0',
  }))
  return JSON.stringify({ servicios })
}

async function handleSave() {
  if (!form.value.api_key.trim()) {
    toast.add({ severity: 'warn', summary: 'Requerido', detail: 'API Key es obligatoria', life: 3000 })
    return
  }

  const credentials = {
    ...form.value,
    services: buildServicesJson(),
  }

  try {
    if (isConfigured.value) {
      await store.updateConfig('urbaner', { credentials })
    } else {
      await store.saveConfig('urbaner', { credentials })
    }
    toast.add({ severity: 'success', summary: 'Guardado', detail: 'Configuración guardada correctamente', life: 3000 })
    resetDirty()
    // El punto de recojo es requisito para cobrar la tarifa en el checkout.
    quoteCard.value?.refresh()
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || 'Error al guardar configuración',
      life: 5000,
    })
  }
}

async function handleDelete() {
  if (!window.confirm('¿Estás seguro de eliminar la configuración de Urbaner? Se perderán las credenciales guardadas.')) return
  try {
    await store.deleteConfig('urbaner')
    toast.add({ severity: 'success', summary: 'Eliminado', detail: 'Configuración eliminada', life: 3000 })
    router.push('/shipping/couriers')
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || 'Error al eliminar',
      life: 5000,
    })
  }
}

async function handleSimulate() {
  if (!simDestLat.value || !simDestLng.value) {
    toast.add({ severity: 'warn', summary: 'Requerido', detail: 'Ingresa coordenadas de destino', life: 3000 })
    return
  }

  try {
    isSimulating.value = true
    simQuote.value = null
    const response = await courierProvidersApi.calculatePriceWithQuote('urbaner', {
      origin: {
        lat: parseFloat(form.value.latitude),
        lng: parseFloat(form.value.longitude),
      },
      destination: {
        lat: parseFloat(simDestLat.value),
        lng: parseFloat(simDestLng.value),
      },
      vehicle_type: parseInt(form.value.vehicle_type),
      ...(quoteDraft.value ? { quote_config: quoteDraft.value } : {}),
    })
    simResult.value = response.data
    simQuote.value = response.quote
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || 'Error al calcular precio',
      life: 5000,
    })
  } finally {
    isSimulating.value = false
  }
}
</script>
