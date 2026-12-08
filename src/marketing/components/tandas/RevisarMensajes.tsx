import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { ChevronLeft, ChevronRight, Gift, Link2, Pencil, RotateCcw, Shuffle, SmilePlus, Sparkles, X } from "lucide-react";
import { cn } from "../ui";
import { PortalMarketing } from "../portal";
import {
  MARCA_BENEFICIO,
  claveMensaje,
  diaDelMes,
  fechaCorta,
  type AnguloMensaje,
  type EdicionMensaje as Edicion,
  type MensajeVistaPrevia,
  type VistaPreviaPiloto,
} from "../../lib/tandas";
import { SEGMENTO, iniciales } from "./ritmoCliente";

/**
 * Antes de activar el piloto automático: los mensajes de cada día, a la vista y editables. Se elige
 * un día, se toca un mensaje y se cambia como quiera: escribiéndolo, eligiendo otra idea o pidiendo
 * otra versión. El beneficio va marcado con `{beneficio}` y se completa con el real el día que sale.
 */

const ANGULO: Record<AnguloMensaje, { nombre: string; emoji: string }> = {
  segunda: { nombre: "Segunda compra", emoji: "🤝" },
  su_dia: { nombre: "Es su día", emoji: "📅" },
  a_tiempo: { nombre: "Ya le toca", emoji: "⏰" },
  lo_de_siempre: { nombre: "Lo de siempre", emoji: "🔁" },
  vip: { nombre: "Agradecerle", emoji: "💛" },
  extranamos: { nombre: "Lo extrañamos", emoji: "👋" },
  novedad: { nombre: "Algo nuevo", emoji: "✨" },
  puntos: { nombre: "Sus puntos", emoji: "⭐" },
};

const SIN_EMOJIS = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}]|️|‍/gu;
const quitarEmojis = (t: string) =>
  t.replace(SIN_EMOJIS, "").replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/ +([!?.,])/g, "$1").trim();
const tieneEmojis = (t: string) => /\p{Extended_Pictographic}/u.test(t);

/** Lo mismo que hace el backend (`conBeneficio`): sin la marca, el beneficio va antes del cierre. */
function partesConBeneficio(texto: string, linea: string | null): { partes: (string | { beneficio: string })[]; agregado: boolean } {
  if (texto.includes(MARCA_BENEFICIO)) {
    const trozos = texto.split(MARCA_BENEFICIO);
    return { partes: trozos.flatMap((t, i) => (i === 0 ? [t] : linea ? [{ beneficio: linea }, t] : [t])), agregado: false };
  }
  if (!linea) return { partes: [texto], agregado: false };
  const parrafos = texto.trim().split(/\n{2,}/);
  if (parrafos.length < 2) return { partes: [`${texto.trim()}\n\n`, { beneficio: linea }], agregado: true };
  return {
    partes: [`${parrafos.slice(0, -1).join("\n\n")}\n\n`, { beneficio: linea }, `\n\n${parrafos[parrafos.length - 1]}`],
    agregado: true,
  };
}

/** Una línea para la lista: sin el saludo ni la marca, como se lee de un vistazo. */
/** Sin el saludo del principio ("¡Hola Martina! 👋"): un primer párrafo corto y sin el beneficio. */
const sinSaludo = (texto: string) => {
  const corte = texto.indexOf("\n\n");
  const primero = corte < 0 ? "" : texto.slice(0, corte);
  return primero && primero.length <= 40 && !primero.includes(MARCA_BENEFICIO) ? texto.slice(corte + 2) : texto;
};

const resumen = (texto: string, linea: string | null) =>
  sinSaludo(texto).split(MARCA_BENEFICIO).join(linea ? "🎁" : "").replace(/\s*\n+\s*/g, " ").trim();

/** El texto vigente de un mensaje (editado o el original). */
const vigente = (m: MensajeVistaPrevia, e?: Edicion) => e ?? { texto: m.texto, angulo: m.angulo };

// ─── Pantalla ───────────────────────────────────────────────────────────────────────────────────

export function RevisarMensajes({
  vista,
  ediciones,
  onEditar,
  pie,
}: {
  vista: VistaPreviaPiloto;
  ediciones: Record<string, Edicion>;
  onEditar: (clave: string, e: Edicion | null) => void;
  /** El llamado a activar, al pie fijo. */
  pie: ReactNode;
}) {
  const conMensajes = vista.dias.filter((d) => d.mensajes.length > 0);
  const [fecha, setFecha] = useState(conMensajes[0]?.fecha ?? vista.dias[0]?.fecha);
  const [abierto, setAbierto] = useState<number | null>(null);
  // Lo que ya abriste, para que la tira de días muestre cuánto revisaste de cada uno.
  const [vistos, setVistos] = useState<Set<string>>(() =>
    new Set(conMensajes[0] ? [claveMensaje(conMensajes[0].fecha, conMensajes[0].mensajes[0].clienteId)] : []),
  );
  const grande = useEsGrande();
  const marcar = (f: string, id: number | undefined) =>
    id != null && setVistos((v) => (v.has(claveMensaje(f, id)) ? v : new Set(v).add(claveMensaje(f, id))));
  const dia = vista.dias.find((d) => d.fecha === fecha) ?? vista.dias[0];
  const total = vista.dias.reduce((s, d) => s + d.mensajes.length, 0);
  const editados = vista.dias.reduce(
    (s, d) => s + d.mensajes.filter((m) => ediciones[claveMensaje(d.fecha, m.clienteId)]).length,
    0,
  );

  // En pantalla grande siempre hay uno abierto al lado; en el celular se abre en una hoja.
  const seleccionado = abierto ?? (grande ? dia?.mensajes[0]?.clienteId ?? null : null);
  const indice = dia ? dia.mensajes.findIndex((m) => m.clienteId === seleccionado) : -1;
  const actual = indice >= 0 ? dia.mensajes[indice] : null;

  const abrir = (id: number) => {
    setAbierto(id);
    if (dia) marcar(dia.fecha, id);
  };
  const irA = (i: number) => dia && abrir(dia.mensajes[(i + dia.mensajes.length) % dia.mensajes.length].clienteId);

  if (!total) {
    return (
      <div className="revisar-vacio">
        <p className="text-lg font-semibold">Hoy no hay clientes para escribirles</p>
        <p className="mt-1 text-sm text-ink-3">
          Todos pidieron hace poco o ya recibieron un mensaje. El piloto los suma solo cuando les toque.
        </p>
        <div className="mt-8">{pie}</div>
      </div>
    );
  }

  return (
    <div className="revisar">
      <ol className="revisar-dias" aria-label="Días del plan">
        {vista.dias.map((d, i) => {
          const editadosDia = d.mensajes.filter((m) => ediciones[claveMensaje(d.fecha, m.clienteId)]).length;
          const vistosDia = d.mensajes.filter((m) => vistos.has(claveMensaje(d.fecha, m.clienteId))).length;
          return (
            <li key={d.fecha}>
              <button
                type="button"
                aria-pressed={d.fecha === fecha}
                disabled={!d.mensajes.length}
                className={cn("revisar-dia", d.fecha === fecha && "revisar-dia--activo")}
                style={{ "--visto": d.mensajes.length ? vistosDia / d.mensajes.length : 0, animationDelay: `${Math.min(i, 14) * 25}ms` } as CSSProperties}
                onClick={() => {
                  setFecha(d.fecha);
                  setAbierto(null);
                  if (grande) marcar(d.fecha, d.mensajes[0]?.clienteId);
                }}
              >
                <span className="revisar-dia-semana">{diaSemana(d.fecha)}</span>
                <span className="revisar-dia-numero">{diaDelMes(d.fecha)}</span>
                <span className="revisar-dia-cantidad">{d.mensajes.length || "—"}</span>
                {editadosDia > 0 && <span className="revisar-dia-editado" aria-label={`${editadosDia} editados`} />}
              </button>
            </li>
          );
        })}
      </ol>

      {dia && (
        <div className="revisar-cuerpo">
          <section aria-label={`Mensajes del ${fechaCorta(dia.fecha)}`} className="min-w-0">
            <header className="mb-3 flex items-baseline justify-between gap-3 px-1">
              <h3 className="text-base font-bold">{fechaLarga(dia.fecha)}</h3>
              <span className="text-sm text-ink-3">
                {dia.mensajes.length} {dia.mensajes.length === 1 ? "mensaje" : "mensajes"}
              </span>
            </header>
            {dia.mensajes.length ? (
              <ul className="revisar-lista">
                {dia.mensajes.map((m, i) => {
                  const clave = claveMensaje(dia.fecha, m.clienteId);
                  const e = vigente(m, ediciones[clave]);
                  return (
                    <li key={m.clienteId} style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                      <button
                        type="button"
                        className={cn("revisar-item", seleccionado === m.clienteId && "revisar-item--activo")}
                        aria-current={seleccionado === m.clienteId}
                        onClick={() => abrir(m.clienteId)}
                      >
                        <Avatar nombre={m.clienteNombre} segmento={m.segmento} />
                        <span className="min-w-0 flex-1 text-left">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="truncate font-semibold">{m.clienteNombre}</span>
                            {ediciones[clave] && <span className="revisar-etiqueta revisar-etiqueta--editado"><Pencil size={10} /> Tuyo</span>}
                          </span>
                          <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-2">{resumen(e.texto, m.lineaBeneficio)}</span>
                          <span className="mt-1.5 flex flex-wrap gap-1.5">
                            <span className="revisar-etiqueta">{ANGULO[e.angulo].emoji} {ANGULO[e.angulo].nombre}</span>
                            {m.beneficio && <span className="revisar-etiqueta revisar-etiqueta--beneficio"><Gift size={11} /> {m.beneficio}</span>}
                          </span>
                        </span>
                        <ChevronRight size={18} className="mt-3 shrink-0 text-ink-3 lg:hidden" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="revisar-vacio-dia">Ese día se completa con los clientes a los que les toque.</p>
            )}
            {vista.dias.some((d) => d.mensajes.length < (vista.dias[0]?.mensajes.length ?? 0)) && (
              <p className="mt-4 px-1 text-xs text-ink-3">
                Los días más cortos se completan solos con los clientes a los que les vaya tocando.
              </p>
            )}
          </section>

          {grande && actual && (
            <aside className="revisar-panel" aria-label={`Mensaje para ${actual.clienteNombre}`}>
              <Editor
                key={claveMensaje(dia.fecha, actual.clienteId)}
                m={actual}
                local={vista.localNombre}
                edicion={ediciones[claveMensaje(dia.fecha, actual.clienteId)]}
                onEditar={(e) => onEditar(claveMensaje(dia.fecha, actual.clienteId), e)}
                posicion={{ actual: indice + 1, total: dia.mensajes.length }}
                onAnterior={() => irA(indice - 1)}
                onSiguiente={() => irA(indice + 1)}
              />
            </aside>
          )}
        </div>
      )}

      {!grande && dia && (
        <Dialog.Root open={actual != null} onOpenChange={(o) => !o && setAbierto(null)}>
          <PortalMarketing>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm" />
            <Dialog.Content aria-describedby={undefined} className="revisar-hoja">
              <Dialog.Title className="sr-only">{actual ? `Mensaje para ${actual.clienteNombre}` : "Mensaje"}</Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="revisar-cerrar" aria-label="Cerrar">
                  <X size={18} />
                </button>
              </Dialog.Close>
              {actual && (
                <Editor
                  key={claveMensaje(dia.fecha, actual.clienteId)}
                  m={actual}
                  local={vista.localNombre}
                  edicion={ediciones[claveMensaje(dia.fecha, actual.clienteId)]}
                  onEditar={(e) => onEditar(claveMensaje(dia.fecha, actual.clienteId), e)}
                  posicion={{ actual: indice + 1, total: dia.mensajes.length }}
                  onAnterior={() => irA(indice - 1)}
                  onSiguiente={() => irA(indice + 1)}
                />
              )}
            </Dialog.Content>
          </PortalMarketing>
        </Dialog.Root>
      )}

      <div className="revisar-pie">
        <p className="revisar-pie-texto">
          <span className="font-bold tabular-nums">{total}</span> mensajes
          {editados > 0 && (
            <>
              <span className="text-ink-3"> · </span>
              <span className="font-semibold text-brand-deep">
                {editados} {editados === 1 ? "escrito por vos" : "escritos por vos"}
              </span>
            </>
          )}
        </p>
        {pie}
      </div>
    </div>
  );
}

// ─── Un mensaje ─────────────────────────────────────────────────────────────────────────────────

function Editor({
  m,
  local,
  edicion,
  onEditar,
  posicion,
  onAnterior,
  onSiguiente,
}: {
  m: MensajeVistaPrevia;
  local: string;
  edicion: Edicion | undefined;
  onEditar: (e: Edicion | null) => void;
  posicion: { actual: number; total: number };
  onAnterior: () => void;
  onSiguiente: () => void;
}) {
  const { texto, angulo } = vigente(m, edicion);
  const area = useRef<HTMLTextAreaElement>(null);
  const [destello, setDestello] = useState(0);
  const ideas = useMemo(() => [{ angulo: m.angulo, texto: m.texto }, ...m.opciones], [m]);
  const idea = ideas.findIndex((o) => o.texto === texto);
  const sinMarca = m.lineaBeneficio != null && !texto.includes(MARCA_BENEFICIO);

  const poner = (e: Edicion) => {
    onEditar(e.texto === m.texto && e.angulo === m.angulo ? null : e);
    setDestello((n) => n + 1);
  };
  const otraVersion = () => poner(ideas[(Math.max(0, idea) + 1) % ideas.length]);
  const insertarBeneficio = () => {
    const el = area.current;
    const desde = el?.selectionStart ?? texto.length;
    const hasta = el?.selectionEnd ?? texto.length;
    const antes = texto.slice(0, desde);
    const espacio = antes && !/\s$/.test(antes) ? " " : "";
    onEditar({ texto: `${antes}${espacio}${MARCA_BENEFICIO}${texto.slice(hasta)}`, angulo });
    requestAnimationFrame(() => {
      const pos = desde + espacio.length + MARCA_BENEFICIO.length;
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  // El textarea crece con el texto.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [texto]);

  return (
    <div
      className="revisar-editor"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLElement && e.target.closest("textarea,input")) return;
        if (e.key === "ArrowRight") onSiguiente();
        if (e.key === "ArrowLeft") onAnterior();
      }}
    >
      <header className="flex items-center gap-3">
        <Avatar nombre={m.clienteNombre} segmento={m.segmento} grande />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold leading-tight">{m.clienteNombre}</p>
          <p className="truncate text-xs text-ink-3">{SEGMENTO[m.segmento] ?? m.segmento}{m.motivo ? ` · ${m.motivo}` : ""}</p>
        </div>
        {posicion.total > 1 && (
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className="revisar-flecha" aria-label="Mensaje anterior" onClick={onAnterior}>
              <ChevronLeft size={18} />
            </button>
            <span className="min-w-[3.2rem] text-center text-xs font-semibold tabular-nums text-ink-3">
              {posicion.actual} de {posicion.total}
            </span>
            <button type="button" className="revisar-flecha" aria-label="Mensaje siguiente" onClick={onSiguiente}>
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </header>

      <div className="revisar-chat" key={destello}>
        <div className="revisar-burbuja">
          {m.imagenUrl && angulo === m.angulo && (
            <img src={m.imagenUrl} alt="" className="mb-1.5 aspect-[1.91/1] w-full rounded-md object-cover" />
          )}
          <p className="whitespace-pre-line">
            <TextoConBeneficio texto={texto.trim() || "…"} linea={m.lineaBeneficio} />
            {"\n"}
            <span className="inline-flex items-center gap-1 text-[#027EB5] underline decoration-[#027EB5]/40">
              <Link2 size={12} aria-hidden /> su link para pedir
            </span>
          </p>
          <p className="mt-1 text-right text-[10px] text-[#667781]">10:30</p>
        </div>
        <p className="revisar-chat-nota">Así le llega a {m.clienteNombre.split(" ")[0]} · desde {local}</p>
      </div>

      <div className="revisar-escribir">
        <label htmlFor="revisar-texto" className="sr-only">Texto del mensaje</label>
        <textarea
          id="revisar-texto"
          ref={area}
          value={texto}
          maxLength={1200}
          spellCheck
          onChange={(e) => onEditar({ texto: e.target.value, angulo })}
          className="revisar-textarea"
        />
        <div className="revisar-herramientas">
          <button type="button" className="revisar-herramienta revisar-herramienta--magia" onClick={otraVersion}>
            <Shuffle size={15} /> Otra versión
          </button>
          {sinMarca && (
            <button type="button" className="revisar-herramienta" onClick={insertarBeneficio}>
              <Gift size={15} /> Poner el beneficio acá
            </button>
          )}
          {tieneEmojis(texto) ? (
            <button type="button" className="revisar-herramienta" onClick={() => onEditar({ texto: quitarEmojis(texto), angulo })}>
              <SmilePlus size={15} /> Sin emojis
            </button>
          ) : null}
          {edicion && (
            <button type="button" className="revisar-herramienta" onClick={() => poner({ texto: m.texto, angulo: m.angulo })}>
              <RotateCcw size={15} /> Original
            </button>
          )}
        </div>
        {m.lineaBeneficio && (
          <p className="revisar-ayuda">
            <Gift size={13} className="mt-0.5 shrink-0" />
            <span>
              <code>{MARCA_BENEFICIO}</code> se cambia por el beneficio que le toque ese día
              {m.beneficio ? ` (hoy sería ${m.beneficio})` : ""}.
              {sinMarca ? " Si lo sacás, lo sumamos antes del cierre." : ""}
            </span>
          </p>
        )}
        {!texto.trim() && <p className="mt-2 text-sm font-semibold text-rose-600">Escribí algo o elegí una idea: el mensaje no puede ir vacío.</p>}
      </div>

      <div className="mt-6">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold tracking-[.1em] text-ink-3 uppercase">
          <Sparkles size={13} /> Otras ideas para {m.clienteNombre.split(" ")[0]}
        </p>
        <ul className="revisar-ideas">
          {ideas.map((o, i) => {
            const activa = o.texto === texto;
            return (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={activa}
                  className={cn("revisar-idea", activa && "revisar-idea--activa")}
                  onClick={() => poner(o)}
                >
                  <span className="revisar-idea-angulo">
                    {ANGULO[o.angulo].emoji} {i === 0 ? "La nuestra" : ANGULO[o.angulo].nombre}
                  </span>
                  <span className="line-clamp-3 text-[13px] leading-snug">{resumen(o.texto, m.lineaBeneficio)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function TextoConBeneficio({ texto, linea }: { texto: string; linea: string | null }) {
  const { partes, agregado } = partesConBeneficio(texto, linea);
  return (
    <>
      {partes.map((p, i) =>
        typeof p === "string" ? (
          p
        ) : (
          <mark key={i} className={cn("revisar-marca", agregado && "revisar-marca--agregada")} title="Se completa con el beneficio del día">
            {p.beneficio}
          </mark>
        ),
      )}
    </>
  );
}

function Avatar({ nombre, segmento, grande }: { nombre: string; segmento: string; grande?: boolean }) {
  return (
    <span className={cn("revisar-avatar", `revisar-avatar--${segmento}`, grande && "revisar-avatar--grande")} aria-hidden>
      {iniciales(nombre)}
    </span>
  );
}

const formato = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o });
const mayuscula = (t: string) => t.charAt(0).toLocaleUpperCase("es-AR") + t.slice(1);
/** "Viernes 4 de diciembre". */
const fechaLarga = (fecha: string) =>
  mayuscula(formato({ weekday: "long", day: "numeric", month: "long" }).format(new Date(`${fecha}T12:00:00-03:00`)).replace(",", ""));
/** "vie". */
const diaSemana = (fecha: string) => formato({ weekday: "short" }).format(new Date(`${fecha}T12:00:00-03:00`)).replace(/[.,]/g, "");

function useEsGrande() {
  const consulta = "(min-width: 1024px)";
  const [grande, setGrande] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const cambio = () => setGrande(mq.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return grande;
}

