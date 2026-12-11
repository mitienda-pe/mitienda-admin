import { describe, it, expect, vi, beforeEach } from 'vitest'

// El código de producto SUNAT (Catálogo N.° 25) va en la boleta y la factura;
// desde 2027 uno que no existe hace que SUNAT rechace el comprobante.
const { put, get } = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn() }))
vi.mock('../axios', () => ({ default: { put, get } }))
vi.mock('@/stores/store-config.store', () => ({
  useStoreConfigStore: () => ({ taxRatePercent: 18 })
}))

import { normalizeProduct, productsApi } from '../products.api'
import { sunatCatalogApi } from '../sunat-catalog.api'

beforeEach(() => {
  put.mockReset()
  get.mockReset()
  put.mockResolvedValue({ data: { data: { id: 1, sku: 'X', name: 'X' } } })
})

describe('sunat_code en el producto', () => {
  it('normaliza el código y deja null cuando no hay', () => {
    expect(normalizeProduct({ id: 1, sku: 'X', name: 'X', sunat_code: '53101602' }).sunat_code).toBe('53101602')
    expect(normalizeProduct({ id: 1, sku: 'X', name: 'X', sunat_code: '' }).sunat_code).toBeNull()
    expect(normalizeProduct({ id: 1, sku: 'X', name: 'X' }).sunat_code).toBeNull()
  })

  it('lo manda al guardar', async () => {
    await productsApi.updateProduct(1, { sunat_code: '53101602' })
    expect(put).toHaveBeenCalledWith('/products/1', { sunat_code: '53101602' })
  })

  it('manda null para quitarlo', async () => {
    await productsApi.updateProduct(1, { sunat_code: null })
    expect(put).toHaveBeenCalledWith('/products/1', { sunat_code: null })
  })

  it('no lo toca si el formulario no lo trae', async () => {
    await productsApi.updateProduct(1, { name: 'Polo' })
    expect(put.mock.calls[0][1]).not.toHaveProperty('sunat_code')
  })
})

describe('sunatCatalogApi.find', () => {
  it('devuelve null solo cuando el código no existe (404)', async () => {
    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(sunatCatalogApi.find('99999999')).resolves.toBeNull()
  })

  it('no confunde un error de red con un código inexistente', async () => {
    get.mockRejectedValueOnce(new Error('Network Error'))
    await expect(sunatCatalogApi.find('53101602')).rejects.toThrow('Network Error')
  })
})
