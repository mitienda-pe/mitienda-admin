# Responsividad del backoffice — backlog

Pantallas y componentes que necesitan más trabajo que un ajuste de clases para
verse bien en móvil, tablet o laptop chica. Lo que ya se arregló está en los
commits `fix(responsive)` / `feat(responsive)`; acá solo queda lo pendiente.

## Cómo se revisa

- Tienda de prueba: KamiZetas (#265).
- Anchos: 375 (móvil), 768 (tablet), 1024 y 1280 (laptop chica), 1440+.
- Chrome no deja achicar la ventana por debajo de ~600 px: se carga la app en
  un `<iframe>` del mismo origen con el ancho exacto (comparte la sesión).
- Detector de desbordes: con el iframe cargado, lista los elementos cuyo borde
  derecho sale del viewport y que no están dentro de un contenedor con scroll
  propio. Que no haya desbordes no significa que la vista se vea bien: después
  hay que mirarla.

## Reglas globales que ya existen (no repetirlas por vista)

En `src/assets/styles/main.css`, bloque "Responsivo (mobile first)":

- `.p-dialog { max-width: calc(100vw - 1rem) }`: los `<Dialog>` con
  `width: 600px` inline ya no desbordan; no hace falta `breakpoints` solo
  para eso.
- Bajo 640px la raíz es 14px (todo lo que va en rem se compacta) y los campos
  quedan en 16px para que iOS no haga zoom al enfocarlos.
- Paddings más chicos en móvil para Dialog, Card, TabView y DataTable; el
  paginador baja de línea y en móvil esconde "primera/última".
- `<main>` lleva `min-w-0`: una tabla ancha hace scroll dentro de su
  contenedor y no estira la página.

Convenciones para vistas nuevas:

- La raíz de la vista no lleva padding en móvil (`md:p-6`, no `p-6`): el
  `<main>` ya lo pone.
- Encabezado "título + botones": `flex flex-wrap gap-3 justify-between`.
- Grillas de formulario: `grid-cols-1 sm:grid-cols-2` (y un hijo que ocupa
  dos columnas, `sm:col-span-2`, nunca `col-span-2` a secas).
- Listado en tarjetas para móvil: ver `OrdersListView` (columna-tarjeta
  dentro del mismo DataTable, así no se duplica paginación ni orden) y
  `table-layout: fixed` bajo md, o un `truncate` ensancha la tarjeta.
  Ya lo usan Pedidos, Despacho, Clientes y Comprobantes.
- Barra lateral visible desde `xl` (1280). `isNarrowViewport()` (1024) es
  otra cosa: "celular" para el formulario simplificado y las métricas.

## Pendientes

| Prioridad | Vista / componente | Problema | Idea |
|-----------|--------------------|----------|------|
| Baja | Precios (`ProductPricesView`) | En móvil se ve el primer precio (sin IGV); "con IGV", afectación y estado quedan a un scroll horizontal | Tarjeta con los dos precios como inputs; ojo: la edición en línea y las variantes expandibles viven en las columnas actuales |
| Baja | Mapa de inventario NetSuite (diálogo) | Grilla de 12 columnas con lote, cantidades y fechas en una fila | Solo lo usa San Jorge y desde escritorio; atacar si lo piden |
| Baja | Reclamaciones, Compras, Links de pago | La 265 no tiene reclamos, compras ni links activos. Reclamaciones ya tiene tarjeta en el celular (mismo patrón que Pedidos), pero no se vio con filas reales; Compras y Links de pago siguen sin revisar con datos. En Categorías y Marcas el detector no encontró fila para hacer clic | Revisarlas con una tienda con datos, p. ej. la 8379 (26 reclamos) o la 23575 (19 links de pago) |

## Revisado sin desbordes a 375px

Detector limpio, después de los arreglos: Dashboard, Analítica Web, Clientes,
Pedidos (lista y detalle), Despacho (lista y detalle), Productos (lista,
detalle y alta), Precios, Stock, Compras, Inventario, Transferencias, todo
Catálogo, todo Marketing, todo Contenido y Apariencia, Facturación, Reparto,
Tu Tienda, Integraciones, POS, Perfil, Mis tiendas, y 26 formularios de alta
(`/new`). Con datos reales de la 265: Opiniones (con tarjeta), editor de
Plantilla, editores de Páginas (HTML, WYSIWYG y Visual Builder) y de Blog.
