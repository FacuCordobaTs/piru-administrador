import { History, ListOrdered, RotateCcw, X } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { LineaTodoElDia } from './kdsLib'
import type { Terminado } from './useKdsPreferencias'

/** «Todo el día»: cuánto hay que hacer de cada producto entre los pedidos abiertos. */
export function KdsTodoElDia({ lineas, onCerrar }: { lineas: LineaTodoElDia[]; onCerrar: () => void }) {
  const total = lineas.reduce((s, l) => s + l.cantidad, 0)
  return (
    <aside aria-label="Todo el día" className="mb-[0.75em] mr-[0.75em] hidden w-[17em] shrink-0 flex-col rounded-[1.4em] bg-white shadow-[0_1px_2px_rgb(0_0_0/0.05),0_0_0_0.5px_rgb(0_0_0/0.07)] md:flex dark:bg-[#1C1C1E] dark:shadow-[0_0_0_0.5px_rgb(255_255_255/0.09)]">
      <header className="flex items-center gap-[0.5em] px-[1em] pb-[0.5em] pt-[0.85em]">
        <span className="grid size-[1.75em] place-items-center rounded-full bg-[#5856D6] text-white">
          <ListOrdered className="size-[1em]" strokeWidth={2.4} />
        </span>
        <h2 className="flex-1 text-[1.1em] font-semibold tracking-tight">Todo el día</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar Todo el día" className="grid size-[1.8em] cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-[#767680]/[0.12]">
          <X className="size-[1em]" />
        </button>
      </header>
      <p className="px-[1em] pb-[0.5em] text-[0.8em] text-muted-foreground">
        {total > 0 ? `${total} ${total === 1 ? 'producto' : 'productos'} por hacer en Nuevos y En preparación` : 'Nada pendiente'}
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto px-[0.5em] pb-[0.6em]">
        {lineas.map((l) => (
          <li key={l.clave} className="flex items-center gap-[0.7em] rounded-[0.8em] px-[0.5em] py-[0.45em]">
            <span className="grid h-[2em] min-w-[2.3em] place-items-center rounded-[0.6em] bg-[#FF9500]/[0.14] px-[0.35em] text-[1.05em] font-bold tabular-nums text-[#C93400] dark:text-[#FF9F0A]">
              {l.cantidad}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.95em] font-semibold leading-tight">{l.nombre}</span>
              <span className="block text-[0.78em] text-muted-foreground">en {l.pedidos} {l.pedidos === 1 ? 'pedido' : 'pedidos'}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  )
}

const ACCION: Record<Terminado['accion'], string> = {
  despachado: 'Despachado',
  quitado: 'Sacado de la pantalla',
  listo: 'Pasó a Listos',
}

const haceCuanto = (at: number) => {
  const min = Math.floor((Date.now() - at) / 60_000)
  return min < 1 ? 'Recién' : `Hace ${min} min`
}

/** Lo último que salió de esta pantalla (30 min), para recuperarlo como el «Recall» de Toast. */
export function KdsTerminados({ abierto, onAbierto, terminados, onRecuperar }: {
  abierto: boolean
  onAbierto: (v: boolean) => void
  terminados: Terminado[]
  onRecuperar: (t: Terminado) => void
}) {
  return (
    <Sheet open={abierto} onOpenChange={onAbierto}>
      <SheetContent side="right" className="w-full gap-0 bg-[#F2F2F7] p-0 sm:max-w-md dark:bg-black">
        <div className="px-5 pb-3 pt-6">
          <SheetTitle className="text-[28px] font-bold tracking-tight">Terminados</SheetTitle>
          <SheetDescription className="mt-1 text-[15px]">Lo que salió de esta pantalla en la última media hora. Tocá Recuperar si fue un error.</SheetDescription>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-8">
          {terminados.length === 0 ? (
            <div className="mt-16 flex flex-col items-center gap-2 text-center text-muted-foreground">
              <History className="size-8 opacity-40" />
              <p className="text-[15px]">Todavía no terminaste nada.</p>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-xl bg-card shadow-[0_0_0_0.5px_rgb(0_0_0/0.08)] dark:shadow-none">
              {terminados.map((t) => (
                <li key={`${t.clave}-${t.at}`} className={cn('flex items-center gap-3 py-2.5 pl-4 pr-3', 'border-t border-border/70 first:border-t-0')}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold leading-tight">{t.titulo}</span>
                    <span className="block text-[13px] text-muted-foreground">{ACCION[t.accion]} · {haceCuanto(t.at)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRecuperar(t)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#007AFF]/[0.12] px-3 text-[14px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/[0.18] dark:text-[#0A84FF]"
                  >
                    <RotateCcw className="size-3.5" strokeWidth={2.5} /> Recuperar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
