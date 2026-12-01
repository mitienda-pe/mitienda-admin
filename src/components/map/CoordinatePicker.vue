<template>
  <div>
    <div ref="container" class="w-full h-[280px] rounded-lg border border-gray-200 z-0"></div>
    <p class="text-xs text-secondary-400 mt-2">
      Haz clic en el mapa o arrastra el marcador hasta el punto exacto.
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * Mapa para marcar un punto (lat/lng como texto, igual que se guardan en las
 * columnas varchar de los couriers). Mismo patrón Leaflet + OpenStreetMap que
 * el formulario de direcciones de la tienda.
 */
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete (L.Icon.Default.prototype as any)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const props = defineProps<{
  latitude: string
  longitude: string
}>()

const emit = defineEmits<{
  'update:latitude': [value: string]
  'update:longitude': [value: string]
}>()

// Lima centro, cuando todavía no hay punto.
const DEFAULT_LAT = -12.0464
const DEFAULT_LNG = -77.0428

const container = ref<HTMLElement | null>(null)
let map: L.Map | null = null
let marker: L.Marker | null = null

function parsed(): [number, number] | null {
  const lat = parseFloat(props.latitude)
  const lng = parseFloat(props.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null
  return [lat, lng]
}

function place(lat: number, lng: number) {
  if (!map) return
  if (marker) {
    marker.setLatLng([lat, lng])
    return
  }
  marker = L.marker([lat, lng], { draggable: true }).addTo(map)
  marker.on('dragend', () => {
    const pos = marker!.getLatLng()
    emitPoint(pos.lat, pos.lng)
  })
}

function emitPoint(lat: number, lng: number) {
  emit('update:latitude', lat.toFixed(6))
  emit('update:longitude', lng.toFixed(6))
}

onMounted(() => {
  if (!container.value) return
  const point = parsed()
  map = L.map(container.value).setView(point ?? [DEFAULT_LAT, DEFAULT_LNG], point ? 16 : 12)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map)

  if (point) place(point[0], point[1])

  map.on('click', (e: L.LeafletMouseEvent) => {
    place(e.latlng.lat, e.latlng.lng)
    emitPoint(e.latlng.lat, e.latlng.lng)
  })
})

// Coordenadas escritas a mano (o cargadas después del montaje).
watch(() => [props.latitude, props.longitude], () => {
  const point = parsed()
  if (!point || !map) return
  const current = marker?.getLatLng()
  if (current && Math.abs(current.lat - point[0]) < 1e-6 && Math.abs(current.lng - point[1]) < 1e-6) return
  place(point[0], point[1])
  map.setView(point, Math.max(map.getZoom(), 16))
})

onBeforeUnmount(() => {
  map?.remove()
  map = null
  marker = null
})
</script>
