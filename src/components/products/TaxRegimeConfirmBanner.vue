<script setup lang="ts">
/**
 * Aviso único para las tiendas cuyo costo se convirtió a sin IGV el
 * 2026-12-14 y que todavía no dijeron si cobran IGV. Se responde aquí o en
 * Configuración > General; al responder desaparece.
 */
import { computed, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import AppButton from '@/components/ui/AppButton.vue'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { describeCostAdjustment } from '@/utils/taxRegime'
import { apiErrorMessage } from '@/utils/api-error'

const storeConfig = useStoreConfigStore()
const toast = useToast()
const saving = ref<boolean | null>(null)

const visible = computed(() => storeConfig.taxRegime?.requiere_confirmacion === true)
const tax = computed(() => storeConfig.taxLabel)

async function answer(cobra: boolean) {
  saving.value = cobra
  try {
    const ajustados = await storeConfig.setTaxRegime(cobra)
    toast.add({
      severity: 'success',
      summary: 'Listo',
      detail: describeCostAdjustment(cobra, ajustados, tax.value),
      life: 6000
    })
  } catch (e) {
    toast.add({
      severity: 'error',
      summary: 'No se pudo guardar',
      detail: apiErrorMessage(e, 'Inténtalo de nuevo'),
      life: 5000
    })
  } finally {
    saving.value = null
  }
}
</script>

<template>
  <div
    v-if="visible"
    class="rounded-lg border border-amber-200 bg-amber-50 p-4"
  >
    <p class="text-sm font-semibold text-gray-800">
      ¿Tu negocio cobra {{ tax }} en sus ventas?
    </p>
    <p class="text-sm text-gray-600 mt-1">
      Desde el 14 de diciembre el costo de tus productos se guarda sin {{ tax }} y la ganancia se
      calcula sobre la venta sin {{ tax }}, porque ese impuesto lo recuperas como crédito fiscal.
      Si no lo cobras<template v-if="storeConfig.isPeru"> (Nuevo RUS o sin RUC)</template> tampoco lo
      recuperas: dinos y volvemos a dejar tus costos como los tenías.
    </p>
    <div class="flex flex-wrap gap-2 mt-3">
      <AppButton
        size="small"
        :loading="saving === true"
        :disabled="saving !== null"
        @click="answer(true)"
      >
        Sí, cobro {{ tax }}<template v-if="storeConfig.isPeru"> (Régimen General, MYPE o RER)</template>
      </AppButton>
      <AppButton
        size="small"
        variant="outlined"
        :loading="saving === false"
        :disabled="saving !== null"
        @click="answer(false)"
      >
        {{ storeConfig.isPeru ? 'No (Nuevo RUS o sin RUC)' : `No cobro ${tax}` }}
      </AppButton>
    </div>
  </div>
</template>
