/** Claves de los pasos del checklist "Configura tu tienda" (las define el API). */
export type OnboardingStepKey =
  | 'first_product'
  | 'payments'
  | 'shipping'
  | 'branding'
  | 'share_store'
  | 'choose_plan'

export interface OnboardingStepProgress {
  key: OnboardingStepKey
  done: boolean
  /** false = el paso no aplica a esta tienda (p. ej. elegir plan con un plan pagado). */
  applicable: boolean
  /** true = recomendado: no cuenta para el progreso ni para "completado". */
  optional?: boolean
  meta: Record<string, unknown>
}

/** GET /onboarding/progress */
export interface OnboardingProgress {
  steps: OnboardingStepProgress[]
  completed_count: number
  total: number
  completed: boolean
  dismissed_at: string | null
  tours_completed: string[]
}

/** Eventos que el API acepta en POST /onboarding/events. */
export type OnboardingEventKey =
  | 'store_link_opened'
  | 'dismissed'
  | 'restored'
  | `tour_completed:${string}`
  | `tour_abandoned:${string}`
  | `device:${'mobile' | 'tablet' | 'desktop'}`
