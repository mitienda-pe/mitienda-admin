import { describe, it, expect, beforeEach } from 'vitest'
import { analyticsBeforeSend, isAnalyticsSuppressed, isReplayBlockedPath } from '../analytics'

describe('isAnalyticsSuppressed', () => {
  beforeEach(() => localStorage.clear())

  it('un comercio normal sí se mide', () => {
    localStorage.setItem('superadmin_info', JSON.stringify({ is_superadmin: false }))
    expect(isAnalyticsSuppressed()).toBe(false)
  })

  it('superadmin y soporte no se miden', () => {
    localStorage.setItem('superadmin_info', JSON.stringify({ is_superadmin: true }))
    expect(isAnalyticsSuppressed()).toBe(true)
    localStorage.setItem('superadmin_info', JSON.stringify({ is_superadmin: false, can_support: true }))
    expect(isAnalyticsSuppressed()).toBe(true)
  })

  it('la impersonación no se mide', () => {
    localStorage.setItem('impersonation_context', '{"tienda_id":1}')
    expect(isAnalyticsSuppressed()).toBe(true)
  })

  it('localStorage corrupto no rompe ni suprime', () => {
    localStorage.setItem('superadmin_info', '{no es json')
    expect(isAnalyticsSuppressed()).toBe(false)
  })
})

describe('isReplayBlockedPath', () => {
  it.each(['/orders', '/orders/123', '/customers', '/complaints/9', '/reports/orders', '/marketing/abandoned-carts', '/pos'])(
    'no graba %s',
    (p) => expect(isReplayBlockedPath(p)).toBe(true),
  )

  it.each(['/', '/products', '/products/new', '/reports/sales', '/ordersx', '/position'])('graba %s', (p) =>
    expect(isReplayBlockedPath(p)).toBe(false),
  )
})

describe('analyticsBeforeSend', () => {
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState(null, '', '/products')
  })

  it('deja pasar eventos de un comercio', () => {
    const ev = { event: 'product_created' }
    expect(analyticsBeforeSend(ev)).toBe(ev)
  })

  it('descarta todo durante la impersonación', () => {
    localStorage.setItem('impersonation_context', '{}')
    expect(analyticsBeforeSend({ event: '$pageview' })).toBeNull()
  })

  it('descarta grabaciones en pantallas con datos de compradores, no los eventos', () => {
    window.history.replaceState(null, '', '/orders/55')
    expect(analyticsBeforeSend({ event: '$snapshot' })).toBeNull()
    expect(analyticsBeforeSend({ event: '$pageview' })).not.toBeNull()
  })
})
