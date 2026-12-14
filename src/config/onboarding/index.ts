import { welcomeTourSteps, welcomeNarrowTourSteps } from './tour-welcome'
import { interfaceTourSteps } from './tour-interface'
import { productsTourSteps } from './tour-products'
import { paymentsTourSteps } from './tour-payments'
import { shippingTourSteps } from './tour-shipping'
import type { DriveStep } from 'driver.js'
import type { OnboardingStepKey } from '@/types/onboarding.types'

export interface TourDefinition {
  id: string
  label: string
  description: string
  route: string
  steps: DriveStep[]
  /**
   * Paso del checklist al que acompaña este recorrido. Solo se usa para
   * ofrecer "Ver video" en el último paso: terminar el recorrido ya NO marca
   * el paso como hecho (eso lo deciden los datos reales de la tienda).
   */
  stepKey?: OnboardingStepKey
  icon: string
  /**
   * Versión para pantallas sin menú lateral (celular y tablet vertical): otros
   * pasos y, al terminar, a dónde llevar. Sin esto se usan los pasos normales,
   * quitando los que apuntan a algo que no se ve.
   */
  narrow?: {
    steps: DriveStep[]
    doneText: string
    thenRoute: string
  }
}

export const TOUR_DEFINITIONS: TourDefinition[] = [
  {
    id: 'welcome-flow',
    label: 'Conoce tu panel',
    description: 'Recorre la interfaz del panel',
    route: '/dashboard',
    steps: [...welcomeTourSteps, ...interfaceTourSteps],
    icon: 'pi pi-home',
    // En el celular el recorrido de escritorio señala el menú lateral, que ahí
    // está oculto. Las pruebas que no terminan este recorrido casi nunca suben
    // productos: en el celular se va directo al primero.
    narrow: {
      steps: welcomeNarrowTourSteps,
      doneText: 'Crear mi primer producto',
      thenRoute: '/products/create?ai=1'
    }
  },
  {
    id: 'products',
    label: 'Crea tu primer producto',
    description: 'Agrega los productos que vas a vender',
    route: '/products/create',
    steps: productsTourSteps,
    stepKey: 'first_product',
    icon: 'pi pi-box'
  },
  {
    id: 'payments',
    label: 'Configura formas de pago',
    description: 'Activa una pasarela de pago',
    route: '/payment-gateways',
    steps: paymentsTourSteps,
    stepKey: 'payments',
    icon: 'pi pi-credit-card'
  },
  {
    id: 'shipping',
    label: 'Configura tarifas de envío',
    description: 'Define los costos de envío',
    route: '/shipping/rates',
    steps: shippingTourSteps,
    stepKey: 'shipping',
    icon: 'pi pi-truck'
  }
]
