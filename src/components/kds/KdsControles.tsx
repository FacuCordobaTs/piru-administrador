import type { ReactNode } from 'react'
import { Minus, Plus, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Control segmentado de iOS. */
export function Segmentado<T extends string>({ valor, opciones, onChange, className, etiqueta }: {
  valor: T
  opciones: { valor: T; etiqueta: ReactNode; titulo?: string }[]
  onChange: (valor: T) => void
  className?: string
  etiqueta?: string
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className={cn('inline-flex rounded-[9px] bg-[#767680]/[0.12] p-[2px] dark:bg-[#767680]/[0.24]', className)}>
      {opciones.map((o) => {
        const activo = o.valor === valor
        return (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={activo}
            title={o.titulo}
            onClick={() => onChange(o.valor)}
            className={cn(
              'min-w-0 flex-1 cursor-pointer whitespace-nowrap rounded-[7px] px-3 py-[5px] text-[13px] font-medium transition-all',
              activo
                ? 'bg-white text-foreground shadow-[0_3px_8px_rgb(0_0_0/0.12),0_3px_1px_rgb(0_0_0/0.04)] dark:bg-[#636366]'
                : 'text-foreground/80 hover:text-foreground',
            )}
          >
            {o.etiqueta}
          </button>
        )
      })}
    </div>
  )
}

/** Stepper de iOS: − valor + */
export function Stepper({ valor, min, max, onChange, sufijo, etiqueta }: {
  valor: number
  min: number
  max: number
  onChange: (valor: number) => void
  sufijo?: string
  etiqueta: string
}) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <span className="min-w-[3.5em] text-right text-[15px] tabular-nums text-muted-foreground">{valor}{sufijo}</span>
      <div className="flex h-8 items-center rounded-[8px] bg-[#767680]/[0.12] dark:bg-[#767680]/[0.24]">
        <button type="button" aria-label={`Bajar ${etiqueta}`} disabled={valor <= min} onClick={() => onChange(Math.max(min, valor - 1))}
          className="grid h-full w-11 cursor-pointer place-items-center rounded-l-[8px] active:bg-black/10 disabled:cursor-default disabled:opacity-30">
          <Minus className="size-4" strokeWidth={2.5} />
        </button>
        <span aria-hidden className="h-4 w-px bg-black/15 dark:bg-white/20" />
        <button type="button" aria-label={`Subir ${etiqueta}`} disabled={valor >= max} onClick={() => onChange(Math.min(max, valor + 1))}
          className="grid h-full w-11 cursor-pointer place-items-center rounded-r-[8px] active:bg-black/10 disabled:cursor-default disabled:opacity-30">
          <Plus className="size-4" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  )
}

/** Botón redondo de la barra de herramientas (gris de macOS, acento cuando está activo). */
export function BotonBarra({ icono: Icono, etiqueta, activo, onClick, aviso, children }: {
  icono: LucideIcon
  etiqueta: string
  activo?: boolean
  onClick: () => void
  aviso?: boolean
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={etiqueta}
      aria-label={etiqueta}
      aria-pressed={activo}
      className={cn(
        'relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition-colors',
        activo
          ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
          : 'bg-[#767680]/[0.12] text-foreground hover:bg-[#767680]/[0.2] dark:bg-[#767680]/[0.24] dark:hover:bg-[#767680]/[0.32]',
      )}
    >
      <Icono className="size-[18px]" strokeWidth={2} />
      {children}
      {aviso && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[#FF3B30] ring-2 ring-background" />}
    </button>
  )
}
