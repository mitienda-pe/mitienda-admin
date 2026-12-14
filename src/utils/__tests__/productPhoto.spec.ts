import { describe, it, expect } from 'vitest'
import { fitWithin } from '../productPhoto'

describe('fitWithin', () => {
  it('reduce una foto de celular vertical a 2000 en el lado mayor', () => {
    expect(fitWithin(3024, 4032, 2000)).toEqual({ width: 1500, height: 2000 })
  })

  it('reduce una horizontal', () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 })
  })

  it('nunca agranda', () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 })
  })
})
