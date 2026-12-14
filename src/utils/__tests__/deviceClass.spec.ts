import { describe, it, expect } from 'vitest'
import { classifyDevice } from '../deviceClass'

describe('classifyDevice', () => {
  it('un celular es celular aunque esté acostado', () => {
    expect(classifyDevice({ screenMin: 393, coarsePointer: true })).toBe('mobile')
  })

  it('una tablet', () => {
    expect(classifyDevice({ screenMin: 820, coarsePointer: true })).toBe('tablet')
  })

  it('una computadora con mouse es computadora aunque la ventana sea angosta', () => {
    expect(classifyDevice({ screenMin: 400, coarsePointer: false })).toBe('desktop')
  })

  it('una pantalla táctil grande es computadora', () => {
    expect(classifyDevice({ screenMin: 1200, coarsePointer: true })).toBe('desktop')
  })
})
