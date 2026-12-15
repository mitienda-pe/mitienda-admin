import { defineStore, getActivePinia } from 'pinia'
import posthog from 'posthog-js'
import { resetTenantStores } from './plugins/tenant-reset'
import { apiErrorMessage } from '@/utils/api-error'
import { trackEvent, logInfo, isAnalyticsSuppressed } from '@/utils/analytics'
import { ref, computed } from 'vue'
import { authApi } from '@/api/auth.api'
import { adminApi } from '@/api/admin.api'
import type { User, Store, LoginCredentials } from '@/types/auth.types'
import type { SuperAdminInfo } from '@/types/admin.types'

export const useAuthStore = defineStore('auth', () => {
  // State
  const user = ref<User | null>(null)
  const stores = ref<Store[]>([])
  const selectedStore = ref<Store | null>(null)
  const accessToken = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const superAdminInfo = ref<SuperAdminInfo | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  // Getters
  const isAuthenticated = computed(() => !!accessToken.value && !!user.value)
  const hasMultipleStores = computed(() => stores.value.length > 1)
  // Da soporte a todas las tiendas (lista e impersona). Ventas también, sin ser
  // del equipo técnico: lo exclusivo del equipo va por `isStaff`.
  const isSuperAdmin = computed(() => !!(superAdminInfo.value?.is_superadmin || superAdminInfo.value?.can_support))
  const isStaff = computed(() => superAdminInfo.value?.is_superadmin || false)

  // Asocia lo que reporta PostHog con el usuario autenticado (id estable de la
  // API como distinct id; email/nombre/rol van como propiedades de la persona).
  // No hace nada si PostHog no se inicializó (sin token configurado).
  function identifyUser(u: User | null | undefined) {
    if (!posthog.__loaded || u?.id === undefined || u?.id === null) return
    // Un superadmin impersonando no debe fundirse con la persona del comercio.
    if (isAnalyticsSuppressed()) return
    posthog.identify(String(u.id), {
      email: u.email,
      name: u.name,
      ...(u.role ? { role: u.role } : {})
    })
  }

  // Grupo `tienda`: la retención y los embudos se miden por comercio, no por
  // persona (un usuario puede administrar varias tiendas). Mismo id que
  // `tienda_id` en las tablas de MySQL que sincroniza PostHog.
  function identifyStore(s: Store | null | undefined) {
    if (!posthog.__loaded || !s?.id || isAnalyticsSuppressed()) return
    try {
      posthog.group('tienda', String(s.id), {
        name: s.name,
        slug: s.slug,
        plan: s.plan,
        status: s.status
      })
    } catch {
      /* la analítica nunca interrumpe el flujo */
    }
  }

  // Actions
  async function login(credentials: LoginCredentials) {
    try {
      isLoading.value = true
      error.value = null

      const response = await authApi.login(credentials)

      if (response.success && response.data) {
        // Guardar tokens
        accessToken.value = response.data.access_token
        refreshToken.value = response.data.refresh_token || null
        user.value = response.data.user
        identifyUser(response.data.user)
        trackEvent('user_logged_in', { method: 'password' })
        logInfo('user login succeeded', { method: 'password' })

        // Guardar en localStorage
        localStorage.setItem('access_token', response.data.access_token)
        if (response.data.refresh_token) {
          localStorage.setItem('refresh_token', response.data.refresh_token)
        }
        localStorage.setItem('user', JSON.stringify(response.data.user))

        // Si la API devuelve store_id, intentar obtener tiendas
        // sino, redirigir directamente al dashboard
        if (response.data.store_id) {
          // Usuario tiene una tienda asociada
          await fetchStores()
        }

        // Verificar si es superadmin
        await checkSuperAdmin()

        return true
      } else {
        error.value = response.message || 'Error al iniciar sesión'
        return false
      }
    } catch (err: any) {
      // Cuenta creada en la landing que nunca configuró su tienda: el API
      // manda a terminar el registro en vez de responder "sin tiendas".
      const pending = err.response?.status === 409 && err.response?.data?.error === 'pending_setup'
        ? String(err.response.data.setup_url ?? '')
        : ''
      if (/^https:\/\/(mitienda\.pe|tiendabox\.ec|tiendabox\.co)\/registro-v2\?/.test(pending)) {
        error.value = err.response.data.message || 'Falta configurar tu tienda. Te llevamos a terminarla.'
        setTimeout(() => window.location.assign(pending), 1500)
        return false
      }
      // Sin respuesta es un problema de red; con respuesta, el API dice qué
      // pasó ("Credenciales inválidas", "Usuario sin tiendas asignadas").
      error.value = err.response
        ? apiErrorMessage(err, 'No pudimos iniciar sesión. Inténtalo de nuevo en unos minutos.')
        : 'No pudimos conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.'
      return false
    } finally {
      isLoading.value = false
    }
  }

  async function fetchStores() {
    try {
      const response = await authApi.getStores()

      if (response.success && response.data) {
        stores.value = response.data

        // Auto-select: only count active stores for auto-selection
        const activeStores = response.data.filter(s => s.status === 'active')

        if (activeStores.length === 1 && !selectedStore.value) {
          await selectStore(activeStores[0])
        } else {
          // Intentar restaurar tienda seleccionada del localStorage
          const savedStore = localStorage.getItem('selected_store')
          if (savedStore) {
            const store = JSON.parse(savedStore)
            const foundStore = response.data.find(s => s.id === store.id)
            if (foundStore) {
              selectedStore.value = foundStore
              identifyStore(foundStore)
            }
          }
        }
      }
    } catch (err: any) {
      error.value = apiErrorMessage(err, 'Error al cargar tiendas')
    }
  }

  // Paso 1 del alta de tienda: enviar el OTP al email de contacto.
  async function sendStoreOtp(data: { email: string; nombre?: string }) {
    try {
      isLoading.value = true
      error.value = null

      const response = await authApi.sendStoreOtp(data)

      if (response.success && response.session_id) {
        return response
      }

      error.value = response.message || 'No se pudo enviar el código de verificación'
      return null
    } catch (err: any) {
      error.value = err.response?.data?.message || err.response?.data?.messages?.error || 'No se pudo enviar el código de verificación'
      return null
    } finally {
      isLoading.value = false
    }
  }

  async function createStore(data: { nombre: string; subdominio: string; pais: string; email: string; telefono: string; session_id_email: string; code_email: string }) {
    try {
      isLoading.value = true
      error.value = null

      const response = await authApi.createStore(data)

      if (response.success && response.data) {
        trackEvent('store_created', { country: data.pais })
        // Refresh the stores list
        await fetchStores()
        return response.data
      } else {
        error.value = response.message || 'Error al crear la tienda'
        return null
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || err.response?.data?.messages?.error || 'Error al crear la tienda'
      return null
    } finally {
      isLoading.value = false
    }
  }

  async function selectStore(store: Store) {
    try {
      isLoading.value = true
      error.value = null

      const response = await authApi.selectStore(store.id)

      if (response.success && response.data) {
        // IMPORTANTE: Guardar el NUEVO token de la tienda
        // Este token tiene permisos específicos para products, orders, customers
        const storeToken = response.data.access_token

        accessToken.value = storeToken
        localStorage.setItem('access_token', storeToken)

        // Guardar la tienda seleccionada
        selectedStore.value = store
        localStorage.setItem('selected_store', JSON.stringify(store))
        identifyStore(store)

        // Nada de lo cargado para la tienda anterior sirve en esta.
        resetTenantStores(getActivePinia()!)

        // Fetch plan info for the selected store (fire-and-forget)
        import('@/stores/plan.store').then(({ usePlanStore }) => {
          const planStore = usePlanStore()
          planStore.clearPlan() // Clear previous store's plan
          planStore.fetchPlan()
        })

        // Los permisos por usuario son POR TIENDA: el mismo usuario puede ser
        // dueño en una e invitado con acceso acotado en otra.
        import('@/stores/permissions.store').then(({ usePermissionsStore }) => {
          const permissionsStore = usePermissionsStore()
          permissionsStore.clearPermissions()
          permissionsStore.fetchPermissions()
        })

        // Recargar la config de la tienda: de ahí sale la moneda con la que los
        // formatters muestran todos los montos. Sin esto, al saltar de una
        // tienda en soles a una en dólares (o viceversa) se seguiría mostrando
        // el símbolo de la tienda anterior.
        import('@/stores/store-config.store').then(({ useStoreConfigStore }) => {
          const configStore = useStoreConfigStore()
          configStore.clearConfig()
          configStore.fetchConfig()
          configStore.fetchCountryConfig()
        })

        return true
      } else {
        error.value = response.message || 'Error al seleccionar tienda'
        return false
      }
    } catch (err: any) {
      error.value = apiErrorMessage(err, 'Error al seleccionar tienda')
      return false
    } finally {
      isLoading.value = false
    }
  }

  async function checkSuperAdmin() {
    try {
      const response = await adminApi.checkSuperAdmin()

      if (response.success && response.data) {
        superAdminInfo.value = response.data
        // Guardar en localStorage
        localStorage.setItem('superadmin_info', JSON.stringify(response.data))
      }
    } catch (err: any) {
      // Si falla, simplemente no es superadmin
      superAdminInfo.value = { is_superadmin: false }
    }
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch (err) {
      // Silently handle logout errors
    } finally {
      clearSession()
    }
  }

  // Borra la sesión solo del lado del cliente (sin llamar al API). La usa el
  // enlace mágico: si quedaba otra sesión abierta en el navegador, su tienda
  // seleccionada y su refresh_token se mezclaban con la sesión nueva.
  function clearSession() {
    // Solo se resetea si había un usuario identificado: no descartar el id
    // anónimo de una visita que nunca inició sesión.
    if (user.value && posthog.__loaded) posthog.reset()

    // Limpiar estado
    user.value = null
    stores.value = []
    selectedStore.value = null
    accessToken.value = null
    refreshToken.value = null
    superAdminInfo.value = null
    error.value = null

    // Limpiar localStorage
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('user')
    localStorage.removeItem('selected_store')
    localStorage.removeItem('superadmin_info')
    localStorage.removeItem('impersonation_context')

    // Clear plan data
    import('@/stores/plan.store').then(({ usePlanStore }) => {
      const planStore = usePlanStore()
      planStore.clearPlan()
    })

    import('@/stores/permissions.store').then(({ usePermissionsStore }) => {
      usePermissionsStore().clearPermissions()
    })
  }

  function isTokenExpired(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]))
      if (!payload.exp) return false
      return payload.exp * 1000 < Date.now()
    } catch {
      return true
    }
  }

  function restoreSession() {
    const token = localStorage.getItem('access_token')
    const refresh = localStorage.getItem('refresh_token')
    const savedUser = localStorage.getItem('user')
    const savedStore = localStorage.getItem('selected_store')
    const savedSuperAdminInfo = localStorage.getItem('superadmin_info')

    if (!token || !savedUser) return

    if (isTokenExpired(token)) {
      // Token expired — clear everything and force re-login
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('user')
      localStorage.removeItem('selected_store')
      localStorage.removeItem('superadmin_info')
      return
    }

    try {
      accessToken.value = token
      refreshToken.value = refresh
      user.value = JSON.parse(savedUser)
      identifyUser(user.value)

      if (savedStore) {
        selectedStore.value = JSON.parse(savedStore)
        identifyStore(selectedStore.value)
      }

      if (savedSuperAdminInfo) {
        superAdminInfo.value = JSON.parse(savedSuperAdminInfo)
      }
    } catch {
      // Corrupted localStorage — reset state and clear storage
      accessToken.value = null
      refreshToken.value = null
      user.value = null
      selectedStore.value = null
      superAdminInfo.value = null
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('user')
      localStorage.removeItem('selected_store')
      localStorage.removeItem('superadmin_info')
      return
    }

    // Restore plan info from localStorage + fetch updated data in background
    import('@/stores/plan.store').then(({ usePlanStore }) => {
      const planStore = usePlanStore()
      planStore.restorePlan()
      if (selectedStore.value) planStore.fetchPlan()
    })

    import('@/stores/permissions.store').then(({ usePermissionsStore }) => {
      const permissionsStore = usePermissionsStore()
      permissionsStore.restorePermissions()
      if (selectedStore.value) permissionsStore.fetchPermissions()
    })

    // Fetch updated stores in background
    fetchStores()
  }

  function setSession(token: string, userData: any) {
    accessToken.value = token
    user.value = userData
    identifyUser(userData)
    localStorage.setItem('access_token', token)
    localStorage.setItem('user', JSON.stringify(userData))
  }

  return {
    // State
    user,
    stores,
    selectedStore,
    accessToken,
    refreshToken,
    superAdminInfo,
    isLoading,
    error,
    // Getters
    isAuthenticated,
    hasMultipleStores,
    isSuperAdmin,
    isStaff,
    // Actions
    login,
    clearSession,
    fetchStores,
    selectStore,
    sendStoreOtp,
    createStore,
    checkSuperAdmin,
    logout,
    restoreSession,
    setSession
  }
})
