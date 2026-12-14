/**
 * Mensaje tras declarar si la tienda cobra IGV: cuántos costos se movieron.
 * El API solo mueve los que siguen como los dejó la conversión del 2026-12-14.
 */
export function describeCostAdjustment(
  cobra: boolean,
  ajustados: { productos: number; variantes: number; ventas: number } | undefined,
  taxLabel: string
): string {
  const n = (ajustados?.productos ?? 0) + (ajustados?.variantes ?? 0)
  if (n === 0) {
    return cobra
      ? `Guardado: tus costos se manejan sin ${taxLabel}.`
      : 'Guardado: tus costos se manejan tal como los pagaste.'
  }
  const cuantos = n === 1 ? '1 costo' : `${n} costos`
  return cobra
    ? `Guardado. Pasamos ${cuantos} a sin ${taxLabel}.`
    : `Guardado. Devolvimos ${cuantos} al valor que tenían, con ${taxLabel}.`
}
