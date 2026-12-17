<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Broadcasts del superadmin (barras) -->
    <BroadcastBar />

    <!-- Header -->
    <header
      data-tour="header"
      class="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40"
    >
      <div class="px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
        <!-- Logo y menú móvil -->
        <div class="flex items-center gap-2 sm:gap-4 min-w-0">
          <Button
            icon="pi pi-bars"
            class="xl:hidden"
            text
            aria-label="Abrir menú de navegación"
            @click="sidebarVisible = true"
          />
          <img :src="brand.logo" :alt="brand.name" class="h-7 sm:h-8 shrink-0" />
        </div>

        <!-- Tienda actual y usuario -->
        <div class="flex items-center gap-2 sm:gap-3 min-w-0">
          <!-- Pastilla de impersonación (super-admin) -->
          <ImpersonationPill
            :show="adminStore.isImpersonating"
            :store-name="adminStore.impersonatedStore?.name"
            :loading="exitingImpersonation"
            @exit="handleExitImpersonation"
          />

          <!-- Tienda seleccionada -->
          <div v-if="authStore.selectedStore" class="hidden md:flex items-center gap-2 min-w-0">
            <i class="pi pi-shop text-secondary-400"></i>
            <a
              v-if="authStore.selectedStore.url"
              :href="authStore.selectedStore.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-gray-900 hover:text-primary transition-colors inline-flex items-center gap-1 min-w-0"
              v-tooltip.bottom="'Abrir tienda en una nueva pestaña'"
            >
              <span class="truncate max-w-[12rem] lg:max-w-[20rem]">{{ authStore.selectedStore.name }}</span>
              <i class="pi pi-external-link text-xs shrink-0"></i>
            </a>
            <span v-else class="text-sm font-medium truncate max-w-[12rem] lg:max-w-[20rem]">{{ authStore.selectedStore.name }}</span>
            <span
              class="text-xs font-mono text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded shrink-0"
              v-tooltip.bottom="'ID de tienda (útil para soporte)'"
            >
              #{{ authStore.selectedStore.id }}
            </span>
          </div>

          <!-- Usuario -->
          <!-- En móvil solo el ícono: el nombre completo empujaba el header -->
          <Button
            :label="authStore.user?.name"
            icon="pi pi-user"
            text
            class="shrink-0 max-w-[16rem] [&_.p-button-label]:hidden sm:[&_.p-button-label]:block [&_.p-button-label]:truncate"
            :aria-label="authStore.user?.name || 'Menú de usuario'"
            @click="toggleUserMenu"
          />
          <Menu ref="userMenu" :model="userMenuItems" popup />
        </div>
      </div>
    </header>

    <div class="flex">
      <!-- Sidebar Desktop -->
      <aside
        data-tour="sidebar"
        class="hidden xl:block w-64 bg-white border-r border-gray-200 sticky top-[60px] h-[calc(100vh-60px)] overflow-y-auto flex flex-col"
        role="navigation"
        aria-label="Navegación principal"
      >
        <nav class="p-4 flex-1" @click.capture="handleNavClick">
          <!-- Sidebar para SuperAdmin SIN impersonación -->
          <ul v-if="isSuperAdminWithoutImpersonation" class="space-y-1">
            <li>
              <router-link
                to="/admin/stores"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-purple-600 hover:bg-purple-50 hover:text-purple-700 transition-colors font-medium"
                active-class="bg-purple-50 text-purple-700"
              >
                <i class="pi pi-shield"></i>
                <span>Gestión de Tiendas</span>
              </router-link>
            </li>

            <li v-if="authStore.isStaff">
              <router-link
                to="/admin/s3-migration"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-primary hover:bg-primary/5 hover:text-primary transition-colors font-medium"
                active-class="bg-primary/5 text-primary"
              >
                <i class="pi pi-cloud-upload"></i>
                <span>Migración S3 → Cloudflare</span>
              </router-link>
            </li>

            <li>
              <router-link
                to="/debug/superadmin"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
                active-class="bg-gray-50 text-gray-900 font-medium"
              >
                <i class="pi pi-wrench"></i>
                <span>Debug</span>
              </router-link>
            </li>

            <li class="pt-4">
              <div class="px-4 py-2 text-xs text-gray-500 uppercase font-semibold">
                Modo Super-Admin
              </div>
              <div class="px-4 py-2 text-sm text-gray-600">
                Selecciona una tienda para acceder a sus opciones
              </div>
            </li>
          </ul>

          <!-- Sidebar normal para StoreAdmin o SuperAdmin impersonando -->
          <ul v-else class="space-y-1">
            <!-- Items simples -->
            <li v-for="item in simpleMenuItems" :key="item.to">
              <router-link
                :to="item.to"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                active-class="bg-primary-50 text-primary font-medium"
              >
                <i :class="item.icon"></i>
                <span>{{ item.label }}</span>
              </router-link>
            </li>

            <!-- Grupo Ventas -->
            <li v-if="salesMenuItems.length > 0">
              <button
                @click="salesExpanded = !salesExpanded"
                :aria-expanded="salesExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isSalesActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-chart-line"></i>
                  <span>Ventas</span>
                  <span
                    v-if="badgeCountsStore.totalSalesCount > 0 && !salesExpanded"
                    class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full"
                  >
                    {{ badgeCountsStore.totalSalesCount > 99 ? '99+' : badgeCountsStore.totalSalesCount }}
                  </span>
                </div>
                <i :class="salesExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="salesExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in salesMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center justify-between px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <div class="flex items-center gap-3">
                      <i :class="item.icon"></i>
                      <span>{{ item.label }}</span>
                    </div>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs" :class="getLockedIconColor(item)"></i>
                    <span
                      v-else-if="salesBadgeMap[item.to] > 0"
                      class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full"
                    >
                      {{ salesBadgeMap[item.to] > 99 ? '99+' : salesBadgeMap[item.to] }}
                    </span>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Reportes -->
            <li v-if="reportsMenuItems.length > 0">
              <button
                @click="reportsExpanded = !reportsExpanded"
                :aria-expanded="reportsExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isReportsActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-chart-bar"></i>
                  <span>Reportes</span>
                </div>
                <i :class="reportsExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="reportsExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in reportsMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Catálogo -->
            <li v-if="catalogMenuItems.length > 0">
              <button
                @click="catalogExpanded = !catalogExpanded"
                :aria-expanded="catalogExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isCatalogActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-book"></i>
                  <span>Catálogo</span>
                </div>
                <i :class="catalogExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="catalogExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in catalogMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Marketing -->
            <li v-if="marketingMenuItems.length > 0">
              <button
                @click="marketingExpanded = !marketingExpanded"
                :aria-expanded="marketingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isMarketingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-megaphone"></i>
                  <span>Marketing</span>
                </div>
                <i :class="marketingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="marketingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in marketingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Contenido -->
            <li v-if="contentMenuItems.length > 0">
              <button
                @click="contentExpanded = !contentExpanded"
                :aria-expanded="contentExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isContentActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-file-edit"></i>
                  <span>Contenido</span>
                </div>
                <i :class="contentExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="contentExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in contentMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Apariencia -->
            <li v-if="appearanceMenuItems.length > 0">
              <button
                @click="appearanceExpanded = !appearanceExpanded"
                :aria-expanded="appearanceExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isAppearanceActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-palette"></i>
                  <span>Apariencia</span>
                </div>
                <i :class="appearanceExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="appearanceExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in appearanceMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Facturación -->
            <li v-if="billingMenuItems.length > 0">
              <button
                @click="billingExpanded = !billingExpanded"
                :aria-expanded="billingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isBillingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-receipt"></i>
                  <span>Facturación</span>
                </div>
                <i :class="billingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="billingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in billingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Reparto -->
            <li v-if="shippingMenuItems.length > 0">
              <button
                @click="shippingExpanded = !shippingExpanded"
                :aria-expanded="shippingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isShippingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-truck"></i>
                  <span>Reparto</span>
                </div>
                <i :class="shippingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="shippingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in shippingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Tu Tienda -->
            <li v-if="storeMenuItems.length > 0">
              <button
                @click="storeExpanded = !storeExpanded"
                :aria-expanded="storeExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isStoreActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-shop"></i>
                  <span>Tu Tienda</span>
                </div>
                <i :class="storeExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="storeExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in storeMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo: Integraciones -->
            <li v-if="integrationMenuItems.length > 0">
              <button
                @click="integrationExpanded = !integrationExpanded"
                :aria-expanded="integrationExpanded"
                class="w-full flex items-center justify-between px-4 py-3 rounded-lg hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isIntegrationActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-sitemap"></i>
                  <span>Integraciones</span>
                </div>
                <i :class="integrationExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="integrationExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in integrationMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo: POS -->
            <li v-if="posMenuItems.length > 0">
              <button
                @click="posExpanded = !posExpanded"
                :aria-expanded="posExpanded"
                class="w-full flex items-center justify-between px-4 py-3 rounded-lg hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isPosActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-desktop"></i>
                  <span>POS</span>
                </div>
                <i :class="posExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="posExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in posMenuItems" :key="item.label">
                  <button
                    v-if="item.action === 'open-pos'"
                    type="button"
                    class="w-full flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm text-secondary-600 hover:bg-primary-50 hover:text-primary"
                    @click="openPosApp"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i class="pi pi-external-link text-xs ml-auto"></i>
                  </button>
                  <router-link
                    v-else-if="item.to"
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isPosItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isPosItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isPosItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getPosItemLockedColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo: NetSuite -->
            <li v-if="configMenuItems.length > 0">
              <button
                @click="configExpanded = !configExpanded"
                :aria-expanded="configExpanded"
                class="w-full flex items-center justify-between px-4 py-3 rounded-lg hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isConfigActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-cloud"></i>
                  <span>NetSuite</span>
                </div>
                <i :class="configExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="configExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in configMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Volver a Administración (solo si está impersonando) -->
            <li v-if="adminStore.isImpersonating">
              <div class="border-t border-gray-200 my-4"></div>
              <button
                @click="handleExitImpersonation"
                class="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-purple-600 hover:bg-purple-50 hover:text-purple-700 transition-colors font-medium"
              >
                <i class="pi pi-arrow-left"></i>
                <span>Volver a Admin</span>
              </button>
            </li>
          </ul>
        </nav>
        <BenefitSlot class="mx-4 mb-3" placement="sidebar" />
        <button
          type="button"
          class="w-full px-4 py-2 text-left text-[11px] text-gray-400 border-t border-gray-100 hover:text-primary transition-colors"
          title="Ver novedades"
          @click="changelogVisible = true"
        >
          v{{ appVersion }}
        </button>
      </aside>

      <!-- Sidebar Mobile -->
      <Sidebar v-model:visible="sidebarVisible" class="w-80 max-w-[85vw]">
        <template #header>
          <div class="flex items-center gap-2">
            <img :src="brand.logo" :alt="brand.name" class="h-8" />
          </div>
        </template>

        <nav @click.capture="handleNavClick">
          <!-- SuperAdmin SIN impersonación (igual que en escritorio) -->
          <ul v-if="isSuperAdminWithoutImpersonation" class="space-y-1">
            <li>
              <router-link
                to="/admin/stores"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-purple-600 hover:bg-purple-50 hover:text-purple-700 transition-colors font-medium"
                active-class="bg-purple-50 text-purple-700"
                @click="sidebarVisible = false"
              >
                <i class="pi pi-shield"></i>
                <span>Gestión de Tiendas</span>
              </router-link>
            </li>

            <li v-if="authStore.isStaff">
              <router-link
                to="/admin/s3-migration"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-primary hover:bg-primary/5 hover:text-primary transition-colors font-medium"
                active-class="bg-primary/5 text-primary"
                @click="sidebarVisible = false"
              >
                <i class="pi pi-cloud-upload"></i>
                <span>Migración S3 → Cloudflare</span>
              </router-link>
            </li>

            <li>
              <router-link
                to="/debug/superadmin"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
                active-class="bg-gray-50 text-gray-900 font-medium"
                @click="sidebarVisible = false"
              >
                <i class="pi pi-wrench"></i>
                <span>Debug</span>
              </router-link>
            </li>

            <li class="pt-4">
              <div class="px-4 py-2 text-xs text-gray-500 uppercase font-semibold">
                Modo Super-Admin
              </div>
              <div class="px-4 py-2 text-sm text-gray-600">
                Selecciona una tienda para acceder a sus opciones
              </div>
            </li>
          </ul>

          <ul v-else class="space-y-1">
            <!-- Items simples -->
            <li v-for="item in simpleMenuItems" :key="item.to">
              <router-link
                :to="item.to"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                active-class="bg-primary-50 text-primary font-medium"
                @click="sidebarVisible = false"
              >
                <i :class="item.icon"></i>
                <span>{{ item.label }}</span>
              </router-link>
            </li>

            <!-- Grupo Ventas -->
            <li v-if="salesMenuItems.length > 0">
              <button
                @click="salesExpanded = !salesExpanded"
                :aria-expanded="salesExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isSalesActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-chart-line"></i>
                  <span>Ventas</span>
                  <span
                    v-if="badgeCountsStore.totalSalesCount > 0 && !salesExpanded"
                    class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full"
                  >
                    {{ badgeCountsStore.totalSalesCount > 99 ? '99+' : badgeCountsStore.totalSalesCount }}
                  </span>
                </div>
                <i :class="salesExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="salesExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in salesMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center justify-between px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <div class="flex items-center gap-3">
                      <i :class="item.icon"></i>
                      <span>{{ item.label }}</span>
                    </div>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs" :class="getLockedIconColor(item)"></i>
                    <span
                      v-else-if="salesBadgeMap[item.to] > 0"
                      class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full"
                    >
                      {{ salesBadgeMap[item.to] > 99 ? '99+' : salesBadgeMap[item.to] }}
                    </span>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Reportes -->
            <li v-if="reportsMenuItems.length > 0">
              <button
                @click="reportsExpanded = !reportsExpanded"
                :aria-expanded="reportsExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isReportsActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-chart-bar"></i>
                  <span>Reportes</span>
                </div>
                <i :class="reportsExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="reportsExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in reportsMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Catálogo -->
            <li v-if="catalogMenuItems.length > 0">
              <button
                @click="catalogExpanded = !catalogExpanded"
                :aria-expanded="catalogExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isCatalogActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-book"></i>
                  <span>Catálogo</span>
                </div>
                <i :class="catalogExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="catalogExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in catalogMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Marketing -->
            <li v-if="marketingMenuItems.length > 0">
              <button
                @click="marketingExpanded = !marketingExpanded"
                :aria-expanded="marketingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isMarketingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-megaphone"></i>
                  <span>Marketing</span>
                </div>
                <i :class="marketingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="marketingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in marketingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Contenido -->
            <li v-if="contentMenuItems.length > 0">
              <button
                @click="contentExpanded = !contentExpanded"
                :aria-expanded="contentExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isContentActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-file-edit"></i>
                  <span>Contenido</span>
                </div>
                <i :class="contentExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="contentExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in contentMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Apariencia (móvil) -->
            <li v-if="appearanceMenuItems.length > 0">
              <button
                @click="appearanceExpanded = !appearanceExpanded"
                :aria-expanded="appearanceExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isAppearanceActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-palette"></i>
                  <span>Apariencia</span>
                </div>
                <i :class="appearanceExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="appearanceExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in appearanceMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Facturación -->
            <li v-if="billingMenuItems.length > 0">
              <button
                @click="billingExpanded = !billingExpanded"
                :aria-expanded="billingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isBillingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-receipt"></i>
                  <span>Facturación</span>
                </div>
                <i :class="billingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="billingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in billingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Reparto (móvil) -->
            <li v-if="shippingMenuItems.length > 0">
              <button
                @click="shippingExpanded = !shippingExpanded"
                :aria-expanded="shippingExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isShippingActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-truck"></i>
                  <span>Reparto</span>
                </div>
                <i :class="shippingExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="shippingExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in shippingMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Tu Tienda (móvil) -->
            <li v-if="storeMenuItems.length > 0">
              <button
                @click="storeExpanded = !storeExpanded"
                :aria-expanded="storeExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isStoreActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-shop"></i>
                  <span>Tu Tienda</span>
                </div>
                <i :class="storeExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="storeExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in storeMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo Integraciones (móvil) -->
            <li v-if="integrationMenuItems.length > 0">
              <button
                @click="integrationExpanded = !integrationExpanded"
                :aria-expanded="integrationExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isIntegrationActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-sitemap"></i>
                  <span>Integraciones</span>
                </div>
                <i :class="integrationExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="integrationExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in integrationMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo POS (móvil) -->
            <li v-if="posMenuItems.length > 0">
              <button
                @click="posExpanded = !posExpanded"
                :aria-expanded="posExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isPosActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-desktop"></i>
                  <span>POS</span>
                </div>
                <i :class="posExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="posExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in posMenuItems" :key="item.label">
                  <button
                    v-if="item.action === 'open-pos'"
                    type="button"
                    class="w-full flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm text-secondary-600 hover:bg-primary-50 hover:text-primary"
                    @click="openPosApp(); sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i class="pi pi-external-link text-xs ml-auto"></i>
                  </button>
                  <router-link
                    v-else-if="item.to"
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isPosItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isPosItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isPosItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getPosItemLockedColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>

            <!-- Grupo NetSuite -->
            <li v-if="configMenuItems.length > 0">
              <button
                @click="configExpanded = !configExpanded"
                :aria-expanded="configExpanded"
                class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-secondary-600 hover:bg-primary-50 hover:text-primary transition-colors"
                :class="{ 'bg-primary-50 text-primary font-medium': isConfigActive }"
              >
                <div class="flex items-center gap-3">
                  <i class="pi pi-cloud"></i>
                  <span>NetSuite</span>
                </div>
                <i :class="configExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="text-xs"></i>
              </button>

              <!-- Submenú -->
              <ul v-show="configExpanded" class="ml-4 mt-1 space-y-1">
                <li v-for="item in configMenuItems" :key="item.to">
                  <router-link
                    :to="item.to"
                    class="flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm"
                    :class="isItemLocked(item) ? 'text-secondary-400' : 'text-secondary-600 hover:bg-primary-50 hover:text-primary'"
                    :active-class="isItemLocked(item) ? '' : 'bg-primary-50 text-primary font-medium'"
                    @click="sidebarVisible = false"
                  >
                    <i :class="item.icon"></i>
                    <span>{{ item.label }}</span>
                    <i v-if="isItemLocked(item)" class="pi pi-lock text-xs ml-auto" :class="getLockedIconColor(item)"></i>
                  </router-link>
                </li>
              </ul>
            </li>
          </ul>
        </nav>
        <!-- Volver a Administración (solo si está impersonando) -->
        <div v-if="adminStore.isImpersonating" class="border-t border-gray-200 mt-4 pt-4">
          <button
            @click="handleExitImpersonation"
            class="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-purple-600 hover:bg-purple-50 hover:text-purple-700 transition-colors font-medium"
          >
            <i class="pi pi-arrow-left"></i>
            <span>Volver a Admin</span>
          </button>
        </div>
        <BenefitSlot class="mt-4" placement="sidebar" @click="sidebarVisible = false" />
        <button
          type="button"
          class="w-full mt-4 px-4 py-2 text-left text-[11px] text-gray-400 border-t border-gray-100 hover:text-primary transition-colors"
          title="Ver novedades"
          @click="changelogVisible = true; sidebarVisible = false"
        >
          v{{ appVersion }}
        </button>
      </Sidebar>

      <!-- Main Content -->
      <!-- min-w-0: sin esto, una tabla ancha estira el flex item y la página
           entera se desborda en vez de que la tabla haga scroll propio -->
      <main data-tour="main-content" class="flex-1 min-w-0 p-3 sm:p-4 lg:p-6">
        <router-view />
      </main>
    </div>

    <!-- Plan Upgrade Modal -->
    <UpgradeModal />

    <!-- Broadcasts del superadmin (modales) -->
    <BroadcastModal />

    <!-- Contextual Help -->
    <HelpFab />
    <HelpDrawer />

    <!-- Novedades (clic en el número de versión) -->
    <ChangelogDialog v-model:visible="changelogVisible" />

    <!-- Video de un paso del checklist / recorrido guiado -->
    <OnboardingVideoDialog />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import { useAdminStore } from '@/stores/admin.store'
import { useBadgeCountsStore } from '@/stores/badge-counts.store'
import Button from 'primevue/button'
import Sidebar from 'primevue/sidebar'
import Menu from 'primevue/menu'
import ImpersonationPill from '@/components/admin/ImpersonationPill.vue'
import BroadcastBar from '@/components/broadcasts/BroadcastBar.vue'
import BroadcastModal from '@/components/broadcasts/BroadcastModal.vue'
import BenefitSlot from '@/components/benefits/BenefitSlot.vue'
import { useBroadcasts } from '@/composables/useBroadcasts'
import { useOneSignal } from '@/composables/useOneSignal'
import { brand } from '@/config/branding'
import { usePlanStore } from '@/stores/plan.store'
import { usePermissionsStore } from '@/stores/permissions.store'
import UpgradeModal from '@/components/plan/UpgradeModal.vue'
import HelpFab from '@/components/help/HelpFab.vue'
import HelpDrawer from '@/components/help/HelpDrawer.vue'
import ChangelogDialog from '@/components/changelog/ChangelogDialog.vue'
import OnboardingVideoDialog from '@/components/onboarding/OnboardingVideoDialog.vue'
import { useOnboardingStore } from '@/stores/onboarding.store'
import { currentDeviceClass } from '@/utils/deviceClass'
import { umamiIdentifyStore } from '@/utils/umami'
import { useStoreConfigStore } from '@/stores/store-config.store'
import { pluginsApi } from '@/api/plugins.api'
import { customReportsApi } from '@/api/custom-reports.api'
import { integrationProvidersApi } from '@/api/integration-providers.api'

const appVersion = __APP_VERSION__
const changelogVisible = ref(false)

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const adminStore = useAdminStore()
const badgeCountsStore = useBadgeCountsStore()
const planStore = usePlanStore()
const permissionsStore = usePermissionsStore()
const onboardingStore = useOnboardingStore()
const storeConfigStore = useStoreConfigStore()
const { initOneSignal } = useOneSignal()
useBroadcasts()

onMounted(() => {
  badgeCountsStore.startPolling()
  initOneSignal({ autoPrompt: true })
  onboardingStore.restore()
  // Carga config de país (moneda, IVA, labels territoriales) para que los
  // formatters globales (useFormatters) rendericen el símbolo correcto en
  // todas las vistas, no sólo en /store/config.
  storeConfigStore.fetchCountryConfig()
  // Carga la config de tienda (incluye has_legacy_webhooks) para decidir si
  // mostrar el menú "Webhooks (legacy)". Solo si aún no está cargada.
  if (!storeConfigStore.isLoaded) {
    storeConfigStore.fetchConfig()
  }
})

// Dispositivo con que se trabaja la tienda (ver onboardingStore.recordDevice).
// Por cambio de tienda y no en onMounted: al cambiar de tienda el layout no se
// remonta.
watch(
  () => authStore.selectedStore?.id,
  storeId => {
    if (!storeId || adminStore.isImpersonating || adminStore.isSuperAdmin) return
    const device = currentDeviceClass()
    void onboardingStore.recordDevice(device, storeId)
    void umamiIdentifyStore({ tienda_id: storeId, dispositivo: device })
  },
  { immediate: true }
)

// Visibilidad del ítem de menú "Plugins": solo para tiendas con al menos un
// plugin asignado y activo (activación manual por tienda vía superadmin,
// store_plugin_assignments). Oculto por defecto para todos los planes.
//
// Se re-consulta ante CADA cambio de tienda, no solo al montar, por lo mismo
// que "Reportes > Personalizados" (ver abajo): al cambiar de tienda —o al
// impersonar desde el superadmin— el layout NO se remonta, así que resolverlo
// en onMounted dejaba pegado el resultado de la tienda anterior y el ítem no
// aparecía nunca al entrar a una tienda con plugins asignados.
const hasActivePlugins = ref(false)

watch(
  () => authStore.selectedStore?.id,
  async (storeId) => {
    if (!storeId) {
      hasActivePlugins.value = false
      return
    }

    try {
      const plugins = await pluginsApi.list()
      hasActivePlugins.value = Array.isArray(plugins) && plugins.length > 0
    } catch {
      // Si falla la carga, mantener el ítem oculto (comportamiento por defecto).
      hasActivePlugins.value = false
    }
  },
  { immediate: true }
)

// Visibilidad del ítem de menú "Reportes > Personalizados".
//
// Se re-consulta ante CADA cambio de tienda, no solo al montar: la impersonación
// de superadmin reemplaza el token y `selectedStore` en caliente, sin remontar
// este layout. Resolviéndolo solo en onMounted, el menú conservaba el resultado
// de la tienda anterior y el ítem no aparecía nunca al entrar a una tienda con
// reportes asignados.
//
// `access_token` ya está actualizado en localStorage cuando `selectedStore`
// cambia (admin.store lo escribe antes), así que la petición sale con el token
// de la tienda nueva.
const hasCustomReports = ref(false)

watch(
  () => authStore.selectedStore?.id,
  async (storeId) => {
    if (!storeId) {
      hasCustomReports.value = false
      return
    }

    try {
      hasCustomReports.value = (await customReportsApi.list()).length > 0
    } catch {
      // Si falla la carga, mantener el ítem oculto (comportamiento por defecto).
      hasCustomReports.value = false
    }
  },
  { immediate: true }
)

// "Ventas por Darwin AI" solo aparece en tiendas con la integración de Darwin
// activa: en el resto el reporte siempre saldría vacío.
const hasDarwin = ref(false)

watch(
  () => authStore.selectedStore?.id,
  async (storeId) => {
    hasDarwin.value = false
    if (!storeId) return

    try {
      const res = await integrationProvidersApi.getAll()
      hasDarwin.value = (res.data ?? []).some((p) => p.code === 'darwin' && p.enabled)
    } catch {
      // Sin acceso a integraciones (módulo o plan) o error: el ítem queda oculto.
      hasDarwin.value = false
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  badgeCountsStore.stopPolling()
})

const exitingImpersonation = ref(false)

// Plan-based access control
const shouldBypassPlanCheck = computed(() => authStore.isSuperAdmin)

function isItemLocked(item: { to: string }): boolean {
  if (shouldBypassPlanCheck.value) return false
  if (!planStore.planInfo) return false
  return !planStore.isRouteAccessible(item.to)
}

// Colored lock icons by minimum plan
const PLAN_LOCK_COLORS: Record<string, string> = {
  Small: 'text-sky-400',
  Medium: 'text-violet-400',
  Large: 'text-amber-400'
}

function getLockedIconColor(item: { to: string }): string {
  const planName = planStore.getMinimumPlanForRoute(item.to)
  if (!planName) return 'text-secondary-300'
  return PLAN_LOCK_COLORS[planName] || 'text-secondary-300'
}

function handleNavClick(event: MouseEvent) {
  if (shouldBypassPlanCheck.value) return
  const target = event.target as HTMLElement
  const anchor = target.closest('a')
  if (!anchor) return
  const href = anchor.getAttribute('href')
  if (!href) return
  if (!planStore.isRouteAccessible(href)) {
    event.stopPropagation()
    event.preventDefault()
    sidebarVisible.value = false
    const mod = planStore.getModuleForRoute(href)
    planStore.showUpgradeModal(mod)
  }
}

const sidebarVisible = ref(false)
const userMenu = ref()

// Estados de expansión de los menús con refs
const salesExpandedRef = ref(false)
const reportsExpandedRef = ref(false)
const catalogExpandedRef = ref(false)
const marketingExpandedRef = ref(false)
const billingExpandedRef = ref(false)
const integrationExpandedRef = ref(false)
const configExpandedRef = ref(false)
const contentExpandedRef = ref(false)
const appearanceExpandedRef = ref(false)
const shippingExpandedRef = ref(false)
const storeExpandedRef = ref(false)
const posExpandedRef = ref(false)

// Carritos abandonados vive en /marketing/abandoned-carts pero en el menú está
// bajo Ventas: no cuenta como ruta de Marketing (si no, abre y resalta los dos).
function isMarketingRoute(): boolean {
  return route.path.startsWith('/marketing') && !route.path.includes('abandoned-carts')
}

// Respaldo para rutas que no son un ítem del menú (legacy, o subrutas cuyo
// prefijo no está en la lista). Lo normal es que gane activeMenuGroup().
const menuGroupFallbackRoutes: Array<[typeof salesExpandedRef, () => boolean]> = [
  [salesExpandedRef, () => route.path.startsWith('/orders') || route.path.startsWith('/reviews') || route.path.startsWith('/complaints') || route.path.includes('abandoned-carts') || route.path.startsWith('/payment-links')],
  [reportsExpandedRef, () => route.path.startsWith('/reports')],
  [catalogExpandedRef, () => route.path.startsWith('/products') || route.path.startsWith('/catalog')],
  [marketingExpandedRef, isMarketingRoute],
  [billingExpandedRef, () => route.path.startsWith('/billing')],
  [integrationExpandedRef, () => route.path.startsWith('/integrations') || route.path.startsWith('/api') || route.path.startsWith('/plugins')],
  [configExpandedRef, () => route.path.startsWith('/configuracion')],
  [contentExpandedRef, () => route.path.startsWith('/pages') || route.path.startsWith('/blog') || route.path.startsWith('/legal') || (route.path.startsWith('/content') && !route.path.startsWith('/content/template') && !route.path.startsWith('/content/components'))],
  [appearanceExpandedRef, () => route.path.startsWith('/appearance') || route.path.startsWith('/content/template') || route.path.startsWith('/content/components')],
  [shippingExpandedRef, () => route.path.startsWith('/shipping')],
  [storeExpandedRef, () => route.path.startsWith('/store') || route.path.startsWith('/notifications') || route.path.startsWith('/payment-gateways') || route.path.startsWith('/benefits')],
  [posExpandedRef, () => route.path.startsWith('/pos')],
]

const salesExpanded = salesExpandedRef
const reportsExpanded = reportsExpandedRef
const catalogExpanded = catalogExpandedRef
const marketingExpanded = marketingExpandedRef
const billingExpanded = billingExpandedRef
const integrationExpanded = integrationExpandedRef
const configExpanded = configExpandedRef
const contentExpanded = contentExpandedRef
const appearanceExpanded = appearanceExpandedRef
const shippingExpanded = shippingExpandedRef
const storeExpanded = storeExpandedRef
const posExpanded = posExpandedRef

/**
 * Esconde del menú los ítems cuyo módulo no le fue concedido a ESTE usuario
 * (`usuariosmodulos`). Es distinto de `isItemLocked`, que marca con candado lo
 * que la TIENDA no contrató e invita a subir de plan: acá no hay upgrade que
 * valga, el permiso lo da el dueño de la tienda, así que el ítem no se muestra.
 *
 * Sin restricción activa (el caso de casi todas las tiendas) devuelve la lista
 * intacta — ver el docblock de permissions.store.
 */
function visibleItems<T extends { to?: string; action?: string }>(items: T[]): T[] {
  return items.filter(item => {
    // "Abrir POS" no navega a una ruta, abre la app externa; se rige por /pos
    // igual que isPosItemLocked.
    const path = item.to ?? (item.action === 'open-pos' ? '/pos' : null)
    if (!path) return true
    return permissionsStore.canAccessRoute(path)
  })
}

// Items simples del menú (sin grupo).
const simpleMenuItems = computed(() => visibleItems([
  { label: 'Dashboard', icon: 'pi pi-home', to: '/dashboard' },
  { label: 'Analítica Web', icon: 'pi pi-chart-line', to: '/reports/web-analytics' },
  { label: 'Clientes', icon: 'pi pi-users', to: '/customers' }
]))

// Items del grupo Tu Tienda
const storeMenuItemsSource = [
  { label: 'Suscripcion', icon: 'pi pi-star', to: '/store/subscription' },
  { label: 'Pagos y facturas', icon: 'pi pi-file', to: '/store/payments' },
  { label: 'Información', icon: 'pi pi-info-circle', to: '/store/info' },
  { label: 'Direcciones', icon: 'pi pi-map-marker', to: '/store/addresses' },
  { label: 'Configuración', icon: 'pi pi-cog', to: '/store/config' },
  { label: 'Dominio propio', icon: 'pi pi-link', to: '/store/domain' },
  { label: 'SEO', icon: 'pi pi-globe', to: '/store/seo' },
  { label: 'Buscador', icon: 'pi pi-search', to: '/store/search' },
  { label: 'Usuarios', icon: 'pi pi-users', to: '/store/users' },
  { label: 'Notificaciones', icon: 'pi pi-bell', to: '/notifications' },
  { label: 'Formas de Pago', icon: 'pi pi-credit-card', to: '/payment-gateways' },
  { label: 'Beneficios', icon: 'pi pi-gift', to: '/benefits' }
]

const storeMenuItems = computed(() => visibleItems(storeMenuItemsSource))

// Items del grupo Contenido
const contentMenuItemsSource = [
  { label: 'Páginas', icon: 'pi pi-file-edit', to: '/pages' },
  { label: 'Blog', icon: 'pi pi-pencil', to: '/blog' },
  { label: 'Legal', icon: 'pi pi-shield', to: '/legal' },
  { label: 'Carrusel', icon: 'pi pi-images', to: '/content/carousel' },
  { label: 'Imágenes', icon: 'pi pi-images', to: '/content/images' },
  { label: 'Mensajes', icon: 'pi pi-comment', to: '/content/messages' }
]

/**
 * Los bloques interactivos (HTML con JavaScript en un iframe aislado) los
 * activa MiTienda tienda por tienda: el resto no debe ver la sección.
 */
const hasEmbeds = computed(() => storeConfigStore.savedConfig.tiendageneral_sw_embeds === 1)

const contentMenuItems = computed(() => visibleItems([
  ...contentMenuItemsSource,
  ...(hasEmbeds.value
    ? [{ label: 'Bloques interactivos', icon: 'pi pi-code', to: '/content/embeds' }]
    : [])
]))

// Items del grupo Apariencia
const appearanceMenuItemsSource = [
  { label: 'Configuración', icon: 'pi pi-cog', to: '/appearance/config' },
  { label: 'Colores', icon: 'pi pi-palette', to: '/appearance/colors' },
  { label: 'Tipografía', icon: 'pi pi-language', to: '/appearance/typography' },
  { label: 'Viñeta de Producto', icon: 'pi pi-th-large', to: '/appearance/product-card' },
  { label: 'Menú', icon: 'pi pi-bars', to: '/appearance/menu' },
  { label: 'CSS personalizado', icon: 'pi pi-code', to: '/appearance/css' },
  { label: 'Plantilla', icon: 'pi pi-layout', to: '/content/template' },
  { label: 'Bloques de Plantilla', icon: 'pi pi-box', to: '/content/components' },
]

const appearanceMenuItems = computed(() => visibleItems(appearanceMenuItemsSource))

// Items del grupo Ventas
const salesMenuItemsSource = [
  { label: 'Pedidos', icon: 'pi pi-shopping-cart', to: '/orders' },
  { label: 'Despacho', icon: 'pi pi-truck', to: '/dispatch' },
  { label: 'Opiniones', icon: 'pi pi-star', to: '/reviews' },
  { label: 'Reclamaciones', icon: 'pi pi-book', to: '/complaints' },
  { label: 'Carritos Abandonados', icon: 'pi pi-shopping-bag', to: '/marketing/abandoned-carts' },
  { label: 'Links de Pago', icon: 'pi pi-link', to: '/payment-links' }
]

const salesMenuItems = computed(() => visibleItems(salesMenuItemsSource))

// Badge count mapping for sales menu items
const salesBadgeMap = computed<Record<string, number>>(() => ({
  '/orders': badgeCountsStore.ordersCount,
  '/reviews': badgeCountsStore.reviewsCount,
  '/complaints': badgeCountsStore.complaintsCount,
  '/marketing/abandoned-carts': badgeCountsStore.abandonedCartsCount
}))

// El SIRE es un registro de SUNAT: solo tiene sentido para tiendas peruanas.
const isPeru = computed(() => storeConfigStore.countryConfig?.iso2 === 'PE')

// Items del grupo Reportes. "Personalizados" solo aparece si la tienda tiene al
// menos un reporte a medida asignado (hasCustomReports); son reportes hechos por
// pedido para tenants puntuales, no una función de plan.
const reportsMenuItems = computed(() => visibleItems([
  { label: 'Pedidos', icon: 'pi pi-shopping-cart', to: '/reports/orders' },
  { label: 'Ventas por Producto', icon: 'pi pi-box', to: '/reports/product-sales' },
  { label: 'Catálogo de Productos', icon: 'pi pi-list', to: '/reports/product-catalog' },
  { label: 'Promociones', icon: 'pi pi-percentage', to: '/reports/promotions' },
  { label: 'Rechazos de Pago', icon: 'pi pi-exclamation-triangle', to: '/reports/payment-rejections' },
  ...(isPeru.value
    ? [{ label: 'SIRE', icon: 'pi pi-file-check', to: '/reports/sire' }]
    : []),
  { label: 'Redondeo POS', icon: 'pi pi-money-bill', to: '/reports/rounding' },
  ...(hasDarwin.value
    ? [{ label: 'Ventas por Darwin AI', icon: 'pi pi-whatsapp', to: '/reports/darwin' }]
    : []),
  ...(hasCustomReports.value
    ? [{ label: 'Personalizados', icon: 'pi pi-file-excel', to: '/reports/custom' }]
    : [])
]))

// Items del grupo Catálogo
const catalogMenuItemsSource = [
  { label: 'Productos', icon: 'pi pi-box', to: '/products' },
  { label: 'Nuevo Producto', icon: 'pi pi-plus', to: '/products/create' },
  { label: 'Precios', icon: 'pi pi-dollar', to: '/products/prices' },
  { label: 'Stock', icon: 'pi pi-warehouse', to: '/products/stock' },
  { label: 'Compras', icon: 'pi pi-shopping-cart', to: '/purchases' },
  { label: 'Stock por almacén', icon: 'pi pi-building', to: '/store/branch-stock' },
  { label: 'Inventario', icon: 'pi pi-book', to: '/inventory/movements' },
  { label: 'Transferencias', icon: 'pi pi-arrow-right-arrow-left', to: '/inventory/transfers' },
  { label: 'Orden', icon: 'pi pi-sort-alt', to: '/products/order' },
  { label: 'Importacion Masiva', icon: 'pi pi-upload', to: '/products/bulk-import' },
  { label: 'Categorías', icon: 'pi pi-folder', to: '/catalog/categories' },
  { label: 'Marcas', icon: 'pi pi-tag', to: '/catalog/brands' },
  { label: 'Gammas', icon: 'pi pi-sitemap', to: '/catalog/gammas' },
  { label: 'Listas', icon: 'pi pi-list', to: '/catalog/product-lists' },
  { label: 'Atributos', icon: 'pi pi-palette', to: '/catalog/attributes' },
  { label: 'Etiquetas', icon: 'pi pi-bookmark', to: '/catalog/product-tags' },
  { label: 'Catálogos PDF', icon: 'pi pi-file-pdf', to: '/catalog/pdf' },
  { label: 'Configuración', icon: 'pi pi-cog', to: '/catalog/config' }
]

/**
 * El visor 3D/AR es un add-on que activa MiTienda (el proveedor licencia por
 * dominio), así que la tienda promedio no debe ver la sección: no tendría qué
 * hacer con ella.
 */
const hasArWidgets = computed(() => storeConfigStore.savedConfig.tiendageneral_sw_ar_3d === 1)

const catalogMenuItems = computed(() => visibleItems([
  ...catalogMenuItemsSource,
  ...(hasArWidgets.value
    ? [{ label: 'Visores 3D / AR', icon: 'pi pi-box', to: '/catalog/ar-widgets' }]
    : [])
]))

// Items del grupo Marketing
// - 'Cupones' (mod_cupones, Small+): subset de promotions V2 con activation_type=coupon
// - 'Promociones avanzadas' (mod_promociones_v2, Medium+): motor completo (automáticas, referrals, etc.)
// "Promociones (legacy)" se retiró del menú: mod_promociones quedó despublicado.
// Las rutas /marketing/promotions* siguen vivas para edición residual y redirigen a V2/Cupones.
const marketingMenuItemsSource = [
  { label: 'Cupones', icon: 'pi pi-ticket', to: '/marketing/coupons' },
  { label: 'Promociones avanzadas', icon: 'pi pi-sparkles', to: '/marketing/promotions-v2' },
  { label: 'Barras y popups', icon: 'pi pi-megaphone', to: '/marketing/announcement-bars' },
  { label: 'Recuperación de carritos', icon: 'pi pi-replay', to: '/marketing/cart-recovery' },
  { label: 'Solicitud de opiniones', icon: 'pi pi-star', to: '/marketing/review-requests' },
  { label: 'Doppler', icon: 'pi pi-envelope', to: '/store/doppler' },
  { label: 'Upsales', icon: 'pi pi-arrow-up', to: '/marketing/upsales' },
  { label: 'Combos', icon: 'pi pi-box', to: '/marketing/combos' },
  { label: 'Referidos', icon: 'pi pi-users', to: '/marketing/referrals' },
  { label: 'Fidelización', icon: 'pi pi-gift', to: '/marketing/loyalty' }
]

const marketingMenuItems = computed(() => visibleItems(marketingMenuItemsSource))

// Items del grupo Facturación
const billingMenuItemsSource = [
  { label: 'Proveedores', icon: 'pi pi-building', to: '/billing/providers' },
  { label: 'Series por sucursal', icon: 'pi pi-sitemap', to: '/billing/series' },
  { label: 'Documentos', icon: 'pi pi-file', to: '/billing/documents' }
]

const billingMenuItems = computed(() => visibleItems(billingMenuItemsSource))

// Items del grupo Reparto
const shippingMenuItemsSource = [
  { label: 'Configuración', icon: 'pi pi-cog', to: '/shipping/config' },
  { label: 'Tarifas de Envío', icon: 'pi pi-money-bill', to: '/shipping/rates' },
  { label: 'Zonas de Reparto', icon: 'pi pi-map', to: '/shipping/zones' },
  { label: 'Sucursal por Zona', icon: 'pi pi-building', to: '/shipping/branch-zones' },
  { label: 'Proveedores', icon: 'pi pi-truck', to: '/shipping/couriers' },
  { label: 'Reglas de Courier', icon: 'pi pi-directions', to: '/shipping/courier-routing' }
]

const shippingMenuItems = computed(() => visibleItems(shippingMenuItemsSource))

// Items del grupo Integraciones (incluye lo que antes vivía en el grupo "API":
// Credenciales y Webhooks legacy). "Webhooks (legacy)" se muestra solo a las
// tiendas que lo tienen configurado, para ir deprecando el módulo sin romper a
// quienes aún dependen de él.
const integrationMenuItems = computed(() => {
  const items = [
    { label: 'Monitor', icon: 'pi pi-chart-bar', to: '/integrations/dashboard' },
    { label: 'Proveedores', icon: 'pi pi-th-large', to: '/integrations/providers' },
    { label: 'Webhooks', icon: 'pi pi-link', to: '/integrations/webhooks' },
    { label: 'Credenciales', icon: 'pi pi-key', to: '/api/credentials' },
    { label: 'Cola de Trabajos', icon: 'pi pi-server', to: '/integrations/queue' },
    // Solo si la tienda tiene plugins activos asignados (hasActivePlugins);
    // oculto por defecto para todos los planes.
    ...(hasActivePlugins.value
      ? [{ label: 'Plugins', icon: 'pi pi-microchip', to: '/plugins' }]
      : [])
  ]

  if (storeConfigStore.savedConfig.has_legacy_webhooks) {
    // Insertar "Webhooks (legacy)" justo después de "Webhooks".
    items.splice(3, 0, { label: 'Webhooks (legacy)', icon: 'pi pi-link', to: '/api/webhooks' })
  }

  return visibleItems(items)
})

// Items del grupo NetSuite
const configMenuItemsSource = [
  { label: 'Configuración', icon: 'pi pi-cog', to: '/configuracion/netsuite' },
  { label: 'Stock', icon: 'pi pi-box', to: '/configuracion/netsuite/stock' },
  { label: 'Promociones', icon: 'pi pi-tags', to: '/configuracion/netsuite/promociones' }
]

// Solo tiendas con NetSuite activo (has_netsuite, hoy solo San Jorge). Mientras
// carga la config queda oculto. La ruta sigue viva para superadmin/soporte.
const configMenuItems = computed(() =>
  storeConfigStore.savedConfig.has_netsuite ? visibleItems(configMenuItemsSource) : []
)

// Items del grupo POS
interface PosMenuItem {
  label: string
  icon: string
  to?: string
  action?: 'open-pos'
}
const posMenuItemsSource: PosMenuItem[] = [
  { label: 'Cajeros', icon: 'pi pi-id-card', to: '/pos/cajeros' },
  { label: 'Sucursales', icon: 'pi pi-map-marker', to: '/pos/sucursales' },
  { label: 'Abrir POS', icon: 'pi pi-external-link', action: 'open-pos' }
]

const posMenuItems = computed(() => visibleItems(posMenuItemsSource))

// ── Grupo del menú abierto según la ruta ───────────────────────────────────
// Al navegar queda abierto SOLO el grupo de la página actual; el resto se
// cierra (en Dashboard o Analítica Web, todos). El clic en un encabezado sigue
// mandando hasta la próxima navegación.
//
// El grupo se deduce de los ítems del menú y no del prefijo de la ruta, porque
// varios no calzan: Doppler (Marketing) vive en /store/doppler, Stock por
// almacén (Catálogo) en /store/branch-stock, Carritos Abandonados (Ventas) en
// /marketing/abandoned-carts y Analítica Web (suelto) en /reports/... Gana el
// ítem con la ruta más larga que calce.
const menuGroups = [
  { expanded: salesExpandedRef, items: salesMenuItems },
  { expanded: reportsExpandedRef, items: reportsMenuItems },
  { expanded: catalogExpandedRef, items: catalogMenuItems },
  { expanded: marketingExpandedRef, items: marketingMenuItems },
  { expanded: billingExpandedRef, items: billingMenuItems },
  { expanded: integrationExpandedRef, items: integrationMenuItems },
  { expanded: configExpandedRef, items: configMenuItems },
  { expanded: contentExpandedRef, items: contentMenuItems },
  { expanded: appearanceExpandedRef, items: appearanceMenuItems },
  { expanded: shippingExpandedRef, items: shippingMenuItems },
  { expanded: storeExpandedRef, items: storeMenuItems },
  { expanded: posExpandedRef, items: posMenuItems }
]

function routeMatchLength(path: string, to?: string): number {
  if (!to) return 0
  return path === to || path.startsWith(to + '/') ? to.length : 0
}

/** Ref del grupo de la ruta actual, o null si es un ítem suelto o no está en el menú. */
function activeMenuGroup(path: string): typeof salesExpandedRef | null {
  let best: typeof salesExpandedRef | null = null
  let bestLength = 0
  for (const item of simpleMenuItems.value) {
    const len = routeMatchLength(path, item.to)
    if (len > bestLength) { best = null; bestLength = len }
  }
  for (const group of menuGroups) {
    for (const item of group.items.value as Array<{ to?: string }>) {
      const len = routeMatchLength(path, item.to)
      if (len > bestLength) { best = group.expanded; bestLength = len }
    }
  }
  if (bestLength > 0) return best
  const fallback = menuGroupFallbackRoutes.find(([, matchesRoute]) => matchesRoute())
  return fallback ? fallback[0] : null
}

watch(
  () => route.path,
  (path) => {
    const active = activeMenuGroup(path)
    for (const group of menuGroups) {
      group.expanded.value = group.expanded === active
    }
  },
  { immediate: true }
)

function isPosItemLocked(item: PosMenuItem): boolean {
  if (item.action === 'open-pos') {
    // "Abrir POS" requiere mod_pos (mismo gating que las rutas /pos/*)
    return isItemLocked({ to: '/pos' })
  }
  if (!item.to) return false
  return isItemLocked({ to: item.to })
}

function getPosItemLockedColor(item: PosMenuItem): string {
  if (item.action === 'open-pos') {
    return getLockedIconColor({ to: '/pos' })
  }
  if (!item.to) return 'text-secondary-300'
  return getLockedIconColor({ to: item.to })
}

function openPosApp() {
  if (isPosItemLocked({ label: '', icon: '', action: 'open-pos' })) {
    planStore.showUpgradeModal(planStore.getModuleForRoute('/pos'))
    return
  }
  const url = import.meta.env.VITE_POS_URL || 'https://pos.mitienda.pe/'
  window.open(url, '_blank', 'noopener')
}

// Detectar si estamos en alguna ruta de Tu Tienda
const isStoreActive = computed(() => {
  return route.path.startsWith('/store') || route.path.startsWith('/notifications') || route.path.startsWith('/payment-gateways') || route.path.startsWith('/benefits')
})

// Detectar si estamos en alguna ruta de reparto
const isShippingActive = computed(() => {
  return route.path.startsWith('/shipping')
})

// Detectar si estamos en alguna ruta de contenido
const isContentActive = computed(() => {
  return route.path.startsWith('/pages') || route.path.startsWith('/blog') || route.path.startsWith('/content') || route.path.startsWith('/legal')
})

// Detectar si estamos en alguna ruta de apariencia
const isAppearanceActive = computed(() => {
  return route.path.startsWith('/appearance')
})

// Detectar si estamos en alguna ruta de ventas
const isSalesActive = computed(() => {
  return route.path.startsWith('/orders') || route.path.startsWith('/dispatch') || route.path.startsWith('/reviews') || route.path.startsWith('/complaints') || route.path.includes('abandoned-carts') || route.path.startsWith('/payment-links')
})

// Detectar si estamos en alguna ruta de reportes
const isReportsActive = computed(() => {
  return route.path.startsWith('/reports')
})

// Detectar si estamos en alguna ruta del catálogo
const isCatalogActive = computed(() => {
  return route.path.startsWith('/products') || route.path.startsWith('/catalog')
})

// Detectar si estamos en alguna ruta de marketing
const isMarketingActive = computed(isMarketingRoute)

// Detectar si estamos en alguna ruta de facturación
const isBillingActive = computed(() => {
  return route.path.startsWith('/billing')
})

// Detectar si estamos en alguna ruta de Integraciones (incluye las antiguas
// rutas /api de Credenciales y Webhooks legacy, ahora bajo este grupo).
const isIntegrationActive = computed(() => {
  return route.path.startsWith('/integrations') || route.path.startsWith('/api') || route.path.startsWith('/plugins')
})

// Detectar si estamos en alguna ruta de configuración
const isConfigActive = computed(() => {
  return route.path.startsWith('/configuracion')
})

// Detectar si estamos en alguna ruta del POS
const isPosActive = computed(() => {
  return route.path.startsWith('/pos')
})

// Detectar si es superadmin SIN estar impersonando (para mostrar sidebar especial)
const isSuperAdminWithoutImpersonation = computed(() => {
  return authStore.isSuperAdmin && !adminStore.isImpersonating
})

const userMenuItems = computed(() => {
  const items: any[] = [
    {
      label: 'Mi Perfil',
      icon: 'pi pi-user',
      command: () => {
        router.push('/profile')
      }
    },
    {
      label: 'Mis Tiendas',
      icon: 'pi pi-shop',
      command: () => {
        router.push('/my-stores')
      }
    }
  ]

  if (authStore.isSuperAdmin) {
    items.push({
      label: 'Gestión de Tiendas',
      icon: 'pi pi-shield',
      command: () => {
        router.push('/admin/stores')
      }
    })
  }

  items.push(
    { separator: true },
    {
      label: 'Cerrar Sesión',
      icon: 'pi pi-sign-out',
      command: async () => {
        await authStore.logout()
        router.push('/login')
      }
    }
  )

  return items
})

const toggleUserMenu = (event: Event) => {
  userMenu.value.toggle(event)
}

async function handleExitImpersonation() {
  exitingImpersonation.value = true

  const success = await adminStore.exitImpersonation()

  if (success) {
    // Recargar la página para limpiar el estado
    window.location.href = '/admin/stores'
  } else {
    exitingImpersonation.value = false
  }
}
</script>
