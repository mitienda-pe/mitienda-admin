import apiClient from './axios'
import type { PageSection, HomeModo, FooterModo } from '@/types/template-section.types'

export interface TemplatePageResponse {
  sections: PageSection[]
  /** Modo tal como lo manda el API. Solo significativo en la página 1 (Home)
   *  y en la 7 (pie de página); ver parseHomeModo / parseFooterModo. */
  modo: string | undefined
}

/** APIs anteriores no devuelven `modo`; 'auto' es el default del backend. */
export function parseHomeModo(raw: unknown): HomeModo {
  return raw === 'plantilla' || raw === 'catalogo' ? raw : 'auto'
}

/** Sin valor o desconocido → 'estandar', igual que el backend. */
export function parseFooterModo(raw: unknown): FooterModo {
  return raw === 'bloques' || raw === 'a_medida' ? raw : 'estandar'
}

export const templateSectionsApi = {
  async getPage(page: number): Promise<TemplatePageResponse> {
    const response = await apiClient.get('/template-sections', { params: { page } })
    const sections = Array.isArray(response.data.data?.sections)
      ? (response.data.data.sections as PageSection[])
      : []
    const modo = typeof response.data.data?.modo === 'string' ? response.data.data.modo : undefined

    if (!response.data.success) {
      return { sections: [], modo }
    }

    return { sections, modo }
  },

  async savePage(page: number, sections: PageSection[], modo?: HomeModo | FooterModo): Promise<boolean> {
    const payload: { sections: PageSection[]; modo?: HomeModo | FooterModo } = { sections }
    if (modo) payload.modo = modo

    const response = await apiClient.post(`/template-sections/${page}`, payload)
    return response.data.success === true
  },
}
