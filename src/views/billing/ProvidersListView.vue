<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Proveedores de Facturación</h1>
        <p class="text-gray-600 mt-1">Configura tus proveedores de facturación electrónica</p>
      </div>
    </div>

    <!-- Providers Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <!-- Nubefact Card -->
      <Card
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary"
        @click="goToProviderConfig(2)"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-primary/5 to-primary/10">
            <img
              src="@/assets/images/NubeFact.png"
              alt="NubeFact"
              class="h-20 object-contain"
            />
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>NubeFact</span>
            <Tag
              v-if="providersConfig[2]?.configured"
              value="Configurado"
              severity="success"
              icon="pi pi-check"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Proveedor de facturación electrónica en la nube. Simple y rápido.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm">
            <i class="pi pi-cog text-primary"></i>
            <span class="text-primary font-medium">Configurar proveedor</span>
          </div>
        </template>
      </Card>

      <!-- Bizlinks Card -->
      <Card
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary"
        @click="goToProviderConfig(3)"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-purple-50 to-purple-100">
            <img
              src="@/assets/images/bizlinks.png"
              alt="Bizlinks"
              class="h-20 object-contain"
            />
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>Bizlinks</span>
            <Tag
              v-if="providersConfig[3]?.configured"
              value="Configurado"
              severity="success"
              icon="pi pi-check"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Solución empresarial de facturación electrónica certificada como OSE ante SUNAT.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm">
            <i class="pi pi-cog text-primary"></i>
            <span class="text-primary font-medium">Configurar proveedor</span>
          </div>
        </template>
      </Card>

      <!-- Facturación MiTienda: emisión directa a SUNAT, sin PSE.
           Solo visible para las tiendas habilitadas (SUNAT_SERVICE_ALLOWED_STORES);
           el backend además rechaza la escritura si no lo están. -->
      <Card
        v-if="providersConfig[7]?.available"
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary"
        @click="goToProviderConfig(7)"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-primary/5 to-primary/10">
            <i class="pi pi-receipt text-6xl text-primary"></i>
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>Facturación MiTienda</span>
            <Tag
              v-if="providersConfig[7]?.configured"
              value="Configurado"
              severity="success"
              icon="pi pi-check"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Emite directo a SUNAT, sin contratar un proveedor externo. Para empresas
            que facturan menos de S/ 1 260 000 al año, con el certificado digital
            gratuito de SUNAT.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm">
            <i class="pi pi-cog text-primary"></i>
            <span class="text-primary font-medium">Configurar proveedor</span>
          </div>
        </template>
      </Card>

      <!-- KeyFácil Card -->
      <Card
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary"
        @click="goToProviderConfig(8)"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-primary/5 to-primary/10">
            <img
              src="@/assets/images/keyfacil.webp"
              alt="KeyFácil"
              class="h-20 object-contain"
            />
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>KeyFácil</span>
            <Tag
              v-if="providersConfig[8]?.configured"
              value="Configurado"
              severity="success"
              icon="pi pi-check"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Facturación electrónica para Perú. Se conecta con el token de tu empresa.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm">
            <i class="pi pi-cog text-primary"></i>
            <span class="text-primary font-medium">Configurar proveedor</span>
          </div>
        </template>
      </Card>

      <!-- Factura en Una Card -->
      <Card
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary opacity-60"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-green-50 to-green-100">
            <img
              src="@/assets/images/Factura_en_Una.png"
              alt="Factura en Una"
              class="h-20 object-contain"
            />
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>Factura en Una</span>
            <Tag
              value="Próximamente"
              severity="secondary"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Plataforma peruana de emisión de comprobantes electrónicos.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm text-gray-400">
            <i class="pi pi-lock"></i>
            <span>Disponible próximamente</span>
          </div>
        </template>
      </Card>

      <!-- Dátil Card (Ecuador) -->
      <Card
        class="cursor-pointer hover:shadow-lg transition-shadow border-2 border-transparent hover:border-primary"
        @click="goToProviderConfig(6)"
      >
        <template #header>
          <div class="flex items-center justify-center p-6 bg-gradient-to-br from-orange-50 to-orange-100">
            <div class="text-center">
              <span class="text-4xl font-bold text-orange-600">Dátil</span>
              <p class="text-xs text-orange-500 mt-1">Ecuador / SRI</p>
            </div>
          </div>
        </template>
        <template #title>
          <div class="flex items-center justify-between">
            <span>Dátil</span>
            <Tag
              v-if="providersConfig[6]?.configured"
              value="Configurado"
              severity="success"
              icon="pi pi-check"
            />
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600">
            Facturación electrónica para Ecuador. Autorizado por el SRI.
          </p>
          <div class="mt-4 flex items-center gap-2 text-sm">
            <i class="pi pi-cog text-primary"></i>
            <span class="text-primary font-medium">Configurar proveedor</span>
          </div>
        </template>
      </Card>
    </div>

    <!-- Series por sucursal (multi-sucursal POS) -->
    <Card
      class="cursor-pointer hover:shadow-lg transition-shadow border border-primary/20"
      @click="goToBranchSeries"
    >
      <template #content>
        <div class="flex items-center justify-between gap-4">
          <div class="flex gap-4">
            <i class="pi pi-sitemap text-primary text-2xl"></i>
            <div>
              <h3 class="font-semibold text-secondary-700 mb-1">Series por sucursal</h3>
              <p class="text-sm text-gray-600">
                ¿Tu comercio emite con series distintas por sucursal (POS multi-local)? Configúralas aquí.
              </p>
            </div>
          </div>
          <i class="pi pi-arrow-right text-primary"></i>
        </div>
      </template>
    </Card>

    <!-- Information Box -->
    <Card class="bg-primary/5 border border-primary/20">
      <template #content>
        <div class="flex gap-4">
          <i class="pi pi-info-circle text-primary text-2xl"></i>
          <div>
            <h3 class="font-semibold text-secondary-700 mb-2">Información importante</h3>
            <ul class="text-sm text-primary space-y-1">
              <li>• Solo puedes tener un proveedor activo a la vez</li>
              <li>• Los documentos emitidos quedarán registrados permanentemente</li>
              <li>• Asegúrate de tener las credenciales correctas antes de configurar</li>
              <li>• Las series de documentos (Factura/Boleta) se configuran por proveedor</li>
            </ul>
          </div>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useBillingStore } from '@/stores/billing.store'
import Card from 'primevue/card'
import Tag from 'primevue/tag'

const router = useRouter()
const billingStore = useBillingStore()

const providersConfig = ref<Record<number, { configured: boolean; available?: boolean }>>({
  1: { configured: false }, // Factura en Una
  2: { configured: false }, // NubeFact
  3: { configured: false }, // Bizlinks
  6: { configured: false }, // Dátil (Ecuador)
  7: { configured: false, available: false }, // Facturación MiTienda (SEE propio)
  8: { configured: false }  // KeyFácil
})

onMounted(async () => {
  await checkNubefactConfig()
  await checkBizlinksConfig()
  await checkDatilConfig()
  await checkSunatConfig()
  await checkKeyfacilConfig()
})

async function checkNubefactConfig() {
  try {
    await billingStore.fetchNubefactConfig()
    providersConfig.value[2].configured = billingStore.nubefactConfig?.configured || false
  } catch (error) {
    console.error('Error checking Nubefact config:', error)
  }
}

async function checkBizlinksConfig() {
  try {
    await billingStore.fetchBizlinksConfig()
    providersConfig.value[3].configured = billingStore.bizlinksConfig?.configured || false
  } catch (error) {
    console.error('Error checking Bizlinks config:', error)
  }
}

async function checkDatilConfig() {
  try {
    await billingStore.fetchDatilConfig()
    providersConfig.value[6].configured = billingStore.datilConfig?.configured || false
  } catch (error) {
    console.error('Error checking Dátil config:', error)
  }
}

async function checkSunatConfig() {
  try {
    await billingStore.fetchSunatConfig()
    providersConfig.value[7].configured = billingStore.sunatConfig?.configured || false
    providersConfig.value[7].available = billingStore.sunatConfig?.available || false
  } catch (error) {
    console.error('Error checking Facturación MiTienda config:', error)
  }
}

async function checkKeyfacilConfig() {
  try {
    await billingStore.fetchKeyfacilConfig()
    providersConfig.value[8].configured = billingStore.keyfacilConfig?.configured || false
  } catch (error) {
    console.error('Error checking KeyFácil config:', error)
  }
}

function goToProviderConfig(providerId: number) {
  const availableProviders = [2, 3, 6, 7, 8] // NubeFact, Bizlinks, Dátil, Facturación MiTienda, KeyFácil
  if (providerId === 7 && !providersConfig.value[7]?.available) return
  if (availableProviders.includes(providerId)) {
    router.push(`/billing/providers/${providerId}`)
  }
}

function goToBranchSeries() {
  router.push('/billing/series')
}
</script>
