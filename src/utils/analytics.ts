import posthog from 'posthog-js'

/**
 * Evento de PostHog. No hace nada si PostHog no se inicializó (sin token
 * configurado) y nunca debe romper la acción del usuario.
 * Sin PII en `props`: email/nombre van a la persona vía identify().
 */
export function trackEvent(event: string, props?: Record<string, unknown>): void {
  try {
    if (!posthog.__loaded) return
    posthog.capture(event, props)
  } catch {
    /* la analítica nunca interrumpe el flujo */
  }
}

type LogAttrs = Parameters<typeof posthog.logger.info>[1]

/**
 * Logs de PostHog (OTLP vía posthog.logger). Logger dedicado: solo se exportan
 * las líneas que se emiten con estas funciones, no los console.* de la app.
 * Sin PII, secretos ni cuerpos de request en `attrs`. No hace nada sin token y
 * nunca debe romper ni retrasar la acción del usuario.
 */
export function logInfo(message: string, attrs?: LogAttrs): void {
  try {
    if (!posthog.__loaded) return
    posthog.logger.info(message, attrs)
  } catch {
    /* los logs nunca interrumpen el flujo */
  }
}

export function logError(message: string, attrs?: LogAttrs): void {
  try {
    if (!posthog.__loaded) return
    posthog.logger.error(message, attrs)
  } catch {
    /* los logs nunca interrumpen el flujo */
  }
}

/** Id para `$ai_session_id` / `$ai_trace_id` (solo letras, números y - _). */
export function newAiId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  }
}

/**
 * AI Observability: captura manual de `$ai_generation` (las llamadas al LLM van
 * por un proxy propio vía fetch, sin SDK de proveedor que envolver). Los
 * `$ai_*` llevan el texto del prompt/respuesta a propósito. No hace nada sin
 * token y nunca debe romper ni retrasar la llamada al LLM.
 */
export function trackAiGeneration(props: Record<string, unknown>): void {
  try {
    if (!posthog.__loaded) return
    posthog.capture('$ai_generation', props)
  } catch {
    /* la analítica nunca interrumpe el flujo */
  }
}

/**
 * Sesiones que NO son de un comercio real: un superadmin/soporte (con o sin
 * impersonación) contaminaría embudos, retención y grabaciones de la tienda
 * que está mirando. Se lee de localStorage en cada evento porque la
 * impersonación entra y sale sin recargar la app.
 */
export function isAnalyticsSuppressed(): boolean {
  try {
    if (localStorage.getItem('impersonation_context')) return true
    const raw = localStorage.getItem('superadmin_info')
    if (raw) {
      const info = JSON.parse(raw)
      if (info?.is_superadmin || info?.can_support) return true
    }
  } catch {
    /* localStorage corrupto o inaccesible: no suprimir */
  }
  return false
}

/**
 * Pantallas con datos de compradores (nombre, dirección, teléfono): no se
 * graban en Session Replay. Los eventos sí se envían.
 */
const REPLAY_BLOCKED_PATHS = [
  /^\/orders(\/|$)/,
  /^\/customers(\/|$)/,
  /^\/complaints(\/|$)/,
  /^\/reports\/orders(\/|$)/,
  /\/abandoned-carts(\/|$)/,
  /^\/pos(\/|$)/,
]

export function isReplayBlockedPath(path: string): boolean {
  return REPLAY_BLOCKED_PATHS.some((re) => re.test(path))
}

/**
 * `before_send` de posthog.init: descarta todo lo de superadmin/soporte y las
 * grabaciones tomadas en pantallas con datos de compradores (cubre la carrera
 * en que el grabador arranca después del guard del router).
 */
export function analyticsBeforeSend<T extends { event: string } | null>(ev: T): T | null {
  if (!ev) return ev
  if (isAnalyticsSuppressed()) return null
  if (ev.event === '$snapshot' && isReplayBlockedPath(window.location.pathname)) return null
  return ev
}

let replayPausedByUs = false

/**
 * Pausa/reanuda la grabación al entrar/salir de una pantalla bloqueada. Solo
 * reanuda lo que pausó (no enciende el replay si el proyecto lo tiene apagado
 * o el muestreo lo descartó). `stopSessionRecording` envía lo acumulado antes
 * de parar, así que se llama ANTES de renderizar la pantalla bloqueada.
 */
export function syncReplayForPath(path: string): void {
  try {
    if (!posthog.__loaded) return
    if (isReplayBlockedPath(path)) {
      if (!replayPausedByUs && posthog.sessionRecordingStarted()) {
        posthog.stopSessionRecording()
        replayPausedByUs = true
      }
    } else if (replayPausedByUs) {
      posthog.startSessionRecording()
      replayPausedByUs = false
    }
  } catch {
    /* la analítica nunca interrumpe el flujo */
  }
}
