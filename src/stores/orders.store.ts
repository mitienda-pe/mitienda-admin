import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import {
  ordersApi,
  type OrdersFilters,
  type OrderStats,
  type OrderSortField,
  type OrderSortDir,
} from '@/api/orders.api'
import type { Order, OrderStatus } from '@/types/order.types'
import { trackEvent } from '@/utils/analytics'

export type BilledFilter = 'all' | '1' | '0'

export interface OrderFilters {
  search: string
  /** 'with_balance' y 'service_pending' son filtros, no estados de pago. */
  status: OrderStatus | 'all' | 'with_balance' | 'service_pending'
  dateFrom: string | null
  dateTo: string | null
  billed: BilledFilter
}

export interface OrderSort {
  by: OrderSortField
  dir: OrderSortDir
}

export const useOrdersStore = defineStore('orders', () => {
  // State
  const orders = ref<Order[]>([])
  const currentOrder = ref<Order | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const stats = ref<OrderStats | null>(null)

  const pagination = ref({
    page: 1,
    limit: 20,
    total: 0,
    hasMore: true
  })

  const filters = ref<OrderFilters>({
    search: '',
    status: 'all',
    dateFrom: null,
    dateTo: null,
    billed: 'all'
  })

  const sort = ref<OrderSort>({
    by: 'date',
    dir: 'desc'
  })

  // Getters
  const hasOrders = computed(() => orders.value.length > 0)

  const ordersCount = computed(() => orders.value.length)

  const filteredOrders = computed(() => {
    let filtered = orders.value

    // El filtrado real se hace en el backend, pero podemos tener filtros locales adicionales
    return filtered
  })

  // Actions
  async function fetchOrders(loadMore: boolean = false) {
    if (isLoading.value) return

    try {
      isLoading.value = true
      error.value = null

      const apiFilters: OrdersFilters = {
        page: pagination.value.page,
        limit: pagination.value.limit,
        search: filters.value.search || undefined,
        status: filters.value.status !== 'all' ? filters.value.status : undefined,
        date_from: filters.value.dateFrom || undefined,
        date_to: filters.value.dateTo || undefined,
        billed: filters.value.billed !== 'all' ? filters.value.billed : undefined,
        sort_by: sort.value.by,
        sort_dir: sort.value.dir
      }

      const response = await ordersApi.getOrders(apiFilters)

      if (response.success && response.data) {
        if (loadMore) {
          // Agregar a la lista existente (scroll infinito)
          orders.value = [...orders.value, ...response.data]
        } else {
          // Reemplazar la lista (nueva búsqueda/filtros)
          orders.value = response.data
        }

        // Actualizar paginación
        pagination.value.total = response.meta?.total || 0
        pagination.value.hasMore = response.meta?.hasMore || false
      } else {
        throw new Error('Error al cargar pedidos')
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Error desconocido'
    } finally {
      isLoading.value = false
    }
  }

  async function fetchOrder(id: number) {
    try {
      isLoading.value = true
      error.value = null

      const response = await ordersApi.getOrder(id)

      if (response.success && response.data) {
        currentOrder.value = response.data
      } else {
        throw new Error(response.message || 'Error al cargar pedido')
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Error desconocido'
    } finally {
      isLoading.value = false
    }
  }

  async function fetchStats() {
    try {
      const response = await ordersApi.getStats()

      if (response.success && response.data) {
        stats.value = response.data
      }
    } catch (err) {
      // Silently handle stats fetch errors
    }
  }

  // No toca `isLoading` ni `error`: son el estado de carga de la página, y el
  // detalle la reemplazaría entera por "status code 409". El error de una acción
  // se relanza y lo muestra quien la llamó.
  async function updateOrderStatus(id: number, status: OrderStatus) {
    const response = await ordersApi.updateOrderStatus(id, status)

    if (!response.success) {
      throw new Error(response.message || 'Error al actualizar estado')
    }

    trackEvent('order_status_updated', { order_id: id, new_status: status })

    // Re-fetch the order to get properly transformed data
    await fetchOrder(id)
    // Also refresh the list to reflect the status change
    await fetchOrders()

    return currentOrder.value
  }

  /**
   * Anular una venta pagada. Requiere la contraseña del usuario logueado y un
   * motivo: es irreversible y queda registrada en el detalle de la venta.
   */
  async function voidOrder(id: number, params: { motivo: string; password: string }) {
    try {
      isLoading.value = true
      error.value = null

      const response = await ordersApi.voidOrder(id, params)

      if (!response.success) {
        throw new Error('No se pudo anular la venta')
      }

      trackEvent('order_voided', { order_id: id })

      await fetchOrder(id)
      await fetchOrders()

      return response.data
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Error desconocido'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Marcar una venta pagada como contracargo. Como anular, pide la contraseña
   * del usuario y un motivo: bloquea al comprador en todas las tiendas.
   */
  async function markChargeback(id: number, params: { motivo: string; password: string }) {
    try {
      isLoading.value = true
      error.value = null

      const response = await ordersApi.markChargeback(id, params)

      if (!response.success) {
        throw new Error('No se pudo registrar el contracargo')
      }

      trackEvent('order_chargeback_marked', { order_id: id })

      await fetchOrder(id)
      await fetchOrders()

      return response.data
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Error desconocido'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  function setFilters(newFilters: Partial<OrderFilters>) {
    filters.value = { ...filters.value, ...newFilters }
    pagination.value.page = 1
    fetchOrders()
  }

  function setSearch(query: string) {
    filters.value.search = query
    pagination.value.page = 1
    fetchOrders()
  }

  function setStatus(status: OrderStatus | 'all') {
    filters.value.status = status
    pagination.value.page = 1
    fetchOrders()
  }

  function setDateRange(dateFrom: string | null, dateTo: string | null) {
    filters.value.dateFrom = dateFrom
    filters.value.dateTo = dateTo
    pagination.value.page = 1
    fetchOrders()
  }

  function resetFilters() {
    filters.value = {
      search: '',
      status: 'all',
      dateFrom: null,
      dateTo: null,
      billed: 'all'
    }
    pagination.value.page = 1
    fetchOrders()
  }

  function setSort(by: OrderSortField, dir: OrderSortDir) {
    sort.value = { by, dir }
    pagination.value.page = 1
    fetchOrders()
  }

  function setPage(page: number) {
    pagination.value.page = page
    fetchOrders()
  }

  function setLimit(limit: number) {
    pagination.value.limit = limit
    pagination.value.page = 1
    fetchOrders()
  }

  function loadMore() {
    if (pagination.value.hasMore && !isLoading.value) {
      pagination.value.page++
      fetchOrders(true)
    }
  }

  function clearCurrentOrder() {
    currentOrder.value = null
  }

  async function resendInvoiceEmail(orderId: number) {
    try {
      const response = await ordersApi.resendInvoiceEmail(orderId)

      if (!response.success) {
        throw new Error(response.message || 'Error al enviar el email')
      }

      return response.data
    } catch (err) {
      throw err
    }
  }

  return {
    // State
    orders,
    currentOrder,
    isLoading,
    error,
    pagination,
    filters,
    sort,
    stats,

    // Getters
    hasOrders,
    ordersCount,
    filteredOrders,

    // Actions
    fetchOrders,
    fetchOrder,
    fetchStats,
    updateOrderStatus,
    voidOrder,
    markChargeback,
    setFilters,
    setSearch,
    setStatus,
    setDateRange,
    setSort,
    setPage,
    setLimit,
    resetFilters,
    loadMore,
    clearCurrentOrder,
    resendInvoiceEmail
  }
})
