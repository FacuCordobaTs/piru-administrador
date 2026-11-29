import { Dialog } from "radix-ui";
import { Check, ChevronLeft, ChevronRight, Copy, MessageCircle, RotateCcw, Send, ShoppingBag, X, XCircle } from "lucide-react";
import { Button, cn, copiar } from "../ui";
import { PortalMarketing } from "../portal";
import { pesos } from "../../lib/formato";
import type { MensajeTanda } from "../../lib/tandas";
import { VistaPrevia } from "./VistaPrevia";
import { BarraRitmo, DecisionBeneficio, EstadoRitmo } from "./Ritmo";
import { SEGMENTO, iniciales } from "./ritmoCliente";

/**
 * Un mensaje de la tanda en grande: quién es, en qué punto de su ritmo está, por qué lleva o no
 * beneficio y cómo le llega. Es el único lugar desde donde se manda, para que el porqué se lea antes.
 */
export function DetalleMensaje({
  m,
  local,
  api,
  enviando,
  sinSaldo,
  posicion,
  onCerrar,
  onAnterior,
  onSiguiente,
  onEnviar,
  onAbrir,
  onDescartar,
  onDeshacer,
}: {
  m: MensajeTanda | null;
  local: string;
  api: boolean;
  enviando: number | null;
  sinSaldo: boolean;
  /** "2 de 7" entre los que faltan mandar; null si no es uno pendiente. */
  posicion: { actual: number; total: number } | null;
  onCerrar: () => void;
  onAnterior: (() => void) | null;
  onSiguiente: (() => void) | null;
  onEnviar: (m: MensajeTanda) => void;
  onAbrir: (m: MensajeTanda) => void;
  onDescartar: (m: MensajeTanda) => void;
  onDeshacer: (m: MensajeTanda) => void;
}) {
  return (
    <Dialog.Root open={!!m} onOpenChange={(o) => !o && onCerrar()}>
      <PortalMarketing>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.target instanceof HTMLElement && e.target.closest("input,textarea")) return;
            if (e.key === "ArrowRight" && onSiguiente) onSiguiente();
            if (e.key === "ArrowLeft" && onAnterior) onAnterior();
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-3xl bg-paper shadow-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[calc(100%-48px)] sm:max-w-5xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
        >
          {m && <Contenido {...{ m, local, api, enviando, sinSaldo, posicion, onCerrar, onAnterior, onSiguiente, onEnviar, onAbrir, onDescartar, onDeshacer }} />}
        </Dialog.Content>
      </PortalMarketing>
    </Dialog.Root>
  );
}

function Contenido({
  m,
  local,
  api,
  enviando,
  sinSaldo,
  posicion,
  onAnterior,
  onSiguiente,
  onEnviar,
  onAbrir,
  onDescartar,
  onDeshacer,
}: Parameters<typeof DetalleMensaje>[0] & { m: MensajeTanda }) {
  const d = m.datos;
  const pendiente = m.estado === "pendiente";
  const nombre = m.clienteNombre.split(" ")[0];
  // El último motivo es el del beneficio, que ya se muestra arriba en grande.
  const motivos = m.motivos.slice(0, -1);
  const datos = [
    { label: "Pedidos", valor: String(d.pedidos) },
    { label: "Gastó en total", valor: pesos(d.totalGastado) },
    { label: "Ticket promedio", valor: pesos(d.ticketPromedio) },
    d.favorito ? { label: "Su favorito", valor: d.favorito } : null,
    d.diaHabitual ? { label: "Suele pedir", valor: `los ${d.diaHabitual}` } : null,
    d.puntos != null ? { label: "Puntos", valor: String(d.puntos) } : null,
  ].filter((x): x is { label: string; valor: string } => !!x);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-7">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold", d.esVip ? "bg-ink text-white dark:text-[#191512]" : "bg-sand text-ink-2")}>
          {iniciales(m.clienteNombre)}
        </span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="truncate text-lg font-bold sm:text-xl">{m.clienteNombre}</Dialog.Title>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <EstadoRitmo m={m} />
            <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-medium text-ink-2">{SEGMENTO[m.segmento] ?? m.segmento}</span>
          </div>
        </div>
        {posicion && (
          <div className="hidden items-center gap-1 sm:flex">
            <Button variant="ghost" className="size-10 px-0" disabled={!onAnterior} onClick={() => onAnterior?.()} aria-label="Mensaje anterior">
              <ChevronLeft size={18} />
            </Button>
            <span className="min-w-14 text-center text-sm tabular-nums text-ink-3">{posicion.actual} de {posicion.total}</span>
            <Button variant="ghost" className="size-10 px-0" disabled={!onSiguiente} onClick={() => onSiguiente?.()} aria-label="Mensaje siguiente">
              <ChevronRight size={18} />
            </Button>
          </div>
        )}
        <Dialog.Close asChild>
          <Button variant="ghost" className="size-10 px-0" aria-label="Cerrar">
            <X size={20} />
          </Button>
        </Dialog.Close>
      </header>

      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6 px-5 py-6 sm:px-7">
          <section aria-labelledby="detalle-ritmo">
            <h3 id="detalle-ritmo" className="mb-3 text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">Su ritmo</h3>
            <BarraRitmo m={m} grande />
          </section>

          <section aria-labelledby="detalle-beneficio">
            <h3 id="detalle-beneficio" className="mb-3 text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">Beneficio</h3>
            <DecisionBeneficio m={m} grande />
            {m.motivos.at(-1) && <p className="mt-2 text-sm text-ink-2">{m.motivos.at(-1)}</p>}
          </section>

          {motivos.length > 0 && (
            <section aria-labelledby="detalle-porque">
              <h3 id="detalle-porque" className="mb-3 text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">Por qué este mensaje</h3>
              <ul className="space-y-2 text-sm text-ink-2">
                {motivos.map((t) => (
                  <li key={t} className="flex gap-2.5"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand" />{t}</li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="detalle-datos">
            <h3 id="detalle-datos" className="mb-3 text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">Su historia</h3>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {datos.map((x) => (
                <div key={x.label} className="rounded-2xl bg-surface px-3.5 py-3 ring-1 ring-line">
                  <dt className="text-[11px] font-medium text-ink-3">{x.label}</dt>
                  <dd className="mt-0.5 truncate font-semibold tabular-nums">{x.valor}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="border-t border-line bg-cream px-5 py-6 lg:border-t-0 lg:border-l" aria-label="Cómo le llega">
          <h3 className="mb-3 text-center text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">Así le llega</h3>
          <VistaPrevia mensaje={m} local={local} api={api} />
        </aside>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-paper px-5 py-4 sm:px-7">
        {pendiente ? (
          <>
            {m.errorEnvio && <p role="alert" className="w-full text-sm text-rose-700">{m.errorEnvio}. Probá de nuevo o mandalo desde tu WhatsApp.</p>}
            {api ? (
              <Button className="min-w-0 flex-1 sm:flex-none sm:px-8" disabled={enviando !== null || sinSaldo} onClick={() => onEnviar(m)}>
                <Send size={16} />
                {enviando === m.id ? "Enviando…" : sinSaldo ? "Sin mensajes" : `Enviar a ${nombre}`}
              </Button>
            ) : (
              <a className="btn btn-wa min-w-0 flex-1 whitespace-nowrap sm:flex-none sm:px-8" href={m.waMeUrl} target="_blank" rel="noreferrer" onClick={() => onAbrir(m)}>
                <MessageCircle size={16} />
                Abrir WhatsApp
              </a>
            )}
            {api && (
              <a className="btn btn-secondary" href={m.waMeUrl} target="_blank" rel="noreferrer" onClick={() => onAbrir(m)}>
                <MessageCircle size={16} />
                <span className="hidden sm:inline">Desde mi WhatsApp</span>
              </a>
            )}
            <Button variant="secondary" onClick={() => copiar(m.texto)} aria-label="Copiar texto">
              <Copy size={16} />
              <span className="hidden sm:inline">Copiar texto</span>
            </Button>
            <Button variant="ghost" className="text-rose-700 sm:ml-auto" onClick={() => onDescartar(m)}>
              <XCircle size={16} />
              No mandar
            </Button>
          </>
        ) : (
          <>
            <p className="inline-flex flex-1 items-center gap-2 text-sm text-ink-2">
              {m.estado === "enviado" ? <Check size={16} className="text-emerald-600" /> : <XCircle size={16} className="text-ink-3" />}
              {m.estado === "enviado" ? "Ya se le mandó" : "Quedó afuera de esta tanda"}
              {m.resultado && (
                <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                  <ShoppingBag size={13} />
                  Volvió · {pesos(m.resultado.total)}
                </span>
              )}
            </p>
            {(m.estado === "descartado" || (m.canalEnvio === "wa_me" && !m.resultado)) && (
              <Button variant="secondary" onClick={() => onDeshacer(m)}>
                <RotateCcw size={16} />
                {m.estado === "descartado" ? "Volver a la lista" : "No lo mandé"}
              </Button>
            )}
          </>
        )}
        {posicion && (
          <div className="flex w-full items-center justify-between sm:hidden">
            <Button variant="ghost" className="px-3" disabled={!onAnterior} onClick={() => onAnterior?.()}>
              <ChevronLeft size={16} />
              Anterior
            </Button>
            <span className="text-sm tabular-nums text-ink-3">{posicion.actual} de {posicion.total}</span>
            <Button variant="ghost" className="px-3" disabled={!onSiguiente} onClick={() => onSiguiente?.()}>
              Siguiente
              <ChevronRight size={16} />
            </Button>
          </div>
        )}
      </footer>
    </>
  );
}
