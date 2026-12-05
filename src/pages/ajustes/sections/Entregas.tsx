import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Bike, Check, Lock, Map as MapIcon, MapPin, MessageCircle, Pencil, Store, Tag, Truck } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { esSesionDemo, restauranteApi, zonasDeliveryApi, zonasEspecialesApi } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { useRestauranteStore } from '@/store/restauranteStore'
import { useModuloActivo } from '@/store/modulosStore'
import { AjusteRow } from '../components/AjusteRow'
import { Grupo } from '../components/Lista'
import { AjusteEditor } from '../components/AjusteEditor'
import { SavedIndicator } from '../components/SavedIndicator'
import { ZonasEspecialesPanel } from '../components/ZonasEspecialesPanel'
import { useAjuste } from '../hooks/useAjuste'
import { useToggleAjuste } from '../hooks/useToggleAjuste'
import { useDireccionAutocomplete } from '../hooks/useDireccionAutocomplete'
import { SucursalJustInTime } from './general/campos'
import type { ZonaResumen } from '../zonas/MiniMapaZonas'

// Leaflet pesa: se baja sólo cuando hay zonas para mostrar.
const MiniMapaZonas = lazy(() => import('../zonas/MiniMapaZonas'))

/**
 * Entregas y zonas, en dos pasos:
 *
 *   1. Dónde está el local (y si se puede retirar ahí).
 *   2. Delivery: prendido o apagado y, si está prendido, cómo se cobra el envío:
 *      - **Mismo precio para todos** → `direccionSoloTexto = true` + `deliveryFee`. El checkout
 *        pide la dirección escrita, sin Google Maps.
 *      - **Por zonas** → `direccionSoloTexto = false` + zonas dibujadas. El checkout busca la
 *        dirección en Google Maps y cobra el precio de la zona donde cae.
 *      - **Lo cobra la cadetería** → `direccionSoloTexto = true` + `envioCobraCadeteria = true`. El
 *        local terceriza los envíos y la cadetería le cobra el viaje al cliente: la tienda no suma
 *        envío al total, pide la dirección escrita y muestra "Se paga al cadete" en vez de "Gratis".
 *
 * Debajo, como extras, barrios privados y sucursales. Las URLs viejas (`?config=envio`,
 * `?config=barrios-privados`, `?config=zonas-especiales`, `?config=sucursales`) siguen andando.
 */
type ModoEnvio = 'fijo' | 'zonas' | 'cadeteria'

export default function Entregas() {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  // `zonas-especiales` es el nombre anterior de Barrios privados: los links guardados siguen andando.
  const [barriosAbierto, setBarriosAbierto] = useState(() =>
    ['barrios-privados', 'zonas-especiales'].includes(searchParams.get('config') ?? ''))
  const costoRef = useRef<HTMLInputElement>(null)

  const token = useAuthStore((s) => s.token)
  const esDemo = esSesionDemo(token)
  const multisucursalActiva = useModuloActivo('multisucursal')
  const avisosWhatsappActivos = useModuloActivo('avisos_automaticos_whatsapp')

  const delivery = useToggleAjuste('deliveryEnabled', restauranteApi.toggleDeliveryEnabled, { defaultOn: true })
  const takeaway = useToggleAjuste('takeawayEnabled', restauranteApi.toggleTakeawayEnabled, { defaultOn: true })
  const soloTexto = useAjuste('direccionSoloTexto')
  const cadeteria = useAjuste('envioCobraCadeteria')
  const zonas = useZonas()

  const direccionLocal = restaurante?.direccionTexto?.trim() || restaurante?.direccion?.trim() || ''
  const localUbicado = Boolean(restaurante?.direccionLat && restaurante?.direccionLng)
  const centroLocal = localUbicado
    ? { lat: parseFloat(restaurante!.direccionLat!), lng: parseFloat(restaurante!.direccionLng!) }
    : null

  // El modo sale de lo guardado; "zonas" sin zonas dibujadas todavía es una elección a medias que
  // sólo se recuerda mientras la pantalla está abierta.
  const [modoElegido, setModoElegido] = useState<ModoEnvio | null>(null)
  const modoGuardado: ModoEnvio | null = cadeteria.valor === true
    ? 'cadeteria'
    : soloTexto.valor === true
      ? 'fijo'
      : (zonas.lista?.length ?? 0) > 0 ? 'zonas' : null
  const modo = modoElegido ?? modoGuardado

  const elegirModo = (nuevo: ModoEnvio) => {
    setModoElegido(nuevo)
    // La cadetería también usa la dirección escrita: sin zonas no hace falta Google Maps.
    const textoNuevo = nuevo !== 'zonas'
    const cadeteriaNueva = nuevo === 'cadeteria'
    if (soloTexto.valor !== textoNuevo) void soloTexto.guardar(textoNuevo)
    if ((cadeteria.valor === true) !== cadeteriaNueva) void cadeteria.guardar(cadeteriaNueva)
    if (nuevo === 'fijo') window.setTimeout(() => costoRef.current?.focus(), 50)
  }

  useEffect(() => {
    const config = searchParams.get('config')
    // Enlaces guardados de cuando Sucursales vivía en Entregas.
    if (config === 'sucursales' && multisucursalActiva) navigate('/dashboard/sucursales', { replace: true })
    else if (config === 'envio') window.setTimeout(() => costoRef.current?.focus(), 150)
  }, [multisucursalActiva, searchParams, navigate])

  const paso1Hecho = Boolean(direccionLocal) && localUbicado
  const paso2Hecho = !delivery.checked || modo === 'fijo' || modo === 'cadeteria' || (modo === 'zonas' && (zonas.lista?.length ?? 0) > 0)
  // Sin dirección y sin nada elegido, el delivery espera al paso 1: primero dónde estás.
  const deliveryBloqueado = !direccionLocal && modoGuardado === null
  const nadaActivo = !delivery.checked && !takeaway.checked

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h2 className="text-lg font-medium text-foreground">Entregas y zonas</h2>
        <p className="text-sm font-normal text-muted-foreground">Dónde está tu local y cómo llegan los pedidos a tus clientes.</p>
      </header>

      {nadaActivo && (
        <p className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-amber-500" />
          Tu tienda no toma pedidos: prendé el retiro en el local o el delivery.
        </p>
      )}

      <ol className="relative">
        <Paso numero={1} hecho={paso1Hecho} titulo="Tu local" ultimo={false}>
          <DireccionLocal direccion={direccionLocal} ubicado={localUbicado} />
          <FilaSwitch
            icon={<Store className="size-4" />}
            titulo="Retiro en el local"
            descripcion="Tus clientes pasan a buscar el pedido por esta dirección."
            checked={takeaway.checked}
            onToggle={takeaway.toggle}
            status={takeaway.status}
          />
          <SucursalJustInTime />
        </Paso>

        <Paso
          numero={2}
          hecho={paso2Hecho && !deliveryBloqueado}
          bloqueado={deliveryBloqueado}
          titulo="Delivery"
          ultimo
          accion={!deliveryBloqueado && (
            <div className="flex items-center gap-2">
              <SavedIndicator status={delivery.status} />
              <Switch checked={delivery.checked} onCheckedChange={delivery.toggle} aria-label="Delivery" />
            </div>
          )}
        >
          {deliveryBloqueado ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-3.5" /> Primero cargá la dirección de tu local.
            </p>
          ) : !delivery.checked ? (
            <p className="text-sm text-muted-foreground">Apagado: tu tienda sólo toma pedidos para retirar.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">¿Cuánto cobrás el envío?</p>
                <SavedIndicator status={cadeteria.status === 'idle' ? soloTexto.status : cadeteria.status} />
              </div>
              <div role="radiogroup" aria-label="Cómo cobrás el envío" className="grid gap-3 sm:grid-cols-3">
                <OpcionEnvio
                  activo={modo === 'fijo'}
                  onClick={() => elegirModo('fijo')}
                  icon={<Tag className="size-5" />}
                  titulo="Mismo precio para todos"
                  descripcion="Un solo precio de envío. Tu cliente escribe su dirección."
                />
                <OpcionEnvio
                  activo={modo === 'zonas'}
                  onClick={() => elegirModo('zonas')}
                  icon={<MapIcon className="size-5" />}
                  titulo="Precio por zona"
                  descripcion="Dibujás zonas en el mapa. Tu cliente busca su dirección en Google Maps."
                />
                <OpcionEnvio
                  activo={modo === 'cadeteria'}
                  onClick={() => elegirModo('cadeteria')}
                  icon={<Bike className="size-5" />}
                  titulo="Lo cobra la cadetería"
                  descripcion="Tercerizás los envíos y la cadetería le cobra el viaje a tu cliente."
                />
              </div>

              {modo === 'fijo' && (
                <PanelFijo costoRef={costoRef} zonasGuardadas={zonas.lista?.length ?? 0} />
              )}
              {modo === 'cadeteria' && <PanelCadeteria />}
              {modo === 'zonas' && (
                <PanelZonas
                  zonas={zonas.lista}
                  centro={centroLocal}
                  costoFijo={parseFloat(restaurante?.deliveryFee ?? '') || 0}
                  onEditar={() => navigate('/dashboard/entregas/zonas')}
                />
              )}
              {modo === 'zonas' && (zonas.lista?.length ?? 0) > 0 && <PanelCoordinarFueraZona />}
              {modo === null && (
                <p className="text-[13px] text-muted-foreground">
                  {(parseFloat(restaurante?.deliveryFee ?? '') || 0) > 0
                    ? `Hoy cobrás $${(parseFloat(restaurante?.deliveryFee ?? '') || 0).toLocaleString('es-AR')} a cualquier dirección. Elegí una opción para dejarlo configurado.`
                    : 'Elegí una opción para terminar de configurar el delivery.'}
                </p>
              )}
            </div>
          )}
        </Paso>
      </ol>

      {(delivery.checked && !esDemo) || multisucursalActiva ? (
        <Grupo titulo="Más opciones" className="pt-2">
            {delivery.checked && !esDemo && (
              <BarriosPrivadosRow
                avisosWhatsappActivos={avisosWhatsappActivos}
                refrescar={!barriosAbierto}
                onAbrir={() => avisosWhatsappActivos
                  ? setBarriosAbierto(true)
                  : navigate('/dashboard/ajustes/whatsapp')}
              />
            )}
            {multisucursalActiva && (
              <AjusteRow
                titulo="Sucursales"
                oracion="Administrá tus locales y mirá los datos de cada uno"
                estado="configurado"
                onAccion={() => navigate('/dashboard/sucursales')}
              />
            )}
        </Grupo>
      ) : null}

      <AjusteEditor
        open={barriosAbierto && avisosWhatsappActivos && !esDemo}
        onOpenChange={(o) => !o && setBarriosAbierto(false)}
        titulo="Barrios privados"
        descripcion="Countries y barrios cerrados con días de reparto y horario para pre ordenar."
      >
        <ZonasEspecialesPanel />
      </AjusteEditor>
    </section>
  )
}

// ── Pasos ───────────────────────────────────────────────────────────────────────────────────────

function Paso({
  numero,
  titulo,
  hecho,
  bloqueado = false,
  ultimo,
  accion,
  children,
}: {
  numero: number
  titulo: string
  hecho: boolean
  bloqueado?: boolean
  ultimo: boolean
  accion?: ReactNode
  children: ReactNode
}) {
  return (
    <li className="relative flex gap-4 pb-8 last:pb-0">
      {!ultimo && <span aria-hidden className="absolute left-[15px] top-9 bottom-1 w-px bg-border" />}
      <span
        aria-hidden
        className={cn(
          'relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors',
          hecho
            ? 'bg-emerald-500 text-white'
            : bloqueado
              ? 'border border-border bg-muted text-muted-foreground'
              : 'border-2 border-brand bg-background text-brand',
        )}
      >
        {hecho ? <Check className="size-4" strokeWidth={3} /> : numero}
      </span>
      <div className={cn('min-w-0 flex-1 space-y-4 pt-1', bloqueado && 'opacity-70')}>
        <div className="flex min-h-6 items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-foreground">
            <span className="sr-only">Paso {numero}{hecho ? ', listo' : ''}: </span>
            {titulo}
          </h3>
          {accion}
        </div>
        {children}
      </div>
    </li>
  )
}

function DireccionLocal({ direccion, ubicado }: { direccion: string; ubicado: boolean }) {
  const [editando, setEditando] = useState(false)
  if (direccion && !editando) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 pr-2">
        <span className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          ubicado ? 'bg-brand/10 text-brand' : 'bg-amber-500/10 text-amber-600',
        )}>
          <MapPin className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{direccion}</p>
          <p className={cn('text-xs', ubicado ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400')}>
            {ubicado ? 'Ubicada en el mapa' : 'Sin ubicar: elegila de la lista de sugerencias'}
          </p>
        </div>
        <Button variant="ghost" size="sm" className="h-10 shrink-0 gap-1.5" onClick={() => setEditando(true)}>
          <Pencil className="size-3.5" /> Cambiar
        </Button>
      </div>
    )
  }
  return <CampoDireccionLocal autoFocus={editando} onListo={() => setEditando(false)} />
}

/** Dirección del local con el autocompletado de Google del panel. Se guarda sola al salir. */
function CampoDireccionLocal({ autoFocus, onListo }: { autoFocus: boolean; onListo: () => void }) {
  const { inputRef, direccion, onChange, onKeyDown, geocodificada, guardar, eligiendo, status } =
    useDireccionAutocomplete({ onSeleccion: onListo })
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus, inputRef])
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          aria-label="Dirección del local"
          type="text"
          value={direccion}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            // Si el blur es el clic en una sugerencia, cierra onSeleccion cuando llega el lugar.
            if (eligiendo()) return
            guardar()
            if (direccion.trim()) window.setTimeout(onListo, 200)
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          placeholder="Buscá la dirección exacta de tu local"
          className={cn('flex h-12 w-full rounded-xl border border-input bg-transparent pl-10 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50', geocodificada ? 'pr-24' : 'pr-3')}
        />
        {geocodificada && (
          <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Ubicada
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <p className="text-xs text-muted-foreground">Elegila de la lista: se usa para el retiro, el mapa de zonas y para ubicar a tus clientes.</p>
        <SavedIndicator status={status} />
      </div>
    </div>
  )
}

function FilaSwitch({
  icon,
  titulo,
  descripcion,
  checked,
  onToggle,
  status,
}: {
  icon: ReactNode
  titulo: string
  descripcion: string
  checked: boolean
  onToggle: () => void
  status: Parameters<typeof SavedIndicator>[0]['status']
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border bg-card p-3 pl-4">
      <span className="flex min-w-0 items-center gap-3">
        <span className="text-muted-foreground">{icon}</span>
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-sm font-medium text-foreground">
            {titulo} <SavedIndicator status={status} />
          </span>
          <span className="block text-[13px] text-muted-foreground">{descripcion}</span>
        </span>
      </span>
      <Switch checked={checked} onCheckedChange={onToggle} aria-label={titulo} />
    </label>
  )
}

// ── Envío ───────────────────────────────────────────────────────────────────────────────────────

function OpcionEnvio({
  activo,
  onClick,
  icon,
  titulo,
  descripcion,
}: {
  activo: boolean
  onClick: () => void
  icon: ReactNode
  titulo: string
  descripcion: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onClick}
      className={cn(
        'group relative flex min-h-[120px] flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-all',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        activo
          ? 'border-brand bg-brand/[0.06] ring-1 ring-brand'
          : 'border-border bg-card hover:border-foreground/25 hover:bg-muted/40',
      )}
    >
      <span className={cn(
        'flex size-10 items-center justify-center rounded-xl transition-colors',
        activo ? 'bg-brand text-white' : 'bg-muted text-muted-foreground group-hover:text-foreground',
      )}>
        {icon}
      </span>
      <span className="space-y-1">
        <span className="block text-sm font-semibold text-foreground">{titulo}</span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{descripcion}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          'absolute right-3 top-3 flex size-5 items-center justify-center rounded-full border transition-colors',
          activo ? 'border-brand bg-brand text-white' : 'border-border bg-background',
        )}
      >
        {activo && <Check className="size-3" strokeWidth={3} />}
      </span>
    </button>
  )
}

function PanelFijo({ costoRef, zonasGuardadas }: { costoRef: React.RefObject<HTMLInputElement | null>; zonasGuardadas: number }) {
  const { valor, guardar, status } = useAjuste('deliveryFee')
  const [draft, setDraft] = useState(formatoCosto(valor))
  useEffect(() => {
    setDraft(formatoCosto(valor))
  }, [valor])
  const monto = parseFloat(draft.replace(',', '.')) || 0
  const commit = () => {
    const normal = Number(draft.replace(',', '.').trim() || '0')
    if (!Number.isFinite(normal) || normal < 0) return setDraft(formatoCosto(valor))
    const nuevo = normal.toFixed(2)
    if (nuevo !== valor) void guardar(nuevo)
  }

  return (
    <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor="ajuste-costo-envio" className="text-sm font-medium text-foreground">Precio del envío</label>
            <SavedIndicator status={status} />
          </div>
          <div className="relative w-44">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">$</span>
            <input
              ref={costoRef}
              id="ajuste-costo-envio"
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, ''))}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
              inputMode="decimal"
              placeholder="0"
              className="flex h-12 w-full rounded-xl border border-input bg-background pl-8 pr-3 text-lg font-semibold tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </div>
        </div>
        <VistaCliente>
          <span className="flex items-center gap-1.5 text-muted-foreground"><Truck className="size-3.5" /> Envío</span>
          <span className="font-semibold text-foreground">{monto > 0 ? `$${monto.toLocaleString('es-AR')}` : 'Gratis'}</span>
        </VistaCliente>
      </div>
      <p className="text-xs text-muted-foreground">
        Dejalo en 0 para envío gratis. Se cobra en la tienda y en el punto de venta.
        {zonasGuardadas > 0 && ` Tus ${zonasGuardadas} ${zonasGuardadas === 1 ? 'zona queda guardada' : 'zonas quedan guardadas'} pero no se usa${zonasGuardadas === 1 ? '' : 'n'} mientras cobres un mismo precio.`}
      </p>
    </div>
  )
}

function PanelCadeteria() {
  return (
    <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-end gap-4">
        <p className="min-w-[200px] flex-1 text-sm text-foreground">
          Tu tienda no cobra el envío: tu cliente escribe su dirección y le paga el viaje al cadete cuando recibe el pedido.
        </p>
        <VistaCliente>
          <span className="flex items-center gap-1.5 text-muted-foreground"><Truck className="size-3.5" /> Envío</span>
          <span className="font-semibold text-foreground">Se paga al cadete</span>
        </VistaCliente>
      </div>
      <p className="text-xs text-muted-foreground">
        Así figura en la tienda y en el pedido que te llega por WhatsApp, para que nadie lo confunda con envío gratis.
      </p>
    </div>
  )
}

/** Cómo lo ve el cliente en el checkout: refuerza la decisión sin explicarla con texto. */
function VistaCliente({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-[200px] flex-1 space-y-1">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Lo que ve tu cliente</p>
      <div className="flex h-12 items-center justify-between gap-3 rounded-xl border bg-background px-3.5 text-sm">{children}</div>
    </div>
  )
}

/**
 * «Coordinar el envío para pedidos fuera de las zonas»: una dirección que no cae en ninguna zona
 * pero está a menos de `envioCoordinarRadioKm` del local (la misma ciudad) puede pedir igual. El
 * pedido sale sin envío, marcado «Coordinar el envío» en el panel y en el WhatsApp, y el local
 * le pasa el precio al cliente. Sirve para barrios donde no se dibujan zonas a propósito.
 */
function PanelCoordinarFueraZona() {
  const activo = useAjuste('envioCoordinarFueraZona')
  const radio = useAjuste('envioCoordinarRadioKm')
  const radioActual = Number(radio.valor) || 15
  const [borrador, setBorrador] = useState(String(radioActual))
  useEffect(() => { setBorrador(String(radioActual)) }, [radioActual])

  const guardarRadio = () => {
    const n = Math.round(Number(borrador.replace(',', '.')))
    if (!Number.isFinite(n) || n < 1 || n > 60) {
      setBorrador(String(radioActual))
      return
    }
    void radio.guardar(n)
  }

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-3 pl-4">
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span className="flex min-w-0 items-center gap-3">
          <span className="text-muted-foreground"><MessageCircle className="size-4" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              Coordinar el envío fuera de las zonas <SavedIndicator status={activo.status} />
            </span>
            <span className="block text-[13px] text-muted-foreground">
              Si la dirección no entra en ninguna zona pero es de tu ciudad, el cliente puede pedir igual y
              arreglan el precio del envío por WhatsApp.
            </span>
          </span>
        </span>
        <Switch
          checked={activo.valor === true}
          onCheckedChange={(v) => void activo.guardar(v)}
          aria-label="Coordinar el envío fuera de las zonas"
        />
      </label>
      {activo.valor === true && (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-[13px] text-muted-foreground">
          <span>Tu ciudad: hasta</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
            onBlur={guardarRadio}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            aria-label="Kilómetros desde el local"
            className="h-8 w-16 rounded-lg border bg-background px-2 text-center text-sm text-foreground tabular-nums"
          />
          <span>km de tu local.</span>
          <SavedIndicator status={radio.status} />
        </div>
      )}
    </div>
  )
}

function PanelZonas({
  zonas,
  centro,
  costoFijo,
  onEditar,
}: {
  zonas: ZonaResumen[] | null
  centro: { lat: number; lng: number } | null
  costoFijo: number
  onEditar: () => void
}) {
  if (zonas === null) return <Skeleton className="h-44 w-full rounded-2xl" />

  if (zonas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-muted/30 px-6 py-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
          <MapIcon className="size-6" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">Dibujá tu primera zona</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            {costoFijo > 0
              ? `Mientras no haya zonas, se cobra $${costoFijo.toLocaleString('es-AR')} a cualquier dirección.`
              : 'Marcá hasta dónde llegás y cuánto cobrás en cada parte.'}
          </p>
        </div>
        <Button onClick={onEditar} className="h-11 rounded-full bg-brand px-5 text-white hover:bg-brand/90">
          <MapIcon className="size-4" /> Dibujar zonas
        </Button>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Suspense fallback={<Skeleton className="h-44 w-full rounded-none" />}>
        <MiniMapaZonas zonas={zonas} centro={centro} className="h-44" />
      </Suspense>
      <ul className="divide-y">
        {zonas.map((z) => (
          <li key={z.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: z.color || '#3b82f6' }} />
            <span className="min-w-0 flex-1 truncate text-foreground">{z.nombre}</span>
            <span className="font-medium tabular-nums text-foreground">
              {(parseFloat(z.precio) || 0) > 0 ? `$${(parseFloat(z.precio) || 0).toLocaleString('es-AR')}` : 'Gratis'}
            </span>
          </li>
        ))}
      </ul>
      <div className="border-t p-3">
        <Button variant="outline" onClick={onEditar} className="h-11 w-full gap-1.5">
          <Pencil className="size-4" /> Editar zonas en el mapa
        </Button>
      </div>
    </div>
  )
}

function formatoCosto(valor: unknown): string {
  const n = parseFloat(String(valor ?? ''))
  if (!Number.isFinite(n) || n <= 0) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

// ── Datos ───────────────────────────────────────────────────────────────────────────────────────

/** Zonas del local; `lista` es null mientras cargan. */
function useZonas() {
  const [lista, setLista] = useState<ZonaResumen[] | null>(null)
  useEffect(() => {
    const token = useAuthStore.getState().token
    if (!token) return
    let cancelado = false
    zonasDeliveryApi.getAll(token)
      .then((res) => {
        const r = res as { success: boolean; data: ZonaResumen[] }
        if (!cancelado) setLista(r.success ? r.data : [])
      })
      .catch(() => {
        if (!cancelado) setLista([])
      })
    return () => {
      cancelado = true
    }
  }, [])
  return { lista }
}

function BarriosPrivadosRow({
  avisosWhatsappActivos,
  refrescar,
  onAbrir,
}: {
  avisosWhatsappActivos: boolean
  refrescar: boolean
  onAbrir: () => void
}) {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  const habilitadas = restaurante?.zonasEspecialesHabilitadas === true
  const { texto, estado } = useBarriosPrivadosResumen(avisosWhatsappActivos && habilitadas, refrescar)
  return (
    <AjusteRow
      titulo="Barrios privados"
      oracion={!avisosWhatsappActivos
        ? 'Activá Avisos automáticos por WhatsApp para repartir en countries y barrios cerrados'
        : !habilitadas
          ? 'Apagado: la tienda no ofrece barrios privados'
          : texto}
      estado={avisosWhatsappActivos && habilitadas ? estado : 'sin-configurar'}
      accionLabel={!avisosWhatsappActivos
        ? 'Ver WhatsApp'
        : habilitadas && estado === 'configurado'
          ? 'Administrar'
          : 'Configurar'}
      onAccion={onAbrir}
    />
  )
}

/** Oración de barrios privados (zonas especiales en el código): "{n} barrios, pedidos 10:00 a 16:00". */
function useBarriosPrivadosResumen(activo: boolean, refrescar: boolean) {
  const [texto, setTexto] = useState('Cargando…')
  const [estado, setEstado] = useState<'configurado' | 'sin-configurar'>('sin-configurar')

  useEffect(() => {
    if (!activo || !refrescar) return
    const cargar = async () => {
      const token = useAuthStore.getState().token
      if (!token) return
      try {
        const res = await zonasEspecialesApi.getAll(token)
        const zonas = res.success ? res.data.filter((zona) => zona.activa) : []
        if (zonas.length === 0) {
          setTexto('Todavía no cargaste barrios privados')
          setEstado('sin-configurar')
          return
        }
        const primera = zonas[0]
        setTexto(`${zonas.length} ${zonas.length === 1 ? 'barrio' : 'barrios'}, pedidos ${primera.horaInicio.slice(0, 5)} a ${primera.horaFin.slice(0, 5)}`)
        setEstado('configurado')
      } catch {
        setTexto('No se pudieron cargar los barrios privados')
        setEstado('sin-configurar')
      }
    }
    void cargar()
  }, [activo, refrescar])

  return { texto, estado }
}
