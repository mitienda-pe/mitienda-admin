// Convierte un mes 'YYYY-MM' en una etiqueta corta en español: '2026-01' -> 'Ene 26'.
// Usado por los gráficos de barras por mes de las analíticas de clientes.
const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export function formatMonthLabel(month: string): string {
  const [year, mo] = month.split('-')
  const idx = Number(mo) - 1
  if (idx < 0 || idx > 11 || !year) return month
  return `${MONTHS_ES[idx]} ${year.slice(2)}`
}
