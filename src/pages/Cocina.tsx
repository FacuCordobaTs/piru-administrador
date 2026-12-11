import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Bell, BellOff, History, ListOrdered, Loader2, Maximize, Minimize, SlidersHorizontal, WifiOff } from 'lucide-react'
import { PaginaModulo } from '@/components/PaginaModulo'
import { KdsTablero } from '@/components/kds/KdsTablero'
import { KdsAjustes } from '@/components/kds/KdsAjustes'
import { KdsTerminados, KdsTodoElDia } from '@/components/kds/KdsPaneles'
import { BotonBarra } from '@/components/kds/KdsControles'
import { TAMANO_TEXTO_PX, TIPO_ESTILO } from '@/components/kds/kdsColores'
import {
  armarTarjetas, claveDe, columnaDe, sinClave, COLUMNAS, ESTADO_DE_COLUMNA, firmaDe, ordenarColumna, tituloColumna, tituloDe,
  todoElDia, todosListos, type ColumnaId, type KdsItem, type KdsPedido, type PedidoTipo, type TarjetaKds,
} from '@/components/kds/kdsLib'
import { useKdsPedidos } from '@/components/kds/useKdsPedidos'
import { useKdsPreferencias, type Terminado } from '@/components/kds/useKdsPreferencias'
import { desbloquearSonido, sonar, sonidoBloqueado } from '@/components/kds/kdsSonido'
import type { AccionesTarjeta } from '@/components/kds/KdsTarjeta'
import { pedidoUnificadoApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useModuloActivo } from '@/store/modulosStore'

/** La sucursal que eligió el panel (la misma clave que usa Pedidos). */
function sucursalDelPanel(): number | null {
  try {
    const guardada = localStorage.getItem('sucursal_activa_id')
    if (!guardada || guardada === 'all') return null
    const n = parseInt(guardada, 10)
    return Number.isNaN(n) ? null : n
  } catch {
    return null
  }
}

/** Pantalla de cocina (KDS). Módulo `kds`; el backend también lo exige en `/api/kds`. */
export default function Cocina() {
  // Sin el módulo (o mientras se resuelve), el marco de siempre: carga o «Activá el módulo».
  const activo = useModuloActivo('kds')
  if (!activo) {
    return (
      <PaginaModulo titulo="Cocina" descripcion="La pantalla de cocina: los pedidos en columnas, con tiempos, áreas y arrastrar y soltar." modulo="kds">
        {null}
      </PaginaModulo>
    )
  }
  return <PantallaCocina />
}

export function PantallaCocina() {
  const navigate = useNavigate()
  const token = useAuthStore((s) => s.token)
  const restauranteId = useAuthStore((s) => s.restaurante?.id)
  const [sucursalId] = useState(sucursalDelPanel)
  const { pedidos, categorias, cargando, error, conectado, recargar, cambiarEstado, marcarItem } = useKdsPedidos(token, sucursalId)
  const prefs = useKdsPreferencias(restauranteId)
  const { config, setConfig, pantalla, setPantalla, ordenManual, setOrdenManual, terminados, anotarTerminado, olvidarTerminado } = prefs

  const [ahora, setAhora] = useState(() => Date.now())
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false)
  const [terminadosAbiertos, setTerminadosAbiertos] = useState(false)
  // Modo kiosco: la cocina tapa el panel entero (y pide pantalla completa al navegador). Se usa
  // un `fixed` y no el fullscreen de un elemento porque los paneles y avisos se dibujan en <body>.
  const [kiosco, setKiosco] = useState(false)
  const [sonidoTrabado, setSonidoTrabado] = useState(() => sonidoBloqueado())
  const [nuevas, setNuevas] = useState<Set<string>>(new Set())
  const raiz = useRef<HTMLDivElement>(null)

  // El cronómetro de cada tarjeta.
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // ─── Tarjetas ──────────────────────────────────────────────────────────
  const tarjetas = useMemo(() => armarTarjetas(pedidos, config, pantalla, ahora), [pedidos, config, pantalla, ahora])
  const columnas = useMemo(() => {
    const porColumna = Object.fromEntries(COLUMNAS.map((c) => [c, [] as TarjetaKds[]])) as Record<ColumnaId, TarjetaKds[]>
    for (const t of tarjetas) porColumna[t.columna].push(t)
    for (const c of COLUMNAS) porColumna[c] = ordenarColumna(porColumna[c], ordenManual[c], config.orden)
    return porColumna
  }, [tarjetas, ordenManual, config.orden])
  const lineasTodoElDia = useMemo(() => (config.todoElDia ? todoElDia(tarjetas) : []), [tarjetas, config.todoElDia])

  // Cuándo vio esta pantalla cada pedido listo (para sacarlos solos) y limpieza de lo que ya no existe.
  useEffect(() => {
    if (cargando || error) return
    const enLista = new Set(pedidos.map(claveDe))
    setPantalla((p) => {
      let cambio = false
      const listoDesde = { ...p.listoDesde }
      for (const pedido of pedidos) {
        const clave = claveDe(pedido)
        if (columnaDe(pedido.estado) === 'listos') {
          if (listoDesde[clave] == null) { listoDesde[clave] = Date.now(); cambio = true }
        } else if (listoDesde[clave] != null) { delete listoDesde[clave]; cambio = true }
      }
      for (const clave of Object.keys(listoDesde)) if (!enLista.has(clave)) { delete listoDesde[clave]; cambio = true }
      const quitados = { ...p.quitados }
      for (const clave of Object.keys(quitados)) if (!enLista.has(clave)) { delete quitados[clave]; cambio = true }
      return cambio ? { listoDesde, quitados } : p
    })
  }, [pedidos, cargando, error, setPantalla])

  // ─── Pedidos nuevos: sonido y resaltado ────────────────────────────────
  const vistas = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (cargando) return
    const claves = tarjetas.map((t) => t.clave)
    if (vistas.current === null) {
      vistas.current = new Set(claves)
      return
    }
    const llegaron = tarjetas.filter((t) => !vistas.current!.has(t.clave) && t.columna === 'nuevos').map((t) => t.clave)
    for (const c of claves) vistas.current.add(c)
    if (llegaron.length === 0) return
    if (config.sonidoNuevo) sonar(config.sonido, config.volumen)
    setNuevas((s) => new Set([...s, ...llegaron]))
    const id = setTimeout(() => setNuevas((s) => new Set([...s].filter((c) => !llegaron.includes(c)))), 7000)
    return () => clearTimeout(id)
  }, [tarjetas, cargando, config.sonidoNuevo, config.sonido, config.volumen])

  const activarSonido = async () => {
    const ok = await desbloquearSonido()
    setSonidoTrabado(!ok)
    if (ok) sonar(config.sonido, config.volumen)
  }

  // Cualquier toque en la pantalla habilita el sonido (el navegador lo exige).
  useEffect(() => {
    if (!sonidoTrabado) return
    const destrabar = () => { void desbloquearSonido().then((ok) => setSonidoTrabado(!ok)) }
    window.addEventListener('pointerdown', destrabar, { once: true })
    return () => window.removeEventListener('pointerdown', destrabar)
  }, [sonidoTrabado])

  // ─── Pantalla completa ─────────────────────────────────────────────────
  useEffect(() => {
    // Salir con Esc desde el navegador también sale del modo kiosco.
    const alCambiar = () => { if (!document.fullscreenElement) setKiosco(false) }
    document.addEventListener('fullscreenchange', alCambiar)
    return () => document.removeEventListener('fullscreenchange', alCambiar)
  }, [])
  const alternarPantallaCompleta = () => {
    if (kiosco) {
      setKiosco(false)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    } else {
      setKiosco(true)
      // iPhone no tiene la API: queda el modo kiosco igual.
      void document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }

  // ─── Acciones ──────────────────────────────────────────────────────────
  const titulos = useMemo(
    () => Object.fromEntries(COLUMNAS.map((c) => [c, tituloColumna(config, c)])) as Record<ColumnaId, string>,
    [config],
  )

  const mover = useCallback(async (pedido: KdsPedido, destino: ColumnaId, opciones?: { silencioso?: boolean }) => {
    const anterior = pedido.estado
    const estado = ESTADO_DE_COLUMNA[destino]
    if (columnaDe(anterior) === destino) return
    const ok = await cambiarEstado(pedido, estado)
    if (!ok) return
    if (destino === 'listos') {
      anotarTerminado({ clave: claveDe(pedido), pedidoId: pedido.id, tipo: pedido.tipo, titulo: tituloDe(pedido), accion: 'listo', estadoAnterior: anterior })
    }
    if (opciones?.silencioso) return
    toast(`${tituloDe(pedido)} → ${titulos[destino]}`, {
      duration: 4000,
      action: { label: 'Deshacer', onClick: () => void cambiarEstado({ ...pedido, estado }, anterior) },
    })
  }, [cambiarEstado, anotarTerminado, titulos])

  const quitar = useCallback((t: TarjetaKds) => {
    const clave = t.clave
    setPantalla((p) => ({ ...p, quitados: { ...p.quitados, [clave]: { firma: firmaDe(t.pedido), items: t.pedido.items.map((i) => i.id) } } }))
    anotarTerminado({ clave, pedidoId: t.pedido.id, tipo: t.pedido.tipo, titulo: tituloDe(t.pedido), accion: 'quitado', estadoAnterior: t.pedido.estado })
    toast(`${tituloDe(t.pedido)} salió de esta pantalla`, {
      duration: 4000,
      action: {
        label: 'Deshacer',
        onClick: () => {
          setPantalla((p) => ({ ...p, quitados: sinClave(p.quitados, clave) }))
          olvidarTerminado(clave)
        },
      },
    })
  }, [setPantalla, anotarTerminado, olvidarTerminado])

  const despachar = useCallback(async (t: TarjetaKds) => {
    if (t.pedido.tipo === 'mesa') {
      toast('Las mesas se cierran desde Pedidos', { description: 'Así se cobra y se libera la mesa.' })
      return
    }
    const anterior = t.pedido.estado
    const ok = await cambiarEstado(t.pedido, 'archived')
    if (!ok) return
    anotarTerminado({ clave: t.clave, pedidoId: t.pedido.id, tipo: t.pedido.tipo, titulo: tituloDe(t.pedido), accion: 'despachado', estadoAnterior: anterior })
    toast.success(`${tituloDe(t.pedido)} despachado`, {
      duration: 5000,
      action: { label: 'Deshacer', onClick: () => void cambiarEstado({ ...t.pedido, estado: 'archived' }, anterior) },
    })
  }, [cambiarEstado, anotarTerminado])

  const tachar = useCallback(async (t: TarjetaKds, item: KdsItem) => {
    if (!config.tacharItems || t.columna === 'listos') return
    const listo = !item.listoAt
    const ok = await marcarItem(t.pedido, item.id, listo)
    if (!ok || !listo) return
    // Tachar algo de un pedido nuevo es empezarlo.
    const itemsLuego = t.items.map((i) => (i.id === item.id ? { ...i, listoAt: 'ya' } : i))
    if (config.autoListo && todosListos(itemsLuego)) void mover(t.pedido, 'listos')
    else if (t.columna === 'nuevos') void mover(t.pedido, 'preparando', { silencioso: true })
  }, [config.tacharItems, config.autoListo, marcarItem, mover])

  const acciones = useMemo<AccionesTarjeta>(() => ({
    avanzar: (t) => void mover(t.pedido, t.columna === 'nuevos' ? 'preparando' : 'listos'),
    volver: (t) => void mover(t.pedido, t.columna === 'listos' ? 'preparando' : 'nuevos'),
    quitar,
    despachar: (t) => void despachar(t),
    marcarItem: (t, item) => void tachar(t, item),
    verPedido: (t) => navigate(`/dashboard/pedido/${t.pedido.id}`),
  }), [mover, quitar, despachar, tachar, navigate])

  const alSoltar = useCallback((t: TarjetaKds, destino: ColumnaId, orden: string[]) => {
    setOrdenManual((o) => ({ ...o, [destino]: orden }))
    if (destino !== t.columna) void mover(t.pedido, destino)
  }, [setOrdenManual, mover])

  const recuperar = useCallback(async (t: Terminado) => {
    if (t.accion === 'quitado') {
      setPantalla((p) => ({ ...p, quitados: sinClave(p.quitados, t.clave) }))
    } else {
      const pedido = pedidos.find((p) => claveDe(p) === t.clave)
      // Un despachado ya no está en la lista: vuelve a Listos (o a donde estaba).
      const destino = t.accion === 'despachado' ? (columnaDe(t.estadoAnterior) ? t.estadoAnterior : 'ready') : t.estadoAnterior
      if (pedido) {
        if (!(await cambiarEstado(pedido, destino))) return
      } else if (token) {
        try {
          await pedidoUnificadoApi.updateEstado(token, t.pedidoId, destino)
          void recargar()
        } catch {
          toast.error(`No se pudo recuperar ${t.titulo}`)
          return
        }
      }
    }
    olvidarTerminado(t.clave)
    toast.success(`${t.titulo} volvió a la pantalla`)
  }, [pedidos, cambiarEstado, token, recargar, setPantalla, olvidarTerminado])

  const restablecer = () => {
    prefs.restablecer()
    toast.success('Pantalla restablecida')
  }

  // ─── Barra ─────────────────────────────────────────────────────────────
  const conteoTipos = useMemo(() => {
    const c: Record<PedidoTipo, number> = { delivery: 0, takeaway: 0, mesa: 0 }
    for (const p of pedidos) if (columnaDe(p.estado)) c[p.tipo]++
    return c
  }, [pedidos])
  const hora = new Date(ahora).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' })
  const oscuro = config.tema === 'oscuro'

  return (
    <div
      ref={raiz}
      className={cn('h-full', oscuro && 'dark', kiosco && 'fixed inset-0 z-40 h-dvh')}
      style={{ fontSize: TAMANO_TEXTO_PX[config.tamanoTexto] }}
    >
      <div className="relative flex h-full flex-col bg-[#F2F2F7] text-foreground dark:bg-black">
        {/* Barra de herramientas unificada, al estilo macOS */}
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-[0.9em] pb-[0.6em] pt-[0.75em] text-[15px]">
          <div className="mr-auto flex min-w-0 items-baseline gap-2.5">
            <h1 className="text-[26px] font-bold leading-none tracking-tight">Cocina</h1>
            <span className="text-[22px] font-semibold tabular-nums leading-none text-muted-foreground">{hora}</span>
            <span
              className={cn('inline-flex items-center gap-1 self-center text-[12px] font-medium', conectado ? 'text-[#248A3D] dark:text-[#30D158]' : 'text-[#C93400] dark:text-[#FF9F0A]')}
              title={conectado ? 'Recibiendo pedidos en vivo' : 'Sin conexión en vivo: se actualiza cada 30 segundos'}
            >
              {conectado ? <span className="size-2 rounded-full bg-current" /> : <WifiOff className="size-3.5" />}
              {conectado ? 'En vivo' : 'Reconectando'}
            </span>
          </div>

          {/* Filtro rápido por tipo (se guarda en esta pantalla) */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Tipos de pedido">
            {(Object.keys(TIPO_ESTILO) as PedidoTipo[]).map((tipo) => {
              const estilo = TIPO_ESTILO[tipo]
              const Icono = estilo.icono
              const on = config.tipos[tipo]
              return (
                <button
                  key={tipo}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setConfig((c) => ({ tipos: { ...c.tipos, [tipo]: !c.tipos[tipo] } }))}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors',
                    on ? estilo.clase : 'bg-transparent text-muted-foreground line-through decoration-1 ring-1 ring-inset ring-[#767680]/25',
                  )}
                >
                  <Icono className="size-4" strokeWidth={2.2} />
                  {estilo.nombre}
                  <span className="tabular-nums opacity-70">{conteoTipos[tipo]}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {sonidoTrabado && config.sonidoNuevo ? (
              <button
                type="button"
                onClick={() => void activarSonido()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FF9500] px-3 text-[13px] font-semibold text-white"
              >
                <BellOff className="size-4" /> Activar sonido
              </button>
            ) : (
              <BotonBarra
                icono={config.sonidoNuevo ? Bell : BellOff}
                etiqueta={config.sonidoNuevo ? 'Silenciar avisos' : 'Activar avisos'}
                onClick={() => setConfig((c) => ({ sonidoNuevo: !c.sonidoNuevo }))}
              />
            )}
            <BotonBarra icono={ListOrdered} etiqueta="Todo el día" activo={config.todoElDia} onClick={() => setConfig((c) => ({ todoElDia: !c.todoElDia }))} />
            <BotonBarra icono={History} etiqueta="Terminados" onClick={() => setTerminadosAbiertos(true)} />
            <BotonBarra icono={kiosco ? Minimize : Maximize} etiqueta={kiosco ? 'Salir de pantalla completa' : 'Pantalla completa'} activo={kiosco} onClick={alternarPantallaCompleta} />
            <BotonBarra icono={SlidersHorizontal} etiqueta="Personalizar" onClick={() => setAjustesAbiertos(true)}>
              <span className="hidden lg:inline">Personalizar</span>
            </BotonBarra>
          </div>
        </header>

        {error && pedidos.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <WifiOff className="size-8 text-muted-foreground" />
            <p className="text-[15px] text-muted-foreground">{error}</p>
            <button type="button" onClick={() => void recargar()} className="h-10 cursor-pointer rounded-full bg-[#007AFF] px-5 text-[15px] font-semibold text-white">Reintentar</button>
          </div>
        ) : cargando && pedidos.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="size-7 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <KdsTablero columnas={columnas} config={config} acciones={acciones} nuevas={nuevas} onSoltar={alSoltar} />
            {config.todoElDia && <KdsTodoElDia lineas={lineasTodoElDia} onCerrar={() => setConfig({ todoElDia: false })} />}
          </div>
        )}
      </div>

      <KdsAjustes
        abierto={ajustesAbiertos}
        onAbierto={setAjustesAbiertos}
        config={config}
        setConfig={setConfig}
        categorias={categorias}
        onRestablecer={restablecer}
      />
      <KdsTerminados abierto={terminadosAbiertos} onAbierto={setTerminadosAbiertos} terminados={terminados} onRecuperar={(t) => void recuperar(t)} />
    </div>
  )
}
