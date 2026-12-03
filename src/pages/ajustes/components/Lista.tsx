import type { ReactNode } from 'react'
import { Check, ChevronRight, type LucideIcon } from 'lucide-react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

/**
 * Lista agrupada al estilo de Ajustes de iOS / macOS: una tarjeta redondeada con filas
 * separadas por una línea que arranca después del ícono. El título va arriba en gris chico
 * y el pie, abajo, explica lo que haga falta. Toda la configuración se arma con esto.
 */
export function Grupo({ titulo, pie, children, className }: {
  titulo?: ReactNode
  pie?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-1.5', className)}>
      {titulo && <h2 className="px-4 text-[13px] font-normal uppercase tracking-[0.03em] text-muted-foreground">{titulo}</h2>}
      <div className="overflow-hidden rounded-xl bg-card shadow-[0_0_0_0.5px_rgb(0_0_0/0.08)] dark:shadow-none [&>*+*>[data-cuerpo]]:border-t">
        {children}
      </div>
      {pie && <p className="px-4 text-[13px] leading-snug text-muted-foreground">{pie}</p>}
    </section>
  )
}

interface FilaProps {
  titulo: ReactNode
  /** Texto chico debajo del título. */
  detalle?: ReactNode
  /** Valor a la derecha, en gris (ej. el número, el email, «Al día»). */
  valor?: ReactNode
  icono?: LucideIcon
  /** Fondo del cuadradito del ícono, ej. `bg-green-500`. */
  color?: string
  onClick?: () => void
  /** Link externo: abre en otra pestaña. */
  href?: string
  ariaLabel?: string
  /** Punto ámbar: algo pide atención. */
  atencion?: boolean
  tono?: 'normal' | 'peligro' | 'accion'
  centrado?: boolean
  /** Control a la derecha (un switch) en lugar del chevron. */
  extremo?: ReactNode
  /** Marca de opción elegida (listas de una sola opción). */
  marcada?: boolean
  chevron?: boolean
  disabled?: boolean
}

export function Fila({
  titulo, detalle, valor, icono: Icono, color, onClick, href, ariaLabel, atencion,
  tono = 'normal', centrado, extremo, marcada, chevron, disabled,
}: FilaProps) {
  const interactiva = !!(onClick || href) && !disabled
  const conChevron = chevron ?? (interactiva && !extremo && !centrado && marcada === undefined)
  const clase = cn(
    'flex w-full items-center gap-3 pl-4 text-left text-[15px] text-foreground outline-none transition-colors',
    interactiva && 'cursor-pointer hover:bg-muted/50 active:bg-muted focus-visible:bg-muted',
    disabled && 'opacity-45',
  )
  const contenido = <>
    {Icono && (
      <span aria-hidden className={cn('grid size-[29px] shrink-0 place-items-center rounded-[7px] text-white', color ?? 'bg-zinc-400')}>
        <Icono className="size-[17px]" strokeWidth={2.1} />
      </span>
    )}
    <span data-cuerpo className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 border-border/70 py-2.5 pr-3.5">
      <span className="min-w-0 flex-1">
        <span className={cn(
          'block leading-snug',
          centrado && 'text-center',
          tono === 'peligro' && 'text-red-600 dark:text-red-500',
          tono === 'accion' && 'text-brand',
        )}>{titulo}</span>
        {detalle && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{detalle}</span>}
      </span>
      {atencion && <span aria-label="Requiere atención" className="size-2 shrink-0 rounded-full bg-amber-500" />}
      {valor !== undefined && valor !== null && valor !== '' && (
        <span className="min-w-0 max-w-[55%] shrink truncate text-right text-muted-foreground">{valor}</span>
      )}
      {extremo}
      {marcada !== undefined && <Check aria-hidden className={cn('size-[18px] shrink-0 text-brand', !marcada && 'invisible')} strokeWidth={2.5} />}
      {conChevron && <ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted-foreground/45" />}
    </span>
  </>

  if (href && !disabled) {
    return <a href={href} target="_blank" rel="noreferrer" aria-label={ariaLabel} className={clase}>{contenido}</a>
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-pressed={marcada}
        className={clase}
      >
        {contenido}
      </button>
    )
  }
  return <div className={clase}>{contenido}</div>
}

/** Título grande de una pantalla de ajustes, como el de iOS. */
export function TituloAjustes({ children, descripcion }: { children: ReactNode; descripcion?: ReactNode }) {
  return (
    <header className="mb-6 px-1">
      <h1 className="text-[32px] font-bold leading-tight tracking-tight text-foreground">{children}</h1>
      {descripcion && <p className="mt-1 text-[15px] text-muted-foreground">{descripcion}</p>}
    </header>
  )
}

/** Interruptor del tamaño y color de iOS (verde encendido). */
export function Interruptor({ checked, onCheckedChange, ...props }: {
  checked: boolean
  onCheckedChange: (valor: boolean) => void
  'aria-label'?: string
  disabled?: boolean
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      {...props}
      className="inline-flex h-[28px] w-[46px] shrink-0 cursor-pointer items-center rounded-full bg-zinc-300 p-[2px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-green-500 dark:bg-zinc-600"
    >
      <SwitchPrimitive.Thumb className="block size-6 rounded-full bg-white shadow-[0_2px_4px_rgb(0_0_0/0.2)] transition-transform data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  )
}
