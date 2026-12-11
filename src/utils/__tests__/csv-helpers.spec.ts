import { describe, it, expect } from 'vitest'
import {
  parseCsvString,
  parseCsvNumber,
  detectCsvDelimiter,
  findCsvColumn,
  parseSunatCode,
  getColumnGroups,
} from '../csv-helpers'

describe('detectCsvDelimiter', () => {
  it('detecta coma', () => {
    expect(detectCsvDelimiter('id,nombre,sku,precio,stock')).toBe(',')
  })

  it('detecta punto y coma (Excel es-PE)', () => {
    expect(detectCsvDelimiter('id;nombre;sku;precio;stock')).toBe(';')
  })

  it('detecta tabulador', () => {
    expect(detectCsvDelimiter('id\tnombre\tsku')).toBe('\t')
  })

  it('cae a coma con una sola columna', () => {
    expect(detectCsvDelimiter('sku')).toBe(',')
  })
})

describe('parseCsvString', () => {
  it('parsea el CSV separado por coma', () => {
    const { headers, rows, delimiter } = parseCsvString('id,nombre,precio\n1,Camiseta,49.90\n')
    expect(delimiter).toBe(',')
    expect(headers).toEqual(['id', 'nombre', 'precio'])
    expect(rows[0]).toEqual({ id: '1', nombre: 'Camiseta', precio: '49.90' })
  })

  it('parsea el CSV de Excel es-PE: BOM + ";" + CRLF + comas dentro del texto', () => {
    const text =
      '﻿id;nombre;sku;precio;stock\r\n' +
      '379135;1:18 FERRARI FXX K, SERIE ROJO;18-16907A;410;0\r\n' +
      '404279;1:64 MUSCLE MACHINES;15526-31;29.9;4\r\n'

    const { headers, rows, delimiter } = parseCsvString(text)

    expect(delimiter).toBe(';')
    expect(headers).toEqual(['id', 'nombre', 'sku', 'precio', 'stock'])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      id: '379135',
      nombre: '1:18 FERRARI FXX K, SERIE ROJO',
      sku: '18-16907A',
      precio: '410',
      stock: '0',
    })
    expect(rows[1].precio).toBe('29.9')
  })

  it('respeta las comillas al separar campos', () => {
    const { rows } = parseCsvString('sku,nombre\nA-1,"Camiseta, blanca"\n')
    expect(rows[0].nombre).toBe('Camiseta, blanca')
  })
})

describe('parseCsvNumber', () => {
  it('deja el punto decimal cuando el separador es coma', () => {
    expect(parseCsvNumber('29.9', ',')).toBe(29.9)
  })

  it('trata la coma como decimal cuando el separador es ";"', () => {
    expect(parseCsvNumber('29,9', ';')).toBe(29.9)
  })

  it('quita el separador de miles en formato es-PE', () => {
    expect(parseCsvNumber('1.234,56', ';')).toBe(1234.56)
  })

  it('acepta punto decimal aunque el separador sea ";"', () => {
    expect(parseCsvNumber('29.9', ';')).toBe(29.9)
  })

  it('devuelve NaN con texto', () => {
    expect(parseCsvNumber('abc', ';')).toBeNaN()
  })
})

describe('findCsvColumn', () => {
  it('reconoce la llave exacta', () => {
    expect(findCsvColumn('codigo_barras')?.key).toBe('codigo_barras')
  })

  it('reconoce la etiqueta con tildes, espacios y mayusculas', () => {
    expect(findCsvColumn('Código de barras')?.key).toBe('codigo_barras')
    expect(findCsvColumn('CODIGO DE BARRAS')?.key).toBe('codigo_barras')
    expect(findCsvColumn('Codigo de Barras')?.key).toBe('codigo_barras')
  })

  it('reconoce sinonimos habituales', () => {
    expect(findCsvColumn('barcode')?.key).toBe('codigo_barras')
    expect(findCsvColumn('EAN')?.key).toBe('codigo_barras')
    expect(findCsvColumn('producto_id')?.key).toBe('id')
  })

  it('reconoce identificadores en mayusculas', () => {
    expect(findCsvColumn('ID')?.key).toBe('id')
    expect(findCsvColumn('SKU')?.key).toBe('sku')
    expect(findCsvColumn('Nombre')?.key).toBe('nombre')
  })

  it('devuelve undefined con una cabecera desconocida', () => {
    expect(findCsvColumn('columna_inventada')).toBeUndefined()
  })
})

describe('parseSunatCode', () => {
  it('acepta los 8 digitos tal cual', () => {
    expect(parseSunatCode('53101602')).toEqual({ code: '53101602' })
  })

  it('normaliza lo que Excel hace con una columna numerica', () => {
    expect(parseSunatCode('53101602.0')).toEqual({ code: '53101602' })
    expect(parseSunatCode('5.3101602E+07')).toEqual({ code: '53101602' })
    expect(parseSunatCode(' 5310 1602 ')).toEqual({ code: '53101602' })
  })

  it('rechaza largos distintos de 8', () => {
    expect(parseSunatCode('5310160')).toHaveProperty('error')
    expect(parseSunatCode('531016021')).toHaveProperty('error')
    expect(parseSunatCode('camisa')).toHaveProperty('error')
  })

  it('rechaza codigos de categoria (terminan en 00)', () => {
    const r = parseSunatCode('53101600')
    expect(r).toHaveProperty('error')
    expect('error' in r && r.error).toContain('categoria')
  })
})

describe('columna codigo_sunat', () => {
  it('reconoce las cabeceras habituales', () => {
    for (const h of ['codigo_sunat', 'Codigo de producto SUNAT', 'CÓDIGO SUNAT', 'UNSPSC', 'sunat_code']) {
      expect(findCsvColumn(h)?.key).toBe('codigo_sunat')
    }
  })

  it('solo se ofrece en tiendas de Peru', () => {
    const keys = (isPeru: boolean) =>
      getColumnGroups('edit', { isPeru }).flatMap(g => g.columns.map(c => c.key))
    expect(keys(true)).toContain('codigo_sunat')
    expect(keys(false)).not.toContain('codigo_sunat')
    expect(keys(false)).toContain('sku')
  })
})
