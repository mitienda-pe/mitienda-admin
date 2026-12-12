<script setup lang="ts">
/**
 * Historial de conversaciones del cliente con Darwin AI: fecha, tema y
 * sentimiento, y las ventas que originó cada una.
 *
 * Solo se monta si hay conversaciones: en una tienda sin Darwin no aparece.
 */
import Card from 'primevue/card'
import { AppBadge } from '@/components/ui'
import { useFormatters } from '@/composables/useFormatters'
import { DARWIN_SENTIMENT, darwinTopicLabel, type DarwinConversation } from '@/types/darwin.types'

defineProps<{ conversations: DarwinConversation[] }>()

const { formatDateTime } = useFormatters()
</script>

<template>
  <Card>
    <template #title>
      <div class="flex items-center gap-2">
        <i class="pi pi-whatsapp text-primary"></i>
        Conversaciones con Darwin AI
      </div>
    </template>
    <template #content>
      <ul class="divide-y divide-gray-100">
        <li v-for="c in conversations" :key="c.session_id" class="py-3 first:pt-0 last:pb-0 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-semibold text-gray-900">
              {{ c.date ? formatDateTime(c.date) : 'Sin fecha' }}
            </p>
            <span v-if="c.channel" class="text-xs text-gray-500">{{ c.channel_name || c.channel }}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <AppBadge :label="darwinTopicLabel(c.topic)" variant="neutral" size="small" />
            <AppBadge
              v-if="c.sentiment && DARWIN_SENTIMENT[c.sentiment]"
              :label="DARWIN_SENTIMENT[c.sentiment].label"
              :variant="DARWIN_SENTIMENT[c.sentiment].variant"
              size="small"
            />
          </div>
          <p v-if="c.interest" class="text-sm text-gray-600">Interés: {{ c.interest }}</p>
          <div v-if="c.orders.length" class="flex flex-wrap gap-2 pt-1">
            <router-link
              v-for="o in c.orders"
              :key="o.order_id"
              :to="{ name: 'OrderDetail', params: { id: o.order_id } }"
              class="text-xs text-primary hover:underline"
            >
              Venta #{{ o.order_id }} ({{ o.type }})
            </router-link>
          </div>
        </li>
      </ul>
    </template>
  </Card>
</template>
