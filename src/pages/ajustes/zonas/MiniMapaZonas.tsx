import { useEffect } from 'react'
import { CircleMarker, MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { cn } from '@/lib/utils'

export interface ZonaResumen {
  id: number
  nombre: string
  precio: string
  color: string | null
  poligono: Array<{ lat: number; lng: number }> | null
}

const CENTRO_POR_DEFECTO = { lat: -31.6333, lng: -60.7 }

/**
 * Vista de sólo lectura de las zonas de delivery con el local marcado. Va en Entregas para que el
 * dueño vea de un vistazo hasta dónde llega; para editar está la pantalla de zonas.
 */
export default function MiniMapaZonas({
  zonas,
  centro,
  className,
}: {
  zonas: ZonaResumen[]
  centro: { lat: number; lng: number } | null
  className?: string
}) {
  const inicio = centro ?? CENTRO_POR_DEFECTO
  return (
    <div className={cn('relative isolate w-full bg-muted', className)}>
      <MapContainer
        center={[inicio.lat, inicio.lng]}
        zoom={13}
        zoomControl={false}
        attributionControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
        className="size-full"
        style={{ zIndex: 0 }}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Encuadrar zonas={zonas} centro={centro} />
        {zonas.map((z) => (
          <Polygon
            key={z.id}
            positions={(z.poligono ?? []).map((c) => [c.lat, c.lng] as [number, number])}
            pathOptions={{ color: z.color || '#3b82f6', fillOpacity: 0.22, weight: 2 }}
            interactive={false}
          />
        ))}
        {centro && (
          <CircleMarker
            center={[centro.lat, centro.lng]}
            radius={7}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#FF7A00', fillOpacity: 1 }}
            interactive={false}
          />
        )}
      </MapContainer>
      <span className="pointer-events-none absolute bottom-1 right-2 z-[1] text-[10px] text-black/50">© OpenStreetMap</span>
    </div>
  )
}

function Encuadrar({ zonas, centro }: { zonas: ZonaResumen[]; centro: { lat: number; lng: number } | null }) {
  const map = useMap()
  const clave = zonas.map((z) => `${z.id}:${z.poligono?.length ?? 0}`).join('|') + (centro ? `@${centro.lat},${centro.lng}` : '')
  useEffect(() => {
    const puntos = zonas.flatMap((z) => z.poligono ?? []).map((c) => [c.lat, c.lng] as [number, number])
    if (centro) puntos.push([centro.lat, centro.lng])
    if (!puntos.length) return
    const encuadrar = () => {
      map.invalidateSize()
      map.fitBounds(L.latLngBounds(puntos), { padding: [18, 18], maxZoom: 15, animate: false })
    }
    // Una vez apenas monta y otra cuando el contenedor ya tiene su tamaño final.
    const tiempos = [setTimeout(encuadrar, 60), setTimeout(encuadrar, 350)]
    return () => tiempos.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, map])
  return null
}
