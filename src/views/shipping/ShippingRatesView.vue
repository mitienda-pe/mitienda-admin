<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Tarifas de Envío</h1>
        <p class="text-gray-600 mt-1">Configura los costos de envío por ubicación</p>
      </div>
    </div>

    <!-- Loading countries -->
    <div v-if="store.isLoading && countries.length === 0" class="flex items-center justify-center py-12">
      <ProgressSpinner />
    </div>

    <!-- No countries configured -->
    <Card v-else-if="countries.length === 0" class="bg-yellow-50 border border-yellow-200">
      <template #content>
        <div class="flex gap-4 items-center">
          <i class="pi pi-exclamation-triangle text-yellow-600 text-2xl"></i>
          <div>
            <h3 class="font-semibold text-yellow-900">No hay países configurados</h3>
            <p class="text-sm text-yellow-800 mt-1">
              Tu tienda no tiene países habilitados para envío. Contacta al administrador para configurar los países disponibles.
            </p>
          </div>
        </div>
      </template>
    </Card>

    <!-- Tabs de países -->
    <TabView data-tour="shipping-tabs" v-else v-model:activeIndex="activeTabIndex" @tab-change="onTabChange">
      <TabPanel v-for="country in countries" :key="country.code">
        <template #header>
          <div class="flex items-center gap-2">
            <span>{{ country.flag }}</span>
            <span>{{ country.name }}</span>
          </div>
        </template>

        <!-- Contenido del tab -->
        <div class="space-y-4">
          <!-- Toolbar -->
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div class="flex items-center gap-2 flex-wrap">
              <Button
                data-tour="shipping-add-location"
                label="Agregar ubicación"
                icon="pi pi-plus"
                @click="openAddDialog"
              />
              <Button
                label="Exportar"
                icon="pi pi-download"
                severity="secondary"
                outlined
                :loading="exporting"
                aria-haspopup="true"
                aria-controls="shipping-export-menu"
                @click="toggleExportMenu"
              />
              <Button
                label="Importar"
                icon="pi pi-upload"
                severity="secondary"
                outlined
                @click="importDialogVisible = true"
              />
            </div>
            <IconField>
              <InputIcon class="pi pi-search" />
              <InputText v-model="searchQuery" placeholder="Buscar ubicación o código..." class="w-64" />
            </IconField>
          </div>

          <!-- Loading -->
          <div v-if="store.isLoading" class="flex items-center justify-center py-12">
            <ProgressSpinner />
          </div>

          <!-- TreeTable -->
          <TreeTable
            data-tour="shipping-table"
            v-else
            :value="filteredRates"
            :expandedKeys="expandedKeys"
            @node-expand="onNodeExpand"
            @node-collapse="onNodeCollapse"
            class="w-full"
            :resizableColumns="true"
          >
            <Column field="name" header="Ubicación" :expander="true" style="min-width: 300px">
              <template #body="{ node }">
                <div class="flex items-center gap-2">
                  <span :class="{ 'font-semibold': node.data.level <= 1, 'text-gray-600': !node.data.hasRate }">
                    {{ node.data.name }}
                  </span>
                  <Tag v-if="!node.data.hasRate" value="Sin tarifa" severity="secondary" class="text-xs" />
                </div>
              </template>
            </Column>

            <Column field="ubigeoCode" header="Código" style="width: 110px">
              <template #body="{ node }">
                <span v-if="node.data.ubigeoCode" class="font-mono text-sm text-gray-600">{{ node.data.ubigeoCode }}</span>
                <span v-else class="text-gray-400">—</span>
              </template>
            </Column>

            <Column field="price" header="Precio" style="width: 120px">
              <template #body="{ node }">
                <span v-if="node.data.hasRate" class="font-medium">
                  {{ formatPrice(node.data.price, country.code) }}
                </span>
                <span v-else class="text-gray-400">—</span>
              </template>
            </Column>

            <Column field="deliveryTime" header="Tiempo" style="width: 120px">
              <template #body="{ node }">
                <span v-if="node.data.hasRate">
                  {{ formatTime(node.data.deliveryTime, node.data.deliveryTimeUnit) }}
                </span>
                <span v-else class="text-gray-400">—</span>
              </template>
            </Column>

            <Column field="enabled" header="Estado" style="width: 100px">
              <template #body="{ node }">
                <Tag
                  v-if="node.data.hasRate"
                  :value="node.data.enabled ? 'Activo' : 'Inactivo'"
                  :severity="node.data.enabled ? 'success' : 'secondary'"
                />
                <span v-else class="text-gray-400">—</span>
              </template>
            </Column>

            <Column header="Acciones" style="width: 150px">
              <template #body="{ node }">
                <div class="flex items-center gap-1">
                  <Button
                    v-if="node.data.hasRate"
                    icon="pi pi-pencil"
                    severity="info"
                    text
                    rounded
                    size="small"
                    v-tooltip.top="serviceTypesEnabled && node.data.level === 3 ? 'Tarifas por servicio' : 'Editar'"
                    @click="serviceTypesEnabled && node.data.level === 3 ? openServiceRatesDialog(node) : openEditDialog(node)"
                  />
                  <Button
                    v-if="node.data.hasRate"
                    :icon="node.data.enabled ? 'pi pi-eye-slash' : 'pi pi-eye'"
                    :severity="node.data.enabled ? 'secondary' : 'success'"
                    text
                    rounded
                    size="small"
                    v-tooltip.top="node.data.enabled ? 'Desactivar' : 'Activar'"
                    @click="toggleRate(node)"
                  />
                  <Button
                    v-if="node.data.hasRate"
                    icon="pi pi-trash"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    v-tooltip.top="'Eliminar'"
                    @click="confirmDelete(node)"
                  />
                  <Button
                    v-if="!node.data.hasRate"
                    icon="pi pi-plus"
                    severity="success"
                    text
                    rounded
                    size="small"
                    v-tooltip.top="'Agregar tarifa'"
                    @click="openAddDialogForLocation(node)"
                  />
                </div>
              </template>
            </Column>
          </TreeTable>

          <!-- Empty state -->
          <div
            v-if="!store.isLoading && filteredRates.length === 0"
            class="text-center py-12 bg-gray-50 rounded-lg"
          >
            <i class="pi pi-map-marker text-4xl text-gray-300 mb-4"></i>
            <p class="text-gray-500">No hay tarifas configuradas para {{ country.name }}</p>
            <Button
              label="Agregar primera tarifa"
              icon="pi pi-plus"
              class="mt-4"
              @click="openAddDialog"
            />
          </div>
        </div>
      </TabPanel>
    </TabView>

    <!-- Info box -->
    <Card class="bg-primary/5 border border-primary/20">
      <template #content>
        <div class="flex gap-4">
          <i class="pi pi-info-circle text-primary text-2xl"></i>
          <div>
            <h3 class="font-semibold text-secondary-700 mb-2">Cómo funciona</h3>
            <ul class="text-sm text-primary space-y-1">
              <li>* Las tarifas en niveles superiores (ej. departamento) aplican a todas las ubicaciones hijas sin tarifa propia</li>
              <li>* Puedes configurar tarifas a nivel de {{ level1Label.toLowerCase() }}, {{ level2Label.toLowerCase() }} o {{ level3Label.toLowerCase() }}</li>
              <li>* El tiempo de entrega puede especificarse en días u horas</li>
              <li>* {{ priceTaxNote }}</li>
            </ul>
          </div>
        </div>
      </template>
    </Card>

    <!-- Dialog Editar Tarifa -->
    <Dialog
      v-model:visible="editDialogVisible"
      :header="editingNode?.data.hasRate ? 'Editar Tarifa' : 'Nueva Tarifa'"
      :modal="true"
      :style="{ width: '450px' }"
    >
      <div v-if="editingNode" class="space-y-4">
        <div class="p-3 bg-gray-100 rounded-lg">
          <p class="text-sm text-gray-600">Ubicación</p>
          <p class="font-medium">{{ editingNode.data.fullName || editingNode.data.name }}</p>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Precio de envío <span class="text-red-500">*</span>
          </label>
          <InputGroup>
            <InputGroupAddon>{{ storeCurrencySymbol }}</InputGroupAddon>
            <InputNumber
              v-model="editForm.price"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              placeholder="0.00"
              class="w-full"
            />
          </InputGroup>
          <p class="text-xs text-gray-500 mt-1">{{ priceTaxNote }}</p>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Tiempo de entrega <span class="text-red-500">*</span>
          </label>
          <div class="flex gap-2">
            <InputNumber
              v-model="editForm.deliveryTime"
              :min="1"
              placeholder="0"
              class="w-24"
            />
            <SelectButton
              v-model="editForm.deliveryTimeUnit"
              :options="timeUnitOptions"
              optionLabel="label"
              optionValue="value"
            />
          </div>
        </div>

        <div class="flex items-center gap-2">
          <Checkbox v-model="editForm.enabled" inputId="enabled" :binary="true" />
          <label for="enabled" class="cursor-pointer">Habilitado</label>
        </div>
      </div>

      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="editDialogVisible = false" />
        <Button
          label="Guardar"
          icon="pi pi-check"
          :loading="store.isSaving"
          :disabled="!canSaveEdit"
          @click="saveRate"
        />
      </template>
    </Dialog>

    <!-- Dialog Agregar Ubicación -->
    <Dialog
      v-model:visible="addDialogVisible"
      header="Agregar Ubicación"
      :modal="true"
      :style="{ width: '500px' }"
    >
      <div class="space-y-4">
        <!-- Selector de ubicación en cascada -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            {{ currentCountry?.levels[0] || 'Departamento' }} <span class="text-red-500">*</span>
          </label>
          <Dropdown
            v-model="addForm.level1"
            :options="level1Options"
            optionLabel="name"
            optionValue="code"
            placeholder="Seleccionar..."
            class="w-full"
            :loading="store.isLoadingLocations"
            @change="onLevel1Change"
          />
        </div>

        <div v-if="addForm.level1 && level2Options.length > 0">
          <label class="block text-sm font-medium text-gray-700 mb-2">
            {{ currentCountry?.levels[1] || 'Provincia' }} (opcional)
          </label>
          <Dropdown
            v-model="addForm.level2"
            :options="level2Options"
            optionLabel="name"
            optionValue="code"
            placeholder="Seleccionar..."
            class="w-full"
            showClear
            :loading="store.isLoadingLocations"
            @change="onLevel2Change"
          />
        </div>

        <!-- Modo: atender por distritos con exclusiones -->
        <div v-if="addForm.level2 && level3Options.length > 0" class="flex items-center gap-2">
          <Checkbox v-model="provinceMode" inputId="provinceMode" :binary="true" @change="onProvinceModeChange" />
          <label for="provinceMode" class="text-sm text-gray-700 cursor-pointer">
            Elegir uno por uno qué {{ level3Plural }} de {{ selectedLevel2Name }} atender
          </label>
        </div>

        <div v-if="addForm.level2 && level3Options.length > 0 && !provinceMode">
          <label class="block text-sm font-medium text-gray-700 mb-2">
            {{ level3Label }} (opcional)
          </label>
          <Dropdown
            v-if="unratedLevel3Options.length > 0"
            v-model="addForm.level3"
            :options="unratedLevel3Options"
            optionLabel="name"
            optionValue="code"
            placeholder="Seleccionar..."
            class="w-full"
            showClear
            :loading="store.isLoadingLocations"
          />
          <p v-else class="text-sm text-gray-500">
            Cada {{ level3Label.toLowerCase() }} de {{ selectedLevel2Name }} ya tiene tarifa.
          </p>
        </div>

        <Message v-if="selectedAlreadyRated" severity="warn" :closable="false" class="text-sm">
          <strong>{{ selectedAddLocation?.name }}</strong> ya tiene una tarifa. Para cambiarla, edítala desde el listado.
        </Message>

        <!-- Checklist de distritos (modo por distritos) -->
        <div v-if="provinceMode && addForm.level2 && level3Options.length > 0" class="border border-gray-200 rounded-lg">
          <div class="flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-gray-50 rounded-t-lg">
            <span class="text-sm font-medium text-gray-700">
              {{ capitalize(level3Plural) }} a atender ({{ checkedDistrictIds.length }}/{{ level3Options.length }})
            </span>
            <div class="flex gap-3">
              <button type="button" class="text-xs text-primary hover:underline" @click="selectAllDistricts">Todos</button>
              <button type="button" class="text-xs text-gray-500 hover:underline" @click="selectNoneDistricts">Ninguno</button>
            </div>
          </div>
          <div class="max-h-56 overflow-y-auto p-2 space-y-0.5">
            <label
              v-for="d in level3Options"
              :key="d.id"
              class="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-50 cursor-pointer"
            >
              <Checkbox v-model="checkedDistrictIds" :value="d.id" />
              <span class="text-sm text-gray-700">{{ d.name }}</span>
            </label>
          </div>
        </div>

        <Message v-if="provinceMode && addForm.level2" severity="info" :closable="false" class="text-sm">
          Se creará una tarifa por cada {{ level3Label.toLowerCase() }} que marques (con el mismo precio y tiempo).
          Lo que dejes <strong>sin marcar</strong> quedará sin cobertura.
        </Message>

        <!-- Ayuda: cobertura por nivel -->
        <Message v-if="addForm.level1 && !provinceMode" severity="info" :closable="false" class="text-sm">
          Deja <strong>{{ currentCountry?.levels[1] || 'Provincia' }}</strong>
          <template v-if="addForm.level2"> y <strong>{{ level3Label }}</strong></template>
          <template v-else> (y {{ level3Label }})</template>
          sin seleccionar para que la tarifa aplique a
          <strong>
            <template v-if="!addForm.level2">todo el {{ (currentCountry?.levels[0] || 'Departamento').toLowerCase() }}</template>
            <template v-else>toda la {{ (currentCountry?.levels[1] || 'Provincia').toLowerCase() }}</template>
          </strong>.
        </Message>

        <Divider />

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Precio de envío <span class="text-red-500">*</span>
          </label>
          <InputGroup>
            <InputGroupAddon>{{ storeCurrencySymbol }}</InputGroupAddon>
            <InputNumber
              v-model="addForm.price"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              placeholder="0.00"
              class="w-full"
            />
          </InputGroup>
          <p class="text-xs text-gray-500 mt-1">{{ priceTaxNote }}</p>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Tiempo de entrega <span class="text-red-500">*</span>
          </label>
          <div class="flex gap-2">
            <InputNumber
              v-model="addForm.deliveryTime"
              :min="1"
              placeholder="0"
              class="w-24"
            />
            <SelectButton
              v-model="addForm.deliveryTimeUnit"
              :options="timeUnitOptions"
              optionLabel="label"
              optionValue="value"
            />
          </div>
        </div>
      </div>

      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="addDialogVisible = false" />
        <Button
          label="Agregar"
          icon="pi pi-check"
          :loading="store.isSaving"
          :disabled="!canSaveAdd"
          @click="handleAdd"
        />
      </template>
    </Dialog>

    <!-- Dialog Tarifas por Tipo de Servicio -->
    <Dialog
      v-model:visible="serviceRatesDialogVisible"
      header="Tarifas por Tipo de Servicio"
      :modal="true"
      :style="{ width: '520px' }"
      class="service-rates-dialog"
    >
      <div v-if="serviceRatesNode" class="space-y-4">
        <div class="p-3 bg-gray-100 rounded-lg">
          <p class="text-sm text-gray-600">Ubicación</p>
          <p class="font-medium">{{ serviceRatesNode.data.fullName || serviceRatesNode.data.name }}</p>
          <p class="text-xs text-gray-500 mt-1">
            Tarifa base: {{ formatPrice(serviceRatesNode.data.price, currentCountry?.code || 'PE') }}
          </p>
        </div>

        <div v-if="serviceRatesLoading" class="flex justify-center py-6">
          <ProgressSpinner />
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="st in availableServiceTypes"
            :key="st.service_type_id"
            class="p-3 border rounded-lg"
            :class="getServiceRateValue(st.service_type_code) !== null ? 'border-primary bg-primary/5' : 'border-gray-200'"
          >
            <p class="font-medium text-sm mb-1">{{ st.service_type_nombre }}</p>
            <p class="text-xs text-gray-500 mb-3">{{ st.service_type_descripcion }}</p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div>
                <label class="block text-xs text-gray-500 mb-1">Precio {{ priceTaxShort }}</label>
                <InputGroup>
                  <InputGroupAddon class="text-xs !px-2">{{ storeCurrencySymbol }}</InputGroupAddon>
                  <InputNumber
                    :modelValue="getServiceRateValue(st.service_type_code)"
                    @update:modelValue="setServiceRateValue(st.service_type_id, st.service_type_code, $event)"
                    :min="0"
                    :minFractionDigits="2"
                    :maxFractionDigits="2"
                    placeholder="0.00"
                  />
                </InputGroup>
              </div>
              <div>
                <label class="block text-xs text-gray-500 mb-1">Tiempo</label>
                <InputNumber
                  :modelValue="getServiceRateTime(st.service_type_code)"
                  @update:modelValue="setServiceRateTime(st.service_type_id, st.service_type_code, $event)"
                  :min="1"
                  placeholder="1"
                />
              </div>
              <div>
                <label class="block text-xs text-gray-500 mb-1">Unidad</label>
                <Dropdown
                  :modelValue="mapTimeUnitToString(getServiceRateTimeUnit(st.service_type_code))"
                  @update:modelValue="setServiceRateTimeUnit(st.service_type_id, st.service_type_code, mapTimeUnitToInt($event))"
                  :options="timeUnitOptions"
                  optionLabel="label"
                  optionValue="value"
                  class="w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="serviceRatesDialogVisible = false" />
        <Button
          label="Guardar"
          icon="pi pi-check"
          :loading="serviceRatesSaving"
          :disabled="!serviceRatesIsDirty"
          @click="saveServiceRates"
        />
      </template>
    </Dialog>

    <Menu id="shipping-export-menu" ref="exportMenu" :model="exportMenuItems" :popup="true" />

    <ShippingRatesImportDialog
      v-if="currentCountry"
      v-model:visible="importDialogVisible"
      :country-code="currentCountry.code"
      :country-name="currentCountry.name"
      @imported="store.fetchRates(currentCountry.code)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { useShippingStore } from '@/stores/shipping.store'
import { useOnboarding } from '@/composables/useOnboarding'
import { useDirtyForm } from '@/composables/useDirtyForm'
import {
  formatDeliveryTime,
  formatPrice as formatPriceHelper
} from '@/types/shipping.types'
import type { CountryCode, RateTreeNode, DeliveryTimeUnit, Location, ShippingServiceType } from '@/types/shipping.types'
import { shippingApi, shippingServiceTypesApi, serviceRatesApi } from '@/api/shipping.api'
import { useShippingConfigStore } from '@/stores/shipping-config.store'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { generateCsvString, downloadCsv } from '@/utils/csv-helpers'
import ShippingRatesImportDialog from '@/components/shipping/ShippingRatesImportDialog.vue'

// PrimeVue Components
import TabView from 'primevue/tabview'
import TabPanel from 'primevue/tabpanel'
import TreeTable from 'primevue/treetable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import InputGroup from 'primevue/inputgroup'
import InputGroupAddon from 'primevue/inputgroupaddon'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Dropdown from 'primevue/dropdown'
import SelectButton from 'primevue/selectbutton'
import Checkbox from 'primevue/checkbox'
import Tag from 'primevue/tag'
import Card from 'primevue/card'
import Dialog from 'primevue/dialog'
import Divider from 'primevue/divider'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Menu from 'primevue/menu'

const toast = useToast()
const confirm = useConfirm()
const store = useShippingStore()
const configStore = useShippingConfigStore()
const { resumeTourIfPending } = useOnboarding()

// Service types enabled check
const serviceTypesEnabled = computed(() => configStore.savedConfig?.swServiciosEnvio ?? false)

// State
const activeTabIndex = ref(0)
const searchQuery = ref('')
const expandedKeys = ref<Record<string, boolean>>({})

// Edit dialog
const editDialogVisible = ref(false)
const editingNode = ref<RateTreeNode | null>(null)
const editForm = ref({
  price: 0,
  deliveryTime: 1,
  deliveryTimeUnit: 'days' as DeliveryTimeUnit,
  enabled: true
})
const { isDirty: editIsDirty, reset: resetEditDirty } = useDirtyForm(() => editForm.value)

// Add dialog
const addDialogVisible = ref(false)
const addForm = ref({
  level1: null as string | null,
  level2: null as string | null,
  level3: null as string | null,
  price: 0,
  deliveryTime: 1,
  deliveryTimeUnit: 'days' as DeliveryTimeUnit
})
const level1Options = ref<Location[]>([])
const level2Options = ref<Location[]>([])
const level3Options = ref<Location[]>([])
// Modo "atender solo algunos distritos de la provincia"
const provinceMode = ref(false)
const checkedDistrictIds = ref<number[]>([])

// Options
const timeUnitOptions = [
  { label: 'Min', value: 'minutes' },
  { label: 'Horas', value: 'hours' },
  { label: 'Días', value: 'days' }
]

// Computed
// La tarifa se cobra en la moneda de la TIENDA, no en la del país de destino
// (Altea Costa Rica cobra en dólares, no en colones).
const storeCurrencySymbol = computed(() => useStoreConfigStore().currentCurrencySymbol)

// La tarifa es lo que paga el comprador: el envío es un servicio gravado y el
// impuesto se separa de adentro (base = tarifa / 1.18), nunca se suma encima.
// Una tienda que no cobra IGV (Nuevo RUS / sin RUC) no tiene nada que separar.
const priceTaxNote = computed(() => {
  const cfg = useStoreConfigStore()
  return cfg.chargesTax
    ? `Es el precio final que paga el cliente, con ${cfg.taxLabel} incluido.`
    : 'Es el precio final que paga el cliente.'
})
const priceTaxShort = computed(() => {
  const cfg = useStoreConfigStore()
  return cfg.chargesTax ? `(${cfg.taxLabel} incl.)` : ''
})

const countries = computed(() => store.enabledCountries)
const currentCountry = computed(() => countries.value[activeTabIndex.value])

// Nombres de los niveles del país de la tienda: Distrito en Perú, Localidad en
// Colombia, Parroquia en Ecuador. Nada de "distrito" fijo en los textos.
const level1Label = computed(() => currentCountry.value?.levels[0] || 'Departamento')
const level2Label = computed(() => currentCountry.value?.levels[1] || 'Provincia')
const level3Label = computed(() => currentCountry.value?.levels[2] || 'Distrito')
const level3Plural = computed(() => pluralize(level3Label.value.toLowerCase()))
const selectedLevel2Name = computed(() => level2Options.value.find(o => o.code === addForm.value.level2)?.name ?? '')

function pluralize(word: string): string {
  if (/[aeiouáéíóú]$/.test(word)) return `${word}s`
  if (word.endsWith('ón')) return `${word.slice(0, -2)}ones`
  return `${word}es`
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

const filteredRates = computed(() => {
  const rates = store.currentRates
  if (!searchQuery.value) return rates

  const query = searchQuery.value.toLowerCase()
  return filterTreeNodes(rates, query)
})

// ubigeo_id de cada ubicación con tarifa propia (dpto, provincia o distrito).
// Crear otra sobre ellas da 400 "Ya existe una tarifa": eso se edita, no se crea.
const ratedLocationIds = computed(() => {
  const ids = new Set<number>()
  const walk = (nodes: RateTreeNode[]) => {
    for (const node of nodes) {
      if (node.data.hasRate && node.data.locationId) ids.add(node.data.locationId)
      if (node.children) walk(node.children)
    }
  }
  walk(store.currentRates)
  return ids
})

const unratedLevel3Options = computed(() =>
  level3Options.value.filter(d => !ratedLocationIds.value.has(d.id))
)

// Ubicación sobre la que se crearía la tarifa: el nivel más específico elegido
const selectedAddLocation = computed<Location | undefined>(() => {
  if (addForm.value.level3) return level3Options.value.find(l => l.code === addForm.value.level3)
  if (addForm.value.level2) return level2Options.value.find(l => l.code === addForm.value.level2)
  if (addForm.value.level1) return level1Options.value.find(l => l.code === addForm.value.level1)
  return undefined
})

const selectedAlreadyRated = computed(() =>
  !provinceMode.value && !!selectedAddLocation.value && ratedLocationIds.value.has(selectedAddLocation.value.id)
)

const canSaveAdd = computed(() => {
  const base = addForm.value.level1 && addForm.value.price >= 0 && addForm.value.deliveryTime > 0
  if (!base) return false
  if (provinceMode.value) return checkedDistrictIds.value.length > 0
  return !selectedAlreadyRated.value
})

const canSaveEdit = computed(() => {
  return editIsDirty.value && editForm.value.price >= 0 && editForm.value.deliveryTime > 0
})

// Methods
function filterTreeNodes(nodes: RateTreeNode[], query: string): RateTreeNode[] {
  return nodes.reduce((acc: RateTreeNode[], node) => {
    const matches = node.data.name.toLowerCase().includes(query)
      || (!!node.data.ubigeoCode && node.data.ubigeoCode.startsWith(query))
    const filteredChildren = node.children ? filterTreeNodes(node.children, query) : []

    if (matches || filteredChildren.length > 0) {
      acc.push({
        ...node,
        children: filteredChildren.length > 0 ? filteredChildren : node.children
      })
    }
    return acc
  }, [])
}

function formatPrice(price: number | undefined, countryCode: CountryCode): string {
  if (price === undefined) return '—'
  return formatPriceHelper(price, countryCode)
}

function formatTime(time: number | undefined, unit: DeliveryTimeUnit | undefined): string {
  if (time === undefined || unit === undefined) return '—'
  return formatDeliveryTime(time, unit)
}

function onTabChange(event: { index: number }) {
  store.setCurrentCountry(countries.value[event.index].code)
  store.fetchRates()
  expandedKeys.value = {}
}

function onNodeExpand(node: { key: string }) {
  expandedKeys.value[node.key] = true
}

function onNodeCollapse(node: { key: string }) {
  expandedKeys.value[node.key] = false
}

// Edit dialog
function openEditDialog(node: RateTreeNode) {
  editingNode.value = node
  editForm.value = {
    price: node.data.price || 0,
    deliveryTime: node.data.deliveryTime || 1,
    deliveryTimeUnit: node.data.deliveryTimeUnit || 'days',
    enabled: node.data.enabled ?? true
  }
  resetEditDirty()
  editDialogVisible.value = true
}

async function openAddDialogForLocation(node: RateTreeNode) {
  // Los nodos de departamento/provincia del árbol son agrupadores sintéticos
  // (locationId = 0), así que no se puede crear una tarifa directa sobre ellos.
  // En su lugar abrimos el diálogo cascada con el padre preseleccionado para
  // agregar una ubicación por debajo.
  addForm.value = {
    level1: null,
    level2: null,
    level3: null,
    price: 0,
    deliveryTime: 1,
    deliveryTimeUnit: 'days'
  }
  level2Options.value = []
  level3Options.value = []
  provinceMode.value = false
  checkedDistrictIds.value = []

  level1Options.value = await store.fetchLocations(currentCountry.value.code)

  // code: departamento = "15", provincia = "15-1"
  const parts = node.data.code.split('-')
  addForm.value.level1 = String(parts[0])
  level2Options.value = await store.fetchLocations(currentCountry.value.code, addForm.value.level1)

  if (node.data.level >= 2 && parts.length >= 2) {
    addForm.value.level2 = `${parts[0]}-${parts[1]}`
    level3Options.value = await store.fetchLocations(currentCountry.value.code, addForm.value.level2)
  }

  addDialogVisible.value = true
}

async function saveRate() {
  if (!editingNode.value) return

  const node = editingNode.value
  const isNew = !node.data.hasRate

  if (editForm.value.price < 0) {
    toast.add({ severity: 'warn', summary: 'Precio inválido', life: 3000 })
    return
  }

  if (editForm.value.deliveryTime <= 0) {
    toast.add({ severity: 'warn', summary: 'Tiempo de entrega requerido', life: 3000 })
    return
  }

  let result
  if (isNew) {
    result = await store.createRate({
      locationId: node.data.locationId,
      locationCode: node.data.code,
      countryCode: currentCountry.value.code,
      price: editForm.value.price,
      deliveryTime: editForm.value.deliveryTime,
      deliveryTimeUnit: editForm.value.deliveryTimeUnit,
      enabled: editForm.value.enabled
    })
  } else {
    result = await store.updateRate(node.data.id!, {
      price: editForm.value.price,
      deliveryTime: editForm.value.deliveryTime,
      deliveryTimeUnit: editForm.value.deliveryTimeUnit,
      enabled: editForm.value.enabled
    })
  }

  if (result.success) {
    toast.add({
      severity: 'success',
      summary: isNew ? 'Tarifa creada' : 'Tarifa actualizada',
      life: 3000
    })
    editDialogVisible.value = false
  } else {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: result.error,
      life: 3000
    })
  }
}

// Add dialog
async function openAddDialog() {
  addForm.value = {
    level1: null,
    level2: null,
    level3: null,
    price: 0,
    deliveryTime: 1,
    deliveryTimeUnit: 'days'
  }
  level2Options.value = []
  level3Options.value = []
  provinceMode.value = false
  checkedDistrictIds.value = []

  // Load level 1 options
  level1Options.value = await store.fetchLocations(currentCountry.value.code)
  addDialogVisible.value = true
}

async function onLevel1Change() {
  addForm.value.level2 = null
  addForm.value.level3 = null
  level3Options.value = []
  // El modo por distritos depende de una provincia; al cambiar de dpto se resetea.
  provinceMode.value = false
  checkedDistrictIds.value = []

  if (addForm.value.level1) {
    level2Options.value = await store.fetchLocations(currentCountry.value.code, addForm.value.level1)
  } else {
    level2Options.value = []
  }
}

async function onLevel2Change() {
  addForm.value.level3 = null

  if (addForm.value.level2) {
    level3Options.value = await store.fetchLocations(currentCountry.value.code, addForm.value.level2)
    if (provinceMode.value) initProvinceChecks()
  } else {
    level3Options.value = []
    provinceMode.value = false
    checkedDistrictIds.value = []
  }
}

// Al activar/desactivar el modo por distritos
function onProvinceModeChange() {
  if (provinceMode.value && addForm.value.level2 && level3Options.value.length > 0) {
    initProvinceChecks()
  }
}

// Ubica el nodo de provincia en el árbol de tarifas por su code ("15-1")
function findProvinceNode(provinceCode: string): RateTreeNode | null {
  for (const dept of store.currentRates) {
    const prov = dept.children?.find(c => c.key === provinceCode)
    if (prov) return prov
  }
  return null
}

// Pre-marca los distritos ya atendidos (para poder ajustar exclusiones al re-editar).
// Si la provincia no está configurada, o lleva tarifa por herencia, marca todos.
function initProvinceChecks() {
  const allIds = level3Options.value.map(d => d.id)
  const prov = findProvinceNode(addForm.value.level2 || '')

  if (!prov || prov.data.hasRate) {
    checkedDistrictIds.value = [...allIds]
    return
  }

  const servedNodes = (prov.children || []).filter(c => c.data.hasRate)
  const served = servedNodes.map(c => c.data.locationId)
  checkedDistrictIds.value = served.length ? served : [...allIds]

  // Prefill precio/tiempo desde un distrito ya atendido
  const sample = servedNodes[0]?.data
  if (sample) {
    if (sample.price !== undefined) addForm.value.price = sample.price
    if (sample.deliveryTime !== undefined) addForm.value.deliveryTime = sample.deliveryTime
    if (sample.deliveryTimeUnit) addForm.value.deliveryTimeUnit = sample.deliveryTimeUnit
  }
}

function selectAllDistricts() {
  checkedDistrictIds.value = level3Options.value.map(d => d.id)
}

function selectNoneDistricts() {
  checkedDistrictIds.value = []
}

// Despacha el guardado según el modo activo
function handleAdd() {
  return provinceMode.value ? addProvinceDistricts() : addRate()
}

async function addProvinceDistricts() {
  if (!checkedDistrictIds.value.length) return

  const result = await store.createProvinceRates({
    districtUbigeoIds: checkedDistrictIds.value,
    price: addForm.value.price,
    deliveryTime: addForm.value.deliveryTime,
    deliveryTimeUnit: addForm.value.deliveryTimeUnit
  }, currentCountry.value.code)

  if (result.success) {
    toast.add({ severity: 'success', summary: 'Cobertura actualizada', life: 3000 })
    addDialogVisible.value = false
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: result.error, life: 3000 })
  }
}

async function addRate() {
  const location = selectedAddLocation.value
  if (!location) {
    toast.add({ severity: 'error', summary: 'Ubicación no encontrada', life: 3000 })
    return
  }

  const result = await store.createRate({
    locationId: location.id,
    locationCode: location.code,
    countryCode: currentCountry.value.code,
    price: addForm.value.price,
    deliveryTime: addForm.value.deliveryTime,
    deliveryTimeUnit: addForm.value.deliveryTimeUnit,
    enabled: true
  })

  if (result.success) {
    toast.add({ severity: 'success', summary: 'Tarifa agregada', life: 3000 })
    addDialogVisible.value = false
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: result.error, life: 3000 })
  }
}

// Toggle
async function toggleRate(node: RateTreeNode) {
  if (!node.data.id) return

  const result = await store.toggleRate(node.data.id, !node.data.enabled)
  if (result.success) {
    toast.add({
      severity: 'success',
      summary: node.data.enabled ? 'Tarifa desactivada' : 'Tarifa activada',
      life: 3000
    })
  }
}

// Delete
function confirmDelete(node: RateTreeNode) {
  confirm.require({
    message: `¿Eliminar la tarifa de "${node.data.name}"?`,
    header: 'Confirmar eliminación',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: async () => {
      if (!node.data.id) return
      const result = await store.deleteRate(node.data.id)
      if (result.success) {
        toast.add({ severity: 'success', summary: 'Tarifa eliminada', life: 3000 })
      } else {
        toast.add({ severity: 'error', summary: 'Error', detail: result.error, life: 3000 })
      }
    }
  })
}

// --- CSV: exportar / importar ---
const importDialogVisible = ref(false)
const exporting = ref(false)
const exportMenu = ref<InstanceType<typeof Menu> | null>(null)

const exportMenuItems = computed(() => [
  {
    label: 'Tarifas configuradas',
    icon: 'pi pi-file',
    command: () => exportRates(false)
  },
  {
    label: 'Plantilla con todas las ubicaciones',
    icon: 'pi pi-table',
    command: () => exportRates(true)
  }
])

function toggleExportMenu(event: Event) {
  exportMenu.value?.toggle(event)
}

async function exportRates(todas: boolean) {
  const country = currentCountry.value
  if (!country) return

  exporting.value = true
  try {
    const res = await shippingApi.exportRates(country.code, todas)
    if (!res.success || !res.data) {
      toast.add({ severity: 'error', summary: 'Error', detail: res.message, life: 4000 })
      return
    }
    if (res.data.length === 0) {
      toast.add({ severity: 'info', summary: `No hay tarifas configuradas para ${country.name}`, life: 4000 })
      return
    }

    // Columnas de nombre con los niveles del país (provincia, municipio,
    // cantón…). Al importar solo cuentan ubigeo, precio, tiempo y unidad.
    const headers = [
      'ubigeo',
      level1Label.value.toLowerCase(),
      level2Label.value.toLowerCase(),
      level3Label.value.toLowerCase(),
      'precio',
      'tiempo',
      'unidad'
    ]
    const rows = res.data.map(r => [
      r.ubigeo,
      r.departamento,
      r.provincia,
      r.distrito,
      r.precio !== null ? r.precio.toFixed(2) : '',
      r.tiempo !== null ? String(r.tiempo) : '',
      r.unidad ?? ''
    ])
    const suffix = todas ? 'plantilla' : 'tarifas'
    const date = new Date().toISOString().slice(0, 10)
    downloadCsv(generateCsvString(headers, rows), `envio_${suffix}_${country.code.toLowerCase()}_${date}.csv`)
  } catch {
    toast.add({ severity: 'error', summary: 'No se pudo exportar', life: 4000 })
  } finally {
    exporting.value = false
  }
}

// --- Service Rates Dialog ---
const serviceRatesDialogVisible = ref(false)
const serviceRatesNode = ref<RateTreeNode | null>(null)
const serviceRatesLoading = ref(false)
const serviceRatesSaving = ref(false)
const availableServiceTypes = ref<ShippingServiceType[]>([])
const serviceRatesData = ref<Map<string, { id?: number; precio: number | null; tiempo_envio: number; tipo_tiempo: number; service_type_id: number }>>(new Map())

function serializeServiceRates(): string {
  return JSON.stringify(Array.from(serviceRatesData.value.entries()))
}
const serviceRatesBaseline = ref('')
const serviceRatesIsDirty = computed(() => serviceRatesBaseline.value !== serializeServiceRates())

async function openServiceRatesDialog(node: RateTreeNode) {
  serviceRatesNode.value = node
  serviceRatesLoading.value = true
  serviceRatesDialogVisible.value = true
  serviceRatesData.value = new Map()

  try {
    // Load service types and existing rates in parallel
    const [typesRes, ratesRes] = await Promise.all([
      shippingServiceTypesApi.getAll(),
      serviceRatesApi.getAll({ ubigeo_id: node.data.locationId })
    ])

    if (typesRes.success) {
      availableServiceTypes.value = typesRes.data ?? []
    }

    // Pre-populate "standard" with base rate values from the node
    const baseTimeUnit = node.data.deliveryTimeUnit === 'minutes' ? 3 : (node.data.deliveryTimeUnit === 'hours' ? 2 : 1)
    const standardType = (typesRes.data ?? []).find((t: any) => t.service_type_code === 'standard')
    if (standardType) {
      serviceRatesData.value.set('standard', {
        service_type_id: standardType.service_type_id,
        precio: node.data.price ?? null,
        tiempo_envio: node.data.deliveryTime ?? 1,
        tipo_tiempo: baseTimeUnit,
      })
    }

    // Override with existing saved rates (if any)
    if (ratesRes.success && ratesRes.data) {
      for (const rate of ratesRes.data) {
        serviceRatesData.value.set(rate.service_type_code, {
          id: Number(rate.cobertura_servicio_id),
          precio: Number(rate.precio),
          tiempo_envio: Number(rate.tiempo_envio),
          tipo_tiempo: Number(rate.tipo_tiempo),
          service_type_id: Number(rate.service_type_id)
        })
      }
    }
  } catch {
    toast.add({ severity: 'error', summary: 'Error cargando tipos de servicio', life: 3000 })
  } finally {
    serviceRatesLoading.value = false
    serviceRatesBaseline.value = serializeServiceRates()
  }
}

function getServiceRateValue(code: string): number | null {
  return serviceRatesData.value.get(code)?.precio ?? null
}

function setServiceRateValue(serviceTypeId: number, code: string, value: number | null) {
  const existing = serviceRatesData.value.get(code)
  serviceRatesData.value.set(code, {
    ...existing,
    service_type_id: serviceTypeId,
    precio: value,
    tiempo_envio: existing?.tiempo_envio ?? 1,
    tipo_tiempo: existing?.tipo_tiempo ?? 1
  })
}

function getServiceRateTime(code: string): number {
  return serviceRatesData.value.get(code)?.tiempo_envio ?? 1
}

function setServiceRateTime(serviceTypeId: number, code: string, value: number | null) {
  const existing = serviceRatesData.value.get(code)
  serviceRatesData.value.set(code, {
    ...existing,
    service_type_id: serviceTypeId,
    precio: existing?.precio ?? null,
    tiempo_envio: value ?? 1,
    tipo_tiempo: existing?.tipo_tiempo ?? 1
  })
}

function getServiceRateTimeUnit(code: string): number {
  return Number(serviceRatesData.value.get(code)?.tipo_tiempo ?? 1)
}

function mapTimeUnitToString(value: number): string {
  if (value === 3) return 'minutes'
  if (value === 2) return 'hours'
  return 'days'
}

function mapTimeUnitToInt(value: string): number {
  if (value === 'minutes') return 3
  if (value === 'hours') return 2
  return 1
}

function setServiceRateTimeUnit(serviceTypeId: number, code: string, value: number) {
  const existing = serviceRatesData.value.get(code)
  serviceRatesData.value.set(code, {
    ...existing,
    service_type_id: serviceTypeId,
    precio: existing?.precio ?? null,
    tiempo_envio: existing?.tiempo_envio ?? 1,
    tipo_tiempo: value
  })
}

async function saveServiceRates() {
  if (!serviceRatesNode.value) return

  serviceRatesSaving.value = true
  const ubigeoId = serviceRatesNode.value.data.locationId

  // Build rates array (only those with a price set)
  const rates: Array<{ service_type_id: number; precio: number; tiempo_envio: number; tipo_tiempo: number }> = []
  for (const [, data] of serviceRatesData.value) {
    if (data.precio !== null && data.precio >= 0) {
      rates.push({
        service_type_id: data.service_type_id,
        precio: data.precio,
        tiempo_envio: data.tiempo_envio,
        tipo_tiempo: data.tipo_tiempo
      })
    }
  }

  try {
    const result = await serviceRatesApi.bulk(ubigeoId, rates)
    if (result.success) {
      toast.add({
        severity: 'success',
        summary: 'Tarifas por servicio guardadas',
        detail: result.data?.mensaje,
        life: 3000
      })
      serviceRatesDialogVisible.value = false
    } else {
      toast.add({ severity: 'error', summary: 'Error', life: 3000 })
    }
  } catch {
    toast.add({ severity: 'error', summary: 'Error guardando tarifas', life: 3000 })
  } finally {
    serviceRatesSaving.value = false
  }
}

// Lifecycle
onMounted(async () => {
  // Fetch config store to know if service types are enabled
  if (!configStore.isLoaded) {
    configStore.fetchConfig()
  }
  // Fetch enabled countries first
  await store.fetchEnabledCountries()
  // Then fetch rates for the current country
  if (store.hasEnabledCountries) {
    store.fetchRates()
  }
  resumeTourIfPending()
})

// Watch for country changes
watch(activeTabIndex, () => {
  expandedKeys.value = {}
})
</script>

<style scoped>
/* Fix TreeTable toggler positioning */
:deep(.p-treetable-tbody > tr > td:first-child) {
  display: flex !important;
  align-items: center;
  gap: 0.5rem;
}

:deep(.p-treetable-toggler) {
  flex-shrink: 0;
  order: -1;
}

:deep(.p-treetable-tbody > tr > td:first-child > div) {
  flex: 1;
}
</style>
