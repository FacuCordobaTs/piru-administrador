import { Gift, PiggyBank, Repeat, Wallet } from "lucide-react";
import type { MensajeTanda } from "../../lib/tandas";

/** El segmento de una persona (la lista de Clientes los nombra en plural). */
export const SEGMENTO: Record<string, string> = {
  nuevo: "Primer pedido",
  activo: "Habitual",
  vip: "VIP",
  en_riesgo: "Se está yendo",
  dormido: "Hace tiempo no viene",
  perdido: "Dejó de pedir",
};

export const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("") || "?";

/**
 * El porqué de un mensaje de tanda, a la vista: en qué punto de su propio ritmo está el cliente
 * (no los días sueltos: 37 días es "al día" para quien pide cada 46) y por qué lleva o no beneficio.
 * Las zonas repiten los umbrales de `backend/src/lib/clientes-rfm.ts` (1,5x · 3x · 6x su cadencia).
 */
export const ZONAS = [
  { desde: 0, hasta: 1.5, nombre: "Al día", color: "bg-emerald-500", texto: "text-emerald-700 dark:text-emerald-400", chip: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300" },
  { desde: 1.5, hasta: 3, nombre: "Atrasado", color: "bg-amber-400", texto: "text-amber-700 dark:text-amber-400", chip: "bg-amber-400/15 text-amber-800 dark:text-amber-300" },
  { desde: 3, hasta: 6, nombre: "Enfriándose", color: "bg-orange-500", texto: "text-orange-700 dark:text-orange-400", chip: "bg-orange-500/12 text-orange-800 dark:text-orange-300" },
  { desde: 6, hasta: 12, nombre: "Se fue", color: "bg-rose-500", texto: "text-rose-700 dark:text-rose-400", chip: "bg-rose-500/12 text-rose-800 dark:text-rose-300" },
] as const;

type Zona = (typeof ZONAS)[number];

export interface RitmoCliente {
  /** null: primer pedido, todavía sin ritmo propio. */
  ratio: number | null;
  zona: Zona | null;
  /** Posición del marcador en la barra (0..1): cada zona ocupa un cuarto. */
  posicion: number;
  frase: string;
}

export function ritmoDe(m: MensajeTanda): RitmoCliente {
  const { cadenciaDias: cadencia, diasDesdeUltimo: dias } = m.datos;
  if (!cadencia || m.segmento === "nuevo") {
    return { ratio: null, zona: null, posicion: 0, frase: `Hizo un solo pedido, hace ${dias} días` };
  }
  const ratio = dias / cadencia;
  const i = Math.max(0, ZONAS.findIndex((z) => ratio < z.hasta));
  const idx = ratio >= 6 ? 3 : i;
  const z = ZONAS[idx];
  const dentro = Math.min(1, (ratio - z.desde) / (z.hasta - z.desde));
  const frase = ratio < 1
    ? `Lleva ${dias} de sus ~${cadencia} días: todavía no le toca`
    : ratio < 1.5
      ? `Lleva ${dias} días y pide cada ~${cadencia}: le toca ahora`
      : `Lleva ${dias} días y pide cada ~${cadencia}: ${ratio.toLocaleString("es-AR", { maximumFractionDigits: 1 })} veces su ritmo`;
  return { ratio, zona: z, posicion: (idx + dentro) / ZONAS.length, frase };
}

export type Decision = { icono: typeof Gift; titulo: string; detalle: string; tono: "beneficio" | "neutro" | "aviso" };

/** Por qué lleva (o no) beneficio, en una línea que se entiende sin leer los motivos. */
export function decisionDe(m: MensajeTanda): Decision {
  if (m.beneficio.tipo !== "ninguno") {
    return { icono: Gift, titulo: m.beneficio.etiqueta ?? "Con beneficio", detalle: "Le hace falta un empujón para volver", tono: "beneficio" };
  }
  // Las tandas anteriores no guardan el motivo: se deduce del texto del porqué.
  const ultimo = m.motivos.at(-1) ?? "";
  const motivo = m.datos.sinBeneficio
    ?? (/elegiste no invertir|Sin bonus/.test(ultimo) ? "sin_presupuesto" : /presupuesto/.test(ultimo) ? "presupuesto_agotado" : "no_lo_necesita");
  if (motivo === "sin_presupuesto") {
    return { icono: Wallet, titulo: "Sin beneficio", detalle: "Elegiste no invertir en esta tanda", tono: "neutro" };
  }
  if (motivo === "presupuesto_agotado") {
    return { icono: PiggyBank, titulo: "Sin beneficio", detalle: "Le convenía uno, pero no alcanzó el presupuesto", tono: "aviso" };
  }
  return { icono: Repeat, titulo: "Sin beneficio", detalle: "Está en su ritmo: suele volver solo", tono: "neutro" };
}
