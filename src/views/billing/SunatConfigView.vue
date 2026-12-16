<template>
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div class="lg:col-span-2 space-y-6">
      <!-- La tienda no está habilitada: se llegó por URL directa. El backend
           rechaza igual la escritura; esto solo evita un formulario que no
           serviría de nada. -->
      <Message v-if="loaded && !isAvailable" severity="warn" :closable="false">
        La Facturación MiTienda todavía no está habilitada para esta tienda.
        Escríbenos si quieres activarla.
      </Message>

      <template v-if="!loaded || isAvailable">
      <!-- Estado -->
      <div
        class="flex items-center gap-3 p-4 rounded-lg"
        :class="isConfigured ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'"
      >
        <i
          class="pi text-xl"
          :class="isConfigured ? 'pi-check-circle text-green-600' : 'pi-exclamation-circle text-yellow-600'"
        />
        <div>
          <span class="font-medium" :class="isConfigured ? 'text-green-800' : 'text-yellow-800'">
            {{ isConfigured ? 'Facturación MiTienda activa' : 'Facturación MiTienda sin configurar' }}
          </span>
          <p class="text-sm" :class="isConfigured ? 'text-green-600' : 'text-yellow-600'">
            {{ isConfigured
              ? 'Tu empresa está registrada y puede emitir comprobantes.'
              : 'Completa los tres pasos para empezar a emitir.' }}
          </p>
        </div>
      </div>

      <Message v-if="billingStore.error" severity="error" :closable="true" @close="billingStore.clearMessages()">
        {{ billingStore.error }}
      </Message>
      <Message v-if="billingStore.successMessage" severity="success" :closable="true" @close="billingStore.clearMessages()">
        {{ billingStore.successMessage }}
      </Message>

      <!-- Aviso de certificado por vencer -->
      <Message v-if="certWarning" severity="warn" :closable="false">
        {{ certWarning }}
      </Message>

      <!-- Emisión automática: a la vista y fuera del asistente. Estaba al
           final del paso 3 y nadie la encontraba; quien recibía correos de
           error no sabía que podía pasar a emisión manual. -->
      <div v-if="isConfigured" class="flex items-start justify-between gap-4 p-4 rounded-lg border border-gray-200 bg-white">
        <div>
          <label for="auto_emission" class="font-medium text-gray-800 cursor-pointer">
            Emisión automática de comprobantes
          </label>
          <p class="text-sm text-gray-500 mt-1">
            {{ autoEmission
              ? 'Cada venta sale con su boleta o factura al confirmarse el pago.'
              : 'Apagada: emite cada comprobante a mano desde el pedido con «Emitir comprobante».' }}
          </p>
        </div>
        <InputSwitch
          inputId="auto_emission"
          :modelValue="autoEmission"
          :disabled="guardandoAuto"
          @update:modelValue="cambiarEmisionAutomatica"
        />
      </div>

      <Steps :model="pasos" :activeStep="paso - 1" class="mb-2" />

      <!-- Paso 1: datos fiscales -->
      <Card v-show="paso === 1">
        <template #title>
          <div class="flex items-center gap-2">
            <i class="pi pi-building text-primary"></i>
            <span>Datos de tu empresa</span>
          </div>
        </template>
        <template #content>
          <p class="text-sm text-gray-600 mb-4">
            Tienen que coincidir exactamente con lo que figura en tu ficha RUC de SUNAT.
          </p>
          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">RUC *</label>
              <div class="flex gap-2">
                <InputText
                  v-model="form.ruc_emisor"
                  class="w-full"
                  placeholder="20123456789"
                  maxlength="11"
                  inputmode="numeric"
                />
                <Button
                  label="Consultar SUNAT"
                  icon="pi pi-search"
                  outlined
                  class="shrink-0"
                  :loading="consultandoRuc"
                  :disabled="!/^\d{11}$/.test(form.ruc_emisor)"
                  @click="consultarRuc(true)"
                />
              </div>
              <p class="text-xs text-gray-500 mt-1">
                Con el RUC completamos razón social, domicilio fiscal y ubigeo desde SUNAT.
              </p>
            </div>
            <Message v-if="rucAviso" :severity="rucAviso.severity" :closable="false">
              {{ rucAviso.texto }}
            </Message>
            <Message v-if="rucDiferencias.length" severity="info" :closable="false">
              <div class="space-y-2">
                <p>SUNAT tiene datos distintos a los registrados:</p>
                <ul class="list-disc pl-5 text-sm">
                  <li v-for="d in rucDiferencias" :key="d.campo">
                    <strong>{{ d.etiqueta }}:</strong> {{ d.sunat }}
                  </li>
                </ul>
                <Button label="Usar los datos de SUNAT" size="small" outlined @click="aplicarDiferencias" />
              </div>
            </Message>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Razón social *</label>
              <InputText v-model="form.razon_social" class="w-full" placeholder="MI EMPRESA S.A.C." />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Nombre comercial</label>
              <InputText v-model="form.nombre_comercial" class="w-full" placeholder="Mi Tienda" />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Domicilio fiscal *</label>
              <InputText v-model="form.direccion" class="w-full" placeholder="AV. LIMA 100" />
            </div>
            <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Ubigeo *</label>
                <InputText v-model="form.ubigeo" class="w-full" placeholder="150101" maxlength="6" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Departamento</label>
                <InputText v-model="form.departamento" class="w-full" placeholder="LIMA" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Provincia</label>
                <InputText v-model="form.provincia" class="w-full" placeholder="LIMA" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Distrito</label>
                <InputText v-model="form.distrito" class="w-full" placeholder="MIRAFLORES" />
              </div>
            </div>
            <div v-if="isConfigured" class="flex justify-end">
              <Button
                label="Guardar datos de la empresa"
                icon="pi pi-save"
                outlined
                :loading="billingStore.isSaving"
                @click="guardarPaso(1)"
              />
            </div>
          </div>
        </template>
      </Card>

      <!-- Paso 2: SOL y certificado -->
      <Card v-show="paso === 2">
        <template #title>
          <div class="flex items-center gap-2">
            <i class="pi pi-key text-primary"></i>
            <span>Clave SOL y certificado digital</span>
          </div>
        </template>
        <template #content>
          <div class="space-y-4">
            <div class="p-3 bg-blue-50 border border-blue-200 rounded text-sm text-blue-800">
              Usa un <strong>usuario SOL secundario</strong> con el permiso de facturación
              electrónica, no tu clave principal. El certificado es el archivo
              <strong>.pfx</strong> o <strong>.p12</strong> que descargas de SUNAT.
              <a
                href="https://ayuda.mitienda.pe/11-facturacion#paso-2-el-usuario-sol-secundario"
                target="_blank"
                rel="noopener"
                class="font-medium underline"
              >Qué permisos darle al usuario secundario</a>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Usuario SOL *</label>
                <InputText v-model="form.sol_user" class="w-full" placeholder="MODDATOS" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Clave SOL{{ isConfigured ? '' : ' *' }}</label>
                <Password v-model="form.sol_pass" class="w-full" :feedback="false" toggleMask />
                <small v-if="isConfigured" class="text-gray-500">Déjala vacía para mantener la clave actual.</small>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <Button
                label="Verificar clave SOL"
                icon="pi pi-shield"
                outlined
                :disabled="verifyingSol || !form.sol_user || (!form.sol_pass && !isConfigured)"
                :loading="verifyingSol"
                @click="verificarSol"
              />
              <span v-if="solCheck" class="text-sm" :class="solCheckClass">
                <i :class="solCheck.estado === 'ok' ? 'pi pi-check-circle' : 'pi pi-exclamation-triangle'"></i>
                {{ solCheckTexto }}
              </span>
            </div>
            <small class="text-gray-500 block -mt-2">
              Se consulta a SUNAT sin emitir ningún comprobante ni gastar números de la serie.
              {{ isConfigured && !form.sol_pass ? 'Sin clave escrita, se prueba la que está guardada.' : '' }}
            </small>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Certificado (.pfx o .p12){{ isConfigured ? '' : ' *' }}</label>
              <small v-if="isConfigured && credentials?.cert_expires_at" class="block text-gray-500 mb-1">
                Certificado actual vigente hasta {{ formatDate(credentials.cert_expires_at) }}. Carga uno solo si lo vas a reemplazar.
              </small>
              <input
                type="file"
                accept=".pfx,.p12"
                class="block w-full text-sm text-gray-700 file:mr-3 file:py-2 file:px-4 file:rounded file:border-0 file:bg-primary file:text-white hover:file:opacity-90"
                @change="onCertificateSelected"
              />
              <small v-if="certFileName" class="text-gray-500">{{ certFileName }}</small>
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Contraseña del certificado</label>
              <Password v-model="form.cert_password" class="w-full" :feedback="false" toggleMask />
            </div>

            <div class="flex items-center gap-3">
              <Button
                label="Verificar certificado"
                icon="pi pi-search"
                outlined
                :disabled="!form.certificado || inspecting"
                :loading="inspecting"
                @click="inspectCertificate"
              />
              <span v-if="certInfo" class="text-sm text-green-700">
                <i class="pi pi-check-circle"></i>
                {{ certInfo.subject }} · vence {{ formatDate(certInfo.valido_hasta) }}
              </span>
            </div>
            <small class="text-gray-500 block">
              Verificarlo acá evita descubrir que está vencido o que la contraseña
              no es la correcta recién al emitir tu primera venta.
            </small>
            <div v-if="isConfigured" class="flex justify-end">
              <Button
                label="Guardar clave SOL y certificado"
                icon="pi pi-save"
                outlined
                :disabled="!form.sol_pass && !form.certificado"
                :loading="billingStore.isSaving"
                @click="guardarPaso(2)"
              />
            </div>
          </div>
        </template>
      </Card>

      <!-- Paso 3: series y ambiente -->
      <Card v-show="paso === 3">
        <template #title>
          <div class="flex items-center gap-2">
            <i class="pi pi-hashtag text-primary"></i>
            <span>Series y ambiente</span>
          </div>
        </template>
        <template #content>
          <div class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Serie de factura</label>
                <InputText v-model="form.serie_factura" class="w-full" placeholder="F001" maxlength="4" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Serie de boleta</label>
                <InputText v-model="form.serie_boleta" class="w-full" placeholder="B001" maxlength="4" />
              </div>
            </div>
            <small class="text-gray-500 block">
              La numeración de cada serie la lleva el servicio de emisión, así que no
              tienes que escribir el correlativo ni mantenerlo al día.
            </small>

            <Divider />

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">Ambiente</label>
              <div class="flex items-center gap-6">
                <div class="flex items-center gap-2">
                  <RadioButton v-model="form.environment" inputId="amb-beta" value="beta" />
                  <label for="amb-beta" class="text-sm">Pruebas (beta)</label>
                </div>
                <div class="flex items-center gap-2">
                  <RadioButton v-model="form.environment" inputId="amb-prod" value="produccion" />
                  <label for="amb-prod" class="text-sm">Producción</label>
                </div>
              </div>
              <small class="text-gray-500 block mt-1">
                En pruebas los comprobantes no tienen validez tributaria. Cambia a
                producción cuando hayas verificado que todo sale bien.
              </small>
            </div>

            <!-- Ya configurada, el interruptor vive arriba, a la vista, y se guarda
                 solo. Acá queda para el alta, donde se guarda con el resto. -->
            <template v-if="!isConfigured">
              <Divider />

              <div class="flex items-center gap-3">
                <InputSwitch v-model="autoEmission" inputId="auto" />
                <label for="auto" class="text-sm">Emitir automáticamente al confirmarse el pago</label>
              </div>
            </template>
          </div>
        </template>
      </Card>

      <!-- Navegación -->
      <div class="flex items-center justify-between">
        <Button label="Atrás" icon="pi pi-arrow-left" text :disabled="paso === 1" @click="paso--" />
        <div class="flex items-center gap-2">
          <Button v-if="paso < 3" label="Siguiente" icon="pi pi-arrow-right" iconPos="right" @click="siguiente" />
          <Button
            v-else
            :label="isConfigured ? 'Guardar cambios' : 'Activar facturación'"
            icon="pi pi-check"
            :loading="billingStore.isSaving"
            @click="save"
          />
        </div>
      </div>
      </template>
    </div>

    <!-- Panel lateral -->
    <div v-if="!loaded || isAvailable" class="space-y-6">
      <Card>
        <template #title>Cómo funciona</template>
        <template #content>
          <p class="text-sm text-gray-600">
            Emites directo a SUNAT, sin contratar un proveedor externo. Está pensado
            para empresas que facturan menos de <strong>S/ 1 260 000</strong> al año,
            que es hasta donde SUNAT permite usar el certificado digital gratuito.
          </p>
          <p class="text-sm text-gray-600 mt-3">
            Tu clave SOL y tu certificado se guardan cifrados en el servicio de
            emisión. MiTienda no los almacena.
          </p>
        </template>
      </Card>

      <Card v-if="isConfigured">
        <template #title>Estado</template>
        <template #content>
          <dl class="text-sm space-y-2">
            <div class="flex justify-between">
              <dt class="text-gray-500">RUC</dt>
              <dd class="font-medium">{{ credentials?.ruc_emisor || '—' }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-gray-500">Ambiente</dt>
              <dd class="font-medium">{{ credentials?.environment === 'produccion' ? 'Producción' : 'Pruebas' }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-gray-500">Certificado vence</dt>
              <dd class="font-medium">{{ formatDate(credentials?.cert_expires_at) }}</dd>
            </div>
          </dl>
          <Divider />
          <div class="flex flex-col gap-2">
            <Button
              label="Probar configuración"
              icon="pi pi-bolt"
              outlined
              :loading="probando"
              @click="probarConfiguracion"
            />
            <!-- Dos pruebas distintas: "Servicio" no sale de MiTienda; "Clave SOL"
                 pregunta a SUNAT. Un "conexión correcta" solo no garantiza que
                 se pueda emitir (Dental Bach: servicio OK y SUNAT con 0111). -->
            <ul v-if="prueba" class="text-sm space-y-2 mt-1">
              <li class="flex gap-2" :class="prueba.servicio.ok ? 'text-green-700' : 'text-red-700'">
                <i :class="prueba.servicio.ok ? 'pi pi-check-circle' : 'pi pi-times-circle'" class="mt-0.5"></i>
                <span><strong>Servicio de facturación:</strong> {{ prueba.servicio.texto }}</span>
              </li>
              <li class="flex gap-2" :class="prueba.sol.clase">
                <i :class="prueba.sol.ok ? 'pi pi-check-circle' : 'pi pi-times-circle'" class="mt-0.5"></i>
                <span><strong>Clave SOL ante SUNAT:</strong> {{ prueba.sol.texto }}</span>
              </li>
            </ul>
            <Button label="Eliminar configuración" icon="pi pi-trash" severity="danger" text @click="confirmDelete" />
          </div>
        </template>
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useBillingStore } from '@/stores/billing.store'
import { billingApi } from '@/api/billing.api'
import type { RucLookupResult } from '@/types/billing.types'
import { useConfirm } from 'primevue/useconfirm'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Divider from 'primevue/divider'
import InputSwitch from 'primevue/inputswitch'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Password from 'primevue/password'
import RadioButton from 'primevue/radiobutton'
import Steps from 'primevue/steps'

const billingStore = useBillingStore()
const confirm = useConfirm()

const paso = ref(1)
const pasos = [
  { label: 'Empresa' },
  { label: 'SOL y certificado' },
  { label: 'Series' },
]

const inspecting = ref(false)
const certInfo = ref<any>(null)
const certFileName = ref('')

const form = reactive({
  ruc_emisor: '',
  razon_social: '',
  nombre_comercial: '',
  direccion: '',
  // Sin default: un 150101 precargado se guardaba sin que nadie lo mirara.
  ubigeo: '',
  departamento: '',
  provincia: '',
  distrito: '',
  sol_user: '',
  sol_pass: '',
  certificado: '',
  cert_password: '',
  serie_factura: 'F001',
  serie_boleta: 'B001',
  environment: 'beta',
  blocked: true, // blocked = true significa auto-emisión APAGADA
})

const loaded = ref(false)
const isAvailable = computed(() => billingStore.sunatConfig?.available !== false)
const isConfigured = computed(() => billingStore.sunatConfig?.configured || false)
const credentials = computed(() => billingStore.sunatConfig?.credentials || null)

const autoEmission = computed({
  get: () => !form.blocked,
  set: (v: boolean) => { form.blocked = !v },
})

/** Avisa antes de que el CDT caduque: dura un año y al vencer deja de emitir. */
const certWarning = computed(() => {
  const vence = credentials.value?.cert_expires_at
  if (!vence) return ''
  const dias = Math.ceil((new Date(vence).getTime() - Date.now()) / 86_400_000)
  if (dias < 0) return 'Tu certificado digital venció. No podrás emitir hasta renovarlo en SUNAT y volver a cargarlo acá.'
  if (dias <= 30) return `Tu certificado digital vence en ${dias} día${dias === 1 ? '' : 's'}. Renuévalo en SUNAT y vuelve a cargarlo para no quedarte sin emitir.`
  return ''
})

function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-PE')
}

onMounted(async () => {
  await billingStore.fetchSunatConfig()
  loaded.value = true
  const creds = billingStore.sunatConfig?.credentials
  if (creds) {
    form.ruc_emisor = creds.ruc_emisor || ''
    form.serie_factura = creds.serie_factura || 'F001'
    form.serie_boleta = creds.serie_boleta || 'B001'
    form.environment = creds.environment || 'beta'
    form.blocked = billingStore.sunatConfig?.blocked ?? true
  }

  // Razón social, domicilio y usuario SOL viven solo en el microservicio; la
  // API los trae de allá. Sin esto el formulario se abría vacío y guardar
  // pisaba los datos registrados. La clave SOL y el certificado nunca vuelven.
  const company = billingStore.sunatConfig?.company
  if (company) {
    form.ruc_emisor = company.ruc || form.ruc_emisor
    form.razon_social = company.razon_social || ''
    form.nombre_comercial = company.nombre_comercial || ''
    form.direccion = company.direccion || ''
    form.ubigeo = company.ubigeo || form.ubigeo
    form.departamento = company.departamento || ''
    form.provincia = company.provincia || ''
    form.distrito = company.distrito || ''
    form.sol_user = company.sol_user || ''
  }

  // Empresa sin registrar: arrancar con lo que la tienda ya tiene en su ficha
  // y completar el resto desde SUNAT.
  const defaults = billingStore.sunatConfig?.store_defaults
  if (!isConfigured.value && defaults) {
    form.ruc_emisor = form.ruc_emisor || defaults.ruc || ''
    form.razon_social = form.razon_social || defaults.razon_social || ''
  }
  if (!isConfigured.value && /^\d{11}$/.test(form.ruc_emisor)) {
    await consultarRuc(false)
  }
  rucListo.value = true
})

// ---------- Consulta del RUC a SUNAT (Decolecta) ----------

const consultandoRuc = ref(false)
const rucListo = ref(false)
const rucConsultado = ref('')
const rucAviso = ref<{ severity: 'warn' | 'error' | 'success'; texto: string } | null>(null)

type CampoFiscal = 'razon_social' | 'direccion' | 'ubigeo' | 'departamento' | 'provincia' | 'distrito'
const ETIQUETAS: Record<CampoFiscal, string> = {
  razon_social: 'Razón social',
  direccion: 'Domicilio fiscal',
  ubigeo: 'Ubigeo',
  departamento: 'Departamento',
  provincia: 'Provincia',
  distrito: 'Distrito',
}
const rucDiferencias = ref<{ campo: CampoFiscal; etiqueta: string; sunat: string }[]>([])

/**
 * Trae la ficha RUC y llena el paso 1.
 *
 * Sin empresa registrada, SUNAT manda: se pisa todo, incluida la razón social
 * que vino de la tienda (suele ser el nombre comercial). Con empresa ya
 * registrada solo se llenan los vacíos; lo que difiere se ofrece aparte para
 * no cambiar en silencio datos con los que ya se emite.
 */
async function consultarRuc(manual: boolean) {
  const ruc = form.ruc_emisor.trim()
  if (!/^\d{11}$/.test(ruc)) return

  consultandoRuc.value = true
  rucAviso.value = null
  rucDiferencias.value = []
  try {
    const response = await billingApi.lookupDocument(ruc, 'ruc')
    const data = response.data as RucLookupResult | undefined
    if (!response.success || !data?.razonSocial) {
      rucAviso.value = { severity: 'warn', texto: 'SUNAT no devolvió datos para ese RUC. Completa los campos a mano.' }
      return
    }
    rucConsultado.value = ruc

    const sunat: Record<CampoFiscal, string> = {
      razon_social: (data.razonSocial || '').trim(),
      direccion: (data.direccion || '').trim(),
      ubigeo: (data.ubigeo || '').replace(/\D/g, ''),
      departamento: (data.departamento || '').trim(),
      provincia: (data.provincia || '').trim(),
      distrito: (data.distrito || '').trim(),
    }

    for (const campo of Object.keys(sunat) as CampoFiscal[]) {
      const valor = sunat[campo]
      if (!valor) continue
      if (!isConfigured.value || !form[campo].trim()) {
        form[campo] = valor
      } else if (form[campo].trim().toUpperCase() !== valor.toUpperCase()) {
        rucDiferencias.value.push({ campo, etiqueta: ETIQUETAS[campo], sunat: valor })
      }
    }

    const estado = (data.estado || '').toUpperCase()
    const condicion = (data.condicion || '').toUpperCase()
    if (estado && estado !== 'ACTIVO') {
      rucAviso.value = { severity: 'error', texto: `SUNAT reporta este RUC como ${estado}. No podrás emitir comprobantes con él.` }
    } else if (condicion && condicion !== 'HABIDO') {
      rucAviso.value = { severity: 'warn', texto: `SUNAT reporta este RUC como ${condicion}. Revisa tu situación antes de emitir.` }
    } else if (!sunat.ubigeo) {
      rucAviso.value = { severity: 'warn', texto: 'SUNAT no informó el ubigeo de este RUC. Complétalo a mano.' }
    } else if (manual && !rucDiferencias.value.length) {
      rucAviso.value = { severity: 'success', texto: `Datos de ${sunat.razon_social} cargados desde SUNAT.` }
    }
  } catch (err: any) {
    const mensaje = err?.response?.data?.messages?.error || err?.response?.data?.message
    rucAviso.value = {
      severity: 'warn',
      texto: mensaje
        ? `${mensaje}. Completa los campos a mano.`
        : 'No pudimos consultar SUNAT en este momento. Completa los campos a mano.',
    }
  } finally {
    consultandoRuc.value = false
  }
}

function aplicarDiferencias() {
  for (const d of rucDiferencias.value) form[d.campo] = d.sunat
  rucDiferencias.value = []
}

// Al terminar de tipear un RUC nuevo se consulta solo; el botón queda para
// reintentar o para traer los datos de un RUC ya registrado.
watch(() => form.ruc_emisor, (ruc) => {
  if (!rucListo.value || consultandoRuc.value) return
  if (/^\d{11}$/.test(ruc) && ruc !== rucConsultado.value) consultarRuc(false)
})

function onCertificateSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return

  certFileName.value = file.name
  certInfo.value = null

  const reader = new FileReader()
  reader.onload = () => {
    // El resultado viene como data URL; al backend va solo el base64.
    const result = String(reader.result || '')
    form.certificado = result.includes(',') ? result.split(',')[1] : result
  }
  reader.onerror = () => {
    billingStore.error = 'No se pudo leer el archivo del certificado'
  }
  reader.readAsDataURL(file)
}

const verifyingSol = ref(false)
const solCheck = ref<{ estado: string; code?: string; mensaje: string } | null>(null)

const solCheckTexto = computed(() => {
  const r = solCheck.value
  if (!r) return ''
  switch (r.estado) {
    case 'ok':
      return 'La clave SOL funciona y tiene permiso para enviar comprobantes.'
    case 'credenciales_invalidas':
      return `SUNAT no reconoce el usuario o la clave SOL. Revísalos. (${r.code})`
    case 'sin_perfil':
      return 'La clave es correcta, pero SUNAT no permite enviar comprobantes con ella (0111). ' +
        'Revisa los permisos del usuario secundario, la afiliación al SEE – Del Contribuyente y que no tengas un OSE vigente.'
    case 'sin_respuesta':
      return 'SUNAT no respondió. Intenta de nuevo en unos minutos.'
    default:
      return `SUNAT respondió algo inesperado: ${r.mensaje}`
  }
})

const solCheckClass = computed(() => {
  switch (solCheck.value?.estado) {
    case 'ok': return 'text-green-700'
    case 'sin_respuesta':
    case 'indeterminado': return 'text-amber-700'
    default: return 'text-red-700'
  }
})

async function verificarSol() {
  verifyingSol.value = true
  solCheck.value = null
  const result = await billingStore.verifySunatSol({
    ruc_emisor: form.ruc_emisor,
    sol_user: form.sol_user,
    sol_pass: form.sol_pass || undefined,
    environment: form.environment,
  })
  verifyingSol.value = false
  if (result.success) {
    solCheck.value = result.data
  }
}

async function inspectCertificate() {
  inspecting.value = true
  certInfo.value = null
  const result = await billingStore.inspectSunatCertificate(form.certificado, form.cert_password)
  inspecting.value = false
  if (result.success) {
    certInfo.value = result.data
  }
}

function siguiente() {
  if (paso.value === 1) {
    if (!/^\d{11}$/.test(form.ruc_emisor)) {
      billingStore.error = 'El RUC debe tener 11 dígitos'
      return
    }
    if (!form.razon_social.trim()) {
      billingStore.error = 'La razón social es obligatoria'
      return
    }
  }
  if (paso.value === 1 && !/^\d{6}$/.test(form.ubigeo.trim())) {
    billingStore.error = 'El ubigeo debe tener 6 dígitos'
    return
  }
  if (paso.value === 2) {
    // Con la empresa registrada, la clave SOL vacía conserva la actual.
    if (!form.sol_user || (!form.sol_pass && !isConfigured.value)) {
      billingStore.error = 'El usuario y la clave SOL son obligatorios'
      return
    }
    if (!form.certificado && !isConfigured.value) {
      billingStore.error = 'Carga tu certificado digital'
      return
    }
  }
  billingStore.clearMessages()
  paso.value++
}

/**
 * Guarda solo un paso, con la empresa ya registrada. La API manda al servicio
 * de facturación únicamente lo que llega: corregir el domicilio no exige
 * volver a cargar la clave SOL ni el certificado.
 */
async function guardarPaso(n: 1 | 2) {
  let datos: Record<string, string>
  if (n === 1) {
    if (!form.razon_social.trim()) {
      billingStore.error = 'La razón social es obligatoria'
      return
    }
    if (!/^\d{6}$/.test(form.ubigeo.trim())) {
      billingStore.error = 'El ubigeo debe tener 6 dígitos'
      return
    }
    datos = {
      razon_social: form.razon_social,
      nombre_comercial: form.nombre_comercial,
      direccion: form.direccion,
      ubigeo: form.ubigeo.trim(),
      departamento: form.departamento,
      provincia: form.provincia,
      distrito: form.distrito,
    }
  } else {
    if (form.sol_pass && !form.sol_user) {
      billingStore.error = 'Falta el usuario SOL'
      return
    }
    datos = {
      sol_user: form.sol_user,
      sol_pass: form.sol_pass,
      certificado: form.certificado,
      cert_password: form.cert_password,
    }
  }

  const result = await billingStore.saveSunatCompany(datos, true)
  if (result.success && n === 2) {
    // Los secretos no se guardan en el navegador una vez enviados.
    form.sol_pass = ''
    form.certificado = ''
    form.cert_password = ''
    certFileName.value = ''
    certInfo.value = null
  }
}

const guardandoAuto = ref(false)

/** Se guarda solo el interruptor: no exige pasar por el asistente. */
async function cambiarEmisionAutomatica(activa: boolean) {
  const anterior = form.blocked
  form.blocked = !activa
  guardandoAuto.value = true
  const result = await billingStore.saveSunatCompany({ blocked: !activa }, true)
  guardandoAuto.value = false
  if (result.success) {
    billingStore.successMessage = activa
      ? 'Emisión automática activada'
      : 'Emisión automática apagada: emite los comprobantes a mano desde cada pedido'
  } else {
    form.blocked = anterior
  }
}

async function save() {
  const result = await billingStore.saveSunatCompany({ ...form }, isConfigured.value)
  if (result.success) {
    paso.value = 3
  }
}

const probando = ref(false)
const prueba = ref<{
  servicio: { ok: boolean; texto: string }
  sol: { ok: boolean; texto: string; clase: string }
} | null>(null)

/**
 * Corre las dos pruebas y muestra cada resultado por separado:
 *  1. Servicio de facturación: MiTienda llega al servicio y el token sirve.
 *     No consulta a SUNAT.
 *  2. Clave SOL ante SUNAT: con la clave guardada, sin emitir ni gastar
 *     números de la serie.
 */
async function probarConfiguracion() {
  probando.value = true
  prueba.value = null
  billingStore.clearMessages()

  const servicio = await billingStore.testSunatConnection()
  const resServicio = servicio.success
    ? {
        ok: true,
        texto: `funciona. ${servicio.data?.razon_social || ''} en ${servicio.data?.environment === 'produccion' ? 'producción' : 'pruebas'}.`,
      }
    : { ok: false, texto: servicio.error || 'no responde.' }

  // Sin clave escrita, la API prueba la que está guardada.
  const sol = await billingStore.verifySunatSol({ environment: credentials.value?.environment })
  let resSol: { ok: boolean; texto: string; clase: string }
  if (sol.success) {
    solCheck.value = sol.data
    resSol = { ok: sol.data.estado === 'ok', texto: solCheckTexto.value, clase: solCheckClass.value }
  } else {
    resSol = { ok: false, texto: sol.error || 'no se pudo verificar.', clase: 'text-red-700' }
  }

  // Los resultados van en la tarjeta; no duplicarlos en el aviso general.
  billingStore.clearMessages()
  prueba.value = { servicio: resServicio, sol: resSol }
  probando.value = false
}

function confirmDelete() {
  confirm.require({
    message: 'Se eliminará la configuración de esta tienda. Los comprobantes ya emitidos se conservan.',
    header: 'Eliminar configuración',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: async () => {
      await billingStore.deleteSunatConfig()
    },
  })
}
</script>
