import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { productsApi, type ProductsFilters, type ProductBatchAction } from '@/api/products.api'
import type { Product, ProductFilters } from '@/types/product.types'

export const useProductsStore = defineStore('products', () => {
  // State
  const products = ref<Product[]>([])
  const currentProduct = ref<Product | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  const pagination = ref({
    page: 1,
    limit: 20,
    total: 0,
    hasMore: true
  })

  const filters = ref<ProductFilters>({
    search: '',
    categoryId: null,
    brandId: null,
    productTypeId: null,
    published: null,
    stockStatus: 'all',
    sunatCode: 'all'
  })

  // Getters
  const hasProducts = computed(() => products.value.length > 0)

  // Actions
  async function fetchProducts(loadMore: boolean = false) {
    try {
      isLoading.value = true
      error.value = null

      if (!loadMore) {
        pagination.value.page = 1
        products.value = []
      }

      const apiFilters: ProductsFilters = {
        page: pagination.value.page,
        limit: pagination.value.limit,
        search: filters.value.search || undefined,
        category_id: filters.value.categoryId || undefined,
        brand_id: filters.value.brandId || undefined,
        product_type_id: filters.value.productTypeId || undefined,
        published: filters.value.published,
        stock_status: filters.value.stockStatus,
        sunat_code: filters.value.sunatCode
      }

      const response = await productsApi.getProducts(apiFilters)

      if (response.success && response.data) {
        // Filtrar productos en el frontend según stock_status para manejar unlimited_stock correctamente
        let filteredProducts = response.data

        // Si se filtra por "agotados", excluir productos con stock ilimitado
        if (filters.value.stockStatus === 'out_of_stock') {
          filteredProducts = response.data.filter(product => !product.unlimited_stock)
        }
        // Si se filtra por "en stock", incluir productos con stock ilimitado
        else if (filters.value.stockStatus === 'in_stock') {
          filteredProducts = response.data.filter(product =>
            product.unlimited_stock || product.stock > 0
          )
        }
        // Si se filtra por "stock limitado", excluir productos con stock ilimitado
        else if (filters.value.stockStatus === 'limited') {
          filteredProducts = response.data.filter(product => !product.unlimited_stock)
        }

        if (loadMore) {
          products.value = [...products.value, ...filteredProducts]
        } else {
          products.value = filteredProducts
        }

        if (response.meta) {
          const filteredCount = filteredProducts.length
          const originalCount = response.data.length
          const removedCount = originalCount - filteredCount

          pagination.value = {
            page: response.meta.page || pagination.value.page,
            limit: response.meta.limit || response.meta.perPage || pagination.value.limit,
            total: Math.max((response.meta.total || 0) - removedCount, 0),
            hasMore: response.meta.hasMore || false
          }
        }
      } else {
        error.value = 'Error al cargar productos'
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || 'Error de conexión'
      console.error('Error al cargar productos:', err)
    } finally {
      isLoading.value = false
    }
  }

  async function fetchProduct(id: number) {
    try {
      isLoading.value = true
      error.value = null

      const response = await productsApi.getProduct(id)

      if (response.success && response.data) {
        currentProduct.value = response.data
      } else {
        error.value = 'Producto no encontrado'
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || 'Error al cargar producto'
      console.error('Error al cargar producto:', err)
    } finally {
      isLoading.value = false
    }
  }

  function setSearch(search: string) {
    filters.value.search = search
    fetchProducts()
  }

  function setFilters(newFilters: Partial<ProductFilters>) {
    filters.value = { ...filters.value, ...newFilters }
    fetchProducts()
  }

  function loadMore() {
    if (pagination.value.hasMore && !isLoading.value) {
      pagination.value.page++
      fetchProducts(true)
    }
  }

  function resetFilters() {
    filters.value = {
      search: '',
      categoryId: null,
      brandId: null,
      productTypeId: null,
      published: null,
      stockStatus: 'all',
      sunatCode: 'all'
    }
    fetchProducts()
  }

  async function updateProduct(id: number, data: Record<string, any>) {
    try {
      isLoading.value = true
      error.value = null

      const response = await productsApi.updateProduct(id, data)

      if (response.success && response.data) {
        // Actualizar el producto actual si es el que se está viendo
        if (currentProduct.value?.id === id) {
          currentProduct.value = response.data
        }

        // Actualizar en la lista de productos si existe
        const index = products.value.findIndex(p => p.id === id)
        if (index !== -1) {
          products.value[index] = response.data
        }

        return { success: true, data: response.data }
      } else {
        error.value = 'Error al actualizar producto'
        return { success: false, data: null }
      }
    } catch (err: any) {
      // CI4 devuelve errores de validación en data.messages (objeto campo→mensaje)
      // y errores simples en data.message. Tomamos el primero disponible para no
      // tragarnos el motivo real (ej. "description_short" excede el largo).
      const msgs = err.response?.data?.messages
      const firstMsg = msgs && typeof msgs === 'object' ? Object.values(msgs)[0] : undefined
      error.value =
        (typeof firstMsg === 'string' ? firstMsg : undefined) ||
        err.response?.data?.message ||
        'Error al actualizar producto'
      console.error('Error al actualizar producto:', err)
      return { success: false, data: null, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function deleteProduct(id: number) {
    try {
      isLoading.value = true
      error.value = null

      const response = await productsApi.deleteProduct(id)

      if (response.success) {
        // Quitar de la lista local; el detalle redirige tras eliminar
        products.value = products.value.filter(p => p.id !== id)
        if (currentProduct.value?.id === id) {
          currentProduct.value = null
        }
        return { success: true }
      }

      error.value = response.message || 'Error al eliminar producto'
      return { success: false, message: error.value }
    } catch (err: any) {
      error.value = err.response?.data?.message || 'Error al eliminar producto'
      console.error('Error al eliminar producto:', err)
      return { success: false, message: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function batchAction(
    action: ProductBatchAction,
    ids: number[],
    extra: { sunat_code?: string | null } = {}
  ) {
    try {
      const response = await productsApi.batchAction(action, ids, extra)
      const affected = new Set(response.data?.ids ?? [])

      if (action === 'set_sunat_code') {
        const sunatCode = extra.sunat_code ?? null
        products.value = products.value.map(p =>
          affected.has(p.id) ? { ...p, sunat_code: sunatCode } : p
        )
        // Con el filtro "Sin código" activo, los que ya tienen código salen de la lista.
        if (filters.value.sunatCode === 'missing' && sunatCode) {
          products.value = products.value.filter(p => !affected.has(p.id))
          pagination.value.total = Math.max(pagination.value.total - affected.size, 0)
        }
      } else if (action === 'delete') {
        products.value = products.value.filter(p => !affected.has(p.id))
        pagination.value.total = Math.max(pagination.value.total - affected.size, 0)
      } else {
        const published = action === 'publish'
        products.value = products.value.map(p =>
          affected.has(p.id) ? { ...p, published } : p
        )
      }

      return { success: true, updated: affected.size, skipped: response.data?.skipped?.length ?? 0 }
    } catch (err: any) {
      const msgs = err.response?.data?.messages
      const message = msgs?.error || msgs?.sunat_code || err.response?.data?.message || 'No se pudo aplicar la acción'
      console.error('Error en acción masiva de productos:', err)
      return { success: false, updated: 0, skipped: 0, message }
    }
  }

  return {
    // State
    products,
    currentProduct,
    isLoading,
    error,
    pagination,
    filters,
    // Getters
    hasProducts,
    // Actions
    fetchProducts,
    fetchProduct,
    setSearch,
    setFilters,
    loadMore,
    resetFilters,
    updateProduct,
    deleteProduct,
    batchAction
  }
})
