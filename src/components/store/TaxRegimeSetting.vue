<script setup lang="ts">
/**
 * ¿Cobras IGV en tus ventas? Se guarda al elegir (no va con el "Guardar" de la
 * página) porque mueve costos: el API devuelve o reaplica los que convirtió
 * la migración del 2026-12-14. Con facturación electrónica queda fijo en "sí".
 */
import { computed, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { describeCostAdjustment } from '@/utils/taxRegime'
import { apiErrorMessage } from '@/utils/api-error'

const storeConfig = useStoreConfigStore()
const toast = useToast()
const confirm = useConfirm()
const saving = ref(false)
// Un radio nativo queda marcado aunque se cancele: se redibuja con esta llave.
const renderKey = ref(0)

const tax = computed(() => storeConfig.taxLabel)
const locked = computed(() => storeConfig.taxRegime?.bloqueado_por_facturacion === true)
const declared = computed(() => storeConfig.taxRegime?.declarado === true)
const current = computed(() => storeConfig.chargesTax)

function choose(cobra: boolean) {
  if (locked.value || saving.value || (declared.value && cobra === current.value)) {
    renderKey.value++
    return
  }

  confirm.require({
    header: cobra ? `Cobro ${tax.value}` : `No cobro ${tax.value}`,
    message: cobra
      ? `Tus costos se manejarán sin ${tax.value} y la ganancia se calculará sobre la venta sin ${tax.value}. Los costos que convertimos el 14 de diciembre y no editaste vuelven a quedar sin ${tax.value}.`
      : `Tus costos se manejarán tal como los pagaste y la ganancia no descontará ${tax.value}. Los costos que convertimos a sin ${tax.value} el 14 de diciembre y no editaste vuelven a su valor anterior.`,
    acceptLabel: 'Confirmar',
    rejectLabel: 'Cancelar',
    accept: () => save(cobra),
    reject: () => renderKey.value++,
    onHide: () => renderKey.value++
  })
}

async function save(cobra: boolean) {
  saving.value = true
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
    saving.value = false
  }
}
</script>

<template>
  <div>
    <label class="block text-sm font-medium text-secondary-700 mb-1">
      ¿Cobras {{ tax }} en tus ventas?
    </label>
    <p class="text-xs text-gray-500 mb-3">
      Define cómo se guarda el costo de compra y cómo se calcula la ganancia. No cambia tus precios
      ni tus comprobantes.
    </p>
    <div
      :key="renderKey"
      class="space-y-2"
    >
      <label
        class="flex items-start gap-2"
        :class="locked ? 'cursor-not-allowed' : 'cursor-pointer'"
      >
        <input
          type="radio"
          name="cobra-igv"
          :checked="current"
          :disabled="locked || saving"
          class="mt-0.5 text-primary focus:ring-primary"
          @change="choose(true)"
        />
        <span class="text-sm text-gray-700">
          {{ storeConfig.isPeru ? 'Sí: Régimen General, MYPE Tributario o RER' : `Sí, cobro ${tax}` }}
          <span class="block text-xs text-gray-500">
            Recuperas el {{ tax }} de tus compras. Costo y ganancia van sin {{ tax }}.
          </span>
        </span>
      </label>
      <label
        class="flex items-start gap-2"
        :class="locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
      >
        <input
          type="radio"
          name="cobra-igv"
          :checked="!current"
          :disabled="locked || saving"
          class="mt-0.5 text-primary focus:ring-primary"
          @change="choose(false)"
        />
        <span class="text-sm text-gray-700">
          {{ storeConfig.isPeru ? 'No: Nuevo RUS o vendo sin RUC' : `No cobro ${tax}` }}
          <span class="block text-xs text-gray-500">
            El {{ tax }} que pagas es parte de tu costo. Costo y ganancia van tal como pagas y cobras.
          </span>
        </span>
      </label>
    </div>
    <p
      v-if="locked"
      class="text-xs text-gray-500 mt-2"
    >
      Tu tienda emite comprobantes electrónicos con {{ tax }}, así que esta opción queda en "Sí".
    </p>
    <p
      v-else-if="!declared"
      class="text-xs text-amber-700 mt-2"
    >
      Aún no lo indicaste: mientras tanto se asume que sí.
    </p>
  </div>
</template>
