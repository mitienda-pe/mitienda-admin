/**
 * Catálogo por país para la pasarela "Transferencia bancaria".
 *
 * El `value` de cada banco se guarda tal cual en `tiendapasarela_valor4` y el
 * storefront se lo muestra al comprador: por eso es el nombre legible, no un
 * código. Los `aliases` reconocen cómo lo guardó el panel legacy ("Banco de
 * Crédito", "BBVA Continental"...) para que el dropdown no aparezca vacío.
 *
 * Un banco que no está en la lista se conserva como "Otro" + texto libre.
 */

export interface BankOption {
  label: string
  value: string
  aliases?: string[]
}

export interface DocumentTypeOption {
  label: string
  value: string
  aliases?: string[]
}

export interface BankTransferCountryConfig {
  banks: BankOption[]
  documentTypes: DocumentTypeOption[]
  /** Código interbancario del país (CCI, CLABE, CBU...). null = no se usa. */
  interbankCode: { label: string; placeholder: string } | null
  accountTypes: { label: string; value: string }[]
  documentPlaceholder: string
}

export const OTHER_BANK = 'Otro'

const ACCOUNT_TYPES_DEFAULT = [
  { label: 'Cuenta Corriente', value: 'Corriente' },
  { label: 'Cuenta de Ahorros', value: 'Ahorros' }
]

const banks = (...names: (string | BankOption)[]): BankOption[] =>
  names.map(n => (typeof n === 'string' ? { label: n, value: n } : n))

const docs = (...names: (string | DocumentTypeOption)[]): DocumentTypeOption[] =>
  names.map(n => (typeof n === 'string' ? { label: n, value: n } : n))

const COUNTRIES: Record<string, BankTransferCountryConfig> = {
  PE: {
    banks: banks(
      { label: 'BCP', value: 'BCP', aliases: ['Banco de Crédito', 'Banco de Crédito del Perú'] },
      { label: 'BBVA', value: 'BBVA', aliases: ['BBVA Continental', 'BBVA Perú'] },
      { label: 'Interbank', value: 'Interbank', aliases: ['Internacional del Perú-INTERBANK'] },
      { label: 'Scotiabank', value: 'Scotiabank', aliases: ['Scotiabank Perú'] },
      { label: 'BanBif', value: 'BanBif' },
      { label: 'Banco de la Nación', value: 'Banco de la Nación', aliases: ['BN', 'De la Nación'] },
      { label: 'Banco Pichincha', value: 'Banco Pichincha', aliases: ['Banco Financiero'] },
      { label: 'Mibanco', value: 'Mibanco', aliases: ['Mibanco Banco de la Microempresa -MIBANCO'] },
      { label: 'Banco GNB', value: 'Banco GNB' },
      'Banco Falabella',
      'Banco Ripley',
      'Caja Arequipa',
      'Caja Huancayo',
      'Caja Piura',
      'Caja Trujillo',
      'Caja Cusco'
    ),
    documentTypes: docs(
      { label: 'RUC', value: 'RUC', aliases: ['mitienda_web_ruc'] },
      { label: 'DNI', value: 'DNI', aliases: ['mitienda_web_dni'] },
      { label: 'CE', value: 'CE', aliases: ['mitienda_web_carnet_de_extranjeria', 'Carnet de extranjería'] },
      { label: 'Pasaporte', value: 'Pasaporte', aliases: ['mitienda_web_pasaporte'] }
    ),
    interbankCode: { label: 'CCI', placeholder: 'Código de Cuenta Interbancario (20 dígitos)' },
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '20123456789'
  },
  CO: {
    banks: banks(
      'Bancolombia',
      'Banco de Bogotá',
      'Davivienda',
      'BBVA Colombia',
      'Banco de Occidente',
      'Banco Popular',
      'Banco AV Villas',
      'Banco Caja Social',
      'Scotiabank Colpatria',
      'Banco Agrario',
      'Banco Itaú',
      'Banco GNB Sudameris',
      'Banco Falabella',
      'Banco Pichincha',
      'Bancoomeva',
      'Banco W',
      'Nequi',
      'Daviplata',
      'Nu Colombia',
      'Lulo Bank'
    ),
    documentTypes: docs(
      'NIT',
      { label: 'Cédula de ciudadanía', value: 'CC' },
      { label: 'Cédula de extranjería', value: 'CE' },
      'Pasaporte'
    ),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '900123456-7'
  },
  EC: {
    banks: banks(
      'Banco Pichincha',
      { label: 'Banco Guayaquil', value: 'Banco Guayaquil', aliases: ['Banco de Guayaquil'] },
      'Banco del Pacífico',
      'Produbanco',
      'Banco Bolivariano',
      'Banco Internacional',
      'Banco del Austro',
      { label: 'Banco Promerica', value: 'Banco Promerica', aliases: ['Banco Promérica'] },
      'Banco de Machala',
      'Banco de Loja',
      'Banco Solidario',
      'Banco General Rumiñahui',
      'Banco Diners Club',
      'BanEcuador',
      'Cooperativa JEP',
      'Cooperativa Jardín Azuayo'
    ),
    documentTypes: docs(
      { label: 'RUC', value: 'RUC', aliases: ['mitienda_web_ruc'] },
      { label: 'Cédula', value: 'Cédula', aliases: ['mitienda_web_dni'] },
      { label: 'Pasaporte', value: 'Pasaporte', aliases: ['mitienda_web_pasaporte'] }
    ),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '1790012345001'
  },
  CR: {
    banks: banks(
      'Banco Nacional de Costa Rica',
      'Banco de Costa Rica',
      'BAC Credomatic',
      'Banco Popular',
      'Davivienda',
      'Banco Promerica',
      'Banco Lafise',
      'Banco BCT',
      'Banco Cathay',
      'Banco CMB',
      'Mucap',
      'Coopenae'
    ),
    documentTypes: docs('Cédula jurídica', 'Cédula física', 'DIMEX', 'Pasaporte'),
    interbankCode: { label: 'Cuenta IBAN', placeholder: 'CR00 0000 0000 0000 0000 00' },
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '3-101-123456'
  },
  MX: {
    banks: banks(
      'BBVA México',
      'Santander',
      'Banorte',
      'Banamex',
      'HSBC',
      'Scotiabank',
      'Inbursa',
      'Banco Azteca',
      'BanCoppel',
      'Banregio',
      'Afirme',
      'Nu México',
      'Mercado Pago'
    ),
    documentTypes: docs('RFC', 'CURP'),
    interbankCode: { label: 'CLABE', placeholder: 'CLABE interbancaria (18 dígitos)' },
    accountTypes: [
      { label: 'Cuenta de Cheques', value: 'Cheques' },
      { label: 'Cuenta de Débito', value: 'Débito' }
    ],
    documentPlaceholder: 'XAXX010101000'
  },
  CL: {
    banks: banks(
      'Banco de Chile',
      'BancoEstado',
      'Santander',
      'BCI',
      'Scotiabank',
      'Itaú',
      'Banco Security',
      'Banco BICE',
      'Banco Falabella',
      'Banco Ripley',
      'Banco Consorcio',
      'Banco Internacional',
      'Mercado Pago',
      'Tenpo'
    ),
    documentTypes: docs('RUT'),
    interbankCode: null,
    accountTypes: [
      { label: 'Cuenta Corriente', value: 'Corriente' },
      { label: 'Cuenta Vista / CuentaRUT', value: 'Vista' },
      { label: 'Cuenta de Ahorros', value: 'Ahorros' }
    ],
    documentPlaceholder: '76.123.456-7'
  },
  AR: {
    banks: banks(
      'Banco Nación',
      'Banco Provincia',
      'Banco Galicia',
      'Santander',
      'BBVA',
      'Banco Macro',
      'ICBC',
      'Banco Credicoop',
      'Banco Ciudad',
      'Banco Patagonia',
      'Banco Supervielle',
      'Brubank',
      'Mercado Pago',
      'Ualá'
    ),
    documentTypes: docs('CUIT', 'DNI'),
    interbankCode: { label: 'CBU / CVU', placeholder: 'CBU o CVU (22 dígitos)' },
    accountTypes: [
      { label: 'Cuenta Corriente', value: 'Corriente' },
      { label: 'Caja de Ahorro', value: 'Ahorros' }
    ],
    documentPlaceholder: '30-12345678-9'
  },
  BO: {
    banks: banks(
      'Banco Unión',
      'Banco Nacional de Bolivia',
      'Banco Mercantil Santa Cruz',
      'BCP Bolivia',
      'Banco Bisa',
      'Banco Económico',
      'Banco Ganadero',
      'BancoSol',
      'Banco FIE'
    ),
    documentTypes: docs('NIT', { label: 'Cédula de identidad', value: 'CI' }),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '1234567019'
  },
  PA: {
    banks: banks(
      'Banco General',
      'Banistmo',
      'BAC Credomatic',
      'Banco Nacional de Panamá',
      'Caja de Ahorros',
      'Global Bank',
      'Banesco',
      'Credicorp Bank',
      'St. Georges Bank'
    ),
    documentTypes: docs('RUC', 'Cédula', 'Pasaporte'),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '155123456-2-2020'
  },
  GT: {
    banks: banks('Banco Industrial', 'Banrural', 'BAM', 'G&T Continental', 'BAC Credomatic', 'Banco Promerica'),
    documentTypes: docs('NIT', 'DPI'),
    interbankCode: null,
    accountTypes: [
      { label: 'Cuenta Monetaria', value: 'Monetaria' },
      { label: 'Cuenta de Ahorros', value: 'Ahorros' }
    ],
    documentPlaceholder: '1234567-8'
  },
  SV: {
    banks: banks('Banco Agrícola', 'Banco Cuscatlán', 'Davivienda', 'BAC Credomatic', 'Banco Promerica', 'Banco Hipotecario'),
    documentTypes: docs('NIT', 'DUI'),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '0614-010101-101-1'
  },
  DO: {
    banks: banks('Banreservas', 'Banco Popular Dominicano', 'Banco BHD', 'Scotiabank', 'Banco Santa Cruz', 'Banesco', 'APAP'),
    documentTypes: docs('RNC', 'Cédula', 'Pasaporte'),
    interbankCode: null,
    accountTypes: ACCOUNT_TYPES_DEFAULT,
    documentPlaceholder: '101012345'
  },
  UY: {
    banks: banks('BROU', 'Itaú', 'Santander', 'BBVA', 'Scotiabank', 'HSBC', 'Prex'),
    documentTypes: docs('RUT', { label: 'Cédula de identidad', value: 'CI' }),
    interbankCode: null,
    accountTypes: [
      { label: 'Cuenta Corriente', value: 'Corriente' },
      { label: 'Caja de Ahorro', value: 'Ahorros' }
    ],
    documentPlaceholder: '211234560018'
  },
  PY: {
    banks: banks('Banco Itaú', 'Banco Continental', 'ueno bank', 'Sudameris', 'Banco GNB', 'Banco Basa', 'Banco Nacional de Fomento'),
    documentTypes: docs('RUC', { label: 'Cédula de identidad', value: 'CI' }),
    interbankCode: null,
    accountTypes: [
      { label: 'Cuenta Corriente', value: 'Corriente' },
      { label: 'Caja de Ahorro', value: 'Ahorros' }
    ],
    documentPlaceholder: '80012345-6'
  }
}

/** País sin catálogo: banco en texto libre y documentos genéricos. */
const FALLBACK: BankTransferCountryConfig = {
  banks: [],
  documentTypes: docs('Documento fiscal', 'Documento de identidad', 'Pasaporte'),
  interbankCode: null,
  accountTypes: ACCOUNT_TYPES_DEFAULT,
  documentPlaceholder: 'Número de documento'
}

export function getBankTransferConfig(iso2: string | null | undefined): BankTransferCountryConfig {
  return COUNTRIES[(iso2 || '').toUpperCase()] ?? FALLBACK
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

function matchOption<T extends { value: string; aliases?: string[] }>(options: T[], saved: string): T | undefined {
  const key = normalize(saved)
  if (!key) return undefined
  return options.find(o => normalize(o.value) === key || (o.aliases ?? []).some(a => normalize(a) === key))
}

/**
 * Traduce el banco guardado a la selección del formulario. Un banco fuera del
 * catálogo vuelve como "Otro" con su nombre en `custom`, sin perderse.
 */
export function resolveSavedBank(options: BankOption[], saved: string | null | undefined): { bank: string; custom: string } {
  const value = (saved ?? '').trim()
  if (!value) return { bank: '', custom: '' }
  const match = matchOption(options, value)
  if (match) return { bank: match.value, custom: '' }
  // "Otro" a secas (lo guardaba el formulario viejo) no aporta nombre.
  if (normalize(value) === normalize(OTHER_BANK)) return { bank: OTHER_BANK, custom: '' }
  return { bank: OTHER_BANK, custom: value }
}

/**
 * Traduce el tipo de documento guardado (incluye las claves `mitienda_web_*`
 * del panel legacy). Si no se reconoce, se conserva tal cual.
 */
export function resolveSavedDocumentType(options: DocumentTypeOption[], saved: string | null | undefined): string {
  const value = (saved ?? '').trim()
  if (!value) return ''
  return matchOption(options, value)?.value ?? value
}
