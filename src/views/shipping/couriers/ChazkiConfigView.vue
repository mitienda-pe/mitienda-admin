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
      <img :src="chazkiLogo" alt="Chazki" class="w-10 h-10 object-contain" />
      <div>
        <h1 class="text-2xl font-bold text-secondary">Chazki</h1>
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
          <!-- Credenciales OAuth (API de partners de Paquery) -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Client ID</label>
              <InputText v-model="form.client_id" class="w-full" placeholder="Client ID que entrega Chazki" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Client Secret</label>
              <Password
                v-model="form.client_secret"
                class="w-full"
                :feedback="false"
                toggleMask
                placeholder="Client Secret"
                inputClass="w-full"
              />
            </div>
            <div class="md:col-span-2">
              <label class="block text-sm font-medium text-secondary-700 mb-1">Scope</label>
              <InputText v-model="form.scope" class="w-full" :placeholder="DEFAULT_SCOPE" />
              <p class="text-xs text-secondary-400 mt-1">Déjalo vacío salvo que Chazki te indique otro.</p>
            </div>
          </div>

          <Divider />

          <!-- Tipo de servicio por defecto -->
          <div>
            <label class="block text-sm font-medium text-secondary-700 mb-1">Tipo de servicio por defecto</label>
            <Dropdown
              v-model="form.service_type"
              :options="serviceTypeOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full md:w-80"
            />
            <p class="text-xs text-secondary-400 mt-1">
              Los pedidos Express y Mismo día salen como «Mismo día»; los demás, con este tipo.
            </p>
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
              <label class="block text-sm font-medium text-secondary-700 mb-1">Distrito</label>
              <InputText v-model="form.origin_district" class="w-full" placeholder="San Borja" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Referencia</label>
              <InputText v-model="form.origin_reference" class="w-full" placeholder="Frente al parque" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Latitud</label>
              <InputText v-model="form.origin_latitude" class="w-full" placeholder="-12.0464" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Longitud</label>
              <InputText v-model="form.origin_longitude" class="w-full" placeholder="-77.0428" />
            </div>
          </div>

          <Divider />

          <!-- Preparation order -->
          <h3 class="text-lg font-semibold text-secondary-700">Orden de preparación</h3>
          <p class="text-sm text-secondary-500 -mt-2">
            Al crearse cada envío, se manda un correo con el código, los productos (SKU y cantidad), la dirección de entrega
            y, si tienes el reporte de despacho Chazki, su Excel adjunto. Úsalo si Chazki arma los pedidos en su almacén.
            Déjalo vacío para no enviar nada.
          </p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Para</label>
              <InputText v-model="form.preparation_emails" class="w-full" placeholder="operaciones@chazki.com" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Con copia (CC)</label>
              <InputText v-model="form.preparation_emails_cc" class="w-full" placeholder="supervisor@chazki.com, otro@chazki.com" />
            </div>
          </div>
          <p class="text-xs text-secondary-500 -mt-2">Separa varios correos con coma.</p>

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

        <!-- Simulador de tarifas -->
        <div class="bg-white rounded-lg shadow p-6 mt-6" v-if="isConfigured">
          <h3 class="text-lg font-semibold text-secondary-700 mb-4">Consultar tarifas</h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div class="md:col-span-2">
              <label class="block text-sm font-medium text-secondary-700 mb-1">Dirección de destino</label>
              <InputText v-model="simAddress" class="w-full" placeholder="Av. Javier Prado Este 4200" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Distrito</label>
              <InputText v-model="simDistrict" class="w-full" placeholder="Santiago de Surco" />
            </div>
            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-1">Tamaño del paquete</label>
              <Dropdown
                v-model="simSize"
                :options="packageSizeOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
          </div>
          <Button
            label="Consultar tarifas"
            icon="pi pi-calculator"
            :loading="isSimulating"
            @click="handleSimulate"
          />
          <div v-if="simResult" class="mt-4 p-4 bg-secondary-50 rounded-lg">
            <pre class="text-sm text-secondary-700 whitespace-pre-wrap">{{ JSON.stringify(simResult, null, 2) }}</pre>
          </div>
        </div>
      </div>

      <!-- Sidebar -->
      <div>
        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-lg font-semibold text-secondary-700 mb-3">Sobre Chazki</h3>
          <p class="text-sm text-secondary-500 mb-4">
            Chazki entrega en Lima y ciudades principales del Perú. La integración usa la API de
            partners de Chazki (plataforma Paquery).
          </p>
          <h4 class="text-sm font-semibold text-secondary-700 mb-2">Pasos para configurar</h4>
          <ol class="text-sm text-secondary-500 space-y-2 list-decimal list-inside">
            <li>Pide a Chazki tu Client ID y Client Secret de la API de partners</li>
            <li>Ingrésalos en esta configuración</li>
            <li>Elige el tipo de servicio por defecto</li>
            <li>Completa los datos del remitente y la dirección de recojo</li>
            <li>Asigna Chazki a tus zonas en Reglas de envío</li>
          </ol>

          <Divider />

          <h4 class="text-sm font-semibold text-secondary-700 mb-2">Cómo se crean los envíos</h4>
          <p class="text-sm text-secondary-500">
            Desde el panel de Despacho, con «Crear envío en Chazki». Ahí también descargas la
            etiqueta. El estado del envío se actualiza solo cada 15 minutos.
          </p>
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
import chazkiLogo from '@/assets/images/logo-chazki.webp'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Dropdown from 'primevue/dropdown'
import Divider from 'primevue/divider'
import { UnsavedChangesBar } from '@/components/ui'
import type { ChazkiCredentials, ChazkiServiceType } from '@/types/courier-provider.types'

const router = useRouter()
const store = useCourierProvidersStore()
const toast = useToast()

const DEFAULT_SCOPE = 'api:partner api:shipments api:rates'

const serviceTypeOptions: { label: string; value: ChazkiServiceType }[] = [
  { label: 'Día siguiente (NEXTDAY)', value: 'NEXTDAY' },
  { label: 'Mismo día (SAMEDAY)', value: 'SAMEDAY' },
  { label: 'Semana siguiente (ONEWEEK)', value: 'ONEWEEK' },
  { label: 'Dos semanas (TWOWEEKS)', value: 'TWOWEEKS' },
  { label: 'Recojo en punto (PICKUP_STORE)', value: 'PICKUP_STORE' },
]

const packageSizeOptions: { label: string; value: 'small' | 'medium' | 'large' }[] = [
  { label: 'Pequeño', value: 'small' },
  { label: 'Mediano', value: 'medium' },
  { label: 'Grande', value: 'large' },
]

const form = ref<ChazkiCredentials>({
  client_id: '',
  client_secret: '',
  scope: '',
  service_type: 'NEXTDAY',
  sender_name: '',
  sender_email: '',
  sender_phone: '',
  origin_address: '',
  origin_district: '',
  origin_reference: '',
  origin_latitude: '',
  origin_longitude: '',
  preparation_emails: '',
  preparation_emails_cc: '',
})

const { isDirty, reset: resetDirty } = useDirtyForm(() => ({ form: form.value }))

// Simulator
const simAddress = ref('')
const simDistrict = ref('')
const simSize = ref<'small' | 'medium' | 'large'>('small')
const isSimulating = ref(false)
const simResult = ref<unknown>(null)

const isConfigured = computed(() => store.currentConfig?.courier?.configured ?? false)

// Populate form when config loads
watch(() => store.currentConfig, (config) => {
  if (config?.credentials) {
    const c = config.credentials
    const validTypes = serviceTypeOptions.map((o) => o.value)
    const savedType = String(c.service_type || '').toUpperCase() as ChazkiServiceType
    form.value.client_id = (c.client_id as string) || ''
    form.value.client_secret = (c.client_secret as string) || ''
    form.value.scope = (c.scope as string) || ''
    form.value.service_type = validTypes.includes(savedType) ? savedType : 'NEXTDAY'
    form.value.sender_name = (c.sender_name as string) || ''
    form.value.sender_email = (c.sender_email as string) || ''
    form.value.sender_phone = (c.sender_phone as string) || ''
    form.value.origin_address = (c.origin_address as string) || ''
    form.value.origin_district = (c.origin_district as string) || ''
    form.value.origin_reference = (c.origin_reference as string) || ''
    form.value.origin_latitude = (c.origin_latitude as string) || ''
    form.value.origin_longitude = (c.origin_longitude as string) || ''
    form.value.preparation_emails = (c.preparation_emails as string) || ''
    form.value.preparation_emails_cc = (c.preparation_emails_cc as string) || ''
  }
  resetDirty()
}, { immediate: true })

async function handleSave() {
  if (!form.value.client_id.trim() || !form.value.client_secret.trim()) {
    toast.add({ severity: 'warn', summary: 'Requerido', detail: 'Client ID y Client Secret son obligatorios', life: 3000 })
    return
  }

  const credentials = { ...form.value }

  try {
    if (isConfigured.value) {
      await store.updateConfig('chazki', { credentials })
    } else {
      await store.saveConfig('chazki', { credentials })
    }
    toast.add({ severity: 'success', summary: 'Guardado', detail: 'Configuración guardada correctamente', life: 3000 })
    resetDirty()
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
  if (!window.confirm('¿Estás seguro de eliminar la configuración de Chazki? Se perderán las credenciales guardadas.')) return
  try {
    await store.deleteConfig('chazki')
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
  if (!simAddress.value.trim() || !simDistrict.value.trim()) {
    toast.add({ severity: 'warn', summary: 'Requerido', detail: 'Ingresa la dirección y el distrito de destino', life: 3000 })
    return
  }

  try {
    isSimulating.value = true
    simResult.value = await store.calculatePrice('chazki', {
      origin: {},
      destination: {
        address: simAddress.value.trim(),
        district: simDistrict.value.trim(),
      },
      package_size: simSize.value,
    })
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.response?.data?.messages?.error || 'Error al consultar tarifas',
      life: 5000,
    })
  } finally {
    isSimulating.value = false
  }
}
</script>
