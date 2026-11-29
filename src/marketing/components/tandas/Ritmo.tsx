import { cn } from "../ui";
import type { MensajeTanda } from "../../lib/tandas";
import { decisionDe, ritmoDe, ZONAS } from "./ritmoCliente";

/** El estado en una palabra, para el chip de la tarjeta. */
export function EstadoRitmo({ m, className }: { m: MensajeTanda; className?: string }) {
  const r = ritmoDe(m);
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", r.zona?.chip ?? "bg-sky-500/12 text-sky-800 dark:text-sky-300", className)}>
      {r.zona?.nombre ?? "Primer pedido"}
    </span>
  );
}

/** La barra del ritmo: cuatro zonas y un marcador donde está hoy. */
export function BarraRitmo({ m, grande = false }: { m: MensajeTanda; grande?: boolean }) {
  const r = ritmoDe(m);
  if (!r.zona) {
    return <p className={cn("text-ink-2", grande ? "text-sm" : "text-xs")}>{r.frase}. El segundo pedido es el que lo vuelve cliente.</p>;
  }
  return (
    <div aria-label={`Ritmo: ${r.zona.nombre}. ${r.frase}`} role="img">
      <div className={cn("relative", grande ? "pt-1" : "")}>
        <div className={cn("flex gap-0.5 overflow-hidden rounded-full", grande ? "h-3" : "h-1.5")}>
          {ZONAS.map((z) => (
            <span key={z.nombre} className={cn("flex-1", z.color, z !== r.zona && "opacity-25")} />
          ))}
        </div>
        <span
          className={cn(
            "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--marketing-surface)] bg-ink shadow",
            grande ? "size-5 mt-0.5" : "size-3",
          )}
          style={{ left: `${Math.min(97, Math.max(3, r.posicion * 100))}%` }}
        />
      </div>
      {grande && (
        <div className="mt-1.5 flex text-[11px] font-medium text-ink-3">
          {ZONAS.map((z) => (
            <span key={z.nombre} className={cn("flex-1 text-center", z === r.zona && cn("font-bold", z.texto))}>{z.nombre}</span>
          ))}
        </div>
      )}
      <p className={cn("text-ink-2", grande ? "mt-2 text-sm" : "mt-1.5 text-xs")}>{r.frase}</p>
    </div>
  );
}

export function DecisionBeneficio({ m, grande = false }: { m: MensajeTanda; grande?: boolean }) {
  const d = decisionDe(m);
  const Icono = d.icono;
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-2xl",
        grande ? "p-3.5" : "px-3 py-2",
        d.tono === "beneficio" && "bg-brand-soft text-brand-deep",
        d.tono === "neutro" && "bg-sand text-ink-2",
        d.tono === "aviso" && "bg-amber-400/15 text-amber-900 dark:text-amber-200",
      )}
    >
      <Icono size={grande ? 20 : 16} className="shrink-0" />
      <p className={cn("min-w-0 leading-snug", grande ? "text-sm" : "text-[13px]")}>
        <b className="font-semibold">{d.titulo}</b>
        <span className="opacity-80"> · {d.detalle}</span>
      </p>
    </div>
  );
}
