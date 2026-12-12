<script setup lang="ts">
/**
 * "Crear con IA" en Nuevo producto: el comerciante describe el producto en una
 * frase y la IA propone nombre, descripción corta y precio. Solo llena el
 * formulario; guardar sigue siendo del comerciante.
 */
import { ref, onMounted } from 'vue'
import Textarea from 'primevue/textarea'
import AppButton from '@/components/ui/AppButton.vue'
import { useLlmProxy } from '@/composables/useLlmProxy'
import { AI_BUTTON_IDS } from '@/config/ai-buttons.config'
import { AI_PRODUCT_SYSTEM_PROMPT, parseAiProductDraft, type AiProductDraft } from '@/utils/aiProductDraft'

const props = defineProps<{ autofocus?: boolean }>()
const emit = defineEmits<{ draft: [AiProductDraft] }>()

const { generate, loading } = useLlmProxy()
const prompt = ref('')
const error = ref<string | null>(null)
const filled = ref(false)

const EXAMPLES = [
  'Polo oversize de algodón, color negro, tallas S a XL, S/ 59',
  'Torta de chocolate para 12 personas con relleno de fudge, 85 soles',
  'Clase de yoga online de 1 hora por Zoom',
]

onMounted(() => {
  if (props.autofocus) {
    document.getElementById('ai-product-prompt')?.focus()
  }
})

async function run() {
  const text = prompt.value.trim()
  if (text.length < 3 || loading.value) return
  error.value = null
  try {
    const answer = await generate({
      systemPrompt: AI_PRODUCT_SYSTEM_PROMPT,
      userPrompt: text,
      temperature: 0.4,
      // Botón de la familia de productos (mismo tipo de uso: texto corto).
      // Para medir este flujo aparte, crear un botón propio en el LLM Proxy.
      buttonId: AI_BUTTON_IDS.product.shortDescription,
    })
    const draft = parseAiProductDraft(answer)
    if (!draft) {
      error.value = 'No pudimos armar el producto con esa descripción. Prueba contando qué es, cómo es y cuánto cuesta.'
      return
    }
    emit('draft', draft)
    filled.value = true
  } catch {
    error.value = 'La IA no respondió. Intenta de nuevo en un momento o llena el formulario a mano.'
  }
}
</script>

<template>
  <div class="rounded-lg border border-primary/30 bg-primary/5 p-4 mb-5">
    <div class="flex items-start gap-3">
      <i class="pi pi-sparkles text-primary text-xl mt-0.5" aria-hidden="true" />
      <div class="flex-1 min-w-0">
        <label for="ai-product-prompt" class="block font-semibold text-secondary">
          Crea tu producto con IA
        </label>
        <p class="text-sm text-secondary-500 mb-3">
          Cuéntanos qué vendes en una frase. Llenamos el nombre, la descripción y el precio; tú revisas y guardas.
        </p>
        <Textarea
          id="ai-product-prompt"
          v-model="prompt"
          rows="2"
          auto-resize
          class="w-full"
          :placeholder="`Ej: ${EXAMPLES[0]}`"
          :disabled="loading"
          @keydown.enter.exact.prevent="run"
        />
        <div class="flex flex-wrap items-center gap-2 mt-2">
          <AppButton
            :label="filled ? 'Volver a generar' : 'Generar producto'"
            icon="pi pi-sparkles"
            size="small"
            :loading="loading"
            :disabled="prompt.trim().length < 3"
            @click="run"
          />
          <span v-if="!filled && !prompt" class="text-xs text-secondary-400">
            Otros ejemplos:
            <button
              v-for="ex in EXAMPLES.slice(1)"
              :key="ex"
              type="button"
              class="text-primary hover:underline ml-1"
              @click="prompt = ex"
            >«{{ ex }}»</button>
          </span>
        </div>
        <p v-if="error" class="text-sm text-red-600 mt-2">{{ error }}</p>
        <p v-else-if="filled" class="text-sm text-green-700 mt-2">
          <i class="pi pi-check-circle mr-1" aria-hidden="true" />
          Listo: revisa los datos abajo, completa lo que falte y guarda. Después podrás subir las fotos.
        </p>
      </div>
    </div>
  </div>
</template>
