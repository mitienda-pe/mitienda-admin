import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { tenantResetPlugin } from './stores/plugins/tenant-reset'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import Tooltip from 'primevue/tooltip'
import * as Sentry from '@sentry/vue'
import posthog from 'posthog-js'

import App from './App.vue'
import router from './router'
import { brand } from './config/branding'
import { logInfo, analyticsBeforeSend } from './utils/analytics'

// PrimeVue styles
import 'primevue/resources/themes/lara-light-blue/theme.css'
import 'primeicons/primeicons.css'

// Custom styles
import './assets/styles/main.css'

// Onboarding tour styles
import 'driver.js/dist/driver.css'
import './assets/styles/onboarding.css'

const app = createApp(App)

// Sentry error tracking (production only)
const sentryDsn = import.meta.env.VITE_SENTRY_DSN
if (sentryDsn) {
  Sentry.init({
    app,
    dsn: sentryDsn,
    integrations: [
      Sentry.browserTracingIntegration({ router }),
    ],
    tracesSampleRate: 0.1,
    environment: import.meta.env.MODE,
    // No enviar PII por defecto (IP, cookies, datos de usuario)
    sendDefaultPii: false,
    // Scrubbing: nunca dejar que el token/cookies de sesión lleguen a Sentry.
    // Los tokens viven en localStorage + header Authorization; los borramos de
    // cualquier contexto de request antes de despachar el evento.
    beforeSend(event) {
      const headers = event.request?.headers as Record<string, string> | undefined
      if (headers) {
        for (const key of Object.keys(headers)) {
          if (/^(authorization|cookie|x-csrf-token)$/i.test(key)) {
            delete headers[key]
          }
        }
      }
      if (event.request?.cookies) delete event.request.cookies
      return event
    },
  })
}

// PostHog analytics. Si falta el token no se inicializa (nunca con un valor vacío).
const posthogToken = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim()
if (posthogToken) {
  posthog.init(posthogToken, {
    api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    // Fuera: superadmin/soporte/impersonación y grabaciones de pantallas con
    // datos de compradores (ver utils/analytics.ts).
    before_send: (ev) => analyticsBeforeSend(ev),
    // Logs: solo se exportan las líneas de posthog.logger (ver utils/analytics.ts);
    // captureConsoleLogs queda desactivado a propósito.
    logs: {
      serviceName: 'mitienda-backoffice',
      environment: import.meta.env.MODE,
    },
  })
  logInfo('backoffice app started', { mode: import.meta.env.MODE })
} else if (import.meta.env.DEV) {
  console.error(
    'VITE_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_PROJECT_TOKEN is configured',
  )
}

const pinia = createPinia()
pinia.use(tenantResetPlugin)
app.use(pinia)
app.use(router)
app.use(PrimeVue, { ripple: true })
app.use(ToastService)
app.use(ConfirmationService)
app.directive('tooltip', Tooltip)

app.config.errorHandler = (err, _instance, info) => {
  console.error('[Vue Error]', err, info)
  if (sentryDsn) {
    Sentry.captureException(err, { extra: { info } })
  }
  // Vue captura el error aquí y no llega a window.onerror: reportarlo a PostHog
  if (posthogToken) {
    posthog.captureException(err, { vue_info: info })
  }
}

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Unhandled Promise Rejection]', event.reason)
  if (sentryDsn) {
    Sentry.captureException(event.reason)
  }
})

// Catch stale module script errors that bypass router.onError
// (e.g., transitive imports from old chunks served as HTML after deploy)
window.addEventListener('error', (event) => {
  if (
    event.message?.includes('MIME type') ||
    event.message?.includes('Failed to fetch dynamically imported module') ||
    event.message?.includes('Importing a module script failed')
  ) {
    const reloadKey = 'chunk-reload:global'
    if (!sessionStorage.getItem(reloadKey)) {
      sessionStorage.setItem(reloadKey, '1')
      window.location.reload()
    }
  }
})

document.title = brand.title
app.mount('#app')
