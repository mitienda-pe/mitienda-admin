import { brandsByDomainHosts } from '@/config/branding'

/**
 * Umami (analytics.mitienda.pe) en el panel: sin cookies, con las páginas que
 * se recorren y los eventos del alta de producto. Cada sesión se identifica
 * con la tienda (`identify`) para cruzar el comportamiento con el pipeline de
 * pruebas por `tienda_id`. No se manda nada personal: ni nombre ni correo.
 *
 * `data-domains` limita el registro a los dominios de producción: localhost y
 * los previews de Cloudflare no cuentan.
 */
const WEBSITE_ID = '3d824f7e-d52e-4804-96ba-9f19d6dbc563'
const SCRIPT_URL = 'https://analytics.mitienda.pe/script.js'

type UmamiData = Record<string, string | number | boolean>

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: UmamiData) => void
      identify: (data: UmamiData) => void
    }
  }
}

let loading: Promise<boolean> | null = null

function load(): Promise<boolean> {
  if (loading) return loading
  loading = new Promise(resolve => {
    if (!brandsByDomainHosts.includes(window.location.hostname)) {
      resolve(false)
      return
    }
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.defer = true
    script.dataset.websiteId = WEBSITE_ID
    script.dataset.domains = brandsByDomainHosts.join(',')
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })
  return loading
}

/** Carga Umami (una vez) y liga la sesión a la tienda. */
export async function umamiIdentifyStore(data: { tienda_id: number | string } & UmamiData): Promise<void> {
  if (await load()) window.umami?.identify(data)
}

/**
 * Evento personalizado. Si Umami no se cargó (equipo de MiTienda, localhost)
 * no hace nada. Los nombres los lee quien analiza el embudo: renombrarlos
 * parte el histórico.
 */
export function umamiTrack(event: string, data?: UmamiData): void {
  window.umami?.track(event, data)
}
