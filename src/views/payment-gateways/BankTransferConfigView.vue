<template>
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div class="lg:col-span-2">
      <Card>
        <template #content>
          <div v-if="store.currentConfig?.gateway" class="mb-6 p-4 rounded-lg" :class="isConfigured ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'">
            <div class="flex items-start gap-3">
              <i :class="isConfigured ? 'pi pi-check-circle text-green-600' : 'pi pi-exclamation-triangle text-yellow-600'" class="text-xl"></i>
              <div>
                <h3 class="font-semibold" :class="isConfigured ? 'text-green-800' : 'text-yellow-800'">
                  {{ isConfigured ? 'Transferencia Bancaria configurada' : 'Transferencia Bancaria no configurada' }}
                </h3>
              </div>
            </div>
          </div>

          <form @submit.prevent="handleSubmit" class="space-y-6">
            <div>
              <h3 class="text-lg font-semibold text-secondary-800 mb-4">Datos del Titular</h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Nombre del titular <span class="text-red-500">*</span></label>
                  <InputText v-model="formData.holder_name" placeholder="Nombre completo o Razón Social" class="w-full" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Tipo de documento</label>
                  <Dropdown
                    v-model="formData.document_type"
                    :options="documentTypeOptions"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Seleccionar"
                    class="w-full"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Número de documento</label>
                  <InputText v-model="formData.document_number" :placeholder="countryConfig.documentPlaceholder" class="w-full" />
                </div>
              </div>
            </div>

            <Divider />

            <div>
              <h3 class="text-lg font-semibold text-secondary-800 mb-4">Datos Bancarios</h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Banco <span class="text-red-500">*</span></label>
                  <Dropdown
                    v-if="bankOptions.length > 1"
                    v-model="selectedBank"
                    :options="bankOptions"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Seleccionar banco"
                    filter
                    class="w-full"
                  />
                  <InputText
                    v-if="selectedBank === OTHER_BANK || bankOptions.length <= 1"
                    v-model="customBank"
                    placeholder="Nombre del banco"
                    class="w-full"
                    :class="{ 'mt-2': bankOptions.length > 1 }"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Tipo de cuenta</label>
                  <Dropdown
                    v-model="formData.account_type"
                    :options="countryConfig.accountTypes"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Seleccionar"
                    class="w-full"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-secondary-700 mb-2">Número de cuenta <span class="text-red-500">*</span></label>
                  <InputText v-model="formData.account_number" placeholder="Número de cuenta" class="w-full" />
                </div>
                <div v-if="countryConfig.interbankCode || formData.cci">
                  <label class="block text-sm font-medium text-secondary-700 mb-2">{{ countryConfig.interbankCode?.label ?? 'Código interbancario' }} (opcional)</label>
                  <InputText v-model="formData.cci" :placeholder="countryConfig.interbankCode?.placeholder ?? 'Código interbancario'" class="w-full" />
                </div>
              </div>
            </div>

            <Divider />

            <div>
              <label class="block text-sm font-medium text-secondary-700 mb-2">Instrucciones para el cliente</label>
              <Textarea
                v-model="formData.instructions"
                placeholder="Instrucciones adicionales para el cliente..."
                rows="3"
                class="w-full"
              />
            </div>

            <Message v-if="store.error" severity="error" :closable="false">{{ store.error }}</Message>

            <div v-if="isConfigured" class="flex gap-3 pt-4">
              <Button type="button" label="Eliminar" icon="pi pi-trash" severity="danger" outlined @click="handleDelete" />
            </div>
            <button type="submit" class="hidden" :disabled="!isDirty" aria-hidden="true"></button>
          </form>
        </template>
      </Card>
    </div>

    <div>
      <Card>
        <template #title><div class="flex items-center gap-2"><i class="pi pi-info-circle"></i><span>Información</span></div></template>
        <template #content>
          <div class="space-y-4 text-sm">
            <p class="text-secondary-600">
              Permite a tus clientes pagar mediante depósito o transferencia bancaria.
            </p>
            <Divider />
            <div class="bg-yellow-50 p-3 rounded-lg">
              <p class="text-yellow-800 text-xs">
                <i class="pi pi-exclamation-triangle mr-1"></i>
                Los pagos por transferencia requieren confirmación manual.
              </p>
            </div>
          </div>
        </template>
      </Card>
    </div>

    <UnsavedChangesBar
      :dirty="isDirty"
      :loading="store.isSaving"
      :save-label="isConfigured ? 'Actualizar' : 'Guardar'"
      @save="handleSubmit"
    />
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, onMounted, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { usePaymentGatewaysStore } from '@/stores/payment-gateways.store'
import { useStoreConfigStore } from '@/stores/store-config.store'
import {
  OTHER_BANK,
  getBankTransferConfig,
  resolveSavedBank,
  resolveSavedDocumentType
} from '@/config/bank-transfer.config'
import { useDirtyForm } from '@/composables/useDirtyForm'
import Button from 'primevue/button'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import Dropdown from 'primevue/dropdown'
import Textarea from 'primevue/textarea'
import Divider from 'primevue/divider'
import Message from 'primevue/message'
import { UnsavedChangesBar } from '@/components/ui'

const toast = useToast()
const confirm = useConfirm()
const store = usePaymentGatewaysStore()
const configStore = useStoreConfigStore()
const GATEWAY_CODE = 'bank-transfer'

// Bancos, documentos y código interbancario según el país de la tienda
// (tiendabox.co, tiendabox.ec, Costa Rica...). Sin país cargado se asume Perú.
const countryConfig = computed(() => getBankTransferConfig(configStore.countryConfig?.iso2 ?? 'PE'))

const bankOptions = computed(() => [
  ...countryConfig.value.banks.map(b => ({ label: b.label, value: b.value })),
  { label: 'Otro banco', value: OTHER_BANK }
])

// Un tipo guardado que el catálogo del país no conoce se muestra igual.
const documentTypeOptions = computed(() => {
  const opts = countryConfig.value.documentTypes.map(d => ({ label: d.label, value: d.value }))
  const current = formData.document_type
  if (current && !opts.some(o => o.value === current)) opts.push({ label: current, value: current })
  return opts
})

// El banco se edita como selección + texto libre ("Otro"); a la API va un solo
// string en `bank`, que es lo que el storefront le muestra al comprador.
const selectedBank = ref('')
const customBank = ref('')

const formData = reactive({
  holder_name: '',
  document_type: '',
  document_number: '',
  bank: computed(() =>
    selectedBank.value === OTHER_BANK || bankOptions.value.length <= 1
      ? customBank.value.trim()
      : selectedBank.value
  ),
  account_type: 'Corriente',
  account_number: '',
  cci: '',
  instructions: ''
})

const { isDirty, reset: resetDirty } = useDirtyForm(() => formData)

const isConfigured = computed(() => store.currentConfig?.gateway?.configured || false)

function loadFromConfig() {
  const c = (store.currentConfig?.credentials ?? {}) as Record<string, any>
  const cfg = countryConfig.value
  const bank = resolveSavedBank(cfg.banks, c.bank)
  selectedBank.value = bank.bank
  customBank.value = bank.custom
  formData.holder_name = c.holder_name ?? ''
  formData.document_type = resolveSavedDocumentType(cfg.documentTypes, c.document_type) || cfg.documentTypes[0]?.value || ''
  formData.document_number = c.document_number ?? ''
  formData.account_type = c.account_type || cfg.accountTypes[0]?.value || ''
  formData.account_number = c.account_number ?? ''
  formData.cci = c.cci ?? ''
  formData.instructions = c.instructions ?? ''
  resetDirty()
}

// El país puede llegar después que la config de la pasarela: se recarga con
// el catálogo correcto (solo si no hay cambios sin guardar).
watch(() => store.currentConfig, loadFromConfig, { immediate: true })
watch(() => configStore.countryConfig?.iso2, () => { if (!isDirty.value) loadFromConfig() })

onMounted(() => { store.clearMessages() })

async function handleSubmit() {
  if (!formData.holder_name || !formData.bank || !formData.account_number) {
    toast.add({ severity: 'warn', summary: 'Completa los campos requeridos', life: 3000 })
    return
  }
  const result = isConfigured.value
    ? await store.updateCredentials(GATEWAY_CODE, { credentials: formData, environment: 'produccion', enabled: true })
    : await store.saveCredentials(GATEWAY_CODE, { credentials: formData, environment: 'produccion', enabled: true })
  toast.add({ severity: result.success ? 'success' : 'error', summary: result.success ? 'Éxito' : 'Error', detail: result.success ? undefined : result.error, life: 3000 })
  if (result.success) resetDirty()
}

function handleDelete() {
  confirm.require({
    message: '¿Eliminar configuración?', header: 'Confirmar', icon: 'pi pi-exclamation-triangle',
    accept: async () => {
      const result = await store.deleteCredentials(GATEWAY_CODE)
      toast.add({ severity: result.success ? 'success' : 'error', summary: result.success ? 'Eliminadas' : 'Error', life: 3000 })
    }
  })
}
</script>
