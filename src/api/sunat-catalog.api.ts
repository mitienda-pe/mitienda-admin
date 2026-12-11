import apiClient from './axios'
import type { SunatCatalogProduct } from '@/types/sunat-catalog.types'

export const sunatCatalogApi = {
  /**
   * Busca en el Catálogo N.° 25. Un término numérico se toma como prefijo de
   * código ("4321"); uno de texto exige todas sus palabras, sin importar tildes.
   */
  search: async (q: string, limit = 20): Promise<SunatCatalogProduct[]> => {
    const res = await apiClient.get<{ success: boolean; data: SunatCatalogProduct[] }>(
      '/sunat/catalogo-productos',
      { params: { q, limit } }
    )
    return res.data.data || []
  },

  /** Ruta completa de un código ya guardado; null si no existe en el catálogo. */
  find: async (code: string): Promise<SunatCatalogProduct | null> => {
    try {
      const res = await apiClient.get<{ success: boolean; data: SunatCatalogProduct }>(
        `/sunat/catalogo-productos/${encodeURIComponent(code)}`
      )
      return res.data.data ?? null
    } catch (error: any) {
      // Solo un 404 significa "no existe"; un error de red no debe pintarse
      // como código inválido.
      if (error?.response?.status === 404) return null
      throw error
    }
  }
}
