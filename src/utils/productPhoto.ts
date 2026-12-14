import { getValidationRules } from '@/config/image-validation.config'

/** Lado mayor con que se sube la foto: sobra para la tienda y pesa poco. */
export const PHOTO_MAX_SIDE = 2000
/** Debajo de esto, si el formato ya sirve, se sube tal cual. */
const KEEP_ORIGINAL_BYTES = 3 * 1024 * 1024
const JPEG_QUALITY = 0.85

export type PreparedPhoto = { ok: true; file: File } | { ok: false; error: string }

/** Medidas para que el lado mayor no pase de `maxSide` (nunca agranda). */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Deja una foto de celular lista para el API: las de cámara pesan 4–12 MB y
 * el API corta en 10 MB, así que se reduce a PHOTO_MAX_SIDE en JPEG. Respeta
 * el mínimo de 600×600 que exige el API y avisa antes de crear el producto.
 */
export async function prepareProductPhoto(file: File): Promise<PreparedPhoto> {
  const rules = getValidationRules('products')

  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'El archivo no es una imagen.' }
  }

  let bitmap: ImageBitmap
  try {
    // from-image: la foto del celular viene girada en el EXIF.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return { ok: false, error: 'No pudimos leer esa imagen. Prueba con otra foto (JPG o PNG).' }
  }

  try {
    if (bitmap.width < rules.minWidth || bitmap.height < rules.minHeight) {
      return {
        ok: false,
        error: `La foto es muy pequeña (${bitmap.width}×${bitmap.height}). Necesita al menos ${rules.minWidth}×${rules.minHeight} píxeles.`
      }
    }

    const target = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE)
    const keepOriginal =
      rules.allowedFormats.includes(file.type) &&
      file.size <= KEEP_ORIGINAL_BYTES &&
      target.width === bitmap.width

    if (keepOriginal) return { ok: true, file }

    const canvas = document.createElement('canvas')
    canvas.width = target.width
    canvas.height = target.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return { ok: true, file }
    ctx.drawImage(bitmap, 0, 0, target.width, target.height)

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) return { ok: true, file }

    const name = file.name.replace(/\.[^.]+$/, '') || 'foto'
    return { ok: true, file: new File([blob], `${name}.jpg`, { type: 'image/jpeg' }) }
  } finally {
    bitmap.close()
  }
}
