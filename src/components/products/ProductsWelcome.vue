<script setup lang="ts">
/**
 * Lo que ve una tienda que todavía no tiene productos (sin filtros puestos).
 * Antes veía "No se encontraron productos — ajusta los filtros": la mitad de
 * las pruebas gratis nunca cargó un producto. Acá se le dan tres caminos.
 */
const options = [
  {
    to: { name: 'ProductCreate', query: { ai: '1' } },
    icon: 'pi pi-sparkles',
    title: 'Crear con IA',
    text: 'Describe tu producto en una frase y llenamos el nombre, la descripción y el precio.',
    highlight: true,
  },
  {
    to: { name: 'ProductCreate' },
    icon: 'pi pi-pencil',
    title: 'Crear manualmente',
    text: 'Llena el formulario paso a paso, con fotos, precio y stock.',
    highlight: false,
  },
  {
    to: { name: 'ProductBulkImport' },
    icon: 'pi pi-file-excel',
    title: 'Importar desde Excel',
    text: '¿Ya tienes tu lista de productos? Súbelos todos de una vez con nuestra plantilla.',
    highlight: false,
  },
]
</script>

<template>
  <div class="bg-white rounded-lg shadow p-8 md:p-12">
    <div class="text-center max-w-xl mx-auto mb-8">
      <i class="pi pi-box text-5xl text-primary mb-4" aria-hidden="true" />
      <h3 class="text-2xl font-semibold text-secondary mb-2">Agrega tu primer producto</h3>
      <p class="text-secondary-500">
        Tu tienda empieza a vender cuando tiene productos. Elige la forma que te quede más cómoda:
        toma un par de minutos.
      </p>
    </div>
    <div class="grid gap-4 md:grid-cols-3">
      <router-link
        v-for="opt in options"
        :key="opt.title"
        :to="opt.to"
        class="group rounded-lg border p-5 transition-colors hover:border-primary hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="opt.highlight ? 'border-primary bg-primary/5' : 'border-secondary-200'"
      >
        <i :class="[opt.icon, 'text-2xl text-primary mb-3 block']" aria-hidden="true" />
        <span class="block font-semibold text-secondary group-hover:text-primary mb-1">{{ opt.title }}</span>
        <span class="block text-sm text-secondary-500">{{ opt.text }}</span>
      </router-link>
    </div>
  </div>
</template>
