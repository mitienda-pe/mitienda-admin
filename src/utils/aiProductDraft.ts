/**
 * "Crear con IA": el comerciante describe su producto en una frase y la IA
 * devuelve un borrador (nombre, descripción corta, precio). Acá vive el prompt
 * y la lectura de la respuesta, separados del componente para poder probarlos.
 *
 * La IA solo propone: el borrador llena el formulario de "Nuevo producto" y el
 * comerciante revisa y guarda con el flujo de siempre (impuestos, cupos,
 * validaciones). Nunca se crea un producto sin que lo vea.
 */

export interface AiProductDraft {
  name: string
  description_short: string
  /** null si la frase no traía precio: la IA no lo inventa. */
  price: number | null
}

export const NAME_MAX = 120
export const SHORT_DESCRIPTION_MAX = 360

export const AI_PRODUCT_SYSTEM_PROMPT = `Eres un asistente que ayuda a pequeños comercios de Latinoamérica a publicar su primer producto en su tienda en línea.
El comerciante describe un producto con sus palabras. Devuelve SOLO un objeto JSON, sin texto antes ni después, con esta forma:
{"name": string, "description_short": string, "price": number | null}

Reglas:
- name: nombre comercial claro, de 3 a 80 caracteres, con mayúscula inicial. Incluye lo que lo distingue (material, tamaño, color, presentación) si el comerciante lo dijo. Sin emojis.
- description_short: de 1 a 3 oraciones (máximo 300 caracteres), en español neutro, que destaquen el beneficio para el cliente. No inventes características, medidas, garantías ni certificaciones que el comerciante no mencionó.
- price: el precio de venta si el comerciante lo dijo (solo el número, con punto decimal). Si no lo dijo, null. Nunca inventes un precio.`

/** Saca el primer objeto JSON de la respuesta, aunque venga entre ```json ... ``` o con texto alrededor. */
function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const text = value.replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  // Cortar en la última palabra completa que entra.
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()
}

function cleanPrice(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.replace(',', '.').replace(/[^\d.]/g, '')) : value
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

/** Borrador listo para el formulario, o null si la respuesta no sirve (sin nombre usable). */
export function parseAiProductDraft(text: string): AiProductDraft | null {
  const raw = extractJsonObject(text)
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  const name = cleanText(obj.name, NAME_MAX)
  if (name.length < 3) return null

  return {
    name,
    description_short: cleanText(obj.description_short, SHORT_DESCRIPTION_MAX),
    price: cleanPrice(obj.price),
  }
}
