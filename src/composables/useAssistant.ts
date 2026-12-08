import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import { useAdminStore } from '@/stores/admin.store'
import { getDocSlugForRoute } from '@/config/help-docs.config'
import { useHelpDocs } from '@/composables/useHelpDocs'
import { assistantChangesApi, type PendingChange } from '@/api/assistant-changes.api'
import { assistantTurnsApi, type AssistantVote } from '@/api/assistant-turns.api'

/**
 * El asistente del panel: conversación con el agente del comerciante.
 *
 * Habla con el backend RAG, que a su vez consulta la API de MiTienda **con el
 * token de esta sesión**. Por eso el asistente solo puede ver la tienda que está
 * seleccionada: el aislamiento no depende de lo que le pidamos al modelo, sino de
 * que sus herramientas no acepten otra tienda que la del token.
 */

const ASSISTANT_URL = (
  import.meta.env.VITE_ASSISTANT_URL || 'https://rag.tiendabox.co'
).replace(/\/+$/, '')

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** Se está escribiendo ahora mismo. */
  streaming?: boolean
  /**
   * Id del turno en la bitácora del asistente, para el 👍/👎. Solo lo traen las
   * respuestas que terminaron y quedaron registradas.
   */
  turnoId?: string
  /** El voto del comerciante a esta respuesta. */
  feedback?: AssistantVote | null
  /** Se está guardando el voto. */
  voting?: boolean
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

// Estado a nivel de módulo: la conversación sobrevive a cerrar y abrir el panel.
const messages = ref<AssistantMessage[]>([])
const isLoading = ref(false)
const progressLabel = ref<string | null>(null)
const sessionId = ref(generateId())
const lastError = ref<string | null>(null)
const pendingChanges = ref<PendingChange[]>([])
const resolvingChange = ref<number | null>(null)
/** Sube cada vez que una pantalla pide abrir el asistente: el panel de ayuda lo mira para cambiar de pestaña. */
const focusRequests = ref(0)

export function useAssistant() {
  const route = useRoute()
  const authStore = useAuthStore()
  const adminStore = useAdminStore()

  const helpDocs = useHelpDocs()

  /**
   * Quién ve el asistente: toda tienda seleccionada (desde 2026-12-08; antes,
   * solo el equipo). El equipo lo sigue viendo al impersonar. El gasto lo acota
   * el tope diario por tienda del backend (mitienda-rag, merchant/cuota.ts).
   * Dejarlo detrás de una sola línea es lo que hace que apagarlo también sea
   * una sola línea.
   */
  const isAvailable = computed(
    () => !!authStore.selectedStore || authStore.isSuperAdmin || adminStore.isImpersonating
  )

  const hasConversation = computed(() => messages.value.length > 0)

  /**
   * En qué pantalla está el comerciante.
   *
   * El mismo mapa que usa el panel de ayuda para elegir el documento. Va como
   * contexto para que "¿por qué este no se sincronizó?" se entienda sin que haya
   * que explicar desde dónde se pregunta.
   */
  const currentScreen = computed(() => getDocSlugForRoute(route.path))

  /**
   * Qué dejó preparado el asistente y sigue esperando.
   *
   * Se consulta al abrir y después de cada respuesta: si el asistente acaba de
   * proponer algo, aparece sin que haya que recargar nada.
   */
  async function loadPendingChanges() {
    if (!isAvailable.value) return
    try {
      pendingChanges.value = await assistantChangesApi.list()
    } catch {
      // Que no se pueda leer la lista no debería romper la conversación.
      pendingChanges.value = []
    }
  }

  async function approveChange(cambioId: number) {
    resolvingChange.value = cambioId
    try {
      await assistantChangesApi.approve(cambioId)
      pendingChanges.value = pendingChanges.value.filter((c) => c.cambio_id !== cambioId)
    } catch (err: any) {
      lastError.value = err?.response?.data?.messages?.error || 'No se pudo aplicar el cambio.'
    } finally {
      resolvingChange.value = null
    }
  }

  async function rejectChange(cambioId: number) {
    resolvingChange.value = cambioId
    try {
      await assistantChangesApi.reject(cambioId)
      pendingChanges.value = pendingChanges.value.filter((c) => c.cambio_id !== cambioId)
    } catch {
      lastError.value = 'No se pudo descartar el cambio.'
    } finally {
      resolvingChange.value = null
    }
  }

  /**
   * Califica una respuesta. Un voto por turno; se puede cambiar y gana el último.
   *
   * Si falla, el voto vuelve a como estaba: un 👍 que se ve marcado pero no se
   * guardó engaña más que uno que no se marcó.
   */
  async function rate(messageId: string, valor: AssistantVote) {
    const msg = messages.value.find((m) => m.id === messageId)
    if (!msg?.turnoId || msg.voting || msg.feedback === valor) return

    const anterior = msg.feedback ?? null
    msg.feedback = valor
    msg.voting = true
    try {
      await assistantTurnsApi.vote(msg.turnoId, valor)
    } catch {
      msg.feedback = anterior
      lastError.value = 'No se pudo guardar tu calificación. Intenta de nuevo.'
    } finally {
      msg.voting = false
    }
  }

  function reset() {
    messages.value = []
    sessionId.value = generateId()
    progressLabel.value = null
    lastError.value = null
  }

  async function send(text: string) {
    const message = text.trim()
    if (!message || isLoading.value) return

    const token = authStore.accessToken || localStorage.getItem('access_token')
    if (!token) {
      lastError.value = 'Tu sesión expiró. Vuelve a entrar al panel.'
      return
    }

    messages.value.push({ id: generateId(), role: 'user', content: message })
    isLoading.value = true
    lastError.value = null

    const replyId = generateId()
    messages.value.push({ id: replyId, role: 'assistant', content: '', streaming: true })

    const actual = () => messages.value.find((m) => m.id === replyId)

    try {
      const response = await fetch(`${ASSISTANT_URL}/merchant/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message,
          session_id: sessionId.value,
          history: messages.value
            .filter((m) => !m.streaming)
            .slice(0, -1)
            .map((m) => ({ role: m.role, content: m.content })),
          screen: currentScreen.value,
        }),
      })

      if (response.status === 429) {
        messages.value = messages.value.filter((m) => m.id !== replyId)
        let motivo = 'Llegaste al límite de preguntas de hoy. Mañana se renueva.'
        try {
          const body = await response.json()
          if (typeof body?.error === 'string') motivo = body.error
        } catch {
          // sin cuerpo: queda el mensaje genérico
        }
        lastError.value = motivo
        return
      }

      if (response.status === 401) {
        messages.value = messages.value.filter((m) => m.id !== replyId)
        lastError.value = 'Tu sesión expiró. Vuelve a entrar al panel.'
        return
      }

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })

        // Los eventos van separados por una línea en blanco, y un fragmento de
        // red puede cortar a la mitad de uno: lo incompleto espera al siguiente.
        const bloques = buffer.split('\n\n')
        buffer = bloques.pop() ?? ''

        for (const bloque of bloques) {
          const linea = bloque.split('\n').find((l) => l.startsWith('data:'))
          if (!linea) continue

          let evento: any
          try {
            evento = JSON.parse(linea.slice(5).trim())
          } catch {
            continue
          }

          const msg = actual()
          if (!msg) continue

          switch (evento.type) {
            case 'progress':
              progressLabel.value = evento.label ?? null
              break
            case 'text_delta':
              progressLabel.value = null
              msg.content += evento.text ?? ''
              break
            case 'text_reset':
              // Escribió algo y después fue a consultar: era divagación.
              msg.content = ''
              break
            case 'done':
              if (evento.reply) msg.content = evento.reply
              if (typeof evento.turno_id === 'string') msg.turnoId = evento.turno_id
              msg.streaming = false
              break
            case 'error':
              msg.content = evento.message ?? 'No pude completar tu consulta.'
              msg.streaming = false
              break
          }
        }
      }

      const msg = actual()
      if (msg) msg.streaming = false

      // Puede haber quedado algo esperando aprobación.
      await loadPendingChanges()
    } catch (err) {
      console.error('[Asistente] Falló la consulta:', err)
      const msg = actual()
      if (msg && !msg.content) {
        messages.value = messages.value.filter((m) => m.id !== replyId)
        lastError.value = 'No pude conectarme al asistente. Intenta de nuevo.'
      } else if (msg) {
        msg.streaming = false
      }
    } finally {
      isLoading.value = false
      progressLabel.value = null
    }
  }

  /**
   * Abre el asistente desde una pantalla y le hace una pregunta.
   *
   * Lo usan los botones "Interpretar con IA": la pregunta lleva el período que
   * se ve en pantalla y el asistente consulta los datos por su cuenta, no toma
   * las cifras del navegador.
   */
  function ask(text: string) {
    if (!isAvailable.value) return
    helpDocs.open()
    focusRequests.value++
    void send(text)
  }

  return {
    messages,
    isLoading,
    progressLabel,
    lastError,
    isAvailable,
    hasConversation,
    currentScreen,
    send,
    ask,
    focusRequests,
    reset,
    rate,
    pendingChanges,
    resolvingChange,
    loadPendingChanges,
    approveChange,
    rejectChange,
  }
}
