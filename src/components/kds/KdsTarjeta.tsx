import { memo, type CSSProperties, type HTMLAttributes, type Ref } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, Check, Ellipsis, ExternalLink, EyeOff, RotateCcw, Send, Sparkles, Undo2 } from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  avanceHaciaDemora, formatoCronometro, leerItem, separarBeeper, tituloDe,
  type ColumnaId, type KdsConfig, type KdsItem, type TarjetaKds,
} from './kdsLib'
import { NIVEL_ESTILO, TIPO_ESTILO } from './kdsColores'

export interface AccionesTarjeta {
  avanzar: (t: TarjetaKds) => void
  volver: (t: TarjetaKds) => void
  quitar: (t: TarjetaKds) => void
  despachar: (t: TarjetaKds) => void
  marcarItem: (t: TarjetaKds, item: KdsItem) => void
  verPedido: (t: TarjetaKds) => void
}

interface Props {
  tarjeta: TarjetaKds
  config: KdsConfig
  acciones: AccionesTarjeta
  titulosColumnas: Record<ColumnaId, string>
  /** Recién llegado: se resalta unos segundos. */
  nueva?: boolean
  /** Copia flotante mientras se arrastra. */
  flotante?: boolean
  /** Hueco que deja la tarjeta original mientras se arrastra. */
  fantasma?: boolean
  ref?: Ref<HTMLElement>
  style?: CSSProperties
  arrastre?: HTMLAttributes<HTMLElement>
}

const fmtPesos = (v: string | number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(v) || 0)

function TarjetaVista({ tarjeta, config, acciones, titulosColumnas, nueva, flotante, fantasma, ref, style, arrastre }: Props) {
  const { pedido, columna, items, segundos, nivel, itemsVistos } = tarjeta
  const tipo = TIPO_ESTILO[pedido.tipo]
  const TipoIcono = tipo.icono
  const nivelEstilo = NIVEL_ESTILO[nivel]
  const { beeper, notas } = separarBeeper(pedido.notas)
  const compacta = config.densidad === 'compacta'
  const ocultos = pedido.items.length - items.length
  const listos = items.filter((i) => i.listoAt).length
  const puedeTachar = config.tacharItems && columna !== 'listos'
  const esMesa = pedido.tipo === 'mesa'
  const anterior: ColumnaId | null = columna === 'listos' ? 'preparando' : columna === 'preparando' ? 'nuevos' : null

  const primaria = columna === 'nuevos'
    ? { texto: 'Empezar', clase: 'bg-[#007AFF] hover:bg-[#0070EB] dark:bg-[#0A84FF]', accion: acciones.avanzar }
    : columna === 'preparando'
      ? { texto: 'Listo', clase: 'bg-[#34C759] hover:bg-[#2FB952] dark:bg-[#30D158] dark:text-black', accion: acciones.avanzar }
      : config.despacharDesdeCocina && !esMesa
        ? { texto: 'Despachar', clase: 'bg-[#34C759] hover:bg-[#2FB952] dark:bg-[#30D158] dark:text-black', accion: acciones.despachar }
        : { texto: 'Sacar de la pantalla', clase: 'bg-[#767680]/[0.16] !text-foreground hover:bg-[#767680]/[0.24] dark:bg-[#767680]/[0.3]', accion: acciones.quitar }

  return (
    <article
      ref={ref}
      style={style}
      {...arrastre}
      aria-roledescription="pedido arrastrable"
      aria-label={`${tituloDe(pedido)}, ${tipo.nombre}, ${formatoCronometro(segundos)}`}
      className={cn(
        'group/tarjeta relative select-none overflow-hidden rounded-[1.15em] bg-white text-[1em] outline-none',
        'shadow-[0_1px_2px_rgb(0_0_0/0.05),0_0_0_0.5px_rgb(0_0_0/0.07)] dark:bg-[#1C1C1E] dark:shadow-[0_0_0_0.5px_rgb(255_255_255/0.09)]',
        'touch-manipulation transition-[box-shadow,opacity] focus-visible:ring-2 focus-visible:ring-[#007AFF]',
        'cursor-grab active:cursor-grabbing',
        nivel === 'demorado' && columna !== 'listos' && 'ring-2 ring-[#FF3B30]/70',
        nueva && 'kds-nueva ring-2 ring-[#007AFF]',
        flotante && 'rotate-[1.2deg] scale-[1.03] cursor-grabbing shadow-[0_24px_48px_rgb(0_0_0/0.22),0_0_0_0.5px_rgb(0_0_0/0.08)]',
        fantasma && 'opacity-35',
      )}
    >
      {/* Cabecera: número grande, tipo y cronómetro */}
      <header className={cn('px-[0.95em]', compacta ? 'pb-[0.4em] pt-[0.6em]' : 'pb-[0.55em] pt-[0.8em]')}>
        <div className="flex items-center gap-[0.5em]">
          <h3 className="truncate text-[1.4em] font-bold leading-none tracking-tight text-foreground">{tituloDe(pedido)}</h3>
          <span className={cn('inline-flex shrink-0 items-center gap-[0.3em] rounded-full px-[0.55em] py-[0.2em] text-[0.75em] font-semibold', tipo.clase)}>
            <TipoIcono className="size-[1.1em]" strokeWidth={2.2} />
            {esMesa ? 'Mesa' : tipo.nombre}
          </span>
          <span
            className={cn(
              'ml-auto shrink-0 rounded-full px-[0.6em] py-[0.2em] text-[0.95em] font-semibold tabular-nums',
              columna === 'listos' ? 'bg-[#767680]/[0.12] text-muted-foreground' : nivelEstilo.pastilla,
              nivel === 'demorado' && columna !== 'listos' && 'kds-latido',
            )}
            title={columna === 'listos' ? 'Tiempo desde que entró' : nivelEstilo.nombre}
          >
            {formatoCronometro(segundos)}
          </span>
        </div>

        {(config.mostrarCliente && pedido.nombreCliente) || beeper || pedido.horarioProgramado || itemsVistos || (pedido.sucursalNombre && pedido.sucursalNombre !== '') ? (
          <div className="mt-[0.45em] flex flex-wrap items-center gap-x-[0.5em] gap-y-[0.3em] text-[0.85em] text-muted-foreground">
            {config.mostrarCliente && pedido.nombreCliente && <span className="truncate font-medium text-foreground/80">{pedido.nombreCliente}</span>}
            {beeper && <span className="rounded-[0.4em] bg-foreground px-[0.45em] py-[0.05em] text-[0.9em] font-bold text-background">Beeper {beeper}</span>}
            {pedido.horarioProgramado && (
              <span className="inline-flex items-center gap-[0.25em] font-semibold text-[#5856D6] dark:text-[#5E5CE6]">
                <CalendarClock className="size-[1.05em]" /> Para {pedido.horarioProgramado}
              </span>
            )}
            {itemsVistos && (
              <span className="inline-flex items-center gap-[0.25em] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                <Sparkles className="size-[1.05em]" /> Productos nuevos
              </span>
            )}
          </div>
        ) : null}

        {columna !== 'listos' && (
          <div className="mt-[0.55em] h-[3px] overflow-hidden rounded-full bg-[#767680]/[0.14]" aria-hidden>
            <div className={cn('h-full rounded-full transition-[width] duration-1000', nivelEstilo.barra)} style={{ width: `${Math.max(4, avanceHaciaDemora(segundos, config.tiempos) * 100)}%` }} />
          </div>
        )}
      </header>

      {/* Ítems: se tachan con un toque, como los recordatorios de iOS */}
      <ul className="px-[0.45em]">
        {items.map((item) => {
          const l = leerItem(item)
          const hecho = !!item.listoAt || columna === 'listos'
          const yaVisto = itemsVistos?.has(item.id)
          const contenido = (
            <>
              <span className={cn(
                'grid h-[1.9em] min-w-[1.9em] shrink-0 place-items-center rounded-[0.5em] px-[0.3em] text-[1em] font-bold tabular-nums',
                hecho ? 'bg-[#767680]/[0.1] text-muted-foreground' : 'bg-[#767680]/[0.14] text-foreground',
              )}>
                {item.cantidad}
              </span>
              <span className="min-w-0 flex-1 pt-[0.2em]">
                <span className={cn('block text-[1.05em] font-semibold leading-tight', hecho && 'text-muted-foreground line-through decoration-2')}>
                  {l.nombre}
                </span>
                {l.variantes.length > 0 && (
                  <span className={cn('mt-[0.15em] block text-[0.9em] leading-snug text-foreground/75', hecho && 'text-muted-foreground')}>{l.variantes.join(' · ')}</span>
                )}
                {!hecho && l.extras.length > 0 && (
                  <span className="mt-[0.15em] block text-[0.88em] font-medium leading-snug text-[#248A3D] dark:text-[#30D158]">+ {l.extras.join(', ')}</span>
                )}
                {!hecho && l.sin.length > 0 && (
                  <span className="mt-[0.15em] block text-[0.88em] font-semibold leading-snug text-[#D70015] dark:text-[#FF453A]">Sin {l.sin.join(', ')}</span>
                )}
                {!hecho && config.mostrarNotas && l.nota && (
                  <span className="mt-[0.3em] block rounded-[0.5em] bg-[#FFCC00]/[0.2] px-[0.5em] py-[0.2em] text-[0.88em] font-medium leading-snug text-[#7A5600] dark:text-[#FFD60A]">“{l.nota}”</span>
                )}
                {pedido.grupal && item.clienteNombre && (
                  <span className="mt-[0.15em] block text-[0.8em] text-muted-foreground">Para {item.clienteNombre}</span>
                )}
              </span>
              {itemsVistos && !yaVisto && <span className="mt-[0.4em] size-[0.55em] shrink-0 rounded-full bg-[#007AFF]" aria-label="Nuevo" />}
              {puedeTachar && (
                <span aria-hidden className={cn(
                  'mt-[0.2em] grid size-[1.5em] shrink-0 place-items-center rounded-full transition-colors',
                  item.listoAt ? 'bg-[#34C759] text-white dark:bg-[#30D158]' : 'ring-[1.5px] ring-inset ring-[#767680]/45',
                )}>
                  {item.listoAt && <Check className="size-[0.95em]" strokeWidth={3.2} />}
                </span>
              )}
            </>
          )
          return (
            <li key={item.id} className="border-t border-[#3C3C43]/[0.1] first:border-t-0 dark:border-white/[0.08]">
              {puedeTachar ? (
                <button
                  type="button"
                  onClick={() => acciones.marcarItem(tarjeta, item)}
                  aria-pressed={!!item.listoAt}
                  aria-label={`${item.listoAt ? 'Destachar' : 'Tachar'} ${item.cantidad} ${l.nombre}`}
                  className={cn('flex w-full cursor-pointer items-start gap-[0.6em] rounded-[0.7em] px-[0.5em] text-left transition-colors hover:bg-[#767680]/[0.07] active:bg-[#767680]/[0.14]', compacta ? 'py-[0.35em]' : 'py-[0.55em]')}
                >
                  {contenido}
                </button>
              ) : (
                <div className={cn('flex items-start gap-[0.6em] px-[0.5em]', compacta ? 'py-[0.35em]' : 'py-[0.55em]')}>{contenido}</div>
              )}
            </li>
          )
        })}
      </ul>

      {ocultos > 0 && (
        <p className="px-[0.95em] pb-[0.2em] text-[0.8em] text-muted-foreground">
          + {ocultos} {ocultos === 1 ? 'producto' : 'productos'} de otras áreas
        </p>
      )}

      {config.mostrarNotas && notas && (
        <p className="mx-[0.95em] mb-[0.3em] mt-[0.2em] rounded-[0.7em] bg-[#FFCC00]/[0.2] px-[0.7em] py-[0.45em] text-[0.9em] leading-snug text-[#5C4100] dark:text-[#FFD60A]">
          <span className="font-semibold">Nota: </span>{notas}
        </p>
      )}

      {/* Pie: total opcional y acciones grandes (dedos con guantes) */}
      <footer className={cn('flex items-center gap-[0.45em] px-[0.7em]', compacta ? 'pb-[0.6em] pt-[0.35em]' : 'pb-[0.75em] pt-[0.5em]')}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Más acciones"
              onPointerDown={(e) => e.stopPropagation()}
              className="grid h-[2.6em] w-[2.6em] shrink-0 cursor-pointer place-items-center rounded-[0.8em] bg-[#767680]/[0.12] text-foreground transition-colors hover:bg-[#767680]/[0.2] dark:bg-[#767680]/[0.24]"
            >
              <Ellipsis className="size-[1.15em]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56 rounded-xl">
            {anterior && (
              <DropdownMenuItem onSelect={() => acciones.volver(tarjeta)}>
                <Undo2 className="size-4" /> Volver a {titulosColumnas[anterior]}
              </DropdownMenuItem>
            )}
            {columna === 'listos' && config.despacharDesdeCocina && !esMesa && (
              <DropdownMenuItem onSelect={() => acciones.quitar(tarjeta)}>
                <EyeOff className="size-4" /> Sacar de esta pantalla
              </DropdownMenuItem>
            )}
            {columna !== 'listos' && config.despacharDesdeCocina && !esMesa && (
              <DropdownMenuItem onSelect={() => acciones.despachar(tarjeta)}>
                <Send className="size-4" /> Despachar ya
              </DropdownMenuItem>
            )}
            {columna !== 'listos' && (
              <DropdownMenuItem onSelect={() => acciones.quitar(tarjeta)}>
                <EyeOff className="size-4" /> Sacar de esta pantalla
              </DropdownMenuItem>
            )}
            {listos > 0 && columna !== 'listos' && (
              <DropdownMenuItem onSelect={() => items.filter((i) => i.listoAt).forEach((i) => acciones.marcarItem(tarjeta, i))}>
                <RotateCcw className="size-4" /> Destachar todo
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => acciones.verPedido(tarjeta)}>
              <ExternalLink className="size-4" /> Ver el pedido completo
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {config.mostrarTotal && (
          <span className="shrink-0 px-[0.2em] text-[0.95em] font-semibold tabular-nums text-foreground/80">{fmtPesos(pedido.total)}</span>
        )}

        <button
          type="button"
          onClick={() => primaria.accion(tarjeta)}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn('h-[2.6em] min-w-0 flex-1 cursor-pointer truncate rounded-[0.8em] px-[0.8em] text-[1em] font-semibold text-white transition-colors active:scale-[0.98]', primaria.clase)}
        >
          {primaria.texto}
          {columna === 'preparando' && items.length > 1 && listos > 0 && (
            <span className="ml-[0.4em] font-medium opacity-80">{listos}/{items.length}</span>
          )}
        </button>
      </footer>
    </article>
  )
}

export const KdsTarjeta = memo(TarjetaVista)

/** La tarjeta dentro de su columna, arrastrable y reordenable. */
export const KdsTarjetaOrdenable = memo(function KdsTarjetaOrdenable(props: Omit<Props, 'ref' | 'style' | 'arrastre' | 'fantasma' | 'flotante'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.tarjeta.clave })
  return (
    <TarjetaVista
      {...props}
      ref={setNodeRef}
      fantasma={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      arrastre={{ ...attributes, ...listeners }}
    />
  )
})
