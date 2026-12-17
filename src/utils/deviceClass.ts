export type DeviceClass = 'mobile' | 'tablet' | 'desktop'

export interface DeviceSignals {
  /** Lado menor de la pantalla física (no de la ventana), en px CSS. */
  screenMin: number
  /** `(pointer: coarse)`: el puntero principal es un dedo. */
  coarsePointer: boolean
}

/**
 * Clase de dispositivo desde la pantalla, no desde la ventana: un celular
 * acostado o una ventana angosta de escritorio no cambian de clase.
 *
 * - dedo y lado menor < 600 px → celular
 * - dedo y lado menor < 1100 px → tablet
 * - todo lo demás → computadora (incluye laptops táctiles con trackpad)
 */
export function classifyDevice({ screenMin, coarsePointer }: DeviceSignals): DeviceClass {
  if (!coarsePointer) return 'desktop'
  if (screenMin < 600) return 'mobile'
  if (screenMin < 1100) return 'tablet'
  return 'desktop'
}

export function currentDeviceClass(): DeviceClass {
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return classifyDevice({
    screenMin: Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight),
    coarsePointer
  })
}

/**
 * Bajo este ancho el panel se trata como celular/tablet vertical: formulario
 * de alta simplificado, recorrido angosto y `celular: true` en las métricas.
 *
 * NO es el corte de la barra lateral: esa se muestra desde `xl` (1280) en
 * DashboardLayout. Entre 1024 y 1279 no hay barra pero tampoco es celular; el
 * recorrido de escritorio ahí se salta solo el paso del menú (isStepVisible).
 * Subir este valor a 1280 contaría las laptops chicas como celulares.
 */
export const NARROW_BREAKPOINT = 1024

/** ¿El panel se ve en su versión angosta (celular o tablet vertical)? */
export function isNarrowViewport(): boolean {
  return window.innerWidth < NARROW_BREAKPOINT
}
