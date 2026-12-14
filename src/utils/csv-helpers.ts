// ── CSV Column Definitions ──

export interface CsvColumnDef {
  key: string
  apiField: string
  label: string
  required: boolean
  type: 'string' | 'number' | 'boolean'
  group: string
  editOnly?: boolean
  /** Formato esperado del valor; se muestra bajo la columna al armar la plantilla. */
  hint?: string
  /** Solo tiene sentido en tiendas de Perú (p. ej. el código SUNAT). */
  peruOnly?: boolean
}

export const CSV_COLUMNS: CsvColumnDef[] = [
  // Identificacion
  { key: 'id', apiField: '_id', label: 'ID', required: false, type: 'number', group: 'Identificacion', editOnly: true },
  // Basico
  { key: 'nombre', apiField: 'name', label: 'Nombre', required: true, type: 'string', group: 'Basico' },
  { key: 'sku', apiField: 'sku', label: 'SKU', required: true, type: 'string', group: 'Basico' },
  { key: 'codigo_barras', apiField: 'barcode', label: 'Codigo de Barras', required: false, type: 'string', group: 'Basico' },
  // Precios (dynamically mapped based on pricing_mode)
  { key: 'precio', apiField: 'price', label: 'Precio', required: true, type: 'number', group: 'Precios' },
  { key: 'afectacion', apiField: 'tax_affectation', label: 'Afectacion IGV (1=Afecto,2=Exonerado,3=Inafecto)', required: false, type: 'number', group: 'Precios' },
  // ICBPER (Ley 30884): bolsa plastica. Monto fijo por bolsa (S/ 0.50) encima del IGV.
  { key: 'costo', apiField: 'cost', label: 'Costo de compra', required: false, type: 'number', group: 'Precios' },
  { key: 'icbper', apiField: 'icbper', label: 'Bolsa plastica / ICBPER (0/1)', required: false, type: 'boolean', group: 'Precios' },
  // Catalogo N.° 25 de SUNAT: desde enero de 2027 SUNAT rechaza la boleta o
  // factura con un codigo que no existe. El servidor valida que exista.
  { key: 'codigo_sunat', apiField: 'sunat_code', label: 'Codigo de producto SUNAT', required: false, type: 'string', group: 'Facturacion', peruOnly: true, hint: '8 dígitos del Catálogo N.° 25 (p. ej. 53101602). Búscalo en la ficha de cualquier producto.' },
  // Inventario
  { key: 'stock', apiField: 'stock', label: 'Stock', required: true, type: 'number', group: 'Inventario' },
  { key: 'stock_ilimitado', apiField: 'unlimited_stock', label: 'Stock Ilimitado (0/1)', required: false, type: 'boolean', group: 'Inventario' },
  // Tope de unidades por compra. Solo surte efecto si la tienda tiene encendido
  // el limite de compra por producto (Configuracion de tienda).
  { key: 'cantidad_maxima', apiField: 'max_purchase_qty', label: 'Cantidad Maxima de Compra (0 = sin limite)', required: false, type: 'number', group: 'Inventario' },
  { key: 'cantidad_minima', apiField: 'min_purchase_qty', label: 'Cantidad Minima de Compra (0 = sin minimo)', required: false, type: 'number', group: 'Inventario' },
  // Contenido
  { key: 'descripcion', apiField: 'description', label: 'Descripcion', required: false, type: 'string', group: 'Contenido' },
  { key: 'descripcion_corta', apiField: 'description_short', label: 'Descripcion Corta', required: false, type: 'string', group: 'Contenido' },
  // Clasificacion
  // Las tres se resuelven contra lo que ya existe en la tienda (useBulkImport):
  // un nombre que no existe no se crea, solo deja una advertencia en la fila.
  { key: 'categorias', apiField: 'categories', label: 'Categorias', required: false, type: 'string', group: 'Clasificacion', hint: 'Subcategorías con ">": Hombre > Ropa > Polos. Varias, separadas por coma. Deben existir en la tienda.' },
  { key: 'marca', apiField: 'brand_id', label: 'Marca', required: false, type: 'string', group: 'Clasificacion', hint: 'Debe existir en la tienda.' },
  { key: 'gamma', apiField: 'gamma_id', label: 'Gamma', required: false, type: 'string', group: 'Clasificacion', hint: 'Debe existir dentro de la marca de la fila.' },
  // Estado
  { key: 'publicado', apiField: 'published', label: 'Publicado (0/1)', required: false, type: 'boolean', group: 'Estado' },
  { key: 'orden', apiField: 'order', label: 'Orden', required: false, type: 'number', group: 'Estado' },
  // SEO
  { key: 'meta_titulo', apiField: 'meta_title', label: 'Meta Titulo', required: false, type: 'string', group: 'SEO' },
  { key: 'meta_descripcion', apiField: 'meta_description', label: 'Meta Descripcion', required: false, type: 'string', group: 'SEO' },
  { key: 'slug', apiField: 'slug', label: 'Slug', required: false, type: 'string', group: 'SEO' },
  // Dimensiones
  { key: 'peso', apiField: 'weight', label: 'Peso', required: false, type: 'number', group: 'Dimensiones' },
  { key: 'unidad_peso', apiField: 'weight_unit', label: 'Unidad Peso', required: false, type: 'string', group: 'Dimensiones' },
  { key: 'alto', apiField: 'height', label: 'Alto', required: false, type: 'number', group: 'Dimensiones' },
  { key: 'ancho', apiField: 'width', label: 'Ancho', required: false, type: 'number', group: 'Dimensiones' },
  { key: 'largo', apiField: 'length', label: 'Largo', required: false, type: 'number', group: 'Dimensiones' },
  { key: 'unidad_dimensiones', apiField: 'dimensions_unit', label: 'Unidad Dimensiones', required: false, type: 'string', group: 'Dimensiones' },
  // Presentacion en la que se vende. Va en su propio grupo y no en "Dimensiones"
  // porque no es una medida fisica: es como se cuenta la cantidad de la linea.
  { key: 'unidad_venta', apiField: 'unit_code', label: 'Unidad de Venta', required: false, type: 'string', group: 'Presentacion' },
  { key: 'contenido_unidad', apiField: 'unit_content', label: 'Contenido (unidades)', required: false, type: 'number', group: 'Presentacion' },
]

export const REQUIRED_COLUMNS = CSV_COLUMNS.filter(c => c.required).map(c => c.key)

// ── Header Matching ──

/**
 * Normaliza una cabecera del CSV para poder compararla: sin tildes, minusculas
 * y con "_" en lugar de espacios/simbolos. Asi "Codigo de barras", "CÓDIGO DE
 * BARRAS" y "codigo_barras" caen todas en la misma llave.
 */
export function normalizeCsvHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

/**
 * Sinonimos frecuentes: cabeceras que traen los archivos armados a mano o
 * exportados desde otras herramientas (Excel, ERP, el POS).
 */
const HEADER_ALIASES: Record<string, string> = {
  codigo_de_barra: 'codigo_barras',
  codigo_de_barras: 'codigo_barras',
  codigo_barra: 'codigo_barras',
  cod_barras: 'codigo_barras',
  barcode: 'codigo_barras',
  ean: 'codigo_barras',
  producto_id: 'id',
  id_producto: 'id',
  producto_sku: 'sku',
  nombre_del_producto: 'nombre',
  codigo_producto_sunat: 'codigo_sunat',
  codigo_de_producto_sunat: 'codigo_sunat',
  cod_sunat: 'codigo_sunat',
  sunat: 'codigo_sunat',
  unspsc: 'codigo_sunat',
}

// llave normalizada => definicion de columna (key, label y alias del apiField)
const HEADER_LOOKUP: Map<string, CsvColumnDef> = (() => {
  const map = new Map<string, CsvColumnDef>()
  for (const col of CSV_COLUMNS) {
    for (const candidate of [col.key, col.label, col.apiField]) {
      const norm = normalizeCsvHeader(candidate)
      if (norm && !map.has(norm)) map.set(norm, col)
    }
  }
  for (const [alias, key] of Object.entries(HEADER_ALIASES)) {
    const col = CSV_COLUMNS.find(c => c.key === key)
    if (col && !map.has(alias)) map.set(alias, col)
  }
  return map
})()

/**
 * Resuelve una cabecera del CSV a su columna. Devuelve undefined si no se
 * reconoce (el llamador debe avisar: una cabecera ignorada en silencio hace
 * que la importacion "funcione" sin escribir ese dato).
 */
export function findCsvColumn(header: string): CsvColumnDef | undefined {
  return HEADER_LOOKUP.get(normalizeCsvHeader(header))
}

// ── Unit Normalization ──

const WEIGHT_UNIT_MAP: Record<string, string> = {
  kilogramos: 'kilogramos',
  kg: 'kilogramos',
  gramos: 'gramos',
  g: 'gramos',
  libras: 'libras',
  lb: 'libras',
}

const DIMENSION_UNIT_MAP: Record<string, string> = {
  centimetros: 'centimetros',
  cm: 'centimetros',
  metros: 'metros',
  m: 'metros',
  pulgadas: 'pulgadas',
  in: 'pulgadas',
}

export function normalizeUnit(value: string, type: 'weight' | 'dimension'): string | null {
  const map = type === 'weight' ? WEIGHT_UNIT_MAP : DIMENSION_UNIT_MAP
  return map[value.trim().toLowerCase()] ?? null
}

// ── CSV Parsing ──

export const CSV_DELIMITERS = [',', ';', '\t'] as const

/**
 * Detecta el separador de la cabecera. Excel en locales es-* guarda los CSV con
 * ";" (y decimales con coma), asi que no podemos asumir ",".
 */
export function detectCsvDelimiter(headerLine: string): string {
  let best = ','
  let bestCount = 0

  for (const delimiter of CSV_DELIMITERS) {
    const count = parseCsvRow(headerLine, delimiter).length
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }

  return best
}

/**
 * Convierte un valor numerico del CSV a number respetando el locale del archivo.
 * Si el separador es ";" o tabulador, la coma es decimal y el punto es de miles
 * ("1.234,56" -> 1234.56). Con separador "," se deja tal cual.
 */
export function parseCsvNumber(value: string, delimiter: string = ','): number {
  let v = value.trim()
  if (delimiter !== ',' && v.includes(',')) {
    v = v.replace(/\./g, '').replace(',', '.')
  }
  return parseFloat(v)
}

export function parseCsvString(text: string): {
  headers: string[]
  rows: Record<string, string>[]
  delimiter: string
} {
  // Remove UTF-8 BOM
  const cleaned = text.replace(/^\uFEFF/, '')
  const lines = splitCsvLines(cleaned)
  if (lines.length === 0) return { headers: [], rows: [], delimiter: ',' }

  const delimiter = detectCsvDelimiter(lines[0])
  const headers = parseCsvRow(lines[0], delimiter).map(h => h.trim().toLowerCase())
  const rows: Record<string, string>[] = []

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvRow(lines[i], delimiter)
    // Skip empty rows
    if (values.every(v => v.trim() === '')) continue
    const row: Record<string, string> = {}
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = (values[j] ?? '').trim()
    }
    rows.push(row)
  }

  return { headers, rows, delimiter }
}

function splitCsvLines(text: string): string[] {
  const lines: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      current += ch
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++
      if (current.length > 0) lines.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  if (current.length > 0) lines.push(current)
  return lines
}

function parseCsvRow(line: string, delimiter: string = ','): string[] {
  const values: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === delimiter) {
        values.push(current)
        current = ''
      } else {
        current += ch
      }
    }
  }
  values.push(current)
  return values
}

// ── CSV Generation ──

export function generateCsvString(headers: string[], rows: string[][]): string {
  const escapeField = (field: string): string => {
    if (field.includes(',') || field.includes('"') || field.includes('\n')) {
      return `"${field.replace(/"/g, '""')}"`
    }
    return field
  }

  const lines = [headers.map(escapeField).join(',')]
  for (const row of rows) {
    lines.push(row.map(escapeField).join(','))
  }
  return lines.join('\n')
}

export function downloadCsv(content: string, filename: string): void {
  // Add UTF-8 BOM for Excel compatibility
  const bom = '\uFEFF'
  const blob = new Blob([bom + content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

// ── Column Grouping Helper ──

export function getColumnGroups(
  mode: 'create' | 'edit',
  opts: { isPeru?: boolean; inventoryOn?: boolean; chargesTax?: boolean; taxLabel?: string } = {}
): { group: string; columns: CsvColumnDef[] }[] {
  const isPeru = opts.isPeru ?? true
  const filtered = CSV_COLUMNS
    .filter(c => mode === 'edit' || !c.editOnly)
    .filter(c => isPeru || !c.peruOnly)
    .map(c => ({ ...c, hint: contextualHint(c, mode, opts) ?? c.hint }))

  const groups = new Map<string, CsvColumnDef[]>()
  for (const col of filtered) {
    const list = groups.get(col.group) || []
    list.push(col)
    groups.set(col.group, list)
  }
  return Array.from(groups.entries()).map(([group, columns]) => ({ group, columns }))
}

/**
 * Notas que dependen de la tienda: el costo va sin IGV o tal como se pagó
 * (TaxRegime), y con el inventario encendido el stock y el costo tienen su
 * propia puerta (kardex y costo promedio).
 */
function contextualHint(
  c: CsvColumnDef,
  mode: 'create' | 'edit',
  opts: { inventoryOn?: boolean; chargesTax?: boolean; taxLabel?: string }
): string | undefined {
  const tax = opts.taxLabel ?? 'IGV'
  if (c.key === 'costo') {
    const base = opts.chargesTax === false ? 'Tal como lo pagas.' : `Sin ${tax}.`
    return opts.inventoryOn
      ? `${base} Con el inventario activo reemplaza el costo promedio: para ingresos con costo usa Compras o la carga de movimientos.`
      : base
  }
  if (c.key === 'stock' && opts.inventoryOn) {
    return mode === 'edit'
      ? 'Con el inventario activo no se cambia desde aquí (se ignora): usa Inventario > Registrar movimiento.'
      : 'Entra al kardex como saldo inicial del producto.'
  }
  return undefined
}

// ── Codigo de producto SUNAT ──

/**
 * Lee el codigo SUNAT de una celda. Excel suele convertir la columna a numero
 * ("53101602.0", "5.3101602E+07") o la deja con espacios/puntos de miles; todo
 * eso se normaliza a los 8 digitos. La existencia en el catalogo la valida el
 * servidor al guardar.
 */
export function parseSunatCode(value: string): { code: string } | { error: string } {
  let v = value.trim().replace(/\s/g, '')
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(v)) {
    const n = Number(v)
    if (Number.isInteger(n)) v = String(n)
  }
  v = v.replace(/[.,]0+$/, '').replace(/[.\-]/g, '')
  if (!/^\d{8}$/.test(v)) {
    return { error: `Codigo SUNAT no valido: "${value}". Debe tener 8 digitos` }
  }
  if (v.endsWith('00')) {
    return { error: `"${v}" es una categoria del Catalogo N.° 25, no un producto (los codigos de producto no terminan en 00)` }
  }
  return { code: v }
}
