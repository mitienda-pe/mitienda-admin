import { describe, it, expect } from 'vitest'
import {
  OTHER_BANK,
  getBankTransferConfig,
  resolveSavedBank,
  resolveSavedDocumentType
} from '../bank-transfer.config'

describe('bank-transfer.config', () => {
  it('trae catálogo propio para Colombia, Ecuador y Costa Rica', () => {
    expect(getBankTransferConfig('CO').banks.map(b => b.value)).toContain('Bancolombia')
    expect(getBankTransferConfig('ec').banks.map(b => b.value)).toContain('Produbanco')
    expect(getBankTransferConfig('CR').interbankCode?.label).toBe('Cuenta IBAN')
    expect(getBankTransferConfig('CO').interbankCode).toBeNull()
  })

  it('un país sin catálogo cae al banco en texto libre', () => {
    const cfg = getBankTransferConfig('HN')
    expect(cfg.banks).toEqual([])
    expect(cfg.documentTypes.length).toBeGreaterThan(0)
  })

  it('reconoce los nombres que guardó el panel legacy', () => {
    const pe = getBankTransferConfig('PE').banks
    expect(resolveSavedBank(pe, 'Banco de Crédito')).toEqual({ bank: 'BCP', custom: '' })
    expect(resolveSavedBank(pe, 'BBVA Continental')).toEqual({ bank: 'BBVA', custom: '' })
    expect(resolveSavedBank(pe, 'BN')).toEqual({ bank: 'Banco de la Nación', custom: '' })
    const ec = getBankTransferConfig('EC').banks
    expect(resolveSavedBank(ec, 'Banco de Guayaquil')).toEqual({ bank: 'Banco Guayaquil', custom: '' })
    expect(resolveSavedBank(ec, 'Banco Promérica')).toEqual({ bank: 'Banco Promerica', custom: '' })
  })

  it('un banco fuera del catálogo se conserva como Otro', () => {
    const pe = getBankTransferConfig('PE').banks
    expect(resolveSavedBank(pe, 'HSBC Bank Perú S.A.')).toEqual({ bank: OTHER_BANK, custom: 'HSBC Bank Perú S.A.' })
    expect(resolveSavedBank(pe, 'Otro')).toEqual({ bank: OTHER_BANK, custom: '' })
    expect(resolveSavedBank(pe, '')).toEqual({ bank: '', custom: '' })
  })

  it('traduce las claves mitienda_web_* del tipo de documento', () => {
    const pe = getBankTransferConfig('PE').documentTypes
    expect(resolveSavedDocumentType(pe, 'mitienda_web_dni')).toBe('DNI')
    expect(resolveSavedDocumentType(pe, 'mitienda_web_carnet_de_extranjeria')).toBe('CE')
    expect(resolveSavedDocumentType(getBankTransferConfig('EC').documentTypes, 'mitienda_web_dni')).toBe('Cédula')
    expect(resolveSavedDocumentType(pe, 'mitienda_web_documento')).toBe('mitienda_web_documento')
  })
})
