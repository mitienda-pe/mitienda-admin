/**
 * Catálogo N.° 25 de SUNAT (UNSPSC v14): código de producto de 8 dígitos que
 * va en cada línea de la factura, boleta o nota. Desde el 01-01-2027 un código
 * que no existe en el catálogo hace que SUNAT rechace el comprobante (ERR-3496).
 */
export interface SunatCatalogLevel {
  code: string
  name: string
}

export interface SunatCatalogProduct {
  /** 8 dígitos, nivel producto (nunca termina en 00). */
  code: string
  description: string
  class: SunatCatalogLevel
  family: SunatCatalogLevel
  segment: SunatCatalogLevel
}
