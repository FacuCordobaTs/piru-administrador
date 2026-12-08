import { apiLocal, datosLocal } from "./api";

/** Recompra por tandas: contratos de `/recompra-tandas` (backend/src/routes/recompra-tandas.ts). */
export type CanalTanda = "manual" | "api";

/** La audiencia de un punto de envío: cuántos clientes hay hoy y qué conviene. */
export interface AudienciaPunto {
  elegibles: number;
  recomendado: number;
  maximo: number;
  presupuestoSugerido: number;
  ticketPromedio: number;
}

/**
 * Un número desde el que puede salir una tanda. Con sucursales, cada una con WhatsApp propio es un
 * punto y su audiencia son los clientes que pidieron ahí; `local` reúne los pedidos sin sucursal y
 * `todo` es el local sin sucursales con número (toda la base).
 */
export interface PuntoEnvio {
  clave: string;
  alcance: "todo" | "local" | "sucursal";
  sucursalId: number | null;
  nombre: string;
  numero: string | null;
  canal: CanalTanda;
  /** null = se puede elegir. */
  motivo: "sin_numero" | "inactiva" | null;
  /** Su WhatsApp está vinculado: puede salir solo y tener piloto automático. */
  vinculado: boolean;
  preparacion: AudienciaPunto | null;
}

export interface PreparacionTandas {
  puntos: PuntoEnvio[];
  /** Hay más de un número disponible: primero se elige desde cuál se manda. */
  requiereSeleccion: boolean;
  conPuntos: boolean;
  localNombre: string;
  tieneTienda: boolean;
}

/** Desde qué número salió (o sale) una tanda. */
export interface EnvioTanda {
  alcance: PuntoEnvio["alcance"];
  sucursalId: number | null;
  nombre: string;
  numero: string | null;
}

/** Los puntos que se pueden elegir, con clientes para escribir hoy. */
export const puntosDisponibles = (prep: PreparacionTandas) =>
  prep.puntos.filter((p) => p.motivo == null && (p.preparacion?.elegibles ?? 0) > 0);

/** Total de clientes para escribir hoy, sumando todos los números. */
export const elegiblesTotales = (prep: PreparacionTandas) =>
  prep.puntos.reduce((s, p) => s + (p.motivo == null ? p.preparacion?.elegibles ?? 0 : 0), 0);

export interface ResumenTanda {
  id: number;
  canal: CanalTanda;
  /** La armó sola un piloto automático. */
  automaticaId: number | null;
  envio: EnvioTanda;
  createdAt: string;
  presupuesto: number;
  presupuestoAsignado: number;
  conPuntos: boolean;
  total: number;
  enviados: number;
  descartados: number;
  volvieron: number;
  ventas: number;
  nombres: string[];
}

export type TipoBeneficio = "ninguno" | "porcentaje" | "monto_fijo" | "envio_gratis" | "puntos";

export interface MensajeTanda {
  id: number;
  clienteId: number;
  clienteNombre: string;
  telefono: string;
  orden: number;
  segmento: string;
  angulo: string;
  texto: string;
  motivos: string[];
  datos: {
    pedidos: number;
    totalGastado: number;
    ticketPromedio: number;
    diasDesdeUltimo: number;
    cadenciaDias: number | null;
    diaHabitual: string | null;
    favorito: string | null;
    puntos: number | null;
    esVip: boolean;
    /** Por qué va sin beneficio; las tandas anteriores no lo traen. */
    sinBeneficio?: "sin_presupuesto" | "no_lo_necesita" | "presupuesto_agotado" | null;
  };
  beneficio: {
    tipo: TipoBeneficio;
    valor: number;
    etiqueta: string | null;
    costoMaximo: number;
    vigenciaHoras: number | null;
  };
  link: string;
  waMeUrl: string;
  plantilla: { cuerpo: string; imagenUrl: string | null; boton: string } | null;
  estado: "pendiente" | "enviado" | "descartado";
  canalEnvio: "wa_me" | "api" | "vinculado" | null;
  enviadoAt: string | null;
  errorEnvio: string | null;
  resultado: { total: number; at: string } | null;
}

export interface Tanda {
  id: number;
  canal: CanalTanda;
  envio: EnvioTanda;
  createdAt: string;
  cantidadPedida: number;
  presupuesto: number;
  presupuestoAsignado: number;
  conPuntos: boolean;
  /** WhatsApp del local vinculado (Ajustes → WhatsApp del local). null = no aplica a esta tanda. */
  vinculado: {
    /** false = la tanda sale desde otro número que el vinculado. */
    disponible: boolean;
    telefono: string | null;
    automatico: boolean;
    enviadosHoy: number;
    limiteDiario: number;
  } | null;
  mensajes: MensajeTanda[];
}

/** Mensajes de marketing para el envío automático: cada mensaje de la tanda usa uno. */
export interface PackMensajes {
  id: number;
  nombre: string;
  cantidad: number;
  precio: number;
}
export interface SaldoMensajes {
  disponibles: number;
  packs: PackMensajes[];
}

/** Piloto automático: N mensajes por día durante D días, armados y enviados solos. */
export interface DiaPiloto {
  fecha: string;
  momento: "pasado" | "hoy" | "futuro";
  enviados: number;
  total: number;
}
export interface Piloto {
  id: number;
  estado: "activa" | "pausada" | "terminada";
  porDia: number;
  dias: number;
  presupuestoPorDia: number;
  inicio: string;
  fin: string;
  envio: EnvioTanda;
  /** El WhatsApp de ese número sigue vinculado y conectado. */
  conectado: boolean;
  calendario: DiaPiloto[];
  enviados: number;
  pendientes: number;
  volvieron: number;
  ventas: number;
  /** Las tandas que armó, la más nueva primero. */
  tandas: number[];
}

/** Con qué idea arranca un mensaje (backend: `Angulo` en lib/recompra-tandas.ts). */
export type AnguloMensaje = "segunda" | "su_dia" | "a_tiempo" | "lo_de_siempre" | "vip" | "extranamos" | "novedad" | "puntos";

/** Dónde va el beneficio en un texto: se completa el día que sale con el beneficio real. */
export const MARCA_BENEFICIO = "{beneficio}";

/** Un mensaje del plan, antes de activarlo: lo que saldría y otras formas de decirlo. */
export interface MensajeVistaPrevia {
  clienteId: number;
  clienteNombre: string;
  segmento: string;
  angulo: AnguloMensaje;
  /** Sin el link, con `MARCA_BENEFICIO` donde va el beneficio. */
  texto: string;
  /** Etiqueta corta del beneficio estimado ("10% off · 48 hs"), o null. */
  beneficio: string | null;
  /** La línea que hoy reemplazaría la marca, o null si no lleva. */
  lineaBeneficio: string | null;
  imagenUrl: string | null;
  motivo: string | null;
  opciones: { angulo: AnguloMensaje; texto: string }[];
}
export interface VistaPreviaPiloto {
  inicio: string;
  localNombre: string;
  dias: { fecha: string; mensajes: MensajeVistaPrevia[] }[];
}
/** Lo que el dueño cambió de un mensaje de la vista previa. */
export type EdicionMensaje = { texto: string; angulo: AnguloMensaje };
/** Un mensaje de la vista previa: el día y el cliente (cada cliente aparece en un solo día). */
export const claveMensaje = (fecha: string, clienteId: number) => `${fecha}:${clienteId}`;
export type GuionPiloto = {
  inicio: string;
  dias: { clienteId: number; angulo: AnguloMensaje; texto: string }[][];
};

/** Los ritmos que se ofrecen de un toque (lib/recompra-automatica.ts en el backend). */
export const RITMOS = [
  { porDia: 10, dias: 14 },
  { porDia: 20, dias: 7 },
  { porDia: 30, dias: 5 },
] as const;
export const POR_DIA_MAXIMO = 30;
export const DIAS_MAXIMO = 30;

/** Los puntos que pueden tener piloto automático: su WhatsApp está vinculado. */
export const puntosVinculados = (prep: PreparacionTandas) =>
  prep.puntos.filter((p) => p.motivo == null && p.vinculado);

const ruta = (tanda: number, mensaje: number, accion: string) =>
  `/recompra-tandas/${tanda}/mensajes/${mensaje}/${accion}`;

export const tandasApi = {
  preparacion: () => datosLocal<PreparacionTandas>("/recompra-tandas/preparacion"),
  listar: () => datosLocal<ResumenTanda[]>("/recompra-tandas"),
  leer: (id: number) => datosLocal<Tanda>(`/recompra-tandas/${id}`),
  crear: (cantidad: number, presupuesto: number, punto: Pick<PuntoEnvio, "alcance" | "sucursalId">) =>
    datosLocal<Tanda>("/recompra-tandas", {
      method: "POST",
      body: { cantidad, presupuesto, alcance: punto.alcance, sucursalId: punto.sucursalId },
    }),
  mensajes: () => datosLocal<SaldoMensajes>("/recompra-tandas/mensajes"),
  /** Inicia el pago del pack en Mercado Pago; al volver, el panel abre `volver`. */
  comprarPack: (packId: number, volver: string) =>
    datosLocal<{ url_pago: string }>("/mensajes/recarga/checkout", { method: "POST", body: { packId, volver } }),
  cancelar: (id: number) => apiLocal<{ success: boolean }>(`/recompra-tandas/${id}`, { method: "DELETE" }),
  /** La tanda sale sola por el WhatsApp vinculado, con tope diario. */
  envioVinculado: (id: number, activar: boolean) =>
    datosLocal<Tanda>(`/recompra-tandas/${id}/${activar ? "enviar-vinculado" : "pausar-vinculado"}`, { method: "POST" }),
  automaticas: () => datosLocal<Piloto[]>("/recompra-tandas/automaticas"),
  vistaPreviaPiloto: (datos: { porDia: number; dias: number; presupuestoPorDia: number }, punto: Pick<PuntoEnvio, "alcance" | "sucursalId">) =>
    datosLocal<VistaPreviaPiloto>("/recompra-tandas/automaticas/vista-previa", {
      method: "POST",
      body: { ...datos, alcance: punto.alcance, sucursalId: punto.sucursalId },
    }),
  activarPiloto: (
    datos: { porDia: number; dias: number; presupuestoPorDia: number; guion?: GuionPiloto | null },
    punto: Pick<PuntoEnvio, "alcance" | "sucursalId">,
  ) =>
    datosLocal<Piloto[]>("/recompra-tandas/automaticas", {
      method: "POST",
      body: { ...datos, alcance: punto.alcance, sucursalId: punto.sucursalId },
    }),
  piloto: (id: number, accion: "pausar" | "reanudar" | "terminar") =>
    datosLocal<Piloto[]>(`/recompra-tandas/automaticas/${id}/${accion}`, { method: "POST" }),
  accion: (tanda: number, mensaje: number, accion: "abrir" | "deshacer" | "descartar" | "enviar") =>
    apiLocal<{ success: boolean; data: MensajeTanda }>(ruta(tanda, mensaje, accion), { method: "POST" }).then((r) => r.data),
};

export const fechaTanda = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));

/** Fecha `YYYY-MM-DD` de Argentina como Date (mediodía, para que no cambie de día). */
export const diaAr = (fecha: string) => new Date(`${fecha}T12:00:00-03:00`);
const formato = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o });
export const diaSemanaCorto = (fecha: string) => formato({ weekday: "narrow" }).format(diaAr(fecha));
export const diaDelMes = (fecha: string) => diaAr(fecha).getUTCDate();
export const fechaCorta = (fecha: string) => formato({ weekday: "short", day: "numeric", month: "short" }).format(diaAr(fecha)).replace(/\./g, "");
/** Hoy en Argentina, `YYYY-MM-DD`. */
export const hoyAr = () => formato({ year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).split("/").reverse().join("-");
/** Las fechas de un plan que arrancaría hoy (o mañana, de noche) con esos días. */
export function diasDesde(inicio: string, dias: number) {
  return Array.from({ length: dias }, (_, i) => new Date(diaAr(inicio).getTime() + i * 86400000).toISOString().slice(0, 10));
}
export function inicioSiActivoAhora() {
  const hora = Number(formato({ hour: "numeric", hour12: false }).format(new Date()));
  const hoy = hoyAr();
  return hora < 20 ? hoy : diasDesde(hoy, 2)[1];
}
