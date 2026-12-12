import { describe, it, expect } from 'vitest'
import { parseAiProductDraft, SHORT_DESCRIPTION_MAX } from '../aiProductDraft'

describe('parseAiProductDraft', () => {
  it('lee el JSON limpio', () => {
    const d = parseAiProductDraft('{"name":"Polo oversize de algodón negro","description_short":"Cómodo y fresco.","price":59}')
    expect(d).toEqual({ name: 'Polo oversize de algodón negro', description_short: 'Cómodo y fresco.', price: 59 })
  })

  it('tolera bloques de código y texto alrededor', () => {
    const d = parseAiProductDraft('Aquí tienes:\n```json\n{"name": "Torta de chocolate", "description_short": "Para 12 personas.", "price": null}\n```')
    expect(d?.name).toBe('Torta de chocolate')
    expect(d?.price).toBeNull()
  })

  it('no acepta precios inválidos y normaliza texto', () => {
    expect(parseAiProductDraft('{"name":"Taza","description_short":"","price":0}')?.price).toBeNull()
    expect(parseAiProductDraft('{"name":"Taza","description_short":"","price":"S/ 25,50"}')?.price).toBe(25.5)
    expect(parseAiProductDraft('{"name":"  Taza   grande ","price":-3}')).toEqual({ name: 'Taza grande', description_short: '', price: null })
  })

  it('recorta la descripción al máximo del formulario en una palabra completa', () => {
    const long = 'palabra '.repeat(80)
    const d = parseAiProductDraft(JSON.stringify({ name: 'Producto', description_short: long, price: 10 }))
    expect(d!.description_short.length).toBeLessThanOrEqual(SHORT_DESCRIPTION_MAX)
    expect(d!.description_short.endsWith('palabra')).toBe(true)
  })

  it('devuelve null si no hay nombre usable o no hay JSON', () => {
    expect(parseAiProductDraft('no sé qué producto es')).toBeNull()
    expect(parseAiProductDraft('{"name":"","price":10}')).toBeNull()
    expect(parseAiProductDraft('{"name": "Polo", ')).toBeNull()
  })
})
