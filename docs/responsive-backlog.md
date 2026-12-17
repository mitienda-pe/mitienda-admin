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

## Pendientes

| Prioridad | Vista / componente | Problema | Idea |
|-----------|--------------------|----------|------|
| Alta | Pedidos (`OrdersListView`) | En móvil la tabla hace scroll horizontal; el cliente ocupa 4 líneas y el estado de pago queda fuera de la vista | Vista de tarjetas bajo `md` (n.º, fecha, cliente, total, estado) |
| Alta | Diálogos, uno por uno | La regla global ya evita que desborden, pero no se revisó el contenido de cada uno (tablas y formularios de varias columnas dentro del modal) | Recorrer los ~100 `<Dialog>`, empezando por los de Pedidos, Productos y Facturación |
| Media | Plantilla (`/content/template`) | Editor de arrastrar en dos columnas apretadas a 375px | En móvil, panel de bloques como drawer o pestaña aparte; o avisar que se edita mejor en escritorio |
| Media | Otras tablas de listado (Clientes, Despacho, Comprobantes, Stock, Precios) | Mismo caso que Pedidos: scroll horizontal correcto, pero se lee mal en móvil | Tarjetas bajo `md` en las 3 o 4 más usadas desde el celular |
| Media | Listas que no tenían datos en la 265 | Opiniones, Reclamaciones, Links de pago, Compras, Páginas y Blog no tenían filas, así que no se revisó su detalle; en Categorías y Marcas el detector no encontró fila para hacer clic | Revisarlas con una tienda que tenga datos |
| Baja | Encabezado de Productos | En móvil "Reindexar buscador" y "Crear producto" ocupan una línea cada uno | Solo ícono en móvil para "Reindexar" |
| Baja | Recorrido de la interfaz (`tour-interface.ts`) | El paso "Menú de navegación" apunta a la barra lateral, que bajo 1280px está oculta (antes de este trabajo, bajo 1024px) | Que ese paso apunte al botón hamburguesa cuando la barra no se ve |

## Revisado sin desbordes a 375px

Detector limpio, después de los arreglos: Dashboard, Analítica Web, Clientes,
Pedidos (lista y detalle), Despacho (lista y detalle), Productos (lista,
detalle y alta), Precios, Stock, Compras, Inventario, Transferencias, todo
Catálogo, todo Marketing, todo Contenido y Apariencia, Facturación, Reparto,
Tu Tienda, Integraciones, POS, Perfil, Mis tiendas, y 26 formularios de alta
(`/new`).
