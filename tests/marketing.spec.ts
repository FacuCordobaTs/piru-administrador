import { expect, test, type Page } from "@playwright/test";
const local = (id: number, nombre: string) => ({
  restauranteId: id,
  nombre,
  username: nombre.toLowerCase(),
  imagenUrl: null,
  colorPrimario: null,
  baseTienda: `https://my.piru.app/${nombre.toLowerCase()}/`,
  whatsappConectado: false,
  recompraActiva: true,
  diasFlojosActivo: true,
  puntosActivo: true,
  crecimientoActivo: true,
  codigosDescuentoActivo: true,
  suscripcion: { estado: "active", montoMensual: 10000 },
  ventas30d: 13500,
  ventas30dAnterior: 10000,
  pedidos30d: 2,
  clientesNuevos30d: 1,
  ventasSemanales: [0, 1000, 2000, 1000, 4000, 3000, 5000, 5000],
  diaMasFlojo: { diaSemana: 2, nombre: "Martes" },
  mensajesParaHoy: 1,
});
const config = {
  restauranteId: 1,
  estado: "activa",
  modo: "manual",
  automaticoDisponible: false,
  cupoDiario: 20,
  toqueHasta: 3,
  diasToque2: 7,
  diasToque3: 7,
  porcentajeControl: 0,
  ultimoDrenajeDia: null,
  avisoSinSaldoAt: null,
};
const estado = {
  activa: true,
  config,
  campana: {
    enviadosHoy: 0,
    totalEnviados: 0,
    volvieron: 0,
    controlVolvieron: 0,
  },
  programaciones: [],
  plan: { totalDetectados: 1 },
};
const metricas = {
  ingresos: {
    mensual: 13500,
    historico: 13500,
    mensualManual: 1000,
    mensualWeb: 12500,
  },
  pedidos: {
    mensuales: 2,
    mensualesPagados: 2,
    mensualesManual: 1,
    mensualesWeb: 1,
    historicos: 2,
  },
  desgloseMetodoPago: [{ metodoPago: "efectivo", total: 13500 }],
  topProductos: [
    { productoId: 1, nombre: "Hamburguesa", cantidad: 2, totalVendido: 13500 },
  ],
};
const growth = {
  metricas: {
    ventas: 13500,
    pedidos: 1,
    inversionManual: 1000,
    retorno: 12500,
    sesiones: 2,
  },
  campanas: [
    {
      id: 1,
      nombre: "Historia martes",
      metricas: { ventas: 13500, pedidos: 1, sesiones: 2, inversionManual: 1000, retorno: 12500 },
    },
  ],
  oportunidades: {},
  funnel: {},
  recompra: {},
  incremental: {},
};
const campana = {
  id: 1,
  slug: "historia-martes",
  nombre: "Historia martes",
  tipo: "adquisicion",
  estado: "activa",
  categoria: "historias_instagram",
  destinoTipo: "tienda",
  productoId: null,
  carritoRep: null,
  descuentoProductoPorcentaje: 0,
  limiteUsos: null,
  inversionManual: 1000,
  fechaInicio: null,
  fechaFin: null,
};
const cliente = {
  id: 1,
  nombre: "Ana",
  telefono: "5491112345678",
  puntos: 100,
  totalGastado: 13500,
  cantidadPedidos: 2,
  segmento: "dormido",
  ultimoPedidoAt: new Date().toISOString(),
  pedidos: [],
  productosTop: [{ nombre: "Hamburguesa", cantidad: 2 }],
  campanasParticipadas: [],
  cuponesUsados: [],
};
const now = new Date(Date.now() - 3600000).toISOString();
// El día de Argentina, como lo calcula la app: con el de UTC, de 21 a 24 la cola quedaba "para mañana".
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
}).format(new Date());
const candidato = {
  clienteId: 1,
  nombre: "Ana",
  telefono: "5491112345678",
  segmento: "dormido",
  diasDesdeUltimo: 45,
  totalGastado: 13500,
  ticketPromedio: 6750,
  cantidadPedidos: 2,
  toquesDesdeUltimoPedido: 0,
  proximoNivel: 1,
  horarioSugerido: "Martes 18:00 hs",
  dueDate: now,
  elegible: true,
  motivo: "Pidió 3 veces un martes",
  pedidosDia: 3,
};
const hace = (dias: number) => new Date(Date.now() - dias * 86400000).toISOString();
const diaArgentina = (s: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(s));
const pedido = (id: number, dias: number, extra: Record<string, unknown> = {}) => ({
  id,
  total: "6750",
  createdAt: hace(dias),
  tipo: "delivery",
  items: [{ nombreProducto: "Hamburguesa", cantidad: 1, precioUnitario: "6750" }],
  ...extra,
});
// Ana llegó por la historia hace 40 días y después volvió sola; Beto pidió ayer en la otra
// sucursal, con un cupón.
const clientes = [
  {
    ...cliente,
    direccion: "Mitre 123",
    ultimoPedidoAt: hace(2),
    fuenteAdquisicion: "campana",
    campanaAdquisicion: { id: 1, nombre: "Historia martes", slug: "historia-martes" },
    primeraCompra: { pedidoId: 11, fecha: hace(40), revenue: 6750 },
    campanasParticipadas: [
      {
        id: 1,
        nombre: "Historia martes",
        slug: "historia-martes",
        pedidos: 1,
        revenueAtribuido: 6750,
        primeraInteraccion: hace(40),
        ultimaInteraccion: hace(40),
      },
    ],
    pedidos: [
      pedido(12, 2, { sucursalId: 1, esOrganico: true }),
      pedido(11, 40, { sucursalId: 1, campanaId: 1 }),
    ],
  },
  {
    id: 2,
    nombre: "Beto",
    telefono: "5491187654321",
    direccion: null,
    puntos: 0,
    totalGastado: 6750,
    cantidadPedidos: 1,
    segmento: "activo",
    ultimoPedidoAt: hace(1),
    fuenteAdquisicion: "organico",
    productosTop: [],
    campanasParticipadas: [],
    cuponesUsados: [
      {
        id: 7,
        codigo: "PRIMAVERA",
        tipo: "porcentaje",
        valor: 15,
        usos: 1,
        facturacion: 6750,
        montoDescontado: 1012,
        ultimoUsoAt: hace(1),
      },
    ],
    pedidos: [pedido(21, 1, { sucursalId: 2, esOrganico: true, codigoDescuentoId: 7 })],
  },
];
const cupones = [
  {
    id: 7,
    restauranteId: 1,
    codigo: "PRIMAVERA",
    tipo: "porcentaje",
    valor: "15.00",
    limiteUsos: null as number | null,
    usosActuales: 3,
    montoMinimo: "0.00",
    fechaInicio: hace(14) as string | null,
    fechaFin: null as string | null,
    activo: true,
    generadoAutomaticamente: false,
    createdAt: hace(15),
  },
  {
    id: 8,
    restauranteId: 1,
    codigo: "INVIERNO",
    tipo: "monto_fijo",
    valor: "2000.00",
    limiteUsos: 10,
    usosActuales: 10,
    montoMinimo: "5000.00",
    fechaInicio: null,
    fechaFin: hace(30),
    activo: false,
    generadoAutomaticamente: false,
    createdAt: hace(120),
  },
];
// La campaña que el backend crea para el motor de recompra, y un link pausado de producto.
const maestra = {
  ...campana,
  id: 2,
  slug: "reactivacion",
  nombre: "Reactivación",
  tipo: "reactivacion",
  categoria: null,
  inversionManual: 0,
};
const reel = {
  ...campana,
  id: 3,
  slug: "reel-promo",
  nombre: "Reel promo",
  estado: "inactiva",
  categoria: "reels_tiktok",
  destinoTipo: "producto",
  productoId: 1,
  descuentoProductoPorcentaje: 20,
};
const opcionesMensaje = {
  segmentos: (["primer_pedido", "en_riesgo", "dormido", "perdido"] as const).map(
    (codigo) => ({
      codigo,
      nombre: codigo,
      esDelCliente: codigo === "dormido",
      esActual: codigo === "dormido",
    }),
  ),
  toques: [1, 2, 3].map((toque) => ({
    toque,
    titulo: `${toque}º toque`,
    descripcion: ["relato y antojo", "recordatorio corto", "cierre"][toque - 1],
    descuento: [10, 15, 20][toque - 1],
    expiraHoras: 48,
    esActual: toque === 1,
    esDeLaEscalera: toque === 1,
  })),
  links: [
    {
      modalidad: "lo-mismo",
      titulo: "Lo de siempre",
      descripcion: "Abre su pedido de siempre, sin descuento",
      esActual: false,
    },
    {
      modalidad: "reactivacion",
      titulo: "Con beneficio",
      descripcion: "Abre la tienda con el descuento",
      esActual: true,
    },
  ],
  descuentos: { min: 0, max: 30, sugeridos: [10, 15, 20], recomendado: 10 },
};
// El texto de cada toque, como lo arma el backend con las decisiones que llegan por query.
const textoToque = (toque: number, descuento: number) =>
  `${["Hola Ana 👋 Volvé a Brasa.", "Ana, ¿te tentás con lo de siempre?", "Ana, última invitación del mes."][toque - 1]}${descuento ? ` Tenés ${descuento}% OFF.` : ""} https://my.piru.app/brasa/`;
const tandaEjemplo = {
  id: 40,
  canal: "manual" as const,
  envio: { alcance: "todo" as const, sucursalId: null, nombre: "Brasa", numero: "+54 9 341 555 0000" },
  createdAt: new Date().toISOString(),
  cantidadPedida: 2,
  presupuesto: 5000,
  presupuestoAsignado: 2500,
  conPuntos: false,
  mensajes: [
    {
      id: 1, clienteId: 1, clienteNombre: "Ana", telefono: "5491112345678", orden: 0, segmento: "dormido", angulo: "extranamos",
      texto: "¡Hola Ana! 👋\n\nHace un mes que no pasás por Brasa y te extrañamos. El envío va por nuestra cuenta durante 3 días.\n\nTe lo dejamos listo acá 👇\nhttps://my.piru.app/brasa/r/abc",
      motivos: ["Pide cada ~9 días y lleva 31 sin pedir. Se está enfriando.", "Envío gratis ($ 2.500): casi siempre pide delivery; un empujón fuerte antes de perderlo."],
      datos: { pedidos: 5, totalGastado: 90000, ticketPromedio: 18000, diasDesdeUltimo: 31, cadenciaDias: 9, diaHabitual: "viernes", favorito: "Smash", puntos: null, esVip: false },
      beneficio: { tipo: "envio_gratis", valor: 0, etiqueta: "Envío gratis · 3 días", costoMaximo: 2500, vigenciaHoras: 72 },
      link: "https://my.piru.app/brasa/r/abc", waMeUrl: "https://api.whatsapp.com/send?phone=5491112345678&text=hola",
      plantilla: null, estado: "pendiente", canalEnvio: null, enviadoAt: null, errorEnvio: null, resultado: null,
    },
    {
      id: 2, clienteId: 2, clienteNombre: "Beto", telefono: "5491187654321", orden: 1, segmento: "activo", angulo: "a_tiempo",
      texto: "¡Buenas Beto! 👋\n\nPor cómo venís pidiendo, ya te toca Smash 😉\n\nPedilo en dos toques 👇\nhttps://my.piru.app/brasa/c/lo-mismo?tk=v1.x",
      motivos: ["Pide cada ~7 días y lleva 8 sin pedir. Está justo en su momento.", "Va sin beneficio: está dentro de su ritmo (pide cada ~7 días y lleva 8); suele volver solo y el mensaje alcanza."],
      datos: { pedidos: 9, totalGastado: 120000, ticketPromedio: 13300, diasDesdeUltimo: 8, cadenciaDias: 7, diaHabitual: null, favorito: "Smash", puntos: null, esVip: true, sinBeneficio: "no_lo_necesita" },
      beneficio: { tipo: "ninguno", valor: 0, etiqueta: null, costoMaximo: 0, vigenciaHoras: null },
      link: "https://my.piru.app/brasa/c/lo-mismo?tk=v1.x", waMeUrl: "https://api.whatsapp.com/send?phone=5491187654321&text=hola",
      plantilla: null, estado: "pendiente", canalEnvio: null, enviadoAt: null, errorEnvio: null, resultado: null,
    },
  ],
};

/** Fechas `YYYY-MM-DD` desde hoy (Argentina), para armar calendarios del piloto automático. */
const diaDesdeHoy = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const NOMBRES_VISTA = ["Martina López", "Joaquín Pérez", "Sofía Díaz", "Lucas Romero", "Camila Sosa", "Mateo Gómez", "Valentina Ruiz", "Tomás Herrera", "Lucía Medina", "Benjamín Castro", "Julieta Ríos", "Facundo Vera"];
const SEGMENTOS_VISTA = ["vip", "en_riesgo", "nuevo", "dormido", "activo", "perdido"];
/** Lo que devuelve la vista previa del piloto: hasta 18 clientes repartidos en los días. */
const vistaPreviaPiloto = (porDia: number, dias: number, conBeneficio: boolean) => {
  let quedan = 18;
  let n = 0;
  return {
    inicio: diaDesdeHoy(0),
    localNombre: "Brasa",
    dias: Array.from({ length: dias }, (_, i) => {
      const cuantos = Math.min(porDia, quedan);
      quedan -= cuantos;
      return {
        fecha: diaDesdeHoy(i),
        mensajes: Array.from({ length: cuantos }, () => {
          const id = 100 + n++;
          const nombre = NOMBRES_VISTA[(id - 100) % NOMBRES_VISTA.length];
          const primer = nombre.split(" ")[0];
          const beneficio = conBeneficio && id % 3 !== 2;
          const marca = beneficio ? " {beneficio}" : "";
          return {
            clienteId: id,
            clienteNombre: nombre,
            segmento: SEGMENTOS_VISTA[id % SEGMENTOS_VISTA.length],
            angulo: "extranamos",
            texto: `¡Hola ${primer}! 👋\n\nHace 3 semanas que no pasás por Brasa y te extrañamos.${marca}\n\nTe lo dejamos listo acá 👇`,
            beneficio: beneficio ? "15% off · 48 hs" : null,
            lineaBeneficio: beneficio ? "Tenés 15% off en tu pedido por 48 hs." : null,
            imagenUrl: null,
            motivo: "Pide cada ~10 días y lleva 24 sin pedir. Se está enfriando.",
            opciones: [
              { angulo: "a_tiempo", texto: `¡Buenas ${primer}! 👋\n\nPor cómo venís pidiendo, ya te toca Smash burger 😉${marca}\n\nPedilo en dos toques 👇` },
              { angulo: "lo_de_siempre", texto: `¡Qué tal ${primer}! 👋\n\nTe dejamos armado lo de siempre: Smash burger + Papas cheddar.${marca}\n\nTu pedido ya está armado, sólo confirmás 👇` },
              { angulo: "extranamos", texto: `¡Hola, hola ${primer}! 👋\n\nSmash burger sigue igual de rico que la última vez. ¿Volvés?${marca}\n\nEntrá y pedí cuando quieras 👇` },
            ],
          };
        }),
      };
    }),
  };
};

/** Un piloto automático de 20 por día, 7 días, en su cuarto día. */
const pilotoEnMarcha = (estado: "activa" | "pausada" | "terminada" = "activa", conectado = true) => {
  const enviados = [20, 20, 17, 9];
  const calendario = Array.from({ length: 7 }, (_, i) => {
    const momento = i < 3 ? "pasado" : i === 3 ? "hoy" : "futuro";
    return { fecha: diaDesdeHoy(i - 3), momento, enviados: enviados[i] ?? 0, total: i <= 3 ? 20 : 0 };
  });
  return {
    id: 7, estado, porDia: 20, dias: 7, presupuestoPorDia: 6000, inicio: diaDesdeHoy(-3), fin: diaDesdeHoy(3),
    envio: { alcance: "todo", sucursalId: null, nombre: "Brasa", numero: "+54 9 341 555 0000" },
    conectado, calendario, enviados: 66, pendientes: 11, volvieron: 8, ventas: 164000, tandas: [44, 43, 42, 41],
  };
};

async function mock(
  page: Page,
  opciones: {
    envio?: { puedeEnviar: boolean; motivo: string | null; desde?: string };
    horarioSugerido?: string;
    cupoDiario?: number;
    candidatos?: number;
    retencion?: "activo" | "inactivo" | "pendiente_pago";
    /** Suma la campaña del motor y un link pausado a "Historia martes". */
    variasCampanas?: boolean;
    motor?: "activa" | "pausada_manual" | "pausada_sin_saldo";
    /** Recompra ya tiene una tanda armada. */
    conTandas?: boolean;
    /** Envío automático por Meta, con este saldo de mensajes de marketing. */
    mensajesMarketing?: number;
    /** El local tiene sucursales, cada una con su WhatsApp (una sin número). */
    sucursales?: boolean;
    /** Pedidos viejos que nunca pasaron por "Despachar". */
    sinDespachar?: number;
    /** El WhatsApp del local (o de cada sucursal con número) está vinculado; "centro": sólo esa sucursal. */
    vinculado?: boolean | "centro";
    /** Ya hay un piloto automático. */
    piloto?: ReturnType<typeof pilotoEnMarcha>;
  } = {},
) {
  const envio = opciones.envio ?? { puedeEnviar: true, motivo: null };
  const requests: string[] = [];
  const posts: {
    path: string;
    body: Record<string, unknown>;
    raw: string | null;
  }[] = [];
  const borrados: string[] = [];
  const consultas: { path: string; params: Record<string, string> }[] = [];
  const autorizaciones = new Map<string, string>();
  const retencion = opciones.retencion ?? "activo";
  // Lo que se puede borrar o cambiar vive en el mock: las pantallas vuelven a pedir y lo ven.
  let motor = opciones.motor ?? "activa";
  let clientesVivos = clientes.map((c) => ({ ...c, pedidos: [...c.pedidos] }));
  let sinDespachar = opciones.sinDespachar ?? 0;
  let cuponesVivos = cupones.map((c) => ({ ...c }));
  let tandas: typeof tandaEjemplo[] = opciones.conTandas ? [tandaEjemplo] : [];
  let pilotos: ReturnType<typeof pilotoEnMarcha>[] = opciones.piloto ? [opciones.piloto] : [];
  const vinculado = opciones.vinculado === true;
  const vinculadoCentro = opciones.vinculado === true || opciones.vinculado === "centro";
  let campanasVivas: (typeof campana | typeof maestra | typeof reel)[] =
    opciones.variasCampanas ? [campana, maestra, reel].map((c) => ({ ...c })) : [campana];
  const resumen = opciones.variasCampanas
    ? {
        ...growth,
        campanas: [
          ...growth.campanas,
          { id: 2, nombre: "Reactivación", metricas: { ventas: 50000, pedidos: 4, sesiones: 0, inversionManual: 0, retorno: 50000 } },
        ],
      }
    : growth;
  await page.route("https://api.piru.app/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/api", "");
    requests.push(path);
    consultas.push({ path, params: Object.fromEntries(url.searchParams) });
    autorizaciones.set(path, req.headers()["authorization"] || "");
    if (["POST", "PUT"].includes(req.method()))
      posts.push({ path, body: req.postDataJSON() || {}, raw: req.postData() });
    if (req.method() === "DELETE") borrados.push(path);
    const id = Number(path.match(/\/(\d+)(?:\/[a-z-]+)?$/)?.[1]);
    const envelope = (data: unknown) => ({ success: true, data });
    const fulfill = (data: unknown, status = 200) =>
      route.fulfill({ status, json: data });
    if (path === "/marketing-local") return fulfill(local(1, "Brasa"));
    if (path === "/recompra-tandas/preparacion")
      return fulfill(envelope(opciones.sucursales ? {
        puntos: [
          { clave: "sucursal:1", alcance: "sucursal", sucursalId: 1, nombre: "Centro", numero: "341 555 1111", canal: "manual", motivo: null, vinculado: vinculadoCentro,
            preparacion: { elegibles: 9, recomendado: 5, maximo: 9, presupuestoSugerido: 4000, ticketPromedio: 20000 } },
          { clave: "sucursal:2", alcance: "sucursal", sucursalId: 2, nombre: "Fisherton", numero: "341 555 2222", canal: "manual", motivo: null, vinculado,
            preparacion: { elegibles: 4, recomendado: 4, maximo: 4, presupuestoSugerido: 3000, ticketPromedio: 19000 } },
          { clave: "sucursal:3", alcance: "sucursal", sucursalId: 3, nombre: "Funes", numero: null, canal: "manual", motivo: "sin_numero", preparacion: null },
        ],
        requiereSeleccion: true, conPuntos: false, localNombre: "Brasa", tieneTienda: true,
      } : {
        puntos: [{
          clave: "todo:local", alcance: "todo", sucursalId: null, nombre: "Brasa", numero: "+54 9 341 555 0000",
          canal: opciones.mensajesMarketing != null ? "api" : "manual", motivo: null, vinculado,
          preparacion: { elegibles: 18, recomendado: 6, maximo: 18, presupuestoSugerido: 9000, ticketPromedio: 21000 },
        }],
        requiereSeleccion: false, conPuntos: false, localNombre: "Brasa", tieneTienda: true,
      }));
    if (path === "/recompra-tandas/automaticas/vista-previa") {
      const b = req.postDataJSON();
      return fulfill(envelope(vistaPreviaPiloto(b.porDia, b.dias, b.presupuestoPorDia > 0)));
    }
    if (path === "/recompra-tandas/automaticas" && req.method() === "POST") {
      const b = req.postDataJSON();
      const calendario = Array.from({ length: b.dias }, (_, i) => ({ fecha: diaDesdeHoy(i), momento: i === 0 ? "hoy" : "futuro", enviados: 0, total: i === 0 ? b.porDia : 0 }));
      pilotos = [{
        ...pilotoEnMarcha(), id: 8, porDia: b.porDia,
        envio: { alcance: b.alcance, sucursalId: b.sucursalId, nombre: b.sucursalId === 1 ? "Centro" : b.sucursalId === 2 ? "Fisherton" : "Brasa", numero: null }, dias: b.dias, presupuestoPorDia: b.presupuestoPorDia, inicio: diaDesdeHoy(0),
        fin: diaDesdeHoy(b.dias - 1), calendario, enviados: 0, pendientes: b.porDia, volvieron: 0, ventas: 0, tandas: [50],
      }, ...pilotos];
      return fulfill(envelope(pilotos), 201);
    }
    if (path === "/recompra-tandas/automaticas") return fulfill(envelope(pilotos));
    const accionPiloto = path.match(/^\/recompra-tandas\/automaticas\/(\d+)\/(pausar|reanudar|terminar)$/);
    if (accionPiloto) {
      const estado = ({ pausar: "pausada", reanudar: "activa", terminar: "terminada" } as const)[accionPiloto[2] as "pausar"];
      pilotos = pilotos.map((p) => (p.id === Number(accionPiloto[1]) ? { ...p, estado } : p));
      return fulfill(envelope(pilotos));
    }
    if (path === "/recompra-tandas/mensajes")
      return fulfill(envelope({
        disponibles: opciones.mensajesMarketing ?? 0,
        packs: [
          { id: 11, nombre: "Chico", cantidad: 100, precio: 15000 },
          { id: 12, nombre: "Mediano", cantidad: 500, precio: 60000 },
          { id: 13, nombre: "Grande", cantidad: 1000, precio: 100000 },
        ],
      }));
    if (path === "/mensajes/recarga/checkout")
      return fulfill(envelope({ url_pago: "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pack" }));
    if (path === "/recompra-tandas" && req.method() === "POST") {
      const t = { ...tandaEjemplo, id: 41 + tandas.length, cantidadPedida: req.postDataJSON().cantidad };
      tandas = [t, ...tandas];
      return fulfill(envelope(t), 201);
    }
    if (path === "/recompra-tandas")
      return fulfill(envelope(tandas.map((t) => ({
        id: t.id, canal: t.canal, envio: t.envio, createdAt: t.createdAt, presupuesto: t.presupuesto, presupuestoAsignado: t.presupuestoAsignado,
        conPuntos: false, total: t.mensajes.length, enviados: 0, descartados: 0, volvieron: 0, ventas: 0, nombres: ["Ana", "Beto"],
      }))));
    if (/^\/recompra-tandas\/\d+$/.test(path) && req.method() === "DELETE") {
      tandas = tandas.filter((t) => t.id !== id);
      return fulfill({ success: true });
    }
    if (/^\/recompra-tandas\/\d+$/.test(path)) {
      const t = tandas.find((x) => x.id === id) ?? tandaEjemplo;
      return fulfill(envelope(opciones.mensajesMarketing != null ? { ...t, canal: "api" } : t));
    }
    if (/^\/recompra-tandas\/\d+\/mensajes\/\d+\/abrir$/.test(path)) {
      const m = tandaEjemplo.mensajes.find((x) => x.id === id)!;
      return fulfill(envelope({ ...m, estado: "enviado", canalEnvio: "wa_me", enviadoAt: new Date().toISOString() }));
    }
    if (path === "/marketing-local/sucursales")
      return fulfill([
        { id: 1, nombre: "Centro", activo: true },
        { id: 2, nombre: "Norte", activo: true },
      ]);
    if (path === "/modulos/motor_recompra/checkout")
      return fulfill(
        envelope({
          url_pago:
            "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=prueba",
        }),
      );
    if (path === "/modulos/motor_recompra/pago-link-whatsapp")
      return fulfill(envelope({ enviado: true, telefono: "5491100000000" }));
    if (path === "/modulos/mis-modulos")
      return fulfill(
        envelope([
          {
            id: 1,
            modulos: [
              "motor_recompra",
              "dias_flojos",
              "puntos_clientes",
              "crecimiento",
              "codigos_descuento",
            ].map((codigo) => ({
              codigo,
              tipo: "incluido",
              activoAhora:
                codigo === "motor_recompra" ? retencion === "activo" : true,
              estado: codigo === "motor_recompra" ? retencion : "activo",
              precioMensual: "0.00",
              precioMensualCongelado: null,
            })),
          },
        ]),
      );
    if (path === "/metricas") return fulfill(envelope(metricas));
    if (path === "/producto")
      return fulfill({
        success: true,
        productos: [
          {
            id: 1,
            nombre: "Hamburguesa",
            puntosGanados: 5,
            puntosNecesarios: 500,
            variantes: [],
          },
        ],
      });
    if (path === "/clientes/pedidos-sin-despachar")
      return fulfill(envelope({ cantidad: sinDespachar, antiguedadMinimaHoras: 12 }));
    if (path === "/clientes/pedidos-sin-despachar/despachar") {
      const despachados = sinDespachar;
      sinDespachar = 0;
      return fulfill(envelope({ despachados }));
    }
    if (path === "/clientes/list" && !url.searchParams.has("pagina"))
      return fulfill(envelope(clientesVivos));
    if (path === "/clientes/list")
      return fulfill(
        envelope({
          items: clientesVivos,
          pagina: 1,
          limite: 25,
          total: clientesVivos.length,
          paginas: 1,
          resumen: {
            total: clientesVivos.length,
            conPuntos: clientesVivos.filter((c) => c.puntos > 0).length,
            puntosEnCirculacion: clientesVivos.reduce((t, c) => t + c.puntos, 0),
            porSegmento: { nuevo: 0, activo: 1, vip: 0, en_riesgo: 0, dormido: 1, perdido: 0 },
          },
        }),
      );
    if (req.method() === "DELETE" && /^\/clientes\/\d+\/pedidos\/\d+$/.test(path)) {
      clientesVivos = clientesVivos.map((c) => ({
        ...c,
        pedidos: c.pedidos.filter((p) => p.id !== id),
      }));
      return fulfill({ success: true, message: "Pedido eliminado" });
    }
    if (req.method() === "DELETE" && /^\/clientes\/\d+$/.test(path)) {
      clientesVivos = clientesVivos.filter((c) => c.id !== id);
      return fulfill({ success: true, message: "Cliente eliminado" });
    }
    if (path === "/clientes/recompra/sincronizar") return fulfill(envelope({ agregados: 0 }));
    if (path === "/clientes/recompra/config") return fulfill(envelope(config));
    if (path === "/clientes/recompra/estado")
      return fulfill(
        envelope({
          ...estado,
          activa: motor === "activa",
          config: {
            ...config,
            estado: motor,
            cupoDiario: opciones.cupoDiario ?? config.cupoDiario,
          },
        }),
      );
    if (path === "/clientes/recompra/pausar" || path === "/clientes/recompra/reanudar") {
      motor = path.endsWith("pausar") ? "pausada_manual" : "activa";
      return fulfill(envelope({ estado: motor }));
    }
    const segmento = url.searchParams.get("segmento");
    if (path === "/clientes/recompra/cola") {
      const items = [
        {
          id: 1,
          clienteId: 1,
          clienteNombre: "Ana",
          telefono: "5491112345678",
          segmento: "dormido",
          toque: 1,
          dueDate: now,
          fechaProyectada: today,
        },
      ].filter((c) => !segmento || c.segmento === segmento);
      return fulfill(
        envelope({
          items,
          total: items.length,
          paginas: items.length ? 1 : 0,
          pagina: 1,
          limite: 100,
        }),
      );
    }
    if (path === "/clientes/recompra/cola/1/mensaje") {
      // Sin decisiones, el default del motor; con decisiones, el mensaje que piden.
      const q = url.searchParams;
      const toque = Number(q.get("toque") || 1);
      const link = q.get("link") || "reactivacion";
      const descuento =
        link === "lo-mismo" ? 0 : Number(q.get("descuento") ?? [10, 15, 20][toque - 1]);
      return fulfill(
        envelope({
          clienteId: 1,
          clienteNombre: "Ana",
          segmento: q.get("segmento") || "dormido",
          descuento,
          toque,
          link,
          opciones: opcionesMensaje,
          texto: q.size
            ? textoToque(toque, descuento)
            : "Hola Ana 👋 Volvé a Brasa. https://my.piru.app/brasa/",
          waMeUrl: envio.puedeEnviar
            ? "https://api.whatsapp.com/send?phone=5491112345678&text=Hola%20Ana"
            : null,
          envio,
          horarioSugerido: opciones.horarioSugerido,
        }),
      );
    }
    if (path === "/clientes/recompra/cola/1/marcar-enviado")
      return fulfill(envelope({}));
    if (path === "/clientes/recompra/historial") {
      const items = [
        {
          id: 31,
          clienteId: 2,
          clienteNombre: "Beto",
          telefono: "5491187654321",
          segmento: "perdido",
          toque: 2,
          descuentoEnviado: 15,
          estadoDespacho: "entregado",
          fechaHora: hace(3),
        },
        {
          id: 32,
          clienteId: 3,
          clienteNombre: "Caro",
          telefono: "5491100000003",
          segmento: "en_riesgo",
          toque: 1,
          descuentoEnviado: 0,
          estadoDespacho: "fallido",
          fechaHora: hace(4),
        },
      ].filter((h) => !segmento || h.segmento === segmento);
      return fulfill(
        envelope({ items, total: items.length, paginas: items.length ? 1 : 0 }),
      );
    }
    if (path === "/clientes/recompra/programar/preview")
      return fulfill(
        envelope({
          candidatos: [
            candidato,
            {
              ...candidato,
              clienteId: 2,
              nombre: "Lucía",
              elegible: false,
              motivo: "Pidió no recibir mensajes",
            },
          ],
          busqueda: [],
          controlSugerido: [],
          resumen: {
            totalElegibles: 1,
            totalEnTanda: 0,
            cantidad: 20,
            cantidadMin: 1,
            cantidadMax: 500,
            cupoDiario: 20,
            porcentajeControl: 0,
          },
        }),
      );
    if (
      path === "/clientes/recompra/programar" ||
      path === "/clientes/recompra/config"
    )
      return fulfill(envelope({ ok: true, campanaId: 1 }));
    if (path === "/clientes/dias-flojos") {
      const franjas = [
        { id: "noche", nombre: "Noche", horaInicio: "19:00", horaFin: "06:00" },
      ];
      return fulfill(
        envelope({
          ventana: { desde: now, hasta: now, semanas: 8 },
          franjas,
          dias: [
            "Domingo",
            "Lunes",
            "Martes",
            "Miércoles",
            "Jueves",
            "Viernes",
            "Sábado",
          ].map((nombre, diaSemana) => ({
            nombre,
            diaSemana,
            abierto: diaSemana !== 0,
            pedidosPromedio: 3,
            ventasPromedio: 9000,
            franjas: franjas.map((f) => ({
              ...f,
              pedidosPromedio: 3,
              ventasPromedio: 9000,
            })),
          })),
          promedioDiaAbierto: 5,
          flojos: [
            {
              diaSemana: 2,
              nombre: "Martes · Noche",
              franja: "noche",
              pedidosPromedio: 3,
              pedidosFaltantes: 2,
            },
          ],
          suficientesDatos: true,
          semanasConPedidos: 8,
          candidatos: url.searchParams.has("dia")
            ? Array.from({ length: opciones.candidatos ?? 1 }, (_, i) => ({
                ...candidato,
                clienteId: i + 1,
                nombre: i ? `Cliente ${i + 1}` : candidato.nombre,
              }))
            : undefined,
        }),
      );
    }
    if (path === "/marketing/campanas" && req.method() === "GET")
      return fulfill(envelope(campanasVivas));
    if (req.method() === "DELETE" && /^\/marketing\/campanas\/\d+$/.test(path)) {
      // Con ventas atribuidas el backend la desactiva en lugar de borrarla.
      if (resumen.campanas.some((c) => c.id === id && c.metricas.ventas > 0)) {
        campanasVivas = campanasVivas.map((c) =>
          c.id === id ? { ...c, estado: "inactiva" } : c,
        );
        return fulfill({
          success: true,
          desactivada: true,
          data: campanasVivas.find((c) => c.id === id),
        });
      }
      campanasVivas = campanasVivas.filter((c) => c.id !== id);
      return fulfill({ success: true, message: "Campaña eliminada" });
    }
    if (req.method() === "POST" && /^\/marketing\/campanas\/\d+\/desactivar$/.test(path)) {
      const campanaId = Number(path.split("/")[3]);
      campanasVivas = campanasVivas.map((c) => c.id === campanaId ? { ...c, estado: "inactiva" } : c);
      return fulfill(envelope({}));
    }
    if (path === "/marketing/resumen") return fulfill(envelope(resumen));
    if (
      path === "/marketing/organico/resultados" ||
      /^\/marketing\/campanas\/\d+\/resultados$/.test(path)
    )
      return fulfill(envelope(growth));
    if (path === "/marketing/campanas/1" && req.method() === "PUT") {
      if ("slug" in req.postDataJSON())
        return fulfill({ message: "slug no se puede editar" }, 400);
      return fulfill(envelope(campana));
    }
    if (path === "/puntos/config")
      return fulfill(
        envelope({
          activo: true,
          pesosPorPunto: 100,
          puntosPrimerPedido: 10,
          puntosMinimosCanje: 50,
          permiteCanjeEnvioGratis: true,
          puntosEnvioGratis: 100,
          permiteCanjeDescuento: false,
          descuentoPuntosCosto: 100,
          descuentoTipo: "porcentaje",
          descuentoValor: 10,
          descuentoMontoMinimo: 0,
        }),
      );
    if (path === "/puntos/resumen")
      return fulfill(
        envelope({
          clientesConPuntos: 1,
          clientesConHistorial: 1,
          puntosEnCirculacion: 100,
          puntosOtorgados: 100,
          puntosCanjeados: 0,
          canjes: 0,
          movimientos: 1,
          canjesProducto: 0,
          canjesEnvio: 0,
          canjesDescuento: 0,
          puntosOtorgados30Dias: 100,
          canjes30Dias: 0,
        }),
      );
    if (path === "/puntos/clientes")
      return fulfill(
        envelope({ items: [{ ...cliente, canjes: 0 }], paginas: 1 }),
      );
    if (path === "/puntos/movimientos")
      return fulfill(envelope({ items: [], paginas: 1 }));
    if (path === "/puntos/productos/1") return fulfill(envelope({}));
    if (path === "/puntos/cliente/1/historial")
      return fulfill(
        envelope({
          cliente: { id: 1, nombre: "Ana", puntos: 100 },
          transacciones: [
            {
              id: 2,
              clienteId: 1,
              tipo: "suma_compra",
              puntos: 90,
              saldoResultante: 100,
              motivo: "Pedido #12",
              createdAt: hace(2),
            },
            {
              id: 1,
              clienteId: 1,
              tipo: "bonus_bienvenida",
              puntos: 10,
              saldoResultante: 10,
              motivo: "",
              createdAt: hace(40),
            },
          ],
        }),
      );
    if (path === "/codigo-descuento/create" && req.method() === "POST") {
      const nuevo = { ...cuponesVivos[0], ...req.postDataJSON(), id: 99, usosActuales: 0 };
      cuponesVivos.push(nuevo);
      return fulfill(envelope(nuevo), 201);
    }
    if (path === "/codigo-descuento") return fulfill(envelope(cuponesVivos));
    if (/^\/codigo-descuento\/\d+\/resultados$/.test(path))
      return fulfill(
        envelope({
          codigo: cuponesVivos.find((c) => c.id === id),
          filtros: {
            from: url.searchParams.get("from"),
            to: url.searchParams.get("to"),
            sucursalId: Number(url.searchParams.get("sucursalId")) || null,
          },
          metricas: {
            usos: id === 7 ? 3 : 0,
            clientes: id === 7 ? 1 : 0,
            // En Norte sólo pidió Beto.
            facturacionCobrada:
              id !== 7 ? 0 : url.searchParams.get("sucursalId") === "2" ? 6750 : 20250,
            ventasAntesDescuento: 0,
            montoDescontado: 0,
            ticketPromedio: 0,
          },
          clientes:
            id === 7
              ? [
                  {
                    id: 2,
                    nombre: "Beto",
                    telefono: "5491187654321",
                    usos: 1,
                    facturacion: 6750,
                    montoDescontado: 1012,
                    ultimoUsoAt: hace(1),
                  },
                ]
              : [],
          pedidos: [],
        }),
      );
    if (req.method() === "PUT" && /^\/codigo-descuento\/\d+$/.test(path)) {
      const cambios = req.postDataJSON();
      cuponesVivos = cuponesVivos.map((c) => (c.id === id ? { ...c, ...cambios } : c));
      return fulfill(envelope(cuponesVivos.find((c) => c.id === id)));
    }
    if (req.method() === "DELETE" && /^\/codigo-descuento\/\d+$/.test(path)) {
      // INVIERNO ya se usó en pedidos: la base no deja borrarlo.
      if (id === 8)
        return fulfill({ success: false, message: "Error interno del servidor" }, 500);
      cuponesVivos = cuponesVivos.filter((c) => c.id !== id);
      return fulfill({ success: true, message: "Código eliminado" });
    }
    // El resto del panel (perfil, módulos del menú, avisos…) no es parte de esta suite.
    if (!/^\/(clientes|marketing|codigo-descuento|puntos|modulos|metricas|producto|categoria|recompra-tandas|mensajes)(\/|$)/.test(path))
      return fulfill(envelope(null));
    return fulfill({ message: `Sin fixture: ${path}` }, 500);
  });
  return {
    requests,
    posts,
    borrados,
    consultas,
    /** Los parámetros de la última consulta a `path`. */
    ultimaConsulta: (path: string) =>
      consultas.filter((c) => c.path === path).at(-1)?.params,
    autorizacion: (path: string) => autorizaciones.get(path),
  };
}

const ir = (page: Page, ruta: string) =>
  page.goto(`/tests/marketing.html?ruta=${encodeURIComponent(ruta)}`);

test("cada pantalla de Marketing carga dentro del panel, sin errores", async ({ page }) => {
  const m = await mock(page);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message + "\n" + (e.stack ?? "")));
  for (const [ruta, titulo] of [
    ["/dashboard/marketing", "Clientes"],
    ["/dashboard/marketing/recompra", "Que tus clientes vuelvan a pedir"],
    ["/dashboard/marketing/dias-flojos", "Llená los días flojos"],
    ["/dashboard/marketing/campanas", "Cada historia, su link"],
    ["/dashboard/marketing/clientes", "Tus clientes, con nombre"],
    ["/dashboard/marketing/puntos", "El club del local"],
    ["/dashboard/marketing/cupones", "Cupones que traen pedidos"],
  ]) {
    await ir(page, ruta);
    await expect(page.getByRole("heading", { name: titulo, exact: true })).toBeVisible();
    await expect(page.getByRole("status", { name: "Cargando" })).toHaveCount(0);
    await expect(page.locator(".marketing-app [role=alert]")).toHaveCount(0);
    await page.screenshot({ path: `node_modules/.cache/marketing-results/${ruta.split("/").pop()}.png`, fullPage: true });
  }
  expect(errores).toEqual([]);
  // Marketing usa la sesión del panel: no pide llaves de local ni pases.
  expect(m.requests.some((r) => r.startsWith("/marketer") || r.startsWith("/marketing-duenio"))).toBe(false);
  expect(m.autorizacion("/marketing-local")).toMatch(/^Bearer test\./);
});

test("Clientes avisa los pedidos sin despachar y los despacha todos", async ({ page }) => {
  const m = await mock(page, { sinDespachar: 105 });
  await ir(page, "/dashboard/marketing/clientes");
  const aviso = page.getByRole("region", { name: "Pedidos sin despachar" });
  await expect(aviso).toContainText("105 pedidos sin despachar");
  const listas = m.requests.filter((r) => r === "/clientes/list").length;
  await aviso.getByRole("button", { name: "Despachar todos" }).click();
  const dialogo = page.getByRole("alertdialog");
  await expect(dialogo).toContainText("¿Despachar 105 pedidos?");
  await dialogo.getByRole("button", { name: "Despachar todos" }).click();
  await expect(aviso).toHaveCount(0);
  expect(m.posts.map((p) => p.path)).toContain("/clientes/pedidos-sin-despachar/despachar");
  // La lista se vuelve a pedir para mostrar los clientes que ahora cuentan.
  expect(m.requests.filter((r) => r === "/clientes/list").length).toBeGreaterThan(listas);
});

test("sin pedidos pendientes, Clientes no muestra el aviso", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/clientes");
  await expect(page.getByRole("heading", { name: "Tus clientes, con nombre" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pedidos sin despachar" })).toHaveCount(0);
});

test("Estadísticas unifica las ventas del panel con el resumen de clientes", async ({ page }) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await mock(page);
  await ir(page, "/dashboard/metricas");
  await expect(page.getByRole("main").getByRole("button", { name: "Estadísticas" })).toBeVisible();
  await expect(page.getByText(/Facturado ·/)).toBeVisible();

  await ir(page, "/dashboard/metricas?seccion=clientes");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await expect(page.getByText("Clientes nuevos", { exact: true })).toBeVisible();
  await expect(page.getByText("Clientes para recuperar", { exact: true })).toBeVisible();
  expect(errores).toEqual([]);
});

test("los estilos de Marketing no se escapan al resto del panel", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/campanas");
  await expect(page.getByRole("heading", { name: "Cada historia, su link", exact: true })).toBeVisible();
  // Un `input`, un `h2` y un `.card` fuera de `.marketing-app` no reciben las reglas de Marketing;
  // los de adentro, sí.
  const medir = (dentro: boolean) =>
    page.evaluate((dentro) => {
      const raiz = dentro ? document.querySelector(".marketing-app")! : document.body;
      const caja = document.createElement("div");
      caja.innerHTML = '<input><h2>x</h2><div class="card">x</div>';
      raiz.appendChild(caja);
      const [input, h2, card] = Array.from(caja.children).map((el) => getComputedStyle(el));
      const r = { input: input.minHeight, h2: h2.fontWeight, card: card.borderRadius };
      caja.remove();
      return r;
    }, dentro);
  expect(await medir(true)).toEqual({ input: "44px", h2: "600", card: "20px" });
  const fuera = await medir(false);
  expect(fuera.input).not.toBe("44px");
  expect(fuera.card).not.toBe("20px");
  await expect(page.getByRole("button", { name: "Clientes" }).first()).toBeVisible();
});

test("los diálogos se montan dentro de Marketing, con su estilo", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/clientes");
  await page.getByText("Ana", { exact: true }).first().click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  expect(await dialogo.evaluate((el) => !!el.closest(".marketing-app"))).toBe(true);
});

test("la guía de Marketing, sin recorrido", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/guia");
  await expect(page.getByRole("heading", { name: "Cómo funciona el marketing de tu local" })).toBeVisible();
  await expect(page.getByText(/marketer/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /recorrido/i })).toHaveCount(0);
});

test("Recompra arma una tanda: cuántos, cuánto invertir y los mensajes con su porqué", async ({ page }) => {
  const m = await mock(page);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByRole("button", { name: /recorrido/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Armar una tanda de mensajes" }).click();
  await expect(page.getByRole("heading", { name: "¿A cuántos clientes les escribís ahora?" })).toBeVisible();
  await expect(page.getByText("6 es lo recomendado")).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-paso-1.png" });
  await page.getByRole("button", { name: "Uno más" }).click();
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("heading", { name: /¿Cuánto querés invertir/ })).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-paso-2.png" });
  await page.getByRole("button", { name: "Sin beneficios" }).click();
  await page.getByRole("button", { name: "Armar 7 mensajes" }).click();
  await expect(page.getByRole("heading", { name: /^Tanda del/ })).toBeVisible();
  expect(m.posts.find((p) => p.path === "/recompra-tandas")?.body).toEqual({ cantidad: 7, presupuesto: 0, alcance: "todo", sucursalId: null });
  await expect(page.getByText("Envío gratis · 3 días")).toBeVisible();
  // La tarjeta muestra el ritmo y la decisión del beneficio; para mandar hay que abrirla.
  await expect(page.getByText("Está en su ritmo: suele volver solo", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir WhatsApp" })).toHaveCount(0);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda.png", fullPage: true });
  await page.getByRole("button", { name: "Ver el mensaje para Ana" }).click();
  const detalle = page.getByRole("dialog");
  await expect(detalle.getByText(/Hace un mes que no pasás/)).toBeVisible();
  await expect(detalle.getByText("Por qué este mensaje")).toBeVisible();
  await expect(detalle.getByText("1 de 2").first()).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-vista-previa.png" });
  await detalle.getByRole("link", { name: "Abrir WhatsApp" }).click();
  // Abierto el WhatsApp, pasa solo al siguiente.
  await expect(detalle.getByRole("heading", { name: "Beto" })).toBeVisible();
  expect(errores).toEqual([]);
});

test("con sucursales, Recompra pregunta primero desde qué número y arma la tanda con sus clientes", async ({ page }) => {
  const m = await mock(page, { sucursales: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Armar una tanda de mensajes" }).click();
  await expect(page.getByRole("heading", { name: "¿Desde qué número mandás los mensajes?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Funes/ })).toBeDisabled();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-sucursal.png" });
  await page.getByRole("button", { name: /Fisherton/ }).click();
  await expect(page.getByText("Desde Fisherton · 341 555 2222")).toBeVisible();
  await expect(page.getByText("4 es lo recomendado")).toBeVisible();
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.getByRole("button", { name: "Sin beneficios" }).click();
  await page.getByRole("button", { name: "Armar 4 mensajes" }).click();
  await expect(page.getByRole("heading", { name: /^Tanda del/ })).toBeVisible();
  expect(m.posts.find((p) => p.path === "/recompra-tandas")?.body).toEqual({ cantidad: 4, presupuesto: 0, alcance: "sucursal", sucursalId: 2 });
});

test("sin mensajes de marketing, la tanda automática ofrece los packs y suma su precio al costo", async ({ page }) => {
  const m = await mock(page, { mensajesMarketing: 0 });
  await page.route("https://www.mercadopago.com.ar/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Mercado Pago</h1>" }));
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Armar una tanda de mensajes" }).click();
  await expect(page.getByText(/Tenés\s*0\s*mensajes de marketing/)).toBeVisible();
  await page.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No tenés mensajes de marketing" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Seguir", exact: true })).toBeDisabled();
  await page.getByRole("radio", { name: /100\s*mensajes/ }).click();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-packs.png" });
  await page.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByRole("heading", { name: /¿Cuánto querés invertir/ })).toBeVisible();
  await expect(page.getByText("Costo de esta tanda")).toBeVisible();
  await expect(page.getByText(/pack de 100/)).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-costo.png" });
  await page.getByRole("button", { name: /Armar la tanda y pagar/ }).click();
  await expect(page.getByRole("heading", { name: "Mercado Pago" })).toBeVisible();
  expect(m.posts.find((p) => p.path === "/mensajes/recarga/checkout")?.body).toEqual({ packId: 11, volver: "/dashboard/marketing/recompra?tanda=41" });
});

test("una tanda automática sin saldo no deja enviar y ofrece comprar mensajes", async ({ page }) => {
  await mock(page, { conTandas: true, mensajesMarketing: 0 });
  await ir(page, "/dashboard/marketing/recompra?tanda=40");
  await expect(page.getByText("No te quedan mensajes de marketing.")).toBeVisible();
  await page.getByRole("button", { name: "Ver el mensaje para Ana" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Sin mensajes" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Comprar mensajes" }).click();
  await expect(page.getByRole("dialog").getByRole("radio")).toHaveCount(3);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tanda-sin-saldo.png" });
});

test("Recompra deja cancelar una tanda y la borra", async ({ page }) => {
  const m = await mock(page, { conTandas: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("list", { name: "Tus tandas" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Cancelar tanda" }).click();
  await page.getByRole("button", { name: "Cancelar y borrar" }).click();
  await expect(page.getByRole("heading", { name: "Que tus clientes vuelvan a pedir" })).toBeVisible();
  expect(m.borrados).toContain("/recompra-tandas/40");
});

test("Recompra lista las tandas anteriores y deja crear otra", async ({ page }) => {
  await mock(page, { conTandas: true });
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByRole("heading", { name: "Recompra", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nueva tanda" })).toBeEnabled();
  await expect(page.getByRole("list", { name: "Tus tandas" }).getByRole("listitem")).toHaveCount(1);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/tandas.png", fullPage: true });
});

test("en el celular la pantalla no desborda y las tabs siguen accesibles desde el menú", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByRole("heading", { name: "Que tus clientes vuelvan a pedir", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await expect(page.getByRole("button", { name: "Clientes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cupones" })).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/recompra-390.png", fullPage: true });
});

test("las tabs aparecen según los módulos activos", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/campanas");
  await expect(page.getByRole("button", { name: "Clientes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Días flojos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Puntos" })).toBeVisible();

  await mock(page, { retencion: "inactivo" });
  await ir(page, "/dashboard/marketing/dias-flojos");
  await expect(page.getByRole("button", { name: "Clientes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Recompra" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Días flojos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Puntos" })).toBeVisible();
});

test("el piloto automático se activa eligiendo un ritmo y muestra el calendario", async ({ page }) => {
  const m = await mock(page, { vinculado: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("heading", { name: "Elegí el ritmo" })).toBeVisible();
  // Por defecto, 20 por día durante una semana: 7 casilleros.
  await expect(page.getByRole("radio", { name: "20 por día durante 1 semana" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("list", { name: "Días del plan" }).getByRole("listitem")).toHaveCount(7);
  await page.getByRole("radio", { name: "10 por día durante 2 semanas" }).click();
  await expect(page.getByRole("list", { name: "Días del plan" }).getByRole("listitem")).toHaveCount(14);
  await expect(page.getByText("140", { exact: true })).toBeVisible();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-ritmo.png" });
  await page.getByRole("radio", { name: "A tu medida" }).click();
  await page.getByRole("button", { name: "Más por día" }).click();
  await page.getByRole("button", { name: "Menos días" }).click();
  await expect(page.getByRole("list", { name: "Días del plan" }).getByRole("listitem")).toHaveCount(13);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-medida.png" });
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByRole("heading", { name: /¿Cuánto por día/ })).toBeVisible();
  await page.getByRole("button", { name: /sugerido/ }).click();
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-beneficios.png" });
  await page.getByRole("button", { name: "Ver los mensajes" }).click();
  await expect(page.getByRole("heading", { name: "Así salen tus mensajes" })).toBeVisible();
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("article", { name: "Piloto automático" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Días del piloto automático" }).getByRole("listitem")).toHaveCount(13);
  // 9000 sugeridos para 6 → 1500 por mensaje → 11 por día = 16.500, redondeado a 16.500.
  const body = m.posts.find((p) => p.path === "/recompra-tandas/automaticas")?.body;
  expect(body).toMatchObject({ porDia: 11, dias: 13, presupuestoPorDia: 16500, alcance: "todo", sucursalId: null });
  // Los mensajes que se vieron salen tal cual: 18 clientes repartidos en 11 + 7.
  expect(body.guion.dias.map((d: unknown[]) => d.length)).toEqual([11, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-recien.png" });
});

test("el piloto automático en marcha se ve en un calendario y se pausa o termina", async ({ page }) => {
  const m = await mock(page, { vinculado: true, conTandas: true, piloto: pilotoEnMarcha() });
  await ir(page, "/dashboard/marketing/recompra");
  const tarjeta = page.getByRole("article", { name: "Piloto automático" });
  await expect(tarjeta.getByText("Activo")).toBeVisible();
  await expect(tarjeta.getByText("66")).toBeVisible();
  await expect(tarjeta.getByRole("listitem")).toHaveCount(7);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-en-marcha.png", fullPage: true });
  await tarjeta.getByRole("button", { name: "Pausar" }).click();
  await expect(tarjeta.getByText("En pausa")).toBeVisible();
  expect(m.posts.some((p) => p.path === "/recompra-tandas/automaticas/7/pausar")).toBe(true);
  await tarjeta.getByRole("button", { name: "Terminar" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Terminar" }).click();
  await expect(tarjeta.getByText("Terminado")).toBeVisible();
  // Terminado, vuelve a ofrecer activar uno nuevo.
  await expect(page.getByRole("button", { name: /Piloto automático.*Activar/ })).toBeVisible();
});

test("con el WhatsApp desconectado, el piloto automático lleva a vincularlo", async ({ page }) => {
  await mock(page, { vinculado: true, piloto: pilotoEnMarcha("activa", false) });
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByText("WhatsApp desconectado")).toBeVisible();
  await expect(page.getByRole("link", { name: /Volvé a vincular tu WhatsApp/ })).toHaveAttribute("href", "/dashboard/ajustes/whatsapp-local");
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-desconectado.png" });
});

test("sin WhatsApp vinculado, Recompra invita a vincularlo para el piloto automático", async ({ page }) => {
  await mock(page);
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByRole("button", { name: "Armar una tanda de mensajes" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Piloto automático.*Vincular/ })).toHaveAttribute("href", "/dashboard/ajustes/whatsapp-local");
});

test("con sucursales, el piloto automático pregunta desde qué WhatsApp", async ({ page }) => {
  const m = await mock(page, { vinculado: true, sucursales: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("heading", { name: "¿Desde qué WhatsApp?" })).toBeVisible();
  // Funes no tiene número: no aparece.
  await expect(page.getByRole("list", { name: "Números vinculados" }).getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: /Fisherton/ }).click();
  await expect(page.getByText("Desde Fisherton")).toBeVisible();
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.getByRole("button", { name: "Sin beneficios" }).click();
  await page.getByRole("button", { name: "Ver los mensajes" }).click();
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("article", { name: "Piloto automático" })).toBeVisible();
  expect(m.posts.find((p) => p.path === "/recompra-tandas/automaticas")?.body).toMatchObject({
    porDia: 20, dias: 7, presupuestoPorDia: 0, alcance: "sucursal", sucursalId: 2,
  });
  expect(m.posts.find((p) => p.path === "/recompra-tandas/automaticas/vista-previa")?.body).toMatchObject({ alcance: "sucursal", sucursalId: 2 });
});

test("en el celular, el piloto automático no desborda", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, { vinculado: true, piloto: pilotoEnMarcha() });
  await ir(page, "/dashboard/marketing/recompra");
  await expect(page.getByRole("article", { name: "Piloto automático" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-390.png", fullPage: true });
});

test("en el celular, elegir el ritmo no desborda", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, { vinculado: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await page.getByRole("radio", { name: "10 por día durante 2 semanas" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-ritmo-390.png", fullPage: true });
});

test("con dos sucursales y sólo una vinculada, el piloto automático sale desde esa y la otra invita a vincularse", async ({ page }) => {
  const m = await mock(page, { vinculado: "centro", sucursales: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  // Un solo número vinculado: no pregunta desde cuál.
  await expect(page.getByRole("heading", { name: "Elegí el ritmo" })).toBeVisible();
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.getByRole("button", { name: "Ver los mensajes" }).click();
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("article", { name: "Piloto automático" })).toBeVisible();
  expect(m.posts.find((p) => p.path === "/recompra-tandas/automaticas")?.body).toMatchObject({ alcance: "sucursal", sucursalId: 1 });
  // Con Centro en marcha, la invitación lleva a vincular Fisherton.
  await expect(page.getByRole("link", { name: /Vinculá el WhatsApp de Fisherton/ })).toHaveAttribute("href", "/dashboard/ajustes/whatsapp-local");
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-una-sucursal.png", fullPage: true });
});

test("antes de activar el piloto se revisan los mensajes de cada día y se cambian", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  const m = await mock(page, { vinculado: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await page.getByRole("radio", { name: "10 por día durante 2 semanas" }).click();
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.getByRole("button", { name: /sugerido/ }).click();
  await page.getByRole("button", { name: "Ver los mensajes" }).click();
  await expect(page.getByRole("heading", { name: "Así salen tus mensajes" })).toBeVisible();
  const dias = page.getByRole("list", { name: "Días del plan" });
  await expect(dias.getByRole("button")).toHaveCount(14);

  // El primero ya está abierto al lado: se reescribe a mano.
  const panel = page.getByRole("complementary", { name: "Mensaje para Martina López" });
  await expect(panel).toBeVisible();
  await expect(panel.locator("mark")).toHaveText("Tenés 15% off en tu pedido por 48 hs.");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-revisar.png", fullPage: true });
  const texto = panel.getByLabel("Texto del mensaje");
  await texto.fill("Martina, volvió la Doble bacon 🔥 {beneficio}\n\nTe esperamos 👇");
  await expect(panel.locator("mark")).toHaveText("Tenés 15% off en tu pedido por 48 hs.");
  await expect(page.getByText("1 escrito por vos")).toBeVisible();

  // El segundo: otra idea de un toque.
  await page.getByRole("button", { name: /Joaquín Pérez/ }).click();
  const segundo = page.getByRole("complementary", { name: "Mensaje para Joaquín Pérez" });
  await segundo.getByRole("button", { name: /Lo de siempre/ }).click();
  await expect(segundo.getByLabel("Texto del mensaje")).toHaveValue(/lo de siempre: Smash burger/);
  await expect(segundo.locator(".revisar-idea--activa")).toHaveCount(1);
  await expect(segundo.locator(".revisar-idea--activa")).toContainText("Lo de siempre");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-revisar-idea.png", fullPage: true });

  // Otro día.
  await dias.getByRole("button").nth(1).click();
  await expect(page.getByRole("heading", { name: /\d/ }).filter({ hasText: /de/ }).first()).toBeVisible();
  await expect(page.getByRole("list").filter({ has: page.getByRole("button", { name: /Benjamín Castro|Julieta Ríos|Facundo Vera|Martina López/ }) }).first()).toBeVisible();

  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await expect(page.getByRole("article", { name: "Piloto automático" })).toBeVisible();
  const body = m.posts.find((p) => p.path === "/recompra-tandas/automaticas")?.body;
  expect(body.guion.dias[0][0]).toEqual({
    clienteId: 100, angulo: "extranamos", texto: "Martina, volvió la Doble bacon 🔥 {beneficio}\n\nTe esperamos 👇",
  });
  expect(body.guion.dias[0][1]).toMatchObject({ clienteId: 101, angulo: "lo_de_siempre" });
  expect(body.guion.dias[1]).toHaveLength(8);
});

test("en el celular, cada mensaje se abre en una hoja y no desborda", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, { vinculado: true });
  await ir(page, "/dashboard/marketing/recompra");
  await page.getByRole("button", { name: "Activar piloto automático" }).click();
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.getByRole("button", { name: /sugerido/ }).click();
  await page.getByRole("button", { name: "Ver los mensajes" }).click();
  await expect(page.getByRole("heading", { name: "Así salen tus mensajes" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-revisar-390.png", fullPage: true });
  await page.getByRole("button", { name: /Sofía Díaz/ }).first().click();
  const hoja = page.getByRole("dialog", { name: "Mensaje para Sofía Díaz" });
  await expect(hoja).toBeVisible();
  await hoja.getByRole("button", { name: "Otra versión" }).click();
  await expect(hoja.getByLabel("Texto del mensaje")).toHaveValue(/ya te toca Smash burger/);
  await hoja.getByRole("button", { name: "Sin emojis" }).click();
  await expect(hoja.getByLabel("Texto del mensaje")).not.toHaveValue(/👋/);
  await page.screenshot({ path: "node_modules/.cache/marketing-results/piloto-revisar-hoja-390.png" });
});
