<script setup lang="ts">
/**
 * Conversación de Darwin AI que originó la venta, en la ficha del pedido.
 *
 * Solo se monta si la venta está vinculada a Darwin (`order.darwin`): una venta
 * sin relación no muestra nada.
 */
import { computed } from 'vue'
import Card from 'primevue/card'
import { AppBadge } from '@/components/ui'
import { useFormatters } from '@/composables/useFormatters'
import {
  DARWIN_SENT_STATUS,
  DARWIN_SENTIMENT,
  darwinTopicLabel,
  type OrderDarwin,
} from '@/types/darwin.types'

const props = defineProps<{ darwin: OrderDarwin }>()

const { formatDateTime } = useFormatters()

const esAtribuida = computed(() => props.darwin.type === 'atribuida')

const explicacion = computed(() =>
  esAtribuida.value
    ? 'El cliente llegó desde un link que compartió el agente de Darwin.'
    : 'El cliente conversó con el agente de Darwin en los 7 días previos al pago.'
)

/** Campaña UTM, si no el anuncio de Meta; sin ninguno, la conversación fue orgánica. */
const origen = computed(() => {
  const o = props.darwin.origin
  if (o.utm_campaign) {
    return [o.utm_source, o.utm_campaign].filter(Boolean).join(' · ')
  }
  if (o.ad_title || o.ad_id) {
    return `Anuncio de Meta: ${o.ad_title || o.ad_id}`
  }
  return 'Orgánico (sin campaña)'
})

const sentimiento = computed(() =>
  props.darwin.sentiment ? DARWIN_SENTIMENT[props.darwin.sentiment] : undefined
)

const envio = computed(() => DARWIN_SENT_STATUS[props.darwin.sent.status] ?? DARWIN_SENT_STATUS.pendiente)
</script>

<template>
  <Card>
    <template #title>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <i class="pi pi-whatsapp text-primary"></i>
          Darwin AI
        </div>
        <AppBadge
          :label="esAtribuida ? 'Atribuida' : 'Asistida'"
          :variant="esAtribuida ? 'success' : 'info'"
          size="small"
        />
      </div>
    </template>
    <template #content>
      <div class="space-y-3 text-sm">
        <p class="text-gray-500">{{ explicacion }}</p>

        <div>
          <p class="text-gray-500 font-medium">Origen</p>
          <p class="text-gray-900">{{ origen }}</p>
        </div>

        <div v-if="darwin.channel || darwin.conversation_date">
          <p class="text-gray-500 font-medium">Conversación</p>
          <p class="text-gray-900">
            {{ [darwin.channel, darwin.conversation_date ? formatDateTime(darwin.conversation_date) : null].filter(Boolean).join(' · ') }}
          </p>
          <p v-if="darwin.stage" class="text-xs text-gray-500">Etapa: {{ darwin.stage }}</p>
        </div>

        <div v-if="darwin.interest">
          <p class="text-gray-500 font-medium">Interés</p>
          <p class="text-gray-900">{{ darwin.interest }}</p>
        </div>

        <div v-if="darwin.suggested_products">
          <p class="text-gray-500 font-medium">Productos sugeridos por la IA</p>
          <p class="text-gray-900 whitespace-pre-line">{{ darwin.suggested_products }}</p>
        </div>

        <div v-if="darwin.topic || sentimiento" class="flex flex-wrap items-center gap-2">
          <AppBadge v-if="darwin.topic" :label="darwinTopicLabel(darwin.topic)" variant="neutral" size="small" />
          <AppBadge v-if="sentimiento" :label="sentimiento.label" :variant="sentimiento.variant" size="small" />
        </div>

        <div class="pt-3 border-t border-gray-100">
          <AppBadge :label="envio.label" :variant="envio.variant" size="small" />
          <p v-if="darwin.sent.status === 'enviado' && darwin.sent.sent_at" class="text-xs text-gray-500 mt-1">
            {{ formatDateTime(darwin.sent.sent_at) }}
          </p>
          <p v-if="darwin.sent.error && darwin.sent.status !== 'enviado'" class="text-xs text-red-600 mt-1">
            {{ darwin.sent.error }}
          </p>
        </div>
      </div>
    </template>
  </Card>
</template>
