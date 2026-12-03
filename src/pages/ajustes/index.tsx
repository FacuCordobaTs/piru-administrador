import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { BarChart3, Copy, CreditCard, MessageCircle, Smartphone, Users, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useRestauranteStore } from '@/store/restauranteStore'
import { useModulosStore } from '@/store/modulosStore'
import { SectionSkeleton } from './components/SectionSkeleton'
import { Fila, Grupo, TituloAjustes } from './components/Lista'
import { BotonVolver, SettingsNavigation } from '@/components/SettingsNavigation'
import { resetSettingsScroll } from '@/components/settings-navigation-context'
import General from './sections/General'
import Cuenta from './sections/Cuenta'

/**
 * Ajustes es una sola lista agrupada al estilo de iOS: tu local arriba, tu negocio, las
 * herramientas que dependen de un módulo y tu cuenta (con la suscripción). Cada fila abre su
 * pantalla; las herramientas y la suscripción viven en `/dashboard/ajustes/<id>`. Métodos de
 * pago, Entregas y zonas, Horarios y Tienda son pantallas propias del navbar.
 */
interface SectionDef { id: string; label: string; icono: LucideIcon; color: string; Component: ComponentType }

const SECTIONS: SectionDef[] = [
  { id: 'whatsapp', label: 'WhatsApp Business', icono: MessageCircle, color: 'bg-green-500', Component: lazy(() => import('./sections/WhatsApp')) },
  { id: 'whatsapp-local', label: 'WhatsApp del local', icono: Smartphone, color: 'bg-green-500', Component: lazy(() => import('./sections/WhatsAppVinculado')) },
  { id: 'medicion', label: 'Medición', icono: BarChart3, color: 'bg-violet-500', Component: lazy(() => import('./sections/Medicion')) },
  { id: 'mozos', label: 'Mozos', icono: Users, color: 'bg-orange-500', Component: lazy(() => import('./sections/Mozos')) },
]

/** La suscripción es una pantalla de Ajustes pero no una herramienta: se entra desde Cuenta. */
const SUSCRIPCION: SectionDef = { id: 'suscripcion', label: 'Suscripción', icono: CreditCard, color: 'bg-brand', Component: lazy(() => import('../MiSuscripcion')) }

const ALIASES_SECCION: Record<string, string> = {
  crecimiento: 'adquisicion',
  experiencia: 'activacion',
  avisos: 'whatsapp',
}

const AJUSTES = '/dashboard/ajustes'

/**
 * URLs que alguna vez apuntaron a una sección de Ajustes y hoy viven en otro
 * lado. Se resuelven con un redirect en vez de "Sección no encontrada" porque
 * hay enlaces viejos guardados por el usuario.
 */
const REDIRECTS_SECCION: Record<string, string> = {
  adquisicion: '/dashboard/marketing/campanas',
  retencion: '/dashboard/marketing/recompra',
  // Modulos dejó de ser una sección de Ajustes y pasó al menú principal.
  modulos: '/dashboard/modulos',
  // Las herramientas de operación tienen su propia pantalla en el navbar.
  ventas: '/dashboard/punto-de-venta/ajustes',
  impresion: '/dashboard/impresion',
  facturacion: '/dashboard/facturacion',
}

/**
 * Secciones que se mudaron conservando el query y el hash: el regreso de Mercado Pago
 * (`?plan=success`, `?mp_status`) y los `?config=` que abren un editor puntual.
 */
const REDIRECTS_CON_QUERY: Record<string, string> = {
  // General y Cuenta ya no son tabs: son parte del listado de Ajustes.
  general: AJUSTES,
  activacion: AJUSTES,
  cuenta: AJUSTES,
  // Pasaron al navbar.
  monetizacion: '/dashboard/pagos',
  pagos: '/dashboard/pagos',
  entregas: '/dashboard/entregas',
  horarios: '/dashboard/horarios',
  'mi-pagina': '/dashboard/tienda',
  tienda: '/dashboard/tienda',
}
const DESTINO_PUNTOS = '/dashboard/marketing/puntos'

/**
 * Qué módulos tiene que tener activos un local para que una herramienta de Ajustes
 * tenga sentido. `todos` exige cada código; `alguno` alcanza con uno.
 */
interface RequisitoModulos { todos?: string[]; alguno?: string[]; ninguno?: string[] }

const REQUISITOS: Record<string, RequisitoModulos> = {
  whatsapp: { todos: ['avisos_automaticos_whatsapp'] },
  // Con avisos automáticos todo sale por Meta: el WhatsApp vinculado no aplica.
  'whatsapp-local': { ninguno: ['avisos_automaticos_whatsapp'] },
  mozos: { todos: ['pos', 'mesas'] },
  medicion: { todos: ['crecimiento'] },
}

export default function AjustesPage() {
  const { seccion: seccionParam } = useParams()
  const seccion = seccionParam ? ALIASES_SECCION[seccionParam] ?? seccionParam : null
  const { hash, search, key: locationKey } = useLocation()
  const navigate = useNavigate()
  const { categorias, cargar, error, cargando } = useModulosStore()
  const contenidoRef = useRef<HTMLDivElement>(null)
  const modulos = categorias.flatMap((c) => c.modulos)
  const activo = (codigo: string) => modulos.some((m) => m.codigo === codigo && m.activoAhora)
  const habilitada = (id: string) => {
    const requisito = REQUISITOS[id]
    if (!requisito) return true
    if (requisito.alguno && !requisito.alguno.some(activo)) return false
    if (requisito.ninguno?.some(activo)) return false
    return (requisito.todos ?? []).every(activo)
  }
  const active = seccion ? [...SECTIONS, SUSCRIPCION].find((s) => s.id === seccion) : undefined
  const ActiveSection = active?.Component
  // `baseTienda` ya trae el dominio propio si el local lo tiene (o my.piru.app/<username>/).
  // El literal queda sólo como fallback mientras el perfil todavía no cargó.
  const herramientas = SECTIONS.filter((s) => habilitada(s.id))

  useEffect(() => {
    void cargar().catch(() => {})
  }, [cargar])
  useEffect(() => {
    if (contenidoRef.current) resetSettingsScroll(contenidoRef.current)
    contenidoRef.current?.focus({ preventScroll: true })
  }, [seccion, hash, locationKey])

  if (seccion) {
    const destino =
      seccion === 'retencion' && new URLSearchParams(search).get('config') === 'puntos'
        ? DESTINO_PUNTOS
        : REDIRECTS_SECCION[seccion] ?? (REDIRECTS_CON_QUERY[seccion] && `${REDIRECTS_CON_QUERY[seccion]}${search}${hash}`)
    if (destino) return <Navigate to={destino} replace />
  }

  const errorModulos = error && <div role="alert" className="mb-6 flex items-center justify-between gap-3 rounded-xl bg-amber-500/10 px-4 py-3 text-[15px]">No pudimos actualizar los datos.<button type="button" className="text-brand" onClick={() => void cargar(true).catch(() => {})}>Reintentar</button></div>

  if (seccion) {
    return <main ref={contenidoRef} tabIndex={-1} className="mx-auto min-w-0 w-full max-w-2xl px-4 py-6 outline-none sm:px-6 lg:py-10">
      <SettingsNavigation key={seccion}>
        <BotonVolver onClick={() => navigate(AJUSTES)} aria-label="Volver a Ajustes">Ajustes</BotonVolver>
        {errorModulos}
        {active ? cargando && modulos.length === 0 ? <SectionSkeleton />
            : !habilitada(active.id) ? <Bloqueo titulo={active.label} descripcion="Activá el módulo para usar esta herramienta." accion="Ver módulos" onAccion={() => navigate('/dashboard/modulos')} />
            : <Suspense key={seccion} fallback={<SectionSkeleton />}>{ActiveSection && <ActiveSection />}</Suspense>
          : <Bloqueo titulo="No encontramos esta sección" descripcion="Volvé a Ajustes para elegir qué configurar." accion="Ir a Ajustes" onAccion={() => navigate(AJUSTES)} />}
      </SettingsNavigation>
    </main>
  }

  return <main ref={contenidoRef} tabIndex={-1} className="mx-auto min-w-0 w-full max-w-2xl px-4 py-6 outline-none sm:px-6 lg:py-10">
    <SettingsNavigation>
      <TituloAjustes>Ajustes</TituloAjustes>
      {errorModulos}
      <div className="space-y-8">
        <TuLocal />
        <General />
        {herramientas.length > 0 && <Grupo titulo="Herramientas">
          {herramientas.map((s) => <Fila key={s.id} icono={s.icono} color={s.color} titulo={s.label} onClick={() => navigate(`${AJUSTES}/${s.id}`)} />)}
        </Grupo>}
        <Cuenta />
      </div>
    </SettingsNavigation>
  </main>
}

/** Tarjeta de arriba, como la del Apple ID: el logo, el nombre y el link de la tienda. */
function TuLocal() {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  // `baseTienda` ya trae el dominio propio si el local lo tiene (o my.piru.app/<username>/).
  // El literal queda sólo como fallback mientras el perfil todavía no cargó.
  const link = restaurante?.baseTienda ?? (restaurante?.username ? `https://my.piru.app/${restaurante.username}` : null)
  const host = link?.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? null
  const nombre = restaurante?.nombre?.trim() || 'Tu local'
  const logo = restaurante?.imagenUrl
  const copiar = async () => {
    if (!link) return
    try { await navigator.clipboard.writeText(link); toast.success('Link copiado') } catch { toast.error('No se pudo copiar el link') }
  }
  return <div className="flex items-center gap-4 rounded-xl bg-card p-4 shadow-[0_0_0_0.5px_rgb(0_0_0/0.08)] dark:shadow-none">
    {logo
      ? <img src={logo} alt="" className="size-14 shrink-0 rounded-full object-cover ring-1 ring-border" />
      : <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-b from-orange-400 to-brand text-2xl font-semibold text-white">{nombre.charAt(0).toUpperCase()}</span>}
    <div className="min-w-0 flex-1">
      <p className="truncate text-[19px] font-semibold leading-tight text-foreground">{nombre}</p>
      {link
        ? <a href={link} target="_blank" rel="noreferrer" className="mt-0.5 block truncate text-[14px] text-brand hover:underline">{host}</a>
        : <p className="mt-0.5 text-[14px] text-muted-foreground">Tu tienda todavía no tiene link</p>}
    </div>
    {link && <button type="button" aria-label="Copiar link de mi tienda" onClick={() => void copiar()} className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-muted/70"><Copy className="size-[17px]" /></button>}
  </div>
}

function Bloqueo({ titulo, descripcion, accion, onAccion }: { titulo: string; descripcion: string; accion: string; onAccion: () => void }) {
  return <div className="space-y-6">
    <TituloAjustes descripcion={descripcion}>{titulo}</TituloAjustes>
    <Grupo><Fila titulo={accion} tono="accion" onClick={onAccion} /></Grupo>
  </div>
}
