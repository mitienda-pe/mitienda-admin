<template>
  <div>
    <!-- Breadcrumb -->
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <Button label="Volver a productos" icon="pi pi-arrow-left" text @click="router.push('/products')" />
      <div v-if="product" class="flex flex-wrap gap-2">
        <Button v-if="storeUrl && product.seo?.slug" label="Ver en tienda" icon="pi pi-external-link"
          severity="secondary" outlined @click="openProductInStore" />
        <Button label="Eliminar" icon="pi pi-trash" severity="danger" outlined
          @click="showDeleteDialog = true" />
      </div>
    </div>

    <!-- Recién creado: invitar a cargar el siguiente. La mitad de las pruebas
         que suben productos se queda en uno solo. -->
    <div v-if="product && justCreated"
      class="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <i class="pi pi-check-circle text-2xl text-primary"></i>
      <div class="flex-1">
        <p class="font-medium text-secondary-900">«{{ product.name }}» quedó creado.</p>
        <p class="text-sm text-secondary-600">¿Tienes más productos? Súbelos ahora y tu tienda se verá más completa.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button label="Agregar otro producto" icon="pi pi-plus" size="small"
          @click="router.push({ name: 'ProductCreate' })" />
        <Button label="Cerrar" size="small" text severity="secondary" @click="dismissJustCreated" />
      </div>
    </div>

    <!-- Loading -->
    <!-- Solo en la carga inicial (o al cambiar de producto). Las recargas tras
         guardar no tapan la ficha: desmontarla tiraba lo que los editores hijos
         (variantes, precios por mayor) tenían sin guardar. -->
    <div v-if="productsStore.isLoading && !hasLoadedThisProduct" class="flex justify-center py-20">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
    </div>

    <!-- Error -->
    <Message v-else-if="productsStore.error" severity="error">
      {{ productsStore.error }}
    </Message>

    <!-- Detalle del producto -->
    <div v-else-if="product" class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <!-- Columna Izquierda: 2/3 -->
      <div class="lg:col-span-2 space-y-6">
        <!-- Información del Producto (editable) -->
        <Card>
          <template #title>
            <span class="text-lg">Informacion del Producto</span>
          </template>
          <template #content>
            <div class="space-y-5">
              <!-- Nombre -->
              <div>
                <label for="edit-name" class="block text-sm font-medium text-secondary-700 mb-1">
                  Nombre <span class="text-red-500">*</span>
                </label>
                <InputText
                  id="edit-name"
                  v-model="form.name"
                  class="w-full"
                  :class="{ 'p-invalid': validationErrors.name }"
                />
                <small v-if="validationErrors.name" class="text-red-500">{{ validationErrors.name }}</small>
              </div>

              <!-- Tipo de producto (físico / servicio) -->
              <div v-if="productTypeStore.publicTypes.length > 1">
                <label class="block text-sm font-medium text-secondary-700 mb-1">Tipo</label>
                <SelectButton
                  v-model="form.product_type_id"
                  :options="productTypeStore.publicTypes"
                  optionLabel="name"
                  optionValue="id"
                  :allowEmpty="false"
                />
                <small class="block text-gray-500 mt-1">
                  {{ requiresShipping
                    ? 'Producto físico: requiere stock y envío.'
                    : 'Servicio: sin stock ni envío. El cliente recibe un código/QR de canje.' }}
                </small>
              </div>

              <!-- SKU + Barcode -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="edit-sku" class="block text-sm font-medium text-secondary-700 mb-1">SKU</label>
                  <InputText id="edit-sku" v-model="form.sku" class="w-full" />
                </div>
                <div>
                  <label for="edit-barcode" class="block text-sm font-medium text-secondary-700 mb-1">Codigo de barras</label>
                  <InputText id="edit-barcode" v-model="form.barcode" placeholder="Ej: 7501234567890" class="w-full" />
                </div>
              </div>

              <!-- Descripcion corta -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="edit-desc-short" class="block text-sm font-medium text-secondary-700">
                    Descripcion corta
                  </label>
                  <AiFieldGenerator
                    v-model="form.description_short"
                    preset="short-description"
                    :context="aiContext"
                    :max-length="300"
                    :button-id="AI_BUTTON_IDS.product.shortDescription"
                  />
                </div>
                <Textarea
                  id="edit-desc-short"
                  v-model="form.description_short"
                  rows="3"
                  class="w-full"
                  placeholder="Resumen breve del producto..."
                />
              </div>

              <!-- MercadoLibre (read-only) -->
              <div v-if="product.external_categories?.mercadolibre" class="border-t border-gray-200 pt-4">
                <div class="flex items-start gap-2">
                  <i class="pi pi-shopping-cart text-yellow-500 mt-0.5"></i>
                  <span class="text-sm text-secondary-600">
                    <span class="font-semibold">MercadoLibre: </span>{{ product.external_categories.mercadolibre.name }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Variantes del Producto -->
        <ProductVariantEditor
          v-if="product"
          ref="variantEditorRef"
          :product-id="product.id"
          :has-variants-prop="product.has_variation_attributes || false"
          :default-price="form.price"
          :images="product.images || []"
          :igv-percent="form.igv_percent || storeConfigStore.taxRatePercent"
          @variants-saved="reloadProduct"
          @variants-toggle="handleVariantsToggle"
        />

        <!-- Precios por mayor (descuentos por volumen) -->
        <WholesalePriceEditor
          v-if="product && wholesalePricesEnabled"
          :key="`wholesale-${product.id}`"
          :product-id="product.id"
          :base-price="form.price ?? product.price"
          :has-variants="product.has_variation_attributes || false"
          :unit-singular="saleUnitSingularLabel"
          :unit-plural="saleUnitPluralLabel"
        />

        <!-- Control por lotes y vencimiento (perecibles) -->
        <ProductLotManager
          v-if="product"
          :product-id="product.id"
          :managed="productLotsManaged"
          :store-enabled="lotsStoreEnabled"
          :has-variants="product.has_variation_attributes || false"
          @update:managed="onLotsManagedChange"
        />

        <!-- Kardex del producto: se abre el listado ya filtrado por este producto -->
        <Card v-if="product && inventoryEnabled">
          <template #title><span class="text-lg">Movimientos de inventario</span></template>
          <template #content>
            <div class="flex items-center justify-between gap-4">
              <p class="text-sm text-secondary-500">
                Historial de ingresos, salidas, ventas y transferencias de este producto.
              </p>
              <AppButton
                label="Ver kardex"
                icon="pi pi-book"
                variant="outlined"
                @click="$router.push({ name: 'InventoryMovements', query: { producto_id: product.id } })"
              />
            </div>
          </template>
        </Card>

        <!-- Descripcion -->
        <Card>
          <template #title>
            <div class="flex items-center justify-between w-full">
              <span class="text-lg">Descripción larga</span>
              <div class="flex gap-2">
                <Button label="Editar Texto" icon="pi pi-file-edit" size="small" severity="secondary" outlined
                  @click="openDescriptionEditor('wysiwyg')" />
                <Button label="Editar Codigo" icon="pi pi-code" size="small" severity="secondary" outlined
                  @click="openDescriptionEditor('code')" />
              </div>
            </div>
          </template>
          <template #content>
            <div v-if="product.description_html" class="text-secondary-600 prose prose-sm max-w-none [word-break:break-word]"
              v-html="sanitizeHtml((product.description_html || '').replace(/&nbsp;/g, ' '))"></div>
            <p v-else-if="product.description" class="text-secondary-600">{{ product.description }}</p>
            <p v-else class="text-secondary-400 italic">Sin descripcion. Usa los botones de arriba para agregar una.</p>
          </template>
        </Card>

        <!-- Galeria de imagenes -->
        <ProductImageGallery
          v-if="product"
          :images="product.images"
          :product-id="product.id"
          :product-name="product.name"
          @add-image="showImageUploader = true"
          @delete-image="handleImageDelete"
          @reorder="handleImageReorder"
        />

        <!-- Video del producto -->
        <Card>
          <template #title>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <i class="pi pi-video"></i>
                Video
              </div>
              <Button v-if="!hasVideo" label="Anadir Video" icon="pi pi-plus" size="small"
                @click="showVideoUploader = true" />
            </div>
          </template>
          <template #content>
            <ProductVideoPlayer v-if="hasVideo" :video="product.video || null" :product-id="product.id"
              @delete="handleVideoDelete" @refresh="handleVideoRefresh" />
            <div v-else class="text-center py-8 text-gray-500">
              <i class="pi pi-video text-4xl mb-3 block"></i>
              <p>No hay video disponible</p>
            </div>
          </template>
        </Card>

        <!-- Documentos del producto -->
        <Card>
          <template #title>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <i class="pi pi-file-pdf"></i>
                Documentos
                <span class="text-sm text-gray-600 font-normal">
                  ({{ product.documents?.length || 0 }}/3)
                </span>
              </div>
              <Button v-if="(product.documents?.length || 0) < 3" label="Agregar Documento" icon="pi pi-plus"
                size="small" @click="showDocumentUploader = true" />
            </div>
          </template>
          <template #content>
            <ProductDocumentList :product-id="product.id" :documents="product.documents || []"
              @delete-success="handleDocumentDelete" @delete-error="handleDocumentError" />
          </template>
        </Card>

        <!-- Productos relacionados («También te puede interesar» del PDP) -->
        <Card>
          <template #title>
            <div class="flex items-center gap-2">
              <i class="pi pi-link"></i>
              Productos relacionados
            </div>
          </template>
          <template #content>
            <ProductRelatedEditor :product-id="product.id" />
          </template>
        </Card>

        <!-- SEO -->
        <Card>
          <template #title>
            <span class="text-lg">SEO</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <!-- Meta Title -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="edit-meta-title" class="block text-sm font-medium text-secondary-700">
                    Meta Title
                  </label>
                  <AiFieldGenerator
                    v-model="form.meta_title"
                    preset="meta-title"
                    :context="aiContext"
                    :max-length="150"
                    :button-id="AI_BUTTON_IDS.product.metaTitle"
                  />
                </div>
                <InputText
                  id="edit-meta-title"
                  v-model="form.meta_title"
                  class="w-full"
                  :placeholder="form.name || 'Titulo para buscadores'"
                  maxlength="150"
                />
                <small class="text-gray-400">
                  {{ (form.meta_title || '').length }}/150 caracteres
                  <span v-if="!form.meta_title" class="text-secondary-400"> — se usara el nombre del producto</span>
                </small>
              </div>

              <!-- Meta Description -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="edit-meta-desc" class="block text-sm font-medium text-secondary-700">
                    Meta Description
                  </label>
                  <AiFieldGenerator
                    v-model="form.meta_description"
                    preset="meta-description"
                    :context="aiContext"
                    :max-length="160"
                    :button-id="AI_BUTTON_IDS.product.metaDescription"
                  />
                </div>
                <Textarea
                  id="edit-meta-desc"
                  v-model="form.meta_description"
                  rows="3"
                  class="w-full"
                  placeholder="Descripcion para buscadores (max 160 caracteres)"
                  maxlength="160"
                />
                <small class="text-gray-400">
                  {{ (form.meta_description || '').length }}/160 caracteres
                  <span v-if="!form.meta_description && form.description_short" class="text-secondary-400"> — se usara la descripcion corta</span>
                </small>
              </div>

              <!-- Slug (URL) -->
              <div>
                <label for="edit-slug" class="block text-sm font-medium text-secondary-700 mb-1">
                  Slug (URL)
                </label>
                <InputText
                  id="edit-slug"
                  v-model="form.slug"
                  class="w-full font-mono text-sm"
                  placeholder="mi-producto-ejemplo"
                  @blur="form.slug = slugify(form.slug ?? '')"
                />
                <small class="text-yellow-600">
                  <i class="pi pi-exclamation-triangle mr-1"></i>
                  Solo letras sin tildes, números y guiones. Cambiar el slug puede romper enlaces existentes
                </small>
              </div>

              <!-- OpenGraph Image -->
              <div>
                <label class="block text-sm font-medium text-secondary-700 mb-1">
                  OpenGraph Image
                </label>
                <div v-if="form.meta_image" class="relative">
                  <img
                    :src="form.meta_image"
                    alt="OpenGraph Image"
                    class="w-full rounded border aspect-[1200/630] object-cover"
                  />
                  <div class="flex gap-2 mt-2">
                    <Button
                      label="Reemplazar"
                      icon="pi pi-refresh"
                      size="small"
                      outlined
                      @click="ogImageInput?.click()"
                    />
                    <Button
                      label="Eliminar"
                      icon="pi pi-trash"
                      size="small"
                      severity="danger"
                      outlined
                      @click="handleDeleteOgImage"
                    />
                  </div>
                </div>
                <div
                  v-else
                  class="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-gray-50 aspect-[1200/630]"
                  @click="ogImageInput?.click()"
                >
                  <i class="pi pi-image text-3xl text-gray-400"></i>
                  <span class="text-sm text-gray-500 mt-2">Subir imagen</span>
                  <span class="text-xs text-gray-400">1200x630 px recomendado</span>
                </div>
                <input
                  :ref="(el: any) => { ogImageInput = el }"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  @change="handleOgImageSelect"
                />
              </div>

              <!-- Vista previa en buscadores -->
              <div class="border-t border-gray-200 pt-4">
                <h4 class="text-xs font-semibold text-secondary-500 uppercase mb-2">Vista previa en buscadores</h4>
                <div class="bg-white border rounded-lg p-3">
                  <div class="text-primary text-base font-medium truncate">
                    {{ form.meta_title || form.name || 'Sin titulo' }}
                  </div>
                  <div class="text-green-700 text-xs truncate">
                    {{ storeUrl || 'https://mitienda.pe' }}/producto/{{ form.slug || '...' }}
                  </div>
                  <div class="text-gray-600 text-sm mt-1 line-clamp-2">
                    {{ form.meta_description || (form.description_short || '').substring(0, 160) || 'Sin descripcion' }}
                  </div>
                </div>
              </div>

              <!-- Permalink de carrito -->
              <div v-if="storeUrl && product" class="border-t border-gray-200 pt-4">
                <h4 class="text-xs font-semibold text-secondary-500 uppercase mb-2">Permalink de carrito</h4>
                <div class="flex items-center gap-2">
                  <InputText
                    :modelValue="cartPermalink"
                    readonly
                    class="w-full text-xs font-mono"
                  />
                  <Button
                    icon="pi pi-copy"
                    severity="secondary"
                    outlined
                    size="small"
                    v-tooltip="'Copiar enlace'"
                    @click="copyPermalink"
                  />
                </div>
                <small class="text-gray-400 mt-1 block">
                  Este enlace agrega el producto directamente al carrito de compras
                </small>
              </div>
            </div>
          </template>
        </Card>

        <!-- Dimensiones y Peso (no aplica a servicios) -->
        <Card v-if="requiresShipping">
          <template #title>
            <span class="text-lg">Dimensiones y Peso</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <!-- Dimensiones -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <h4 class="text-sm font-semibold text-secondary-700">Dimensiones</h4>
                  <Dropdown
                    id="edit-dim-unit"
                    v-model="form.dimensions_unit"
                    :options="dimensionUnitOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-40"
                  />
                </div>
                <div class="grid grid-cols-3 gap-3">
                  <div>
                    <label for="edit-height" class="block text-xs font-medium text-secondary-600 mb-1">Altura</label>
                    <InputNumber
                      id="edit-height"
                      v-model="form.height"
                      :min="0"
                      :minFractionDigits="0"
                      :maxFractionDigits="2"
                      class="w-full"
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <label for="edit-width" class="block text-xs font-medium text-secondary-600 mb-1">Ancho</label>
                    <InputNumber
                      id="edit-width"
                      v-model="form.width"
                      :min="0"
                      :minFractionDigits="0"
                      :maxFractionDigits="2"
                      class="w-full"
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <label for="edit-length" class="block text-xs font-medium text-secondary-600 mb-1">Largo</label>
                    <InputNumber
                      id="edit-length"
                      v-model="form.length"
                      :min="0"
                      :minFractionDigits="0"
                      :maxFractionDigits="2"
                      class="w-full"
                      placeholder="0"
                    />
                  </div>
                </div>
              </div>

              <Divider />

              <!-- Peso -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <h4 class="text-sm font-semibold text-secondary-700">Peso</h4>
                  <Dropdown
                    id="edit-weight-unit"
                    v-model="form.weight_unit"
                    :options="weightUnitOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-40"
                  />
                </div>
                <InputNumber
                  id="edit-weight"
                  v-model="form.weight"
                  :min="0"
                  :minFractionDigits="0"
                  :maxFractionDigits="2"
                  class="w-full"
                  placeholder="0"
                />
              </div>

              <!-- Peso volumetrico (calculado) -->
              <div v-if="calculatedVolumetricWeight" class="bg-gray-50 rounded-lg p-3">
                <div class="flex justify-between items-center">
                  <span class="text-sm text-secondary-600">Peso volumetrico (calculado):</span>
                  <span class="font-medium">{{ calculatedVolumetricWeight.toFixed(2) }} kg</span>
                </div>
                <small class="text-gray-400">Alto x Ancho x Largo / 5000</small>
              </div>
            </div>
          </template>
        </Card>

        <!-- Opciones de Envio por Producto (no aplica a servicios) -->
        <Card v-if="showProductShipping && requiresShipping">
          <template #title>
            <span class="text-lg">Opciones de Envío</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <p class="text-sm text-gray-500">
                El costo de envío de este producto se calcula multiplicando el factor por la tarifa de envío del destino.
              </p>

              <!-- Factor de conversion -->
              <div>
                <label for="edit-shipping-factor" class="block text-sm font-medium text-secondary-700 mb-1">
                  Factor de conversión de envío
                </label>
                <InputNumber
                  id="edit-shipping-factor"
                  v-model="form.shipping_conversion_factor"
                  :min="0"
                  :minFractionDigits="2"
                  :maxFractionDigits="2"
                  :step="0.1"
                  class="w-full"
                  placeholder="1.00"
                />
                <small class="text-gray-400 mt-1 block">
                  Ej: 1.00 = tarifa normal, 1.50 = 50% más, 0.50 = mitad de la tarifa
                </small>
              </div>

              <!-- Envio por unidad -->
              <div class="flex items-center justify-between border-t border-gray-100 pt-4">
                <div>
                  <p class="text-sm font-medium text-secondary-700">Cobrar envío por unidad</p>
                  <p class="text-xs text-gray-500">
                    Si está activo, el costo de envío se multiplica por la cantidad del producto en el carrito
                  </p>
                </div>
                <InputSwitch v-model="form.shipping_per_unit" />
              </div>
            </div>
          </template>
        </Card>

        <!-- Modo de entrega. Fuera de "Opciones de Envío": esa tarjeta solo se ve
             con envío por producto activo, y la restricción aplica a toda tienda. -->
        <Card v-if="requiresShipping">
          <template #title>
            <span class="text-lg">Modo de entrega</span>
          </template>
          <template #content>
            <label for="edit-delivery-mode" class="block text-sm font-medium text-secondary-700 mb-1">
              ¿Cómo se puede entregar este producto?
            </label>
            <Dropdown
              id="edit-delivery-mode"
              v-model="form.delivery_mode"
              :options="deliveryModeOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
            <small class="text-gray-400 mt-1 block">
              Si el carrito mezcla este producto con otros, manda la restricción. Un producto
              "solo envío" y otro "solo recojo" no se pueden comprar en el mismo pedido.
            </small>
          </template>
        </Card>

      </div>

      <!-- Columna Derecha: Sidebar 1/3 -->
      <div class="space-y-6">
        <!-- Card Estado, Precios y Stock -->
        <Card>
          <template #title>
            <span class="text-lg">Estado, Precios y Stock</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <!-- Publicado + Orden -->
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                  <InputSwitch
                    id="edit-published"
                    v-model="form.published"
                  />
                  <label for="edit-published" class="text-sm font-medium text-secondary-700 cursor-pointer">
                    Publicado en Web
                  </label>
                </div>
                <div class="flex items-center gap-2">
                  <label for="edit-order" class="text-sm text-secondary-700">Orden:</label>
                  <InputNumber
                    id="edit-order"
                    v-model="form.order"
                    :min="0"
                    :max="2147483647"
                    :useGrouping="false"
                    class="w-20"
                  />
                </div>
              </div>

              <!-- Publicado en POS -->
              <div class="flex items-start gap-3">
                <InputSwitch
                  id="edit-published-pos"
                  v-model="form.published_pos"
                />
                <div>
                  <label for="edit-published-pos" class="text-sm font-medium text-secondary-700 cursor-pointer">
                    Publicado en POS
                  </label>
                  <p class="text-xs text-secondary-500 mt-0.5">
                    Controla si aparece en el catálogo del punto de venta. Es independiente de "Publicado en Web".
                  </p>
                </div>
              </div>

              <!-- Destacado -->
              <div class="flex items-start gap-3">
                <InputSwitch
                  id="edit-featured"
                  v-model="form.featured"
                />
                <div>
                  <label for="edit-featured" class="text-sm font-medium text-secondary-700 cursor-pointer block">
                    Destacado
                  </label>
                  <p class="text-xs text-secondary-500 mt-0.5">
                    Aparece primero en la seccion "Productos destacados" del home.
                  </p>
                </div>
              </div>

              <!-- Precios -->
              <div class="border-t border-gray-200 pt-4">
                <h4 class="text-sm font-semibold text-secondary-700 mb-3">Precios e Impuestos</h4>

                <div class="mb-3">
                  <label for="edit-tax" class="block text-xs font-medium text-secondary-600 mb-1">
                    Afectacion {{ storeConfigStore.taxLabel }}
                  </label>
                  <Dropdown
                    id="edit-tax"
                    v-model="form.tax_affectation"
                    :options="taxAffectationOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-full"
                    @change="onTaxAffectationChange"
                  />
                </div>

                <div v-if="showTaxRateSelector" class="mb-3">
                  <label for="edit-tax-rate" class="block text-xs font-medium text-secondary-600 mb-1">
                    Tasa de {{ storeConfigStore.taxLabel }}
                  </label>
                  <Dropdown
                    id="edit-tax-rate"
                    v-model="form.igv_percent"
                    :options="taxRateSelectOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-full"
                    @change="onTaxRateChange"
                  />
                  <small class="block text-gray-500 mt-1 text-xs">
            <template v-if="storeConfigStore.countryConfig?.iso2 === 'CR'">
              General 13%. Los protectores solares registrados ante el Ministerio de Salud que no dañan los arrecifes van al 1% (Ley 10548).
            </template>
            <template v-else>General {{ storeConfigStore.taxRatePercent }}%.</template>
          </small>
                </div>

                <!-- ICBPER (Ley 30884). NO dispara onTaxAffectationChange: el
                     tributo va encima del IGV y no altera price_without_tax. -->
                <div v-if="storeConfigStore.isPeru" class="mb-3 flex items-start gap-2">
                  <Checkbox
                    inputId="edit-icbper"
                    v-model="form.icbper"
                    :binary="true"
                  />
                  <label for="edit-icbper" class="cursor-pointer">
                    <span class="block text-xs font-medium text-secondary-600">Bolsa plástica (ICBPER)</span>
                    <span class="block text-xs text-gray-500">Cobra S/ 0.50 por unidad además del IGV (Ley N.° 30884).</span>
                  </label>
                </div>

                <!-- Código de producto SUNAT (Catálogo N.° 25): va en la boleta y la factura. -->
                <div v-if="storeConfigStore.isPeru" class="mb-3">
                  <SunatCodeField
                    v-model="form.sunat_code"
                    input-id="edit-sunat-code"
                    :product-name="form.name"
                  />
                </div>

                <!-- Precio/costo manual: solo sin variaciones. Con variantes el
                     precio y costo se definen por variante (panel "Variantes");
                     la afectación IGV de arriba sí es del producto y se mantiene. -->
                <p v-if="product.has_variation_attributes" class="text-xs text-gray-500">
                  Este producto usa variantes: el precio y el costo se definen en cada variante (panel "Variantes").
                </p>
                <div v-else class="space-y-3">
                  <div>
                    <label for="edit-price" class="block text-xs font-medium text-secondary-600 mb-1">
                      Precio con {{ storeConfigStore.taxLabel }} ({{ currencySymbol }})
                    </label>
                    <InputNumber
                      id="edit-price"
                      :modelValue="form.price"
                      @update:modelValue="onPriceChange"
                      mode="currency"
                      :currency="currencyIso"
                      currencyDisplay="narrowSymbol"
                      locale="es-PE"
                      :min="0"
                      :minFractionDigits="2"
                      :maxFractionDigits="2"
                      class="w-full"
                    />
                  </div>
                  <div>
                    <label for="edit-price-no-tax" class="block text-xs font-medium text-secondary-600 mb-1">
                      Precio sin {{ storeConfigStore.taxLabel }} ({{ currencySymbol }})
                    </label>
                    <InputNumber
                      id="edit-price-no-tax"
                      :modelValue="form.price_without_tax"
                      @update:modelValue="onPriceWithoutTaxChange"
                      :min="0"
                      :minFractionDigits="2"
                      :maxFractionDigits="8"
                      class="w-full"
                    />
                    <small class="text-gray-400">Hasta 8 decimales</small>
                  </div>
                  <div>
                    <label for="edit-cost" class="block text-xs font-medium text-secondary-600 mb-1">
                      Costo de compra<template v-if="storeConfigStore.chargesTax"> (sin {{ storeConfigStore.taxLabel }})</template>
                    </label>
                    <CostInput
                      v-model="form.cost"
                      input-id="edit-cost"
                      :taxable="form.tax_affectation === 1"
                      :rate-percent="form.igv_percent"
                    />
                    <small class="text-gray-400">
                      Para calcular tu ganancia. No se muestra al cliente. Las compras lo actualizan con el costo promedio.
                      <span v-if="estimatedMargin !== null">Margen estimado: <span class="font-semibold text-primary">{{ estimatedMargin }}%</span></span>
                    </small>
                  </div>
                </div>

                <p v-if="product.price_range?.has_range" class="text-xs text-secondary-400 mt-2">
                  Variantes: {{ currencySymbol }} {{ product.price_range.min?.toFixed(2) }} - {{ currencySymbol }} {{ product.price_range.max?.toFixed(2) }}
                </p>
                <div class="flex gap-3 mt-2 text-xs text-secondary-500">
                  <span v-if="product.compare_price">
                    Comparacion: {{ formatCurrency(product.compare_price) }}
                  </span>
                </div>
              </div>

              <!-- Stock general: solo aplica sin variaciones. Con variantes el
                   stock vive en cada variante (panel "Variantes"); el stock del
                   producto padre queda residual y mostrarlo confunde. -->
              <div v-if="product.has_variation_attributes" class="border-t border-gray-200 pt-4">
                <h4 class="text-sm font-semibold text-secondary-700 mb-3">Stock</h4>
                <p class="text-xs text-gray-500">
                  Este producto usa variantes: el stock se gestiona en cada variante (panel "Variantes").
                </p>
              </div>

              <!-- Stock -->
              <div v-else class="border-t border-gray-200 pt-4">
                <h4 class="text-sm font-semibold text-secondary-700 mb-3">Stock</h4>
                <div class="flex items-center gap-3">
                  <InputNumber
                    id="edit-stock"
                    v-model="form.stock"
                    :min="0"
                    :useGrouping="false"
                    :disabled="form.unlimited_stock || productLotsManaged || inventoryOn"
                    class="w-24"
                  />
                  <div class="flex items-center gap-2">
                    <Checkbox
                      id="edit-unlimited"
                      v-model="form.unlimited_stock"
                      :binary="true"
                      :disabled="productLotsManaged"
                    />
                    <label for="edit-unlimited" class="text-sm text-secondary-700 cursor-pointer">
                      Ilimitado
                    </label>
                  </div>
                  <i
                    v-if="!form.unlimited_stock"
                    class="pi pi-circle-fill text-xs"
                    :class="{
                      'text-red-500': (form.stock ?? 0) === 0,
                      'text-yellow-500': (form.stock ?? 0) > 0 && (form.stock ?? 0) <= 5,
                      'text-green-500': (form.stock ?? 0) > 5,
                    }"
                  ></i>
                </div>
                <p v-if="inventoryOn && !productLotsManaged" class="text-xs text-gray-500 mt-2">
                  Con el inventario activo, el stock se cambia registrando un movimiento, para que quede
                  en el kardex.
                  <router-link to="/inventory/movements" class="text-primary hover:underline">Registrar movimiento</router-link>
                </p>
                <p v-if="productLotsManaged" class="text-xs text-amber-600 mt-2">
                  Este producto se gestiona por lotes: el stock se ajusta registrando o dando de baja lotes (panel "Control por lotes").
                </p>

                <!-- Venta al peso -->
                <div class="mt-4">
                  <div class="flex items-center gap-2">
                    <Checkbox
                      id="edit-sold-by-weight"
                      v-model="form.sold_by_weight"
                      :binary="true"
                    />
                    <label for="edit-sold-by-weight" class="text-sm text-secondary-700 cursor-pointer">
                      Vender al peso
                    </label>
                    <Dropdown
                      v-if="form.sold_by_weight"
                      id="edit-sale-unit"
                      v-model="form.weight_unit"
                      :options="weightUnitOptions"
                      optionLabel="label"
                      optionValue="value"
                      class="w-44"
                    />
                  </div>
                  <p v-if="form.sold_by_weight" class="text-xs text-gray-500 mt-2">
                    En el POS se ingresa el peso (ej. 0.250) y el precio se calcula como peso × precio. El precio del producto se interpreta como precio por {{ saleUnitShortLabel }}. Recomendado con stock ilimitado.
                  </p>
                </div>

                <!-- Presentación (unidad de venta). Solo aplica cuando el producto
                     se vende por piezas: en venta al peso la unidad ya es el kilo. -->
                <div v-if="!form.sold_by_weight" class="mt-4">
                  <label class="block text-sm text-secondary-700 mb-1">Se vende por</label>
                  <div class="flex flex-wrap items-center gap-2">
                    <Dropdown
                      id="edit-unit-code"
                      v-model="form.unit_code"
                      :options="saleUnitOptions"
                      optionLabel="label"
                      optionValue="value"
                      class="w-44"
                    />
                    <template v-if="hasCustomSaleUnit">
                      <span class="text-sm text-secondary-700">de</span>
                      <InputNumber
                        id="edit-unit-content"
                        v-model="form.unit_content"
                        :min="2"
                        :max="100000"
                        :useGrouping="false"
                        placeholder="12"
                        inputClass="w-24"
                      />
                      <span class="text-sm text-secondary-700">unidades (opcional)</span>
                    </template>
                  </div>
                  <p class="text-xs text-gray-500 mt-2">
                    <template v-if="hasCustomSaleUnit">
                      La tienda dirá "a partir de 5 {{ saleUnitPluralLabel }}" en vez de "5 unidades". El precio y el stock siguen siendo por {{ saleUnitSingularLabel }}: no cambia ningún cálculo.
                    </template>
                    <template v-else>
                      Cambia cómo se cuentan las cantidades en la tienda y en el carrito. Útil si el producto se vende por caja, blíster o docena.
                    </template>
                  </p>
                </div>

                <!-- NetSuite sync (solo si la tienda tiene ERP) -->
                <div v-if="hasErpIntegration" class="flex flex-wrap items-center gap-2 mt-3">
                  <Button
                    icon="pi pi-search"
                    label="Consultar"
                    size="small"
                    severity="info"
                    outlined
                    @click="queryNetsuiteStock"
                    :disabled="form.unlimited_stock"
                  />
                  <Button
                    icon="pi pi-sync"
                    label="Sincronizar"
                    size="small"
                    severity="success"
                    outlined
                    :loading="isSyncingStock"
                    @click="syncStockWithNetsuite"
                    :disabled="form.unlimited_stock"
                  />
                  <span v-if="netsuiteStock !== null" class="text-xs text-gray-500">
                    NetSuite: {{ netsuiteStock }}
                  </span>
                </div>
              </div>

              <!-- Cantidad mínima de compra. Siempre visible: a diferencia del
                   tope, no depende de un interruptor de la tienda. Se cuenta
                   por línea, así que con variantes aplica a cada una. -->
              <div class="border-t border-gray-200 pt-4">
                <h4 class="text-sm font-semibold text-secondary-700 mb-3">Cantidad mínima de compra</h4>
                <div class="flex items-center gap-3">
                  <InputNumber
                    id="edit-min-purchase"
                    v-model="form.min_purchase_qty"
                    :min="0"
                    :max="9999"
                    :useGrouping="false"
                    class="w-24"
                  />
                  <span class="text-sm text-secondary-500">unidades por compra</span>
                </div>
                <p v-if="validationErrors.min_purchase_qty" class="text-xs text-red-500 mt-1">{{ validationErrors.min_purchase_qty }}</p>
                <p class="text-xs text-gray-500 mt-2">
                  0 = sin mínimo. Con variantes, el mínimo aplica a cada una. Solo aplica a la tienda virtual.
                </p>
              </div>

              <!-- Cantidad máxima de compra. Va fuera del bloque de stock porque
                   el tope aplica igual a productos con variantes: es un límite
                   del producto, no del inventario. -->
              <div v-if="purchaseLimitEnabled" class="border-t border-gray-200 pt-4">
                <h4 class="text-sm font-semibold text-secondary-700 mb-3">Cantidad máxima de compra</h4>
                <div class="flex items-center gap-3">
                  <InputNumber
                    id="edit-max-purchase"
                    v-model="form.max_purchase_qty"
                    :min="0"
                    :max="9999"
                    :useGrouping="false"
                    class="w-24"
                  />
                  <span class="text-sm text-secondary-500">unidades por compra</span>
                </div>
                <p class="text-xs text-gray-500 mt-2">
                  0 = sin límite. Solo aplica a la tienda virtual; las ventas del POS no tienen tope.
                </p>
              </div>

              <!-- Fechas -->
              <div class="border-t border-gray-200 pt-4 text-xs text-secondary-500 space-y-1">
                <p><span class="font-medium">Creado:</span> {{ formatDate(product.created_at) }}</p>
                <p><span class="font-medium">Actualizado:</span> {{ formatDate(product.updated_at) }}</p>
              </div>
            </div>
          </template>
        </Card>

        <!-- Card Marca y Gamma -->
        <Card>
          <template #title>
            <span class="text-lg">Marca y Gamma</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <div>
                <label for="edit-brand" class="block text-sm font-medium text-secondary-700 mb-1">
                  Marca
                </label>
                <Dropdown
                  id="edit-brand"
                  v-model="form.brand_id"
                  :options="catalogStore.brands"
                  optionLabel="name"
                  optionValue="id"
                  placeholder="Seleccionar marca"
                  showClear
                  class="w-full"
                  @change="handleBrandChange"
                />
              </div>
              <div>
                <label for="edit-gamma" class="block text-sm font-medium text-secondary-700 mb-1">
                  Gamma (sub-marca)
                </label>
                <Dropdown
                  id="edit-gamma"
                  v-model="form.gamma_id"
                  :options="gammaOptions"
                  optionLabel="tiendagamma_nombre"
                  optionValue="tiendagamma_id"
                  placeholder="Seleccionar gamma"
                  showClear
                  class="w-full"
                  :disabled="!form.brand_id || gammaOptions.length === 0"
                />
                <small v-if="form.brand_id && gammaOptions.length === 0" class="text-gray-500">
                  Esta marca no tiene gammas
                </small>
              </div>
            </div>
          </template>
        </Card>

        <!-- Card Categorias -->
        <Card>
          <template #title>
            <span class="text-lg">Categorias</span>
          </template>
          <template #content>
            <ProductCategoryTree
              v-model="form.categories"
              :categories="catalogStore.categories"
            />
          </template>
        </Card>

        <!-- Etiquetas del producto -->
        <ProductTagAssignment v-if="product" :product-id="product.id" />

        <!-- Promociones avanzadas que alcanzan al producto y cuál gana -->
        <ProductPromotionsCard v-if="product" :product-id="product.id" />

        <!-- Interesados en el aviso de "ya está disponible" -->
        <ProductStockNotifications v-if="product" :product-id="product.id" />

        <!-- Categorias Externas -->
        <Card>
          <template #title>
            <span class="text-lg">Categorias Externas</span>
          </template>
          <template #content>
            <div class="space-y-4">
              <!-- Facebook -->
              <div>
                <div class="flex items-center gap-2 mb-1">
                  <i class="pi pi-facebook text-primary"></i>
                  <span class="text-sm font-semibold text-secondary-700">Facebook</span>
                </div>
                <div v-if="facebookCategoryDisplay" class="flex items-center gap-2">
                  <span class="text-sm text-secondary-600 flex-1 truncate" :title="facebookCategoryDisplay">{{ facebookCategoryDisplay }}</span>
                  <Button icon="pi pi-pencil" text size="small" @click="openExtCategoryDialog('facebook')" v-tooltip="'Cambiar'" />
                  <Button icon="pi pi-times" text size="small" severity="danger" @click="unlinkExtCategory('facebook')" v-tooltip="'Desvincular'" />
                </div>
                <div v-else>
                  <Button label="Vincular" icon="pi pi-link" text size="small" @click="openExtCategoryDialog('facebook')" />
                </div>
              </div>

              <!-- Google -->
              <div class="border-t border-gray-200 pt-4">
                <div class="flex items-center gap-2 mb-1">
                  <i class="pi pi-google text-red-600"></i>
                  <span class="text-sm font-semibold text-secondary-700">Google</span>
                </div>
                <div v-if="googleCategoryDisplay" class="flex items-center gap-2">
                  <span class="text-sm text-secondary-600 flex-1 truncate" :title="googleCategoryDisplay">{{ googleCategoryDisplay }}</span>
                  <Button icon="pi pi-pencil" text size="small" @click="openExtCategoryDialog('google')" v-tooltip="'Cambiar'" />
                  <Button icon="pi pi-times" text size="small" severity="danger" @click="unlinkExtCategory('google')" v-tooltip="'Desvincular'" />
                </div>
                <div v-else>
                  <Button label="Vincular" icon="pi pi-link" text size="small" @click="openExtCategoryDialog('google')" />
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Opiniones del producto -->
        <ProductReviewsCard v-if="product" :product-id="product.id" />
      </div>
    </div>

    <!-- Empty state -->
    <div v-else class="bg-white rounded-lg shadow p-12 text-center">
      <i class="pi pi-box text-6xl text-secondary-300 mb-4"></i>
      <h3 class="text-xl font-semibold text-secondary mb-2">Producto no encontrado</h3>
      <Button label="Volver a productos" @click="router.push('/products')" />
    </div>

    <!-- Modal de subida de imagen -->
    <ProductImageUploader v-if="product" v-model:visible="showImageUploader" :product-id="product.id"
      :aspect-ratio="cropperAspectRatio" :linked-images="product.images"
      @upload-success="handleImageUploadSuccess" @upload-error="handleImageUploadError" />

    <!-- Modal de subida de video -->
    <ProductVideoUploader v-if="product" v-model:visible="showVideoUploader" :product-id="product.id"
      @upload-success="handleVideoUploadSuccess" @upload-error="handleVideoUploadError" />

    <!-- Modal de subida de documentos -->
    <ProductDocumentUploader v-if="product" v-model:visible="showDocumentUploader" :product-id="product.id"
      @upload-success="handleDocumentUpload" @upload-error="handleDocumentError" />

    <!-- Modal de edicion de descripcion -->
    <ProductDescriptionEditor v-if="product" v-model="showDescriptionEditor"
      :content="product.description_html || product.description || ''" :mode="editorMode"
      :product-context="productAiContext"
      @save="handleSaveDescription" />

    <!-- Dialog de seleccion de categoria externa -->
    <Dialog
      v-model:visible="showExtCategoryDialog"
      :header="`Seleccionar Categoria ${extCategoryPlatformLabel}`"
      :style="{ width: '600px' }"
      modal
    >
      <div class="space-y-3">
        <!-- Breadcrumb de seleccion actual -->
        <div v-if="extCategorySelectedPath.length" class="flex flex-wrap items-center gap-1 text-sm bg-gray-50 p-2 rounded">
          <i :class="extCategoryPlatformIcon" class="mr-1"></i>
          <template v-for="(cat, i) in extCategorySelectedPath" :key="i">
            <span v-if="i > 0" class="text-secondary-400">&gt;</span>
            <span class="text-secondary-700 font-medium">{{ cat.name }}</span>
          </template>
        </div>

        <!-- Cascading dropdowns -->
        <div v-for="(levelOptions, levelIndex) in extCategoryLevels" :key="levelIndex" class="relative">
          <label class="block text-xs font-medium text-secondary-500 mb-1">
            Nivel {{ levelIndex + 1 }}
          </label>
          <Dropdown
            :model-value="extCategorySelectedPath[levelIndex]?.id || null"
            :options="levelOptions"
            option-label="name"
            option-value="id"
            :placeholder="`Seleccionar...`"
            class="w-full"
            :filter="levelOptions.length > 10"
            filter-placeholder="Buscar..."
            @change="(e: any) => {
              const option = levelOptions.find((o: ExternalCategoryOption) => o.id === e.value)
              if (option) selectExtCategory(option, levelIndex)
            }"
          />
        </div>

        <!-- Loading -->
        <div v-if="extCategoryLoading" class="flex items-center gap-2 text-sm text-secondary-500">
          <i class="pi pi-spinner pi-spin"></i>
          <span>Cargando subcategorias...</span>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <Button label="Cancelar" severity="secondary" text @click="showExtCategoryDialog = false" />
          <Button
            label="Confirmar"
            icon="pi pi-check"
            :disabled="!extCategorySelectedPath.length"
            @click="confirmExtCategory"
          />
        </div>
      </template>
    </Dialog>

    <!-- Dialog de confirmacion de eliminacion -->
    <Dialog
      v-model:visible="showDeleteDialog"
      header="Eliminar producto"
      :modal="true"
      :closable="!isDeleting"
      :style="{ width: '450px' }"
    >
      <div class="flex gap-3">
        <i class="pi pi-exclamation-triangle text-2xl text-red-500"></i>
        <div>
          <p class="mb-2">
            ¿Eliminar el producto <strong>{{ product?.name }}</strong>?
          </p>
          <p class="text-sm text-secondary-500">
            Se ocultara de tu tienda. Esta accion puede revertirse desde soporte.
          </p>
          <Message v-if="deleteError" severity="error" :closable="false" class="mt-2">
            {{ deleteError }}
          </Message>
        </div>
      </div>
      <template #footer>
        <Button label="Cancelar" text :disabled="isDeleting" @click="showDeleteDialog = false" />
        <Button label="Eliminar" icon="pi pi-trash" severity="danger" :loading="isDeleting"
          @click="handleDelete" />
      </template>
    </Dialog>

    <UnsavedChangesBar
      :dirty="isDirty || variantsDirty"
      :loading="saving"
      save-label="Guardar Cambios"
      show-discard
      @save="handleSave"
      @discard="resetForm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProductsStore } from '@/stores/products.store'
import { useCatalogStore } from '@/stores/catalog.store'
import { useGammaStore } from '@/stores/gamma.store'
import { useAuthStore } from '@/stores/auth.store'
import { useFormatters } from '@/composables/useFormatters'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { sanitizeHtml } from '@/utils/sanitize'
import { slugify } from '@/utils/slugify'
import { useToast } from 'primevue/usetoast'
import Card from 'primevue/card'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Divider from 'primevue/divider'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Dropdown from 'primevue/dropdown'
import SelectButton from 'primevue/selectbutton'
import ProductCategoryTree from '@/components/products/ProductCategoryTree.vue'
import Checkbox from 'primevue/checkbox'
import InputSwitch from 'primevue/inputswitch'
import Dialog from 'primevue/dialog'
import ProductImageGallery from '@/components/products/ProductImageGallery.vue'
import ProductImageUploader from '@/components/products/ProductImageUploader.vue'
import ProductVideoUploader from '@/components/products/ProductVideoUploader.vue'
import ProductVideoPlayer from '@/components/products/ProductVideoPlayer.vue'
import ProductDocumentUploader from '@/components/products/ProductDocumentUploader.vue'
import ProductDocumentList from '@/components/products/ProductDocumentList.vue'
import ProductRelatedEditor from '@/components/products/ProductRelatedEditor.vue'
import ProductDescriptionEditor from '@/components/products/ProductDescriptionEditor.vue'
import ProductVariantEditor from '@/components/products/ProductVariantEditor.vue'
import ProductLotManager from '@/components/products/ProductLotManager.vue'
import WholesalePriceEditor from '@/components/products/WholesalePriceEditor.vue'
import { AiFieldGenerator, UnsavedChangesBar } from '@/components/ui'
import { AI_BUTTON_IDS } from '@/config/ai-buttons.config'
import ProductTagAssignment from '@/components/ProductTagAssignment.vue'
import ProductStockNotifications from '@/components/products/ProductStockNotifications.vue'
import ProductPromotionsCard from '@/components/products/ProductPromotionsCard.vue'
import ProductReviewsCard from '@/components/reviews/ProductReviewsCard.vue'
import type { ProductUpdatePayload, ExternalCategoryOption, SaleUnitOption, DeliveryMode } from '@/types/product.types'
import { useShippingConfigStore } from '@/stores/shipping-config.store'
import { useProductCardStore } from '@/stores/product-card.store'
import { useStoreConfigStore } from '@/stores/store-config.store'
import CostInput from '@/components/products/CostInput.vue'
import { usePlanStore } from '@/stores/plan.store'
import { useProductTypeStore } from '@/stores/product-type.store'
import { productsApi } from '@/api/products.api'
import SunatCodeField from '@/components/products/SunatCodeField.vue'

const route = useRoute()
// Llegó recién creado desde Nuevo producto (`?nuevo=1`).
const justCreated = computed(() => route.query.nuevo === '1')
const dismissJustCreated = () => {
  const { nuevo: _nuevo, ...query } = route.query
  void router.replace({ query })
}
const router = useRouter()
const productsStore = useProductsStore()
const catalogStore = useCatalogStore()
const gammaStore = useGammaStore()
const productTypeStore = useProductTypeStore()
const authStore = useAuthStore()
const toast = useToast()
const shippingConfigStore = useShippingConfigStore()
const productCardStore = useProductCardStore()
const storeConfigStore = useStoreConfigStore()
const planStore = usePlanStore()

// Precios por mayor: módulo comercial del plan Large. El editor además se
// auto-oculta si el API responde 403, así que esto es solo para no pintar la
// card mientras el plan ya se conoce.
const wholesalePricesEnabled = computed(() => planStore.isModuleEnabled('mod_listaprecioxmayor'))

// Control por lotes: necesitamos saber si la tienda lo tiene activo y el estado
// del producto. Carga perezosa de la config si aún no está en memoria.
if (!storeConfigStore.isLoaded) {
  storeConfigStore.fetchConfig()
}

// Tipos de producto (físico/servicio). Cache global; carga perezosa.
productTypeStore.fetchTypes()
const lotsStoreEnabled = computed(() => storeConfigStore.draftConfig.tiendageneral_sw_lotes === 1)
// Kardex del producto: solo si la tienda tiene el módulo y encendió el inventario.
const inventoryEnabled = computed(
  () =>
    planStore.isModuleEnabled('mod_stock_sucursal') &&
    storeConfigStore.draftConfig.tiendageneral_sw_inventario === 1
)
// Límite de compra por producto: el campo solo se edita si la tienda encendió
// la función en Configuración (igual que en el panel legacy).
const purchaseLimitEnabled = computed(() => storeConfigStore.draftConfig.sw_limitarproducto === 1)
const productLotsManaged = ref(false)
// Con el inventario (kardex) encendido el stock solo se mueve por movimientos.
const inventoryOn = computed(() => storeConfigStore.savedConfig.tiendageneral_sw_inventario === 1)

// El manager guarda el flag por su cuenta; aquí reflejamos el cambio para
// deshabilitar la edición directa de stock y refrescar el producto.
function onLotsManagedChange(val: boolean) {
  productLotsManaged.value = val
  if (val) reloadProduct()
}

// Load product card config for aspect ratio (if not already loaded)
if (!productCardStore.isLoaded) {
  productCardStore.fetchConfig()
}

const cropperAspectRatio = computed(() => {
  return productCardStore.savedConfig.image_aspect_ratio === '4/5' ? 4 / 5 : 1
})
const { formatCurrency, formatDate, currencyIso, currencySymbol } = useFormatters()

const product = computed(() => productsStore.currentProduct)

// ── Modal visibility ──
const showImageUploader = ref(false)
const showVideoUploader = ref(false)
const showDocumentUploader = ref(false)
const showDescriptionEditor = ref(false)
const editorMode = ref<'wysiwyg' | 'code'>('wysiwyg')
const productAiContext = computed(() => {
  if (!product.value) return undefined
  const p = product.value
  const mainImage = p.images?.find(i => i.is_main) || p.images?.[0]
  return {
    name: p.name || '',
    sku: p.sku || '',
    barcode: p.barcode || '',
    categories: p.categories?.map(c => c.name) || [],
    brand: p.brand?.name || '',
    price: p.price,
    comparePrice: p.compare_price,
    descriptionShort: p.description_short || '',
    weight: p.weight,
    weightUnit: p.weight_unit || 'kg',
    height: p.height,
    width: p.width,
    length: p.length,
    dimensionsUnit: p.dimensions_unit || 'cm',
    hasVariants: p.has_variation_attributes || false,
    imageUrl: mainImage?.url || ''
  }
})
const isSyncingStock = ref(false)
const netsuiteStock = ref<number | null>(null)
const hasErpIntegration = ref(false)

// ── Form state ──
const saving = ref(false)
const isDirty = ref(false)
const variantEditorRef = ref<InstanceType<typeof ProductVariantEditor> | null>(null)
const variantsDirty = computed(() => variantEditorRef.value?.isDirty === true)
useUnsavedChanges(computed(() => isDirty.value || variantsDirty.value))
const hasLoadedThisProduct = computed(
  () => !!product.value && product.value.id === Number(route.params.id)
)
const skipDirtyWatch = ref(false)
// El formulario tal como quedó en la última carga desde el servidor: contra
// esto se mide qué campos cambió el comerciante (ver populateForm).
const formBaseline = ref<Record<string, unknown> | null>(null)
const baselineProductId = ref<number | null>(null)
const validationErrors = ref<Record<string, string>>({})

interface FormState extends ProductUpdatePayload {
  categories?: number[]
}

const form = ref<FormState>({
  name: '',
  // Tipo de producto. Se siembra en populateForm desde el producto cargado.
  // NO poner default aquí: si quedara undefined, updateProduct lo omite y el
  // backend conserva el productotipo_id existente (evita revertir un servicio).
  product_type_id: undefined,
  sku: '',
  barcode: '',
  description_short: '',
  price: undefined,
  price_without_tax: undefined,
  cost: null,
  tax_affectation: 1,
  icbper: false, // Bolsa plástica afecta a ICBPER (Ley 30884)
  sunat_code: null,
  igv_percent: storeConfigStore.taxRatePercent,
  stock: undefined,
  unlimited_stock: false,
  max_purchase_qty: 0,
  min_purchase_qty: 0,
  sold_by_weight: false,
  published: true,
  published_pos: true,
  featured: false,
  order: undefined,
  brand_id: null,
  gamma_id: null,
  categories: [],
  // SEO
  meta_title: '',
  meta_description: '',
  meta_image: null,
  slug: '',
  // Dimensiones y peso
  height: null,
  width: null,
  length: null,
  dimensions_unit: 'centimetros',
  weight: null,
  weight_unit: 'kilogramos',
  // Presentación en la que se vende. 'unidad' es el default de siempre.
  unit_code: 'unidad',
  unit_content: null,
  // External categories
  facebook_category_id: null,
  google_category_id: null,
  // Shipping per product
  shipping_conversion_factor: 1,
  shipping_per_unit: false,
  delivery_mode: 'any' as DeliveryMode,
})

// AI context for field generators
const aiContext = computed(() => {
  const f = form.value
  const p = product.value
  const parts: string[] = []
  parts.push(`Nombre: ${f.name || 'Sin nombre'}`)
  if (f.sku) parts.push(`SKU: ${f.sku}`)
  if (p?.brand?.name) parts.push(`Marca: ${p.brand.name}`)
  if (p?.categories?.length) parts.push(`Categoría: ${p.categories.map(c => c.name).join(', ')}`)
  if (f.price) parts.push(`Precio: ${currencySymbol.value} ${Number(f.price).toFixed(2)}`)
  if (f.description_short) parts.push(`Descripción corta: ${f.description_short}`)
  return parts.join('\n')
})

// Tipo de producto y capacidad de envío. Un servicio (requires_shipping=false)
// no usa peso/dimensiones/envío: ocultamos esos paneles. El fallback `?? true`
// mantiene los paneles visibles para físicos y tipos desconocidos (legacy).
const selectedType = computed(() => productTypeStore.getById(form.value.product_type_id))
const requiresShipping = computed(() => selectedType.value?.requires_shipping ?? true)

const taxAffectationOptions = computed(() => [
  { label: `Gravado (con ${storeConfigStore.taxLabel})`, value: 1 },
  { label: 'Exonerado', value: 2 },
  { label: 'Inafecto', value: 3 },
])

const dimensionUnitOptions = [
  { label: 'Centimetros (cm)', value: 'centimetros' },
  { label: 'Metros (m)', value: 'metros' },
  { label: 'Pulgadas (in)', value: 'pulgadas' },
]

const deliveryModeOptions: { label: string; value: DeliveryMode }[] = [
  { label: 'Envío a domicilio y recojo en tienda', value: 'any' },
  { label: 'Solo envío a domicilio', value: 'delivery_only' },
  { label: 'Solo recojo en tienda', value: 'pickup_only' },
]

const weightUnitOptions = [
  { label: 'Kilogramos (kg)', value: 'kilogramos' },
  { label: 'Gramos (g)', value: 'gramos' },
  { label: 'Libras (lb)', value: 'libras' },
]

/**
 * Presentaciones (unidad, caja, blíster…). Vienen del API y no de una constante
 * local: el singular/plural que usa el storefront para rotular cantidades sale
 * del mismo catálogo, y duplicarlo acá los dejaría desincronizados.
 *
 * Si la carga falla se ofrece solo "unidad": es preferible un selector pobre a
 * uno vacío que impida guardar el producto.
 */
const saleUnits = ref<SaleUnitOption[]>([
  { code: 'unidad', singular: 'unidad', plural: 'unidades', short: 'unid.' },
])

async function loadSaleUnits() {
  try {
    const res = await productsApi.getSaleUnits()
    if (res.data?.length) saleUnits.value = res.data
  } catch {
    // El default local ya está cargado.
  }
}

const saleUnitOptions = computed(() =>
  saleUnits.value.map(u => ({
    label: u.singular.charAt(0).toUpperCase() + u.singular.slice(1),
    value: u.code,
  })),
)

const selectedSaleUnit = computed(() =>
  saleUnits.value.find(u => u.code === form.value.unit_code) ?? saleUnits.value[0],
)

const saleUnitSingularLabel = computed(() => selectedSaleUnit.value?.singular ?? 'unidad')
const saleUnitPluralLabel = computed(() => selectedSaleUnit.value?.plural ?? 'unidades')

/** El producto no se vende por unidad: recién ahí tiene sentido pedir contenido. */
const hasCustomSaleUnit = computed(() => form.value.unit_code !== 'unidad')

// Etiqueta corta de la unidad de venta al peso para los textos de ayuda.
const saleUnitShortLabel = computed(() => {
  switch (form.value.weight_unit) {
    case 'gramos': return 'g'
    case 'libras': return 'lb'
    default: return 'kg'
  }
})

// ── Populate form from product ──
const populateForm = async () => {
  const p = product.value
  if (!p) return

  skipDirtyWatch.value = true

  // Lo que había en el formulario antes de esta recarga, para no perderlo: el
  // producto se recarga solo al guardar variantes, tocar imágenes o documentos,
  // y antes eso pisaba lo que el comerciante llevaba escrito sin guardar ("el
  // cambio vuelve a lo que tenía").
  const pendientes: Record<string, unknown> = {}
  if (isDirty.value && formBaseline.value && baselineProductId.value === p.id) {
    const actual = form.value as Record<string, unknown>
    for (const [key, original] of Object.entries(formBaseline.value)) {
      if (JSON.stringify(actual[key]) !== JSON.stringify(original)) {
        pendientes[key] = actual[key]
      }
    }
  }

  form.value = {
    name: p.name || '',
    // Sembrar el tipo desde el producto. Si el producto no lo trae (raro),
    // queda undefined y updateProduct lo omite → el backend conserva el
    // productotipo_id actual (no revierte servicios legacy a físico).
    product_type_id: p.product_type_id ?? p.product_type?.id ?? undefined,
    sku: p.sku || '',
    barcode: p.barcode || '',
    description_short: p.description_short || '',
    price: p.price ?? undefined,
    price_without_tax: p.price_without_tax ?? undefined,
    cost: p.cost ?? null,
    tax_affectation: p.tax_affectation || 1,
    icbper: p.icbper === true,
    sunat_code: p.sunat_code ?? null,
    igv_percent: storeConfigStore.resolveTaxPercent(p.igv_percent),
    stock: p.stock ?? undefined,
    unlimited_stock: p.unlimited_stock || false,
    max_purchase_qty: p.max_purchase_qty ?? 0,
    min_purchase_qty: p.min_purchase_qty ?? 0,
    sold_by_weight: p.sold_by_weight === true,
    published: p.published,
    published_pos: p.published_pos !== false,
    featured: p.featured || false,
    order: p.order ?? undefined,
    brand_id: p.brand?.id || null,
    gamma_id: p.gamma?.id || null,
    categories: p.categories?.map(c => c.id) || [],
    // SEO
    meta_title: p.seo?.meta_title || '',
    meta_description: p.seo?.meta_description || '',
    meta_image: p.seo?.meta_image || null,
    slug: p.seo?.slug || '',
    // Dimensiones y peso
    height: p.height ?? null,
    width: p.width ?? null,
    length: p.length ?? null,
    dimensions_unit: p.dimensions_unit || 'centimetros',
    weight: p.weight ?? null,
    weight_unit: p.weight_unit || 'kilogramos',
    // Presentación en la que se vende.
    unit_code: p.unit_code || 'unidad',
    unit_content: p.unit_content ?? null,
    // External categories
    facebook_category_id: p.external_categories?.facebook?.id || null,
    google_category_id: p.external_categories?.google?.id || null,
    // Shipping per product
    shipping_conversion_factor: p.shipping_conversion_factor ?? 1,
    shipping_per_unit: p.shipping_per_unit ?? false,
    delivery_mode: p.delivery_mode ?? 'any',
  }
  formBaseline.value = JSON.parse(JSON.stringify(form.value))
  baselineProductId.value = p.id
  const hayPendientes = Object.keys(pendientes).length > 0
  if (hayPendientes) {
    Object.assign(form.value, pendientes)
  }

  // Estado del control por lotes del producto.
  productLotsManaged.value = p.lots_managed === true

  // Load gammas for current brand
  if (p.brand?.id) {
    await gammaStore.fetchByBrand(p.brand.id)
  } else {
    gammaStore.clearGammasByBrand()
  }

  await nextTick()
  isDirty.value = hayPendientes
  skipDirtyWatch.value = false
}

watch(() => product.value, () => {
  populateForm()
}, { immediate: true })

// Track dirty state
watch(form, () => {
  if (!skipDirtyWatch.value) {
    isDirty.value = true
  }
}, { deep: true })

// ── Gamma cascading ──
const gammaOptions = computed(() => gammaStore.gammasByBrand || [])

const handleBrandChange = async () => {
  form.value.gamma_id = null
  gammaStore.clearGammasByBrand()
  if (form.value.brand_id) {
    await gammaStore.fetchByBrand(form.value.brand_id)
  }
}

// Fuera de Perú la tasa tiene que ser una tasa legal del país (la general o una
// reducida). Si el country config llega después de cargar el producto (lo pide
// DashboardLayout en paralelo), re-sincronizarla. No es un cambio del usuario:
// no debe marcar el formulario como sucio.
watch(() => storeConfigStore.taxRatePercent, async () => {
  if (storeConfigStore.isPeru) return
  const resolved = storeConfigStore.resolveTaxPercent(form.value.igv_percent)
  if (form.value.igv_percent === resolved) return
  const wasDirty = isDirty.value
  form.value.igv_percent = resolved
  await nextTick()
  isDirty.value = wasDirty
})

// Tasa reducida por producto (fuera de Perú, p. ej. 1% en protectores solares de
// Costa Rica). Solo aplica a productos gravados.
const showTaxRateSelector = computed(() =>
  !storeConfigStore.isPeru && storeConfigStore.taxRateOptions.length > 1 && form.value.tax_affectation === 1)
const taxRateSelectOptions = computed(() =>
  storeConfigStore.taxRateOptions.map((rate, i) => ({ label: i === 0 ? `${rate}% (general)` : `${rate}%`, value: rate })))
const onTaxRateChange = () => {
  if (form.value.price != null) onPriceChange(form.value.price)
}

// ── Price auto-calculation ──
const onPriceChange = (value: number | null) => {
  form.value.price = value ?? undefined
  if (form.value.tax_affectation === 1 && value != null) {
    const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
    form.value.price_without_tax = parseFloat((value / (1 + igv)).toFixed(8))
  } else if (form.value.tax_affectation !== 1 && value != null) {
    form.value.price_without_tax = value
  }
}

const onPriceWithoutTaxChange = (value: number | null) => {
  form.value.price_without_tax = value ?? undefined
  if (form.value.tax_affectation === 1 && value != null) {
    const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
    form.value.price = parseFloat((value * (1 + igv)).toFixed(2))
  } else if (form.value.tax_affectation !== 1 && value != null) {
    form.value.price = value
  }
}

const onTaxAffectationChange = () => {
  // Recalculate prices based on new affectation
  if (form.value.tax_affectation === 1) {
    // Gravado: recalculate from current price
    if (form.value.price != null) {
      const igv = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
      form.value.price_without_tax = parseFloat((form.value.price / (1 + igv)).toFixed(8))
    }
  } else {
    // Exonerado/Inafecto: both prices same
    if (form.value.price != null) {
      form.value.price_without_tax = form.value.price
    }
  }
}

// ── Validation ──
const validate = (): boolean => {
  validationErrors.value = {}
  if (!form.value.name || form.value.name.trim().length < 3) {
    validationErrors.value.name = 'El nombre debe tener al menos 3 caracteres'
  }
  // Un mínimo mayor que el tope deja el producto imposible de comprar. El API
  // también lo rechaza; acá se avisa antes, junto al campo.
  const minQty = form.value.min_purchase_qty ?? 0
  const maxQty = form.value.max_purchase_qty ?? 0
  if (maxQty > 0 && minQty > maxQty) {
    validationErrors.value.min_purchase_qty = `La cantidad mínima no puede ser mayor que la máxima (${maxQty})`
  }
  return Object.keys(validationErrors.value).length === 0
}

// ── Save ──
const handleSave = async () => {
  if (!product.value) return

  // Variantes pendientes primero: tienen su propio botón, pero la barra de
  // "Guardar Cambios" es la que usan los comerciantes.
  if (variantsDirty.value && variantEditorRef.value) {
    saving.value = true
    const ok = await variantEditorRef.value.save()
    saving.value = false
    if (!ok) return
    if (!isDirty.value) return
  }

  if (!validate()) return

  saving.value = true

  // Auto-fill SEO fields if empty
  const payload = { ...form.value }
  // Con el inventario encendido no se manda el stock: el que se cargó al abrir
  // la ficha pisaría las ventas del medio, y el kardex no lo explicaría.
  if (inventoryOn.value) delete payload.stock
  if (!payload.meta_title && payload.name) {
    payload.meta_title = payload.name
  }
  if (!payload.meta_description && payload.description_short) {
    payload.meta_description = payload.description_short.substring(0, 160)
  }

  // El contenido solo existe dentro de una presentación agrupada: volver a
  // "unidad" lo borra, en vez de dejar un "x 12" invisible esperando a que
  // alguien reactive la caja.
  if (!hasCustomSaleUnit.value) {
    payload.unit_content = null
  }

  const result = await productsStore.updateProduct(product.value.id, payload)

  if (result.success) {
    isDirty.value = false
    toast.add({
      severity: 'success',
      summary: 'Producto actualizado',
      detail: 'Los cambios se guardaron correctamente',
      life: 3000,
    })
    // Refresh to get canonical data
    await productsStore.fetchProduct(product.value.id)
  } else {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: productsStore.error || 'No se pudo actualizar el producto',
      life: 5000,
    })
  }
  saving.value = false
}

const resetForm = () => {
  // Descartar: sin esto populateForm conservaría lo pendiente.
  isDirty.value = false
  populateForm()
}

// ── Computed helpers ──
const hasVideo = computed(() => !!(product.value?.video?.cloudflare_uid))

// Margen estimado = (precio de venta - costo de compra) / precio de venta
// Precio y costo SIN impuesto: el costo se guarda sin IGV desde 2026-12-14,
// y el precio de un producto gravado lo incluye.
const estimatedMargin = computed(() => {
  const price = Number(form.value.price ?? 0)
  const cost = Number(form.value.cost ?? 0)
  if (!price || !cost || cost <= 0) return null
  const rate = (form.value.igv_percent || storeConfigStore.taxRatePercent) / 100
  const priceNet = form.value.tax_affectation === 1 && storeConfigStore.chargesTax ? price / (1 + rate) : price
  return Math.round(((priceNet - cost) / priceNet) * 100)
})

// Per-product shipping is enabled when envioporProducto is 1 (highest) or 2 (sum)
const showProductShipping = computed(() => {
  const mode = shippingConfigStore.savedConfig.envioporProducto
  return mode === 1 || mode === 2
})

// ── External category cascading dropdowns ──
const showExtCategoryDialog = ref(false)
const extCategoryPlatform = ref<'facebook' | 'google'>('facebook')
const extCategoryLevels = ref<ExternalCategoryOption[][]>([])
const extCategorySelectedPath = ref<ExternalCategoryOption[]>([])
const extCategoryLoading = ref(false)

const extCategoryPlatformLabel = computed(() =>
  extCategoryPlatform.value === 'facebook' ? 'Facebook' : 'Google'
)

const extCategoryPlatformIcon = computed(() =>
  extCategoryPlatform.value === 'facebook' ? 'pi pi-facebook' : 'pi pi-google'
)

async function openExtCategoryDialog(platform: 'facebook' | 'google') {
  extCategoryPlatform.value = platform
  extCategoryLevels.value = []
  extCategorySelectedPath.value = []
  showExtCategoryDialog.value = true
  await loadExtCategoryLevel(0, 0)
}

async function loadExtCategoryLevel(parentId: number, levelIndex: number) {
  extCategoryLoading.value = true
  try {
    const res = await productsApi.getExternalCategories(extCategoryPlatform.value, parentId)
    if (res.success && res.data) {
      // Trim levels after current
      extCategoryLevels.value = extCategoryLevels.value.slice(0, levelIndex)
      extCategoryLevels.value.push(res.data)
      // Trim selected path
      extCategorySelectedPath.value = extCategorySelectedPath.value.slice(0, levelIndex)
    }
  } finally {
    extCategoryLoading.value = false
  }
}

async function selectExtCategory(option: ExternalCategoryOption, levelIndex: number) {
  // Update selected path
  extCategorySelectedPath.value = extCategorySelectedPath.value.slice(0, levelIndex)
  extCategorySelectedPath.value.push(option)

  if (option.has_children) {
    await loadExtCategoryLevel(option.id, levelIndex + 1)
  } else {
    // Leaf: trim any levels after
    extCategoryLevels.value = extCategoryLevels.value.slice(0, levelIndex + 1)
  }
}

function confirmExtCategory() {
  const selected = extCategorySelectedPath.value[extCategorySelectedPath.value.length - 1]
  if (!selected) return

  if (extCategoryPlatform.value === 'facebook') {
    form.value.facebook_category_id = selected.external_id
  } else {
    form.value.google_category_id = selected.external_id
  }
  showExtCategoryDialog.value = false
}

function unlinkExtCategory(platform: 'facebook' | 'google') {
  if (platform === 'facebook') {
    form.value.facebook_category_id = null
  } else {
    form.value.google_category_id = null
  }
}

const facebookCategoryDisplay = computed(() => {
  if (form.value.facebook_category_id && product.value?.external_categories?.facebook) {
    // If the ID matches what's loaded, use the display name
    if (product.value.external_categories.facebook.id === form.value.facebook_category_id) {
      return product.value.external_categories.facebook.name
    }
  }
  return form.value.facebook_category_id || null
})

const googleCategoryDisplay = computed(() => {
  if (form.value.google_category_id && product.value?.external_categories?.google) {
    if (product.value.external_categories.google.id === form.value.google_category_id) {
      return product.value.external_categories.google.name
    }
  }
  return form.value.google_category_id || null
})

const calculatedVolumetricWeight = computed(() => {
  const { height, width, length, dimensions_unit } = form.value
  if (!height || !width || !length) return null
  let h = height, w = width, l = length
  if (dimensions_unit === 'metros') { h *= 100; w *= 100; l *= 100 }
  if (dimensions_unit === 'pulgadas') { h *= 2.54; w *= 2.54; l *= 2.54 }
  return (h * w * l) / 5000
})

const storeUrl = computed(() => authStore.selectedStore?.url || null)

// ── Permalink ──
const cartPermalink = computed(() => {
  if (!storeUrl.value || !product.value) return ''
  const baseUrl = storeUrl.value.endsWith('/') ? storeUrl.value.slice(0, -1) : storeUrl.value
  return `${baseUrl}/compra?items=${product.value.id}:0:1`
})

const copyPermalink = async () => {
  try {
    await navigator.clipboard.writeText(cartPermalink.value)
    toast.add({
      severity: 'success',
      summary: 'Copiado',
      detail: 'Permalink copiado al portapapeles',
      life: 2000,
    })
  } catch {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudo copiar al portapapeles',
      life: 3000,
    })
  }
}

// ── Store URL ──
const openProductInStore = () => {
  if (storeUrl.value && product.value?.seo?.slug) {
    const baseUrl = storeUrl.value.endsWith('/') ? storeUrl.value : `${storeUrl.value}/`
    window.open(`${baseUrl}producto/${product.value.seo.slug}`, '_blank')
  }
}

// ── Eliminar producto (soft delete) ──
const showDeleteDialog = ref(false)
const isDeleting = ref(false)
const deleteError = ref<string | null>(null)

const handleDelete = async () => {
  if (!product.value) return
  isDeleting.value = true
  deleteError.value = null
  try {
    const result = await productsStore.deleteProduct(product.value.id)
    if (result.success) {
      showDeleteDialog.value = false
      toast.add({ severity: 'success', summary: 'Producto eliminado', life: 3000 })
      router.push('/products')
    } else {
      deleteError.value = result.message || 'No se pudo eliminar el producto'
    }
  } catch (err: any) {
    deleteError.value = err?.response?.data?.message || 'No se pudo eliminar el producto'
  } finally {
    isDeleting.value = false
  }
}

// ── Description editor ──
const openDescriptionEditor = (mode: 'wysiwyg' | 'code') => {
  editorMode.value = mode
  showDescriptionEditor.value = true
}

const handleSaveDescription = async (content: string) => {
  if (!product.value) return
  const result = await productsStore.updateProduct(product.value.id, { description_html: content })
  if (result.success) {
    toast.add({ severity: 'success', summary: 'Descripcion actualizada', life: 3000 })
    await productsStore.fetchProduct(product.value.id)
  } else {
    toast.add({ severity: 'error', summary: 'Error', detail: productsStore.error || 'No se pudo actualizar', life: 3000 })
  }
}

// ── OG Image handlers ──
const ogImageInput = ref<HTMLInputElement | null>(null)

const handleOgImageSelect = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !product.value) return

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    toast.add({ severity: 'error', summary: 'Formato no valido', detail: 'Use JPG, PNG o WebP', life: 5000 })
    input.value = ''
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    toast.add({ severity: 'error', summary: 'Imagen muy grande', detail: 'Maximo 5MB', life: 5000 })
    input.value = ''
    return
  }

  try {
    const { productsApi } = await import('@/api/products.api')
    const response = await productsApi.uploadOgImage(product.value.id, file)
    if (response.success && response.data) {
      form.value.meta_image = response.data.meta_image
      toast.add({ severity: 'success', summary: 'Imagen OpenGraph subida', life: 3000 })
      await productsStore.fetchProduct(product.value.id)
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error al subir imagen', detail: error.message, life: 5000 })
  }

  input.value = ''
}

const handleDeleteOgImage = async () => {
  if (!product.value) return

  try {
    const { productsApi } = await import('@/api/products.api')
    const response = await productsApi.deleteOgImage(product.value.id)
    if (response.success) {
      form.value.meta_image = null
      toast.add({ severity: 'success', summary: 'Imagen OpenGraph eliminada', life: 3000 })
      await productsStore.fetchProduct(product.value.id)
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: error.message, life: 5000 })
  }
}

// ── Image handlers ──
const handleImageUploadSuccess = async (data?: { linked?: boolean }) => {
  toast.add({ severity: 'success', summary: data?.linked ? 'Imagen vinculada' : 'Imagen subida', life: 3000 })
  showImageUploader.value = false
  if (product.value) await productsStore.fetchProduct(product.value.id)
}

const handleImageUploadError = (error: string) => {
  toast.add({ severity: 'error', summary: 'Error al subir imagen', detail: error, life: 5000 })
}

const handleImageDelete = async (imageId: number) => {
  if (!product.value) return
  try {
    const { productsApi } = await import('@/api/products.api')
    const response = await productsApi.deleteImage(product.value.id, imageId)
    if (response.success) {
      toast.add({ severity: 'success', summary: 'Imagen quitada del producto', life: 3000 })
      await productsStore.fetchProduct(product.value.id)
    } else {
      throw new Error(response.message || 'Error al quitar la imagen')
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: error.message, life: 5000 })
  }
}

const handleImageReorder = async (
  images: Array<{ id: number; source: 'r2' | 'cloudflare' | 'legacy' }>
) => {
  if (!product.value) return
  const productId = product.value.id
  try {
    const { productsApi } = await import('@/api/products.api')
    const response = await productsApi.reorderImages(productId, images)
    if (response.success) {
      toast.add({ severity: 'success', summary: 'Orden actualizado', life: 2000 })
      await productsStore.fetchProduct(productId)
    } else {
      throw new Error(response.message || 'Error al reordenar imágenes')
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: error.message, life: 5000 })
    await productsStore.fetchProduct(productId)
  }
}

// ── Video handlers ──
const handleVideoUploadSuccess = async () => {
  toast.add({ severity: 'success', summary: 'Video en proceso', detail: 'El video se esta procesando.', life: 5000 })
  showVideoUploader.value = false
  if (!product.value) return

  // El procesamiento corre en segundo plano (mtservicios sube a Cloudflare y
  // recién entonces se asigna el cloudflare_uid). Hacemos polling hasta que el
  // video aparezca, en vez de un solo fetch inmediato que llega demasiado pronto.
  const id = product.value.id
  const maxAttempts = 20 // ~60s (20 x 3s)
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await productsStore.fetchProduct(id)
    if (product.value?.video?.cloudflare_uid) {
      toast.add({ severity: 'success', summary: 'Video listo', detail: 'El video ya esta disponible.', life: 4000 })
      return
    }
    await new Promise(resolve => setTimeout(resolve, 3000))
  }
  // Si tras el timeout aun no aparece, el usuario puede recargar mas tarde.
  toast.add({
    severity: 'info',
    summary: 'Procesamiento en curso',
    detail: 'El video sigue procesandose. Recarga la pagina en unos momentos para verlo.',
    life: 6000
  })
}

const handleVideoUploadError = (error: any) => {
  toast.add({ severity: 'error', summary: 'Error al subir video', detail: error.message, life: 5000 })
}

const handleVideoDelete = async () => {
  toast.add({ severity: 'success', summary: 'Video eliminado', life: 3000 })
  const productId = Number(route.params.id)
  if (productId) await productsStore.fetchProduct(productId)
}

const handleVideoRefresh = async () => {
  const productId = Number(route.params.id)
  if (productId) await productsStore.fetchProduct(productId)
}

// ── Document handlers ──
const handleDocumentUpload = async () => {
  toast.add({ severity: 'success', summary: 'Documento subido', life: 3000 })
  if (product.value) await productsStore.fetchProduct(product.value.id)
}

const handleDocumentDelete = async () => {
  toast.add({ severity: 'success', summary: 'Documento eliminado', life: 3000 })
  if (product.value) await productsStore.fetchProduct(product.value.id)
}

const handleDocumentError = (error: string) => {
  toast.add({ severity: 'error', summary: 'Error', detail: error, life: 5000 })
}

// ── Variant handlers ──
const reloadProduct = async () => {
  if (product.value) await productsStore.fetchProduct(product.value.id)
}

const handleVariantsToggle = (hasVariants: boolean) => {
  if (product.value) {
    product.value.has_variation_attributes = hasVariants
  }
}

// ── NetSuite Stock ──
const syncStockWithNetsuite = async () => {
  if (!product.value) return
  isSyncingStock.value = true
  try {
    const { netsuiteApi } = await import('@/api/netsuite.api')
    const response = await netsuiteApi.syncProductStock(product.value.id)
    if (response.success && response.data) {
      const { previous_stock, current_stock, difference } = response.data
      if (product.value) product.value.stock = current_stock
      netsuiteStock.value = current_stock
      toast.add({
        severity: 'success',
        summary: 'Stock sincronizado',
        detail: `Stock actualizado de ${previous_stock} a ${current_stock} (${difference >= 0 ? '+' : ''}${difference})`,
        life: 5000,
      })
      await productsStore.fetchProduct(product.value.id)
    } else {
      throw new Error(response.message || 'Error al sincronizar stock')
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error al sincronizar', detail: error.message, life: 5000 })
  } finally {
    isSyncingStock.value = false
  }
}

const queryNetsuiteStock = async () => {
  if (!product.value) return
  try {
    const { netsuiteApi } = await import('@/api/netsuite.api')
    const response = await netsuiteApi.getProductNetsuiteStock(product.value.id)
    if (response.success && response.data) {
      netsuiteStock.value = response.data.netsuite_stock
      toast.add({ severity: 'info', summary: 'Stock en NetSuite', detail: `Stock: ${response.data.netsuite_stock} unidades`, life: 5000 })
    } else {
      throw new Error(response.message || 'Error al consultar stock')
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: error.message, life: 5000 })
  }
}

// ── Init ──
onMounted(async () => {
  const productId = Number(route.params.id)
  if (productId) {
    await productsStore.fetchProduct(productId)
  }

  // Load catalog data
  if (catalogStore.categories.length === 0 || catalogStore.brands.length === 0) {
    await catalogStore.fetchAll()
  }

  // Check ERP integration
  const storeId = authStore.selectedStore?.id
  if (storeId) {
    try {
      const { netsuiteApi } = await import('@/api/netsuite.api')
      const response = await netsuiteApi.getCredentials(storeId)
      hasErpIntegration.value = !!(response.success && response.data)
    } catch {
      hasErpIntegration.value = false
    }
  }

  // Load shipping config to determine if per-product shipping is enabled
  if (!shippingConfigStore.isLoaded) {
    shippingConfigStore.fetchConfig()
  }

  // Catálogo de presentaciones para el selector de unidad de venta.
  loadSaleUnits()
})
</script>

<style scoped>
:deep(.p-tree) {
  padding: 0;
}

:deep(.p-tree .p-treenode-children) {
  padding-left: 1.5rem;
}
</style>
