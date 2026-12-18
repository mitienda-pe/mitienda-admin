import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useAuthStore } from './auth.store'
import type { DeviceClass } from '@/utils/deviceClass'
import { onboardingApi } from '@/api/onboarding.api'
import { ONBOARDING_STEPS, type OnboardingStepDefinition } from '@/config/onboarding/steps'
import type {
  OnboardingEventKey,
  OnboardingProgress,
  OnboardingStepProgress
} from '@/types/onboarding.types'
import { trackEvent } from '@/utils/analytics'

/** Espera antes del único reintento de GET /onboarding/progress. */
export const PROGRESS_RETRY_DELAY_MS = 1500

export interface OnboardingChecklistStep extends OnboardingStepDefinition {
  done: boolean
  /** Recomendado (logo): se muestra pero no cuenta para el progreso. */
  optional: boolean
  meta: Record<string, unknown>
}

/**
 * Checklist "Configura tu tienda".
 *
 * El progreso lo calcula el API desde los datos reales de la tienda
 * (GET /onboarding/progress); lo que no deja rastro (link abierto, ocultar,
 * recorridos terminados) se guarda con POST /onboarding/events.
 *
 * Antes todo vivía en localStorage (`onboarding_<storeId>`) y un paso quedaba
 * "hecho" al terminar el recorrido guiado. De ese estado viejo solo se usa
 * `dismissedAt`, y solo si el API falla: así quien ya lo había ocultado no lo
 * ve reaparecer por un error de red.
 */
export const useOnboardingStore = defineStore('onboarding', () => {
  const progress = ref<OnboardingProgress | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const activeTourId = ref<string | null>(null)
  const legacyDismissedAt = ref<string | null>(null)

  let inFlight: Promise<void> | null = null

  const legacyStorageKey = computed(() => {
    const authStore = useAuthStore()
    const storeId = authStore.selectedStore?.id
    return storeId ? `onboarding_${storeId}` : null
  })

  const steps = computed<OnboardingChecklistStep[]>(() => {
    if (!progress.value) return []
    const byKey = new Map<string, OnboardingStepProgress>(progress.value.steps.map(s => [s.key, s]))
    return ONBOARDING_STEPS.flatMap(def => {
      const p = byKey.get(def.key)
      if (!p || !p.applicable) return []
      return [{ ...def, done: p.done, optional: !!p.optional, meta: p.meta ?? {} }]
    })
  })

  const requiredSteps = computed(() => steps.value.filter(s => !s.optional))
  const completedCount = computed(() => requiredSteps.value.filter(s => s.done).length)
  const totalCount = computed(() => requiredSteps.value.length)
  const isAllComplete = computed(
    () => totalCount.value > 0 && completedCount.value === totalCount.value
  )
  const percentage = computed(() =>
    totalCount.value ? Math.round((completedCount.value / totalCount.value) * 100) : 0
  )

  const isDismissed = computed(() =>
    progress.value ? !!progress.value.dismissed_at : !!legacyDismissedAt.value
  )

  const toursCompleted = computed(() => progress.value?.tours_completed ?? [])

  /** El recorrido de bienvenida se lanza solo si nunca se terminó ni se ocultó el checklist. */
  const shouldAutoStart = computed(
    () => !!progress.value && !isDismissed.value && !toursCompleted.value.includes('welcome-flow')
  )

  /** Lee del estado viejo de localStorage solo `dismissedAt` (respaldo si el API falla). */
  function restore() {
    // No toca `progress`: el layout llama esto DESPUÉS de que la vista hija
    // (dashboard) ya pidió el progreso, y lo pisaría.
    legacyDismissedAt.value = null
    if (!legacyStorageKey.value) return
    try {
      const saved = localStorage.getItem(legacyStorageKey.value)
      if (saved) legacyDismissedAt.value = JSON.parse(saved)?.dismissedAt ?? null
    } catch {
      legacyDismissedAt.value = null
    }
  }

  function fetchProgress(): Promise<void> {
    if (inFlight) return inFlight
    loading.value = true
    error.value = null
    inFlight = (async () => {
      try {
        // Un reintento callado antes de rendirse: casi todas las fallas son
        // cortes de red del lado del comercio (el request ni llega al API).
        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt > 0) await new Promise((r) => setTimeout(r, PROGRESS_RETRY_DELAY_MS))
          try {
            const res = await onboardingApi.getProgress()
            if (res.success && res.data) {
              progress.value = res.data
              error.value = null
              return
            }
            error.value = res.message || 'No se pudo cargar el progreso de tu tienda'
          } catch (e: any) {
            error.value = e?.response?.data?.message || 'No se pudo cargar el progreso de tu tienda'
          }
        }
      } finally {
        loading.value = false
        inFlight = null
      }
    })()
    return inFlight
  }

  /** Registra el evento en el API. Falla en silencio: es telemetría de progreso, no bloquea nada. */
  async function recordEvent(event: OnboardingEventKey): Promise<boolean> {
    try {
      const res = await onboardingApi.recordEvent(event)
      return !!res.success
    } catch (e) {
      console.warn('[onboarding] no se pudo registrar el evento', event, e)
      return false
    }
  }

  function markStepDone(key: OnboardingStepProgress['key'], meta: Record<string, unknown> = {}) {
    if (!progress.value) return
    const step = progress.value.steps.find(s => s.key === key)
    if (!step || step.done) return
    step.done = true
    step.meta = { ...step.meta, ...meta }
    progress.value.completed_count = progress.value.steps.filter(s => s.applicable && s.done).length
    progress.value.completed = progress.value.completed_count === progress.value.total
  }

  /**
   * Con qué clase de dispositivo se abrió el panel de esta tienda. Una vez por
   * sesión del navegador y tienda: el API guarda una fila por clase (primera y
   * última vez), que es lo que deja cruzar "subió productos" con "usa el
   * celular". El equipo de MiTienda entrando como la tienda no cuenta.
   */
  async function recordDevice(device: DeviceClass, storeId: number | string) {
    const key = `onboarding_device_${storeId}`
    try {
      if (sessionStorage.getItem(key) === device) return
      sessionStorage.setItem(key, device)
    } catch {
      /* sin sessionStorage: se registra igual (el API es idempotente) */
    }
    await recordEvent(`device:${device}`)
  }

  /** Cerró el recorrido antes del último paso. */
  async function abandonTour(tourId: string) {
    await recordEvent(`tour_abandoned:${tourId}`)
  }

  async function markStoreLinkOpened() {
    markStepDone('share_store', { opened_at: new Date().toISOString() })
    await recordEvent('store_link_opened')
  }

  async function dismiss() {
    const now = new Date().toISOString()
    if (progress.value) progress.value.dismissed_at = now
    legacyDismissedAt.value = now
    // Respaldo local por si el API falla ahora o en la próxima carga.
    if (legacyStorageKey.value) {
      try {
        const saved = JSON.parse(localStorage.getItem(legacyStorageKey.value) || '{}')
        localStorage.setItem(legacyStorageKey.value, JSON.stringify({ ...saved, dismissedAt: now }))
      } catch {
        /* almacenamiento no disponible: el API es la fuente */
      }
    }
    await recordEvent('dismissed')
  }

  /** "Mostrar de nuevo": vuelve a mostrar el checklist después de ocultarlo. */
  async function showAgain() {
    if (progress.value) progress.value.dismissed_at = null
    legacyDismissedAt.value = null
    if (legacyStorageKey.value) {
      try {
        const saved = JSON.parse(localStorage.getItem(legacyStorageKey.value) || '{}')
        delete saved.dismissedAt
        localStorage.setItem(legacyStorageKey.value, JSON.stringify(saved))
      } catch {
        /* almacenamiento no disponible: el API es la fuente */
      }
    }
    await recordEvent('restored')
  }

  async function completeTour(tourId: string) {
    if (progress.value && !progress.value.tours_completed.includes(tourId)) {
      progress.value.tours_completed = [...progress.value.tours_completed, tourId]
    }
    trackEvent('onboarding_tour_completed', { tour_id: tourId })
    await recordEvent(`tour_completed:${tourId}`)
  }

  function setActiveTour(tourId: string | null) {
    activeTourId.value = tourId
  }

  return {
    progress,
    loading,
    error,
    activeTourId,
    steps,
    completedCount,
    totalCount,
    isAllComplete,
    percentage,
    isDismissed,
    toursCompleted,
    shouldAutoStart,
    restore,
    fetchProgress,
    recordEvent,
    recordDevice,
    abandonTour,
    markStoreLinkOpened,
    dismiss,
    showAgain,
    completeTour,
    setActiveTour
  }
})
