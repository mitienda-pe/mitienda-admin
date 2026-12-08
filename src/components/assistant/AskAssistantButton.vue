<script setup lang="ts">
import { AppButton } from '@/components/ui'
import { useAssistant } from '@/composables/useAssistant'

/**
 * "Interpretar con IA": abre el asistente con una pregunta armada por la
 * pantalla (con el período que se está viendo). No le pasa cifras: el
 * asistente las consulta con sus herramientas, así la lectura es auditable y
 * se puede seguir preguntando.
 */
const props = withDefaults(
  defineProps<{
    prompt: string
    label?: string
    disabled?: boolean
  }>(),
  { label: 'Interpretar con IA', disabled: false }
)

const { isAvailable, isLoading, ask } = useAssistant()
</script>

<template>
  <AppButton
    v-if="isAvailable"
    :label="props.label"
    icon="pi pi-sparkles"
    variant="outlined"
    size="small"
    :disabled="props.disabled || isLoading"
    @click="ask(props.prompt)"
  />
</template>
