import { useEffect, useRef, useState, useCallback, type KeyboardEvent } from 'react'
import { useRestauranteStore } from '@/store/restauranteStore'
import { useOptimisticUpdate } from './useOptimisticUpdate'

// Tipos mínimos de Google Places (evita `any`; la lib se carga por <script>).
interface PlaceResult {
  formatted_address?: string
  geometry?: { location?: { lat: () => number; lng: () => number } }
}
interface GAutocomplete {
  addListener: (evt: string, cb: () => void) => void
  getPlace: () => PlaceResult
}
interface GMaps {
  maps?: {
    places?: {
      Autocomplete: new (
        input: HTMLInputElement,
        opts: Record<string, unknown>
      ) => GAutocomplete
    }
  }
}
function gmaps(): GMaps | undefined {
  return (window as unknown as { google?: GMaps }).google
}

/**
 * Autocompletado de dirección con Google Places + autosave optimista de
 * dirección/lat/lng (los 3 juntos). Movido desde Perfil.tsx.
 *
 * Uso: enganchar `inputRef` a un <input>, `value={direccion}`, `onChange`
 * al `onChange` del input, `onKeyDown` al onKeyDown y llamar `guardar()` en
 * onBlur. `status` alimenta al <SavedIndicator/>. `geocodificada` indica si
 * hay coordenadas válidas.
 *
 * Elegir una sugerencia se guarda sola (con coords) desde `place_changed`:
 * el clic en la lista dispara el blur ANTES de que Google entregue el lugar,
 * así que `guardar()` ignora ese blur (si no, guardaba el texto tipeado sin
 * coordenadas y el campo se cerraba antes de que llegara el lugar).
 * `onSeleccion` avisa cuando una sugerencia quedó guardada.
 */
export function useDireccionAutocomplete({ onSeleccion }: { onSeleccion?: () => void } = {}) {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  const { run, status } = useOptimisticUpdate()

  const [direccion, setDireccionState] = useState('')
  const latRef = useRef<number | null>(null)
  const lngRef = useRef<number | null>(null)
  const [geocodificada, setGeocodificada] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const autocompleteRef = useRef<GAutocomplete | null>(null)
  const initedRef = useRef(false)
  // true entre el mousedown en una sugerencia y su place_changed.
  const eligiendoRef = useRef(false)
  const onSeleccionRef = useRef(onSeleccion)
  // El listener de Google se registra una vez: lee la versión actual por ref.
  const guardarValoresRef = useRef<(texto: string) => void>(() => {})

  // Sembrar los valores actuales una sola vez, cuando carga el restaurante.
  useEffect(() => {
    if (!restaurante || initedRef.current) return
    initedRef.current = true
    setDireccionState(restaurante.direccionTexto || restaurante.direccion || '')
    latRef.current = restaurante.direccionLat ? parseFloat(restaurante.direccionLat) : null
    lngRef.current = restaurante.direccionLng ? parseFloat(restaurante.direccionLng) : null
    setGeocodificada(latRef.current != null)
  }, [restaurante])

  // Cargar el script de Google Maps Places una vez.
  useEffect(() => {
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    if (!apiKey || gmaps()?.maps?.places) return
    if (document.querySelector('script[data-gmaps]')) return
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`
    script.async = true
    script.defer = true
    script.dataset.gmaps = '1'
    document.head.appendChild(script)
  }, [])

  // Inicializar el autocomplete cuando el input está montado y la lib lista.
  useEffect(() => {
    const init = () => {
      const places = gmaps()?.maps?.places
      if (!inputRef.current || !places || autocompleteRef.current) return
      const ac = new places.Autocomplete(inputRef.current, {
        componentRestrictions: { country: 'ar' },
        fields: ['formatted_address', 'geometry'],
        types: ['address'],
      })
      ac.addListener('place_changed', () => {
        const place = ac.getPlace()
        const loc = place?.geometry?.location
        eligiendoRef.current = false
        if (loc) {
          const texto = place.formatted_address || inputRef.current?.value || ''
          setDireccionState(texto)
          latRef.current = loc.lat()
          lngRef.current = loc.lng()
          setGeocodificada(true)
          guardarValoresRef.current(texto)
          onSeleccionRef.current?.()
        }
      })
      autocompleteRef.current = ac
    }

    if (gmaps()?.maps?.places) {
      init()
      return
    }
    const interval = setInterval(() => {
      if (gmaps()?.maps?.places) {
        clearInterval(interval)
        init()
      }
    }, 200)
    return () => clearInterval(interval)
  }, [])

  // Marcar el clic en una sugerencia antes de que el input pierda el foco.
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('.pac-container')) eligiendoRef.current = true
    }
    document.addEventListener('mousedown', onMouseDown, true)
    return () => document.removeEventListener('mousedown', onMouseDown, true)
  }, [])

  const onChange = useCallback((valor: string) => {
    setDireccionState(valor)
    eligiendoRef.current = false
    latRef.current = null
    lngRef.current = null
    setGeocodificada(false)
  }, [])

  const guardarValores = useCallback(
    (texto: string) => {
      const actual = useRestauranteStore.getState().restaurante
      const previoTexto = actual?.direccionTexto || actual?.direccion || ''
      const nuevoTexto = texto.trim()
      const lat = latRef.current
      const lng = lngRef.current
      const previoLat = actual?.direccionLat ? parseFloat(actual.direccionLat) : null
      const previoLng = actual?.direccionLng ? parseFloat(actual.direccionLng) : null
      if (nuevoTexto === previoTexto && lat === previoLat && lng === previoLng) return
      void run(
        {
          direccionTexto: nuevoTexto || null,
          direccionLat: lat != null ? String(lat) : null,
          direccionLng: lng != null ? String(lng) : null,
        },
        {
          direccionTexto: nuevoTexto || null,
          direccionLat: lat,
          direccionLng: lng,
        }
      )
    },
    [run]
  )
  useEffect(() => {
    guardarValoresRef.current = guardarValores
    onSeleccionRef.current = onSeleccion
  }, [guardarValores, onSeleccion])

  /** Para onBlur. No hace nada si el blur vino de elegir una sugerencia. */
  const guardar = useCallback(() => {
    if (eligiendoRef.current) return
    guardarValores(direccion)
  }, [direccion, guardarValores])

  /** Enter con una sugerencia resaltada la deja elegir a Google; si no, sale del campo. */
  const onKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (document.querySelector('.pac-container .pac-item-selected')) {
      eligiendoRef.current = true
      return
    }
    e.currentTarget.blur()
  }, [])

  /** true mientras se está eligiendo una sugerencia (el blur de ese clic no cuenta). */
  const eligiendo = useCallback(() => eligiendoRef.current, [])

  return { inputRef, direccion, onChange, onKeyDown, geocodificada, guardar, eligiendo, status }
}
