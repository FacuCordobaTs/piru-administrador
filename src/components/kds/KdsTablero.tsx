import { useMemo, useState } from 'react'
import {
  closestCenter, closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor,
  pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { EyeOff, Send } from 'lucide-react'
import { cn } from '@/lib/utils'
import { COLUMNAS, tituloColumna, type ColumnaId, type KdsConfig, type TarjetaKds } from './kdsLib'
import { COLUMNA_ESTILO } from './kdsColores'
import { KdsTarjeta, KdsTarjetaOrdenable, type AccionesTarjeta } from './KdsTarjeta'

type Tablero = Record<ColumnaId, string[]>

const ZONA_QUITAR = 'zona:quitar'
const ZONA_DESPACHAR = 'zona:despachar'
const idColumna = (c: ColumnaId) => `columna:${c}`
const columnaDeId = (id: string): ColumnaId | null =>
  id.startsWith('columna:') ? (id.slice(8) as ColumnaId) : null

interface Props {
  columnas: Record<ColumnaId, TarjetaKds[]>
  config: KdsConfig
  acciones: AccionesTarjeta
  nuevas: Set<string>
  /** Soltó una tarjeta: columna de destino y el orden final de esa columna. */
  onSoltar: (tarjeta: TarjetaKds, destino: ColumnaId, ordenDestino: string[]) => void
}

// Las zonas de abajo ganan si el dedo está encima. Si no, la columna bajo el puntero y, dentro
// de ella, la tarjeta más cercana (así se ordena bien en listas largas y se suelta en vacías).
const deteccion: CollisionDetection = (args) => {
  const bajo = pointerWithin(args)
  const zona = bajo.find((c) => String(c.id).startsWith('zona:'))
  if (zona) return [zona]
  const sinZonas = args.droppableContainers.filter((c) => !String(c.id).startsWith('zona:'))
  const columna = bajo.find((c) => columnaDeId(String(c.id)))
  if (columna) {
    const id = columnaDeId(String(columna.id))
    const deLaColumna = sinZonas.filter((c) => c.data.current?.sortable?.containerId === id)
    return deLaColumna.length > 0 ? closestCenter({ ...args, droppableContainers: deLaColumna }) : [columna]
  }
  return closestCorners({ ...args, droppableContainers: sinZonas })
}

export function KdsTablero({ columnas, config, acciones, nuevas, onSoltar }: Props) {
  const visibles = COLUMNAS.filter((c) => config.columnas[c].visible)
  const titulos = useMemo(
    () => Object.fromEntries(COLUMNAS.map((c) => [c, tituloColumna(config, c)])) as Record<ColumnaId, string>,
    [config],
  )
  const porClave = useMemo(() => {
    const m = new Map<string, TarjetaKds>()
    for (const c of COLUMNAS) for (const t of columnas[c]) m.set(t.clave, t)
    return m
  }, [columnas])
  const tableroBase = useMemo<Tablero>(() => ({
    nuevos: columnas.nuevos.map((t) => t.clave),
    preparando: columnas.preparando.map((t) => t.clave),
    listos: columnas.listos.map((t) => t.clave),
  }), [columnas])

  // Mientras se arrastra, el tablero es una copia local que se reacomoda al pasar por encima
  // de otra columna; al soltar se confirma (o se descarta).
  const [arrastre, setArrastre] = useState<{ clave: string; tablero: Tablero } | null>(null)
  const tablero = arrastre?.tablero ?? tableroBase
  const activa = arrastre ? porClave.get(arrastre.clave) ?? null : null

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // En tablet se arrastra con un toque largo; un deslizamiento corto sigue siendo scroll.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const columnaQueContiene = (t: Tablero, id: string): ColumnaId | null => {
    const col = columnaDeId(id)
    if (col) return col
    return COLUMNAS.find((c) => t[c].includes(id)) ?? null
  }

  const alEmpezar = ({ active }: DragStartEvent) => {
    setArrastre({ clave: String(active.id), tablero: tableroBase })
    navigator.vibrate?.(8)
  }

  const alPasar = ({ active, over }: DragOverEvent) => {
    if (!over || !arrastre) return
    const overId = String(over.id)
    if (overId.startsWith('zona:')) return
    const t = arrastre.tablero
    const origen = columnaQueContiene(t, String(active.id))
    const destino = columnaQueContiene(t, overId)
    if (!origen || !destino || origen === destino) return
    const indice = columnaDeId(overId) ? t[destino].length : Math.max(0, t[destino].indexOf(overId))
    setArrastre({
      clave: arrastre.clave,
      tablero: {
        ...t,
        [origen]: t[origen].filter((id) => id !== active.id),
        [destino]: [...t[destino].slice(0, indice), String(active.id), ...t[destino].slice(indice)],
      },
    })
  }

  const alSoltar = ({ active, over }: DragEndEvent) => {
    const estado = arrastre
    setArrastre(null)
    const tarjeta = porClave.get(String(active.id))
    if (!estado || !over || !tarjeta) return
    const overId = String(over.id)
    if (overId === ZONA_QUITAR) return acciones.quitar(tarjeta)
    if (overId === ZONA_DESPACHAR) return acciones.despachar(tarjeta)
    const destino = columnaQueContiene(estado.tablero, String(active.id))
    if (!destino) return
    let lista = estado.tablero[destino]
    if (!columnaDeId(overId) && lista.includes(overId)) {
      lista = arrayMove(lista, lista.indexOf(String(active.id)), lista.indexOf(overId))
    }
    onSoltar(tarjeta, destino, lista)
  }

  const puedeDespachar = !!activa && config.despacharDesdeCocina && activa.pedido.tipo !== 'mesa'

  return (
    <DndContext
      sensors={sensores}
      collisionDetection={deteccion}
      onDragStart={alEmpezar}
      onDragOver={alPasar}
      onDragEnd={alSoltar}
      onDragCancel={() => setArrastre(null)}
      accessibility={{
        screenReaderInstructions: { draggable: 'Para mover el pedido, apretá espacio, movelo con las flechas y apretá espacio de nuevo para soltarlo. Escape cancela.' },
        announcements: {
          onDragStart: ({ active }) => `Agarraste el pedido ${active.id}.`,
          onDragOver: ({ over }) => (over ? `Sobre ${over.id}.` : 'Fuera de las columnas.'),
          onDragEnd: ({ over }) => (over ? 'Pedido soltado.' : 'Movimiento cancelado.'),
          onDragCancel: () => 'Movimiento cancelado.',
        },
      }}
    >
      <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-[0.75em] overflow-x-auto px-[0.75em] pb-[0.75em] sm:snap-none">
        {visibles.map((col) => (
          <Columna
            key={col}
            columna={col}
            titulo={titulos[col]}
            claves={tablero[col]}
            porClave={porClave}
            config={config}
            acciones={acciones}
            titulos={titulos}
            nuevas={nuevas}
            resaltada={!!arrastre && tablero[col].includes(arrastre.clave) && !tableroBase[col].includes(arrastre.clave)}
          />
        ))}
      </div>

      {/* Zonas para soltar, abajo, sólo mientras se arrastra */}
      <div className={cn(
        'pointer-events-none absolute inset-x-0 bottom-[1.2em] z-20 flex justify-center gap-[0.75em] px-4 transition-all duration-200',
        arrastre ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
      )}>
        {arrastre && <ZonaSoltar id={ZONA_QUITAR} icono={EyeOff} texto="Sacar de la pantalla" />}
        {arrastre && puedeDespachar && <ZonaSoltar id={ZONA_DESPACHAR} icono={Send} texto="Despachar" verde />}
      </div>

      <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }}>
        {activa && (
          <div className="w-full">
            <KdsTarjeta tarjeta={activa} config={config} acciones={acciones} titulosColumnas={titulos} flotante />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

function Columna({ columna, titulo, claves, porClave, config, acciones, titulos, nuevas, resaltada }: {
  columna: ColumnaId
  titulo: string
  claves: string[]
  porClave: Map<string, TarjetaKds>
  config: KdsConfig
  acciones: AccionesTarjeta
  titulos: Record<ColumnaId, string>
  nuevas: Set<string>
  resaltada: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: idColumna(columna) })
  const estilo = COLUMNA_ESTILO[columna]
  const Icono = estilo.icono
  const tarjetas = claves.map((c) => porClave.get(c)).filter((t): t is TarjetaKds => !!t)
  const demorados = columna === 'listos' ? 0 : tarjetas.filter((t) => t.nivel === 'demorado').length

  return (
    <section
      aria-label={titulo}
      className={cn(
        'flex min-h-0 w-[86vw] shrink-0 snap-start flex-col rounded-[1.4em] bg-[#767680]/[0.07] transition-[background-color,box-shadow] sm:w-auto sm:min-w-[19em] sm:flex-1 dark:bg-white/[0.04]',
        (isOver || resaltada) && cn(estilo.suave, 'ring-2', estilo.anillo),
      )}
    >
      <header className="flex items-center gap-[0.6em] px-[1em] pb-[0.6em] pt-[0.85em]">
        <span className={cn('grid size-[1.75em] place-items-center rounded-full text-white', estilo.fondo)}>
          <Icono className="size-[1em]" strokeWidth={2.4} />
        </span>
        <h2 className="truncate text-[1.1em] font-semibold tracking-tight text-foreground">{titulo}</h2>
        <span className="rounded-full bg-[#767680]/[0.14] px-[0.55em] py-[0.05em] text-[0.85em] font-semibold tabular-nums text-foreground/80">{tarjetas.length}</span>
        {demorados > 0 && (
          <span className="ml-auto rounded-full bg-[#FF3B30] px-[0.6em] py-[0.1em] text-[0.78em] font-semibold text-white">
            {demorados} {demorados === 1 ? 'demorado' : 'demorados'}
          </span>
        )}
      </header>

      <div ref={setNodeRef} className="min-h-[6em] flex-1 overflow-y-auto overscroll-contain px-[0.55em] pb-[0.7em]">
        <SortableContext id={columna} items={claves} strategy={verticalListSortingStrategy}>
          <div className={cn('flex flex-col', config.densidad === 'compacta' ? 'gap-[0.5em]' : 'gap-[0.7em]')}>
            {tarjetas.map((t) => (
              <KdsTarjetaOrdenable
                key={t.clave}
                tarjeta={t}
                config={config}
                acciones={acciones}
                titulosColumnas={titulos}
                nueva={nuevas.has(t.clave)}
              />
            ))}
          </div>
        </SortableContext>
        {tarjetas.length === 0 && (
          <div className="flex h-full min-h-[8em] flex-col items-center justify-center gap-[0.4em] text-center text-muted-foreground">
            <Icono className="size-[1.8em] opacity-30" />
            <p className="text-[0.9em]">{columna === 'nuevos' ? 'Sin pedidos nuevos' : columna === 'preparando' ? 'Nada en preparación' : 'Nada listo todavía'}</p>
          </div>
        )}
      </div>
    </section>
  )
}

function ZonaSoltar({ id, icono: Icono, texto, verde }: { id: string; icono: typeof Send; texto: string; verde?: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'pointer-events-auto flex h-[3.4em] min-w-[12em] items-center justify-center gap-[0.5em] rounded-full px-[1.4em] text-[0.95em] font-semibold shadow-[0_10px_30px_rgb(0_0_0/0.18)] backdrop-blur-xl transition-all duration-150',
        verde ? 'bg-[#34C759]/90 text-white' : 'bg-white/85 text-foreground ring-[0.5px] ring-black/10 dark:bg-[#2C2C2E]/90 dark:ring-white/10',
        isOver && 'scale-110',
        isOver && !verde && 'bg-[#FF3B30]/90 text-white dark:bg-[#FF453A]/90',
      )}
    >
      <Icono className="size-[1.15em]" /> {texto}
    </div>
  )
}

