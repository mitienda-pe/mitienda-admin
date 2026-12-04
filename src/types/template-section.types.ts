export interface BlockConfig {
  titulo?: string
  /** Bajada bajo el título del bloque. Vacío = el storefront usa la suya por
   *  defecto (o ninguna, en los bloques que no traen bajada). */
  subtitulo?: string
  bg_color?: string
  /** Cuántos elementos se muestran en la grilla del bloque. En `listas` son los
   *  productos de cada lista (la grilla que ve el comprador). */
  limite?: number
  /** Solo `listas`: cuántas listas renderiza el bloque cuando no se eligieron
   *  listas específicas con `items`. Sin valor, el storefront usa su default. */
  limite_listas?: number
  items?: number[]
  /** Solo `categorias`: id de la categoría madre cuyas hijas pinta el bloque.
   *  Sin valor, el bloque pinta las categorías de primer nivel. */
  padre?: number
}

export interface SectionColumn {
  posicion: number
  colBotstrap: number // 12=1col, 6=2cols, 4=3cols, 3=4cols
  componente_id: number | string // 0 = empty user component
  bloque_codigo?: string // predefined system block (mutually exclusive with componente_id)
  config?: BlockConfig
}

export type ItemsType = 'categorias' | 'marcas' | 'productos' | 'listas' | 'combos' | 'gamas'

export interface PredefinedBlock {
  codigo: string
  label: string
  icon: string
  descripcion: string
  itemsType?: ItemsType
  itemsLabel?: string
  /** Etiqueta del campo `limite`. Nombrar lo que se cuenta evita el malentendido
   *  clásico: en `listas` el límite son productos, no listas. */
  limiteLabel?: string
  /** El bloque no pinta una grilla, así que el campo `limite` no aplica. */
  sinLimite?: boolean
  /** Se elige UN producto (buscador), guardado como `config.items[0]`. */
  productoUnico?: boolean
}

export const PREDEFINED_BLOCKS: PredefinedBlock[] = [
  { codigo: 'carrusel', label: 'Carrusel', icon: 'pi pi-images', descripcion: 'Slider de banners principal', limiteLabel: 'Cantidad de banners' },
  { codigo: 'categorias', label: 'Categorías', icon: 'pi pi-th-large', descripcion: 'Cuadrícula de categorías o de las subcategorías de una — puedes agregar varias', itemsType: 'categorias', itemsLabel: 'Categorías', limiteLabel: 'Cantidad de categorías' },
  { codigo: 'marcas', label: 'Marcas', icon: 'pi pi-tag', descripcion: 'Galería de marcas con logo', itemsType: 'marcas', itemsLabel: 'Marcas', limiteLabel: 'Cantidad de marcas' },
  { codigo: 'productos_destacados', label: 'Productos Destacados', icon: 'pi pi-star', descripcion: 'Los productos más populares (automático)', limiteLabel: 'Cantidad de productos' },
  { codigo: 'producto', label: 'Producto destacado', icon: 'pi pi-shopping-bag', descripcion: 'Un solo producto en grande: imagen, precio y botón', sinLimite: true, productoUnico: true },
  { codigo: 'listas', label: 'Lista de Productos', icon: 'pi pi-list', descripcion: 'Selecciona una lista curada — puedes agregar varias', itemsType: 'listas', itemsLabel: 'Listas de Productos', limiteLabel: 'Productos por lista' },
  // `gamas` se retiró: el storefront no tiene componente para ese código, así que
  // la columna quedaba en blanco. Reincorporarlo exige primero su renderer.
  { codigo: 'combos', label: 'Combos', icon: 'pi pi-box', descripcion: 'Combos especiales de productos', itemsType: 'combos', itemsLabel: 'Combos', limiteLabel: 'Cantidad de combos' },
]

/**
 * Modo del Home. Determina si el storefront arma la portada por su cuenta o si
 * la plantilla del comerciante es la portada completa.
 */
export type HomeModo = 'auto' | 'catalogo' | 'plantilla'

export interface HomeModeDefinition {
  value: HomeModo
  label: string
  icon: string
  descripcion: string
}

export const HOME_MODES: HomeModeDefinition[] = [
  {
    value: 'catalogo',
    label: 'Carrusel + catálogo',
    icon: 'pi pi-images',
    descripcion: 'El home clásico: tu carrusel y, debajo, todo tu catálogo de productos paginado. Nada más. Puedes agregar bloques HTML arriba o abajo.',
  },
  {
    value: 'auto',
    label: 'Home completo',
    icon: 'pi pi-bolt',
    descripcion: 'Además del carrusel, el home arma solo tus categorías, marcas, listas de productos y destacados. Puedes agregar bloques HTML arriba o abajo.',
  },
  {
    value: 'plantilla',
    label: 'Home a medida',
    icon: 'pi pi-th-large',
    descripcion: 'Tú defines el home completo con bloques. El carrusel y el catálogo solo aparecen si los agregas.',
  },
]

/**
 * Modo del pie de página (página 7). La barra de abajo (copyright, razón
 * social, políticas, libro de reclamaciones) se pinta siempre, en los tres.
 */
export type FooterModo = 'estandar' | 'bloques' | 'a_medida'

export const FOOTER_PAGE = 7

export const FOOTER_MODES: { value: FooterModo; label: string; icon: string; descripcion: string }[] = [
  {
    value: 'estandar',
    label: 'Estándar',
    icon: 'pi pi-bolt',
    descripcion: 'Se arma solo con la descripción de tu tienda, tus datos de contacto, tus locales y tus medios de pago.',
  },
  {
    value: 'bloques',
    label: 'Estándar + bloques',
    icon: 'pi pi-plus-circle',
    descripcion: 'El pie de página estándar, con tus bloques encima. Ideal para un banner, sellos o un mensaje propio.',
  },
  {
    value: 'a_medida',
    label: 'A medida',
    icon: 'pi pi-th-large',
    descripcion: 'Tus bloques reemplazan el pie de página. Abajo siempre quedan el copyright, tu razón social, las políticas y el libro de reclamaciones.',
  },
]

/** Bloques que arma el storefront solo, en orden, según el modo. */
export const HOME_AUTO_BLOCKS: Record<'auto' | 'catalogo', { codigo: string; label: string; icon: string }[]> = {
  catalogo: [
    { codigo: 'carrusel', label: 'Carrusel', icon: 'pi pi-images' },
    { codigo: 'catalogo', label: 'Catálogo de productos (paginado)', icon: 'pi pi-shopping-bag' },
  ],
  auto: [
    { codigo: 'carrusel', label: 'Carrusel', icon: 'pi pi-images' },
    { codigo: 'categorias', label: 'Categorías', icon: 'pi pi-th-large' },
    { codigo: 'marcas', label: 'Marcas', icon: 'pi pi-tag' },
    { codigo: 'listas', label: 'Listas de productos', icon: 'pi pi-list' },
    { codigo: 'productos_destacados', label: 'Productos destacados', icon: 'pi pi-star' },
  ],
}

/**
 * Zona de la página donde va una sección. `pre_descripcion` y `descripcion`
 * solo existen en la ficha de producto: se pintan pegadas a la descripción
 * larga (encima y debajo), para textos que el comerciante quiere en todas las
 * fichas sin copiarlos producto por producto.
 */
export type ZoneKey = 'header' | 'pre_descripcion' | 'descripcion' | 'footer'

/**
 * Ancho de una fila. `contenido` la alinea con el catálogo (respeta «Ancho del
 * catálogo» de Apariencia); `completo` la deja de borde a borde.
 */
export type SectionWidth = 'contenido' | 'completo'

export interface SectionWidthOption {
  value: SectionWidth
  label: string
  icon: string
  descripcion: string
}

export const SECTION_WIDTH_OPTIONS: SectionWidthOption[] = [
  {
    value: 'contenido',
    label: 'Contenido',
    icon: 'pi pi-align-center',
    descripcion: 'La fila se alinea con el catálogo y el resto de la página.',
  },
  {
    value: 'completo',
    label: 'Completo',
    icon: 'pi pi-arrows-h',
    descripcion: 'La fila ocupa todo el ancho de la pantalla, de borde a borde.',
  },
]

export interface PageSection {
  ubicacion: ZoneKey
  columnas: SectionColumn[]
  /** Elegido en el builder. Sin valor, la tienda se sigue viendo como antes de
   *  que existiera esta opción; ver `effectiveSectionWidth`. */
  ancho?: SectionWidth
}

/**
 * Ancho que hay que mostrar marcado en el builder.
 *
 * Las filas que nadie tocó no traen `ancho`, y el storefront las pinta como
 * siempre: un componente HTML (o un carrusel) a una columna ocupa toda la
 * pantalla, y cualquier otra fila queda dentro del contenedor. El selector
 * arranca en esa misma opción para que abrir el builder no sugiera un cambio
 * que no existe.
 */
export function effectiveSectionWidth(section: PageSection): SectionWidth {
  if (section.ancho) return section.ancho

  const [col] = section.columnas
  const unaColumnaAnchaPorHistoria =
    section.columnas.length === 1
    && !!col
    && (Number(col.componente_id) > 0 || col.bloque_codigo === 'carrusel')

  return unaColumnaAnchaPorHistoria ? 'completo' : 'contenido'
}

export interface PageLayout {
  header: SectionColumn[][]
  footer: SectionColumn[][]
}

export interface PageDefinition {
  id: number
  label: string
  zones: ZoneKey[]
}

export const PAGE_DEFINITIONS: PageDefinition[] = [
  // El Home expone `footer` solo para el modo automático: ahí los bloques HTML
  // del comerciante se pintan debajo del catálogo. En modo `plantilla` el
  // storefront lee únicamente `header`.
  { id: 1, label: 'Home', zones: ['header', 'footer'] },
  { id: 2, label: 'Catálogo', zones: ['header', 'footer'] },
  { id: 3, label: 'Detalle Producto', zones: ['header', 'pre_descripcion', 'descripcion', 'footer'] },
  { id: 4, label: 'Carrito', zones: ['header', 'footer'] },
  { id: 5, label: 'Checkout', zones: ['header', 'footer'] },
  { id: 6, label: 'Pago Confirmado', zones: ['header', 'footer'] },
  // No es una página: es el pie de página común a todo el sitio. Una sola zona;
  // `footer` es solo la clave en el JSON (en esta página no hay "contenido").
  { id: FOOTER_PAGE, label: 'Pie de página', zones: ['footer'] },
]

export interface ColumnLayout {
  key: string
  label: string
  colBs: number[] // ancho bootstrap (base 12) por columna; la suma debe ser 12
}

// `colBs` define el ancho de cada columna (sistema bootstrap base 12). El
// storefront usa estos valores para construir el grid-template-columns, así que
// soporta proporciones asimétricas además de las divisiones iguales.
export const COLUMN_LAYOUTS: ColumnLayout[] = [
  { key: '1', label: '1 columna', colBs: [12] },
  { key: '2', label: '2 columnas', colBs: [6, 6] },
  { key: '2-1', label: '2 : 1', colBs: [8, 4] },
  { key: '1-2', label: '1 : 2', colBs: [4, 8] },
  { key: '3-1', label: '3 : 1', colBs: [9, 3] },
  { key: '1-3', label: '1 : 3', colBs: [3, 9] },
  { key: '3', label: '3 columnas', colBs: [4, 4, 4] },
  { key: '4', label: '4 columnas', colBs: [3, 3, 3, 3] },
]

export const ZONE_LABELS: Record<ZoneKey, string> = {
  header: 'Arriba del contenido',
  pre_descripcion: 'Arriba de la descripción',
  descripcion: 'Debajo de la descripción',
  footer: 'Abajo del contenido',
}
