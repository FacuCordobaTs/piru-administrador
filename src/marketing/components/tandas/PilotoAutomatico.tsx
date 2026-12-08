import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowLeft, ArrowRight, MessageCircle, Minus, Pause, Play, Plus, ShoppingBag, Store, WifiOff, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button, Confirmar, cn } from "../ui";
import { pesos } from "../../lib/formato";
import {
  DIAS_MAXIMO,
  POR_DIA_MAXIMO,
  RITMOS,
  diaDelMes,
  diaSemanaCorto,
  diasDesde,
  fechaCorta,
  inicioSiActivoAhora,
  puntosVinculados,
  tandasApi,
  claveMensaje,
  type EdicionMensaje,
  type GuionPiloto,
  type Piloto,
  type PreparacionTandas,
  type PuntoEnvio,
  type VistaPreviaPiloto,
} from "../../lib/tandas";
import { RevisarMensajes } from "./RevisarMensajes";

/**
 * Piloto automático de Recompra: el dueño elige un ritmo (cuántos por día y cuántos días) y cuánto
 * invertir por día, y se olvida. Cada día se arma sola la tanda y sale por su WhatsApp vinculado.
 * Todo se entiende mirando: un calendario de casilleros que se van llenando.
 */

const redondear = (n: number) => Math.max(0, Math.round(n / 500) * 500);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const duracion = (dias: number) =>
  dias % 7 === 0 ? plural(dias / 7, "semana", "semanas") : plural(dias, "día", "días");

// ─── Activar ────────────────────────────────────────────────────────────────────────────────────

type Paso = "numero" | "ritmo" | "beneficios" | "mensajes";

export function ActivarPiloto({
  prep,
  pilotos = [],
  onListo,
  onCancelar,
}: {
  prep: PreparacionTandas;
  /** Los que ya existen: un número con uno en marcha no se ofrece. */
  pilotos?: Piloto[];
  onListo: (pilotos: Piloto[]) => void;
  onCancelar: () => void;
}) {
  const vinculados = puntosLibres(prep, pilotos);
  const elegir = vinculados.length > 1;
  const [punto, setPunto] = useState<PuntoEnvio | null>(elegir ? null : vinculados[0] ?? null);
  const [paso, setPaso] = useState<Paso>(elegir ? "numero" : "ritmo");
  const [porDia, setPorDia] = useState<number>(RITMOS[1].porDia);
  const [dias, setDias] = useState<number>(RITMOS[1].dias);
  const [aMedida, setAMedida] = useState(false);
  const [monto, setMonto] = useState<number | null>(null);
  const [activando, setActivando] = useState(false);
  // Los mensajes de cada día antes de activar: la vista previa y lo que el dueño cambió.
  const [vista, setVista] = useState<{ clave: string; datos: VistaPreviaPiloto } | null>(null);
  const [cargandoVista, setCargandoVista] = useState(false);
  const [ediciones, setEdiciones] = useState<Record<string, EdicionMensaje>>({});

  const aud = punto?.preparacion;
  const porMensaje = aud && aud.recomendado ? aud.presupuestoSugerido / aud.recomendado : 0;
  const sugerido = redondear(porMensaje * porDia);
  const presupuesto = monto ?? sugerido;
  const pasos: Paso[] = elegir ? ["numero", "ritmo", "beneficios", "mensajes"] : ["ritmo", "beneficios", "mensajes"];
  const indice = pasos.indexOf(paso);
  const fechas = diasDesde(inicioSiActivoAhora(), dias);

  const claveVista = `${punto?.clave}|${porDia}|${dias}|${presupuesto}`;

  async function verMensajes() {
    if (!punto) return;
    setPaso("mensajes");
    if (vista?.clave === claveVista) return;
    setCargandoVista(true);
    try {
      const datos = await tandasApi.vistaPreviaPiloto({ porDia, dias, presupuestoPorDia: presupuesto }, punto);
      setVista({ clave: claveVista, datos });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos armar los mensajes. Probá de nuevo.");
      setPaso("beneficios");
    } finally {
      setCargandoVista(false);
    }
  }

  /** Lo que se revisó, tal cual: el texto de cada mensaje (editado o el nuestro), día por día. */
  function guion(): GuionPiloto | null {
    if (!vista || vista.clave !== claveVista) return null;
    return {
      inicio: vista.datos.inicio,
      dias: vista.datos.dias.map((d) =>
        d.mensajes.map((m) => {
          const e = ediciones[claveMensaje(d.fecha, m.clienteId)];
          return { clienteId: m.clienteId, angulo: e?.angulo ?? m.angulo, texto: (e?.texto ?? m.texto).trim() };
        }),
      ),
    };
  }

  async function activar() {
    if (!punto) return;
    const g = guion();
    if (g?.dias.some((d) => d.some((m) => !m.texto))) {
      toast.error("Hay un mensaje vacío. Escribilo o elegí una idea antes de activar.");
      return;
    }
    setActivando(true);
    try {
      const pilotos = await tandasApi.activarPiloto({ porDia, dias, presupuestoPorDia: presupuesto, guion: g }, punto);
      toast.success("Piloto automático activado");
      onListo(pilotos);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos activarlo. Probá de nuevo.");
      setActivando(false);
    }
  }

  const atras = indice <= 0 ? onCancelar : () => setPaso(pasos[indice - 1]);

  return (
    <div className={cn("tanda-paso piloto-paso", paso === "mensajes" && "piloto-paso--ancho")}>
      <div className="mb-10 flex items-center justify-between">
        <Button variant="ghost" className="px-3" onClick={atras}>
          <ArrowLeft size={16} />
          {indice <= 0 ? "Cancelar" : "Atrás"}
        </Button>
        <span className="text-xs font-semibold tracking-[.12em] text-ink-3 uppercase">
          Paso {indice + 1} de {pasos.length}
        </span>
      </div>

      {paso === "numero" ? (
        <>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[2rem] sm:leading-tight">¿Desde qué WhatsApp?</h2>
          <ul aria-label="Números vinculados" className="mx-auto mt-8 grid max-w-md gap-3 text-left">
            {vinculados.map((p) => (
              <li key={p.clave}>
                <button
                  type="button"
                  className="tanda-punto"
                  onClick={() => {
                    setPunto(p);
                    setMonto(null);
                    setPaso("ritmo");
                  }}
                >
                  <Store size={18} className="shrink-0 text-ink-3" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.nombre}</span>
                    {p.numero && <span className="block text-xs text-ink-3 tabular-nums">{p.numero}</span>}
                  </span>
                  <ArrowRight size={16} className="shrink-0 text-ink-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : paso === "ritmo" ? (
        <>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[2rem] sm:leading-tight">Elegí el ritmo</h2>
          {elegir && punto && <p className="mt-3 text-sm font-medium text-ink-2">Desde {punto.nombre}</p>}

          <div role="radiogroup" aria-label="Ritmo" className="piloto-ritmos mt-8">
            {RITMOS.map((r) => {
              const activo = !aMedida && r.porDia === porDia && r.dias === dias;
              return (
                <button
                  key={`${r.porDia}-${r.dias}`}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  aria-label={`${r.porDia} por día durante ${duracion(r.dias)}`}
                  className={cn("piloto-ritmo", activo && "piloto-ritmo--activo")}
                  onClick={() => {
                    setAMedida(false);
                    setPorDia(r.porDia);
                    setDias(r.dias);
                  }}
                >
                  <span className="piloto-ritmo-numero">{r.porDia}</span>
                  <span className="text-xs font-medium text-ink-3">por día</span>
                  <MiniCalendario porDia={r.porDia} dias={r.dias} />
                  <span className="text-sm font-semibold">{duracion(r.dias)}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={aMedida}
              className={cn("piloto-ritmo piloto-ritmo--medida", aMedida && "piloto-ritmo--activo")}
              onClick={() => setAMedida(true)}
            >
              <span className="piloto-ritmo-numero text-ink-3">…</span>
              <span className="text-sm font-semibold">A tu medida</span>
            </button>
          </div>

          {aMedida && (
            <div className="piloto-medida mx-auto mt-6">
              <Contador etiqueta="por día" valor={porDia} min={1} max={POR_DIA_MAXIMO} onCambiar={setPorDia} />
              <span className="text-2xl font-light text-ink-3" aria-hidden>×</span>
              <Contador etiqueta={dias === 1 ? "día" : "días"} valor={dias} min={1} max={DIAS_MAXIMO} onCambiar={setDias} />
            </div>
          )}

          <Calendario fechas={fechas} porDia={porDia} className="mx-auto mt-8 max-w-md" />
          <p className="mt-5 text-lg font-semibold">
            <span className="tabular-nums">{porDia * dias}</span> clientes
            <span className="text-ink-3 font-medium"> · {fechaCorta(fechas[0])} → {fechaCorta(fechas[fechas.length - 1])}</span>
          </p>

          <Button className="mt-8 min-w-48" onClick={() => setPaso("beneficios")}>
            Seguir
            <ArrowRight size={16} />
          </Button>
        </>
      ) : paso === "beneficios" ? (
        <>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[2rem] sm:leading-tight">
            ¿Cuánto por día en {prep.conPuntos ? "beneficios" : "descuentos"}?
          </h2>

          <label className="tanda-monto mx-auto mt-10">
            <span className="sr-only">Monto por día</span>
            <span aria-hidden>$</span>
            <input
              inputMode="numeric"
              style={{ width: `${Math.max(1, (presupuesto ? presupuesto.toLocaleString("es-AR") : "0").length) + 0.4}ch` }}
              value={presupuesto ? presupuesto.toLocaleString("es-AR") : "0"}
              onChange={(e) => setMonto(Math.min(10_000_000, Number(e.target.value.replace(/\D/g, "")) || 0))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <p className="mt-2 text-sm font-medium text-ink-3">por día, como máximo</p>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {[
              { valor: 0, texto: "Sin beneficios" },
              ...(sugerido > 0 ? [{ valor: sugerido, texto: `${pesos(sugerido)} · sugerido` }] : []),
              ...(sugerido > 0 ? [{ valor: redondear(sugerido * 2), texto: pesos(redondear(sugerido * 2)) }] : []),
            ].map((o) => (
              <button
                key={o.valor}
                type="button"
                aria-pressed={presupuesto === o.valor}
                onClick={() => setMonto(o.valor)}
                className={cn("tanda-opcion", presupuesto === o.valor && "tanda-opcion--activa")}
              >
                {o.texto}
              </button>
            ))}
          </div>

          <dl className="tanda-costo mx-auto mt-8 max-w-md">
            <div>
              <dt>Ritmo</dt>
              <dd>{porDia} por día · {duracion(dias)}</dd>
            </div>
            <div>
              <dt>Desde</dt>
              <dd>{punto?.nombre}{punto?.numero ? ` · ${punto.numero}` : ""}</dd>
            </div>
            <div className="tanda-costo-total">
              <dt>En total</dt>
              <dd>{presupuesto ? `hasta ${pesos(presupuesto * dias)}` : "$0"}</dd>
            </div>
          </dl>

          <Button className="tanda-cta mt-10" onClick={() => void verMensajes()}>
            <MessageCircle size={18} />
            Ver los mensajes
          </Button>
          <p className="mt-3 text-sm text-ink-3">Antes de activarlo, revisás y cambiás lo que quieras.</p>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[2rem] sm:leading-tight">Así salen tus mensajes</h2>
          <p className="mx-auto mt-3 max-w-lg text-[15px] text-ink-2">
            Elegí un día y tocá cualquier mensaje para cambiarlo: escribilo a tu manera, elegí otra idea o pedí otra versión.
          </p>
          {cargandoVista || !vista ? (
            <div className="py-10" role="status">
              <div className="tanda-armando" aria-hidden>
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <p className="mt-6 text-sm font-medium text-ink-3">Escribiendo un mensaje para cada cliente…</p>
            </div>
          ) : (
            <RevisarMensajes
              vista={vista.datos}
              ediciones={ediciones}
              onEditar={(clave, e) =>
                setEdiciones((prev) => {
                  const nuevo = { ...prev };
                  if (e) nuevo[clave] = e;
                  else delete nuevo[clave];
                  return nuevo;
                })
              }
              pie={
                <Button className="tanda-cta" disabled={activando} onClick={activar}>
                  <Zap size={18} />
                  {activando ? "Activando…" : "Activar piloto automático"}
                </Button>
              }
            />
          )}
        </>
      )}
    </div>
  );
}

function Contador({
  etiqueta,
  valor,
  min,
  max,
  onCambiar,
}: {
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  onCambiar: (n: number) => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-3">
        <button type="button" className="tanda-mas-menos !size-11" aria-label={`Menos ${etiqueta}`} disabled={valor <= min} onClick={() => onCambiar(Math.max(min, valor - 1))}>
          <Minus size={18} />
        </button>
        <output aria-live="polite" aria-label={`${valor} ${etiqueta}`} className="min-w-[2ch] text-5xl font-extrabold tabular-nums tracking-tight">
          {valor}
        </output>
        <button type="button" className="tanda-mas-menos !size-11" aria-label={`Más ${etiqueta}`} disabled={valor >= max} onClick={() => onCambiar(Math.min(max, valor + 1))}>
          <Plus size={18} />
        </button>
      </div>
      <span className="mt-1 text-sm font-medium text-ink-3">{etiqueta}</span>
    </div>
  );
}

/** Casilleros chicos de un ritmo: uno por día, más llenos cuantos más mensajes por día. */
function MiniCalendario({ porDia, dias }: { porDia: number; dias: number }) {
  return (
    <span className="piloto-mini" aria-hidden style={{ "--llenado": porDia / POR_DIA_MAXIMO } as CSSProperties}>
      {Array.from({ length: dias }, (_, i) => <span key={i} />)}
    </span>
  );
}

/** El calendario del plan que se está por activar: un casillero por día. */
function Calendario({ fechas, porDia, className }: { fechas: string[]; porDia: number; className?: string }) {
  return (
    <ol aria-label="Días del plan" className={cn("piloto-dias", className)} style={{ "--columnas": Math.min(7, fechas.length) } as CSSProperties}>
      {fechas.map((f) => (
        <li key={f} className="piloto-dia piloto-dia--plan">
          <span className="piloto-dia-semana">{diaSemanaCorto(f)}</span>
          <span className="piloto-dia-numero">{diaDelMes(f)}</span>
          <span className="piloto-dia-cantidad">{porDia}</span>
        </li>
      ))}
    </ol>
  );
}

// ─── El plan en marcha ──────────────────────────────────────────────────────────────────────────

export function TarjetaPiloto({
  piloto: p,
  sucursales,
  onCambio,
  onAbrirTanda,
}: {
  piloto: Piloto;
  sucursales: boolean;
  onCambio: (pilotos: Piloto[]) => void;
  onAbrirTanda: (id: number) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [terminando, setTerminando] = useState(false);
  const total = p.porDia * p.dias;
  const desconectado = p.estado === "activa" && !p.conectado;
  const hoy = p.calendario.find((d) => d.momento === "hoy");
  const diaActual = p.calendario.findIndex((d) => d.momento === "hoy");

  async function hacer(accion: "pausar" | "reanudar" | "terminar") {
    setOcupado(true);
    try {
      onCambio(await tandasApi.piloto(p.id, accion));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos hacerlo. Probá de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  const estado = desconectado
    ? { texto: "WhatsApp desconectado", clase: "bg-rose-500/12 text-rose-700 dark:text-rose-300", punto: "bg-rose-500" }
    : p.estado === "activa"
      ? { texto: "Activo", clase: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300", punto: "bg-emerald-500 piloto-latido" }
      : p.estado === "pausada"
        ? { texto: "En pausa", clase: "bg-amber-400/15 text-amber-900 dark:text-amber-200", punto: "bg-amber-500" }
        : { texto: "Terminado", clase: "bg-sand text-ink-2", punto: "bg-ink-3" };

  return (
    <article className={cn("piloto-tarjeta", p.estado === "terminada" && "piloto-tarjeta--terminada")} aria-label="Piloto automático">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="piloto-icono" aria-hidden>
            <Zap size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight">Piloto automático</h2>
            <p className="text-sm text-ink-3">
              {p.porDia} por día · {duracion(p.dias)}
              {sucursales ? ` · ${p.envio.nombre}` : ""}
            </p>
          </div>
        </div>
        <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold", estado.clase)}>
          <span className={cn("size-2 rounded-full", estado.punto)} />
          {estado.texto}
        </span>
      </header>

      <ol aria-label="Días del piloto automático" className="piloto-dias mt-5" style={{ "--columnas": Math.min(7, p.dias) } as CSSProperties}>
        {p.calendario.map((d) => {
          const llenado = Math.min(1, d.enviados / p.porDia);
          return (
            <li
              key={d.fecha}
              className={cn(
                "piloto-dia",
                `piloto-dia--${d.momento}`,
                d.momento === "pasado" && d.enviados === 0 && "piloto-dia--vacio",
                p.estado !== "activa" && d.momento !== "pasado" && "piloto-dia--quieto",
              )}
              style={{ "--llenado": llenado } as CSSProperties}
              aria-label={`${fechaCorta(d.fecha)}: ${d.momento === "futuro" ? `${p.porDia} programados` : `${d.enviados} enviados`}`}
            >
              <span className="piloto-dia-semana">{diaSemanaCorto(d.fecha)}</span>
              <span className="piloto-dia-numero">{diaDelMes(d.fecha)}</span>
              <span className="piloto-dia-cantidad">{d.momento === "futuro" ? p.porDia : d.enviados}</span>
            </li>
          );
        })}
      </ol>

      <dl className="piloto-numeros mt-5">
        <div>
          <dt>Enviados</dt>
          <dd>
            {p.enviados}
            <span className="text-ink-3 text-base font-semibold"> / {total}</span>
          </dd>
        </div>
        <div>
          <dt>Volvieron</dt>
          <dd className={p.volvieron ? "text-emerald-700 dark:text-emerald-400" : ""}>{p.volvieron}</dd>
        </div>
        <div>
          <dt>Vendieron</dt>
          <dd className={p.ventas ? "text-emerald-700 dark:text-emerald-400" : ""}>{pesos(p.ventas)}</dd>
        </div>
      </dl>

      {desconectado && (
        <Link to="/dashboard/ajustes/whatsapp-local" className="piloto-aviso mt-4">
          <WifiOff size={16} className="shrink-0" />
          <span className="flex-1">Volvé a vincular tu WhatsApp para que siga saliendo</span>
          <ArrowRight size={16} className="shrink-0" />
        </Link>
      )}

      {p.estado !== "terminada" && (
        <footer className="mt-5 flex flex-wrap items-center gap-2">
          {p.estado === "activa" ? (
            <Button variant="secondary" className="min-h-10 px-4 text-sm" disabled={ocupado} onClick={() => void hacer("pausar")}>
              <Pause size={15} />
              Pausar
            </Button>
          ) : (
            <Button className="min-h-10 px-4 text-sm" disabled={ocupado} onClick={() => void hacer("reanudar")}>
              <Play size={15} />
              Reanudar
            </Button>
          )}
          <Button variant="ghost" className="min-h-10 px-3 text-sm" disabled={ocupado} onClick={() => setTerminando(true)}>
            Terminar
          </Button>
          {p.tandas.length > 0 && (
            <button type="button" className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink" onClick={() => onAbrirTanda(p.tandas[0])}>
              {hoy && diaActual >= 0 ? `Ver los de hoy · día ${diaActual + 1}` : "Ver los mensajes"}
              <ArrowRight size={15} />
            </button>
          )}
        </footer>
      )}
      {p.estado === "terminada" && p.volvieron > 0 && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <ShoppingBag size={15} />
          {plural(p.volvieron, "cliente volvió", "clientes volvieron")} a pedir
        </p>
      )}

      <Confirmar
        open={terminando}
        onOpenChange={setTerminando}
        title="¿Terminar el piloto automático?"
        text="No se arman más mensajes. Los que ya salieron siguen valiendo."
        confirmLabel="Terminar"
        onConfirm={() => hacer("terminar")}
      />
    </article>
  );
}

/** Los números vinculados que todavía no tienen un piloto automático en marcha. */
export function puntosLibres(prep: PreparacionTandas, pilotos: Piloto[]) {
  const enMarcha = pilotos.filter((p) => p.estado !== "terminada");
  return puntosVinculados(prep).filter(
    (pt) => !enMarcha.some((p) => p.envio.alcance === pt.alcance && p.envio.sucursalId === pt.sucursalId),
  );
}

/** Los números (sucursales) que podrían mandar pero no tienen el WhatsApp vinculado. */
const puntosSinVincular = (prep: PreparacionTandas) => prep.puntos.filter((p) => p.motivo == null && !p.vinculado);

/**
 * Invitación a activarlo. Con un número vinculado libre, lleva al asistente; si no queda ninguno
 * pero hay sucursales sin vincular (vinculaste una de dos), lleva a vincular las que faltan.
 */
export function InvitacionPiloto({ prep, pilotos = [], onActivar }: { prep: PreparacionTandas; pilotos?: Piloto[]; onActivar: () => void }) {
  const libres = puntosLibres(prep, pilotos);
  const faltan = puntosSinVincular(prep);
  if (!libres.length && !faltan.length) return null;
  const puede = libres.length > 0;
  const varias = prep.puntos.some((p) => p.alcance === "sucursal");
  const contenido = (
    <>
      <span className="piloto-icono" aria-hidden>
        <Zap size={20} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-bold">Piloto automático</span>
        <span className="block text-sm text-ink-3">
          {puede
            ? varias && libres.length === 1 && pilotos.some((p) => p.estado !== "terminada")
              ? `Sumá ${libres[0].nombre}: elegí un ritmo y salen solos.`
              : "Elegí un ritmo y los mensajes salen solos, todos los días."
            : varias
              ? `Vinculá el WhatsApp de ${faltan.map((p) => p.nombre).join(" y ")} y sus mensajes también salen solos.`
              : "Vinculá tu WhatsApp y los mensajes salen solos."}
        </span>
      </span>
      <span className="piloto-invitacion-accion">
        {puede ? "Activar" : "Vincular"}
        <ArrowRight size={15} />
      </span>
    </>
  );
  return puede ? (
    <button type="button" className="piloto-invitacion" onClick={onActivar}>
      {contenido}
    </button>
  ) : (
    <Link to="/dashboard/ajustes/whatsapp-local" className="piloto-invitacion">
      {contenido}
    </Link>
  );
}
