<script setup lang="ts">
/**
 * Proveedores de la tienda. No se borran (las compras los referencian):
 * desactivar los saca del selector de compras nuevas.
 */
import { ref, onMounted } from 'vue'
import { useToast } from 'primevue/usetoast'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dropdown from 'primevue/dropdown'
import Dialog from 'primevue/dialog'
import InputSwitch from 'primevue/inputswitch'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import { suppliersApi, type Supplier, type SupplierPayload } from '@/api/purchases.api'

const toast = useToast()

const loading = ref(false)
const suppliers = ref<Supplier[]>([])
const busqueda = ref('')
const verInactivos = ref(false)

const formVisible = ref(false)
const guardando = ref(false)
const editingId = ref<number | null>(null)
const form = ref<SupplierPayload>(emptyForm())

function emptyForm(): SupplierPayload {
  return {
    nombre: '',
    tipo_documento: 'RUC',
    numero_documento: '',
    contacto: '',
    telefono: '',
    email: '',
    nota: ''
  }
}

function extractMessage(e: unknown, fallback: string): string {
  if (typeof e === 'object' && e !== null) {
    const anyE = e as { response?: { data?: { message?: string; messages?: Record<string, string> } }; message?: string }
    const messages = anyE.response?.data?.messages
    const first = messages ? Object.values(messages)[0] : undefined
    return first || anyE.response?.data?.message || anyE.message || fallback
  }
  return fallback
}

async function load() {
  loading.value = true
  try {
    const res = await suppliersApi.list({ q: busqueda.value.trim() || undefined, incluir_inactivos: verInactivos.value })
    suppliers.value = res.data ?? []
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'Error', detail: extractMessage(e, 'No se pudieron cargar los proveedores'), life: 4000 })
  } finally {
    loading.value = false
  }
}

function nuevo() {
  editingId.value = null
  form.value = emptyForm()
  formVisible.value = true
}

function editar(s: Supplier) {
  editingId.value = s.id
  form.value = {
    nombre: s.nombre,
    tipo_documento: s.tipo_documento ?? 'RUC',
    numero_documento: s.numero_documento ?? '',
    contacto: s.contacto ?? '',
    telefono: s.telefono ?? '',
    email: s.email ?? '',
    nota: s.nota ?? ''
  }
  formVisible.value = true
}

async function guardar() {
  if (!form.value.nombre.trim()) return
  guardando.value = true
  try {
    if (editingId.value) {
      await suppliersApi.update(editingId.value, form.value)
    } else {
      await suppliersApi.create(form.value)
    }
    formVisible.value = false
    toast.add({ severity: 'success', summary: 'Proveedor guardado', life: 3000 })
    await load()
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'No se pudo guardar', detail: extractMessage(e, 'Error al guardar'), life: 5000 })
  } finally {
    guardando.value = false
  }
}

async function cambiarActivo(s: Supplier) {
  try {
    if (s.activo) {
      await suppliersApi.deactivate(s.id)
    } else {
      await suppliersApi.update(s.id, { activo: true })
    }
    await load()
  } catch (e: unknown) {
    toast.add({ severity: 'error', summary: 'Error', detail: extractMessage(e, 'No se pudo actualizar'), life: 4000 })
  }
}

onMounted(load)
</script>

<template>
  <div class="md:p-6">
    <div class="mb-6 flex items-start justify-between gap-4">
      <div>
        <router-link
          to="/purchases"
          class="text-sm text-primary hover:underline"
        >
          <i class="pi pi-arrow-left text-xs" /> Compras
        </router-link>
        <h1 class="text-2xl font-bold text-gray-800 mt-1">
          Proveedores
        </h1>
        <p class="text-sm text-gray-500 mt-1">
          A quién le compras la mercadería.
        </p>
      </div>
      <AppButton
        label="Nuevo proveedor"
        icon="pi pi-plus"
        @click="nuevo"
      />
    </div>

    <div class="bg-white rounded-lg shadow-sm p-4 mb-4 flex flex-wrap gap-3 items-end">
      <div class="w-72">
        <AppInput
          v-model="busqueda"
          label="Buscar"
          placeholder="Nombre o documento"
          @keyup.enter="load"
        />
      </div>
      <AppButton
        label="Buscar"
        variant="outlined"
        @click="load"
      />
      <div class="flex items-center gap-2 ml-auto">
        <InputSwitch
          v-model="verInactivos"
          input-id="ver-inactivos"
          @change="load"
        />
        <label
          for="ver-inactivos"
          class="text-sm text-gray-700"
        >Ver desactivados</label>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm">
      <DataTable
        :value="suppliers"
        :loading="loading"
        data-key="id"
        responsive-layout="scroll"
        paginator
        :rows="50"
      >
        <template #empty>
          <div class="py-8">
            <AppEmptyState
              title="Sin proveedores"
              description="Agrega a quienes les compras para elegirlos al registrar una compra."
              icon="pi-users"
            />
          </div>
        </template>
        <Column
          field="nombre"
          header="Nombre"
        >
          <template #body="{ data }">
            <p class="text-sm text-gray-800">
              {{ data.nombre }}
            </p>
            <p
              v-if="data.numero_documento"
              class="text-xs text-gray-500"
            >
              {{ data.tipo_documento }} {{ data.numero_documento }}
            </p>
          </template>
        </Column>
        <Column header="Contacto">
          <template #body="{ data }">
            <p class="text-sm text-gray-700">
              {{ data.contacto || '—' }}
            </p>
            <p class="text-xs text-gray-500">
              {{ [data.telefono, data.email].filter(Boolean).join(' · ') }}
            </p>
          </template>
        </Column>
        <Column
          header="Estado"
          style="width: 110px"
        >
          <template #body="{ data }">
            <AppBadge
              :variant="data.activo ? 'success' : 'neutral'"
              :label="data.activo ? 'Activo' : 'Desactivado'"
              size="small"
            />
          </template>
        </Column>
        <Column style="width: 200px">
          <template #body="{ data }">
            <div class="flex gap-1 justify-end">
              <AppButton
                label="Editar"
                variant="text"
                size="small"
                @click="editar(data)"
              />
              <AppButton
                :label="data.activo ? 'Desactivar' : 'Activar'"
                variant="text"
                size="small"
                @click="cambiarActivo(data)"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <Dialog
      :draggable="false"
      v-model:visible="formVisible"
      modal
      :header="editingId ? 'Editar proveedor' : 'Nuevo proveedor'"
      :style="{ width: '520px' }"
      :breakpoints="{ '640px': '95vw' }"
    >
      <div class="space-y-3">
        <AppInput
          v-model="form.nombre"
          label="Nombre o razón social"
          required
        />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">Documento</label>
            <Dropdown
              v-model="form.tipo_documento"
              :options="['RUC', 'DNI', 'CE', 'OTRO']"
              class="w-full"
            />
          </div>
          <div class="sm:col-span-2">
            <AppInput
              :model-value="form.numero_documento ?? ''"
              label="Número (opcional)"
              @update:model-value="(v: string) => (form.numero_documento = v)"
            />
          </div>
        </div>
        <AppInput
          :model-value="form.contacto ?? ''"
          label="Persona de contacto"
          @update:model-value="(v: string) => (form.contacto = v)"
        />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <AppInput
            :model-value="form.telefono ?? ''"
            label="Teléfono"
            type="tel"
            @update:model-value="(v: string) => (form.telefono = v)"
          />
          <AppInput
            :model-value="form.email ?? ''"
            label="Correo"
            type="email"
            @update:model-value="(v: string) => (form.email = v)"
          />
        </div>
        <AppInput
          :model-value="form.nota ?? ''"
          label="Nota"
          @update:model-value="(v: string) => (form.nota = v)"
        />
      </div>
      <template #footer>
        <AppButton
          label="Cancelar"
          variant="text"
          @click="formVisible = false"
        />
        <AppButton
          label="Guardar"
          :disabled="!form.nombre.trim()"
          :loading="guardando"
          @click="guardar"
        />
      </template>
    </Dialog>
  </div>
</template>
