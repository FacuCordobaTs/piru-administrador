import type { TiendaConfig } from './tiendaConfig'
import { useAuthStore } from '@/store/authStore'
import { useRestauranteStore } from '@/store/restauranteStore'
import type {
  CajaMpDto,
  CajaQrDto,
  CobroQrDto,
  EstadoPosQrDto,
  ResultadoCancelacionQrDto,
  TiendaMpDto,
} from './posCobro'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

/** Páginas (`pages.piru.app`): el panel pide un pase de dos minutos y abre el editor (docs/PAGINAS_PROPIAS.md). */
export const sitiosApi = {
  entrada: (token: string) => fetchApi<{ success: boolean; data: { url: string } }>('/sitios/entrada', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }),
}

/**
 * La demo de prospección: el botón "Ver tu panel de administrador" de `piru.app/<local>?demo` abre
 * `/demo/:username`, que pide acá una sesión sin login. Sólo existe mientras la tienda no tenga dueño.
 */
export const demoPanelApi = {
  sesion: (username: string) =>
    fetchApi<{ success: boolean; token: string; expira: string; restauranteId: number; nombre: string | null }>(
      '/demo-panel/sesion',
      { method: 'POST', body: JSON.stringify({ username }) },
    ),
}

/** Los clientes, pedidos y campañas "EJEMPLO" que la demo deja en la tienda. */
export interface EstadoDatosEjemplo {
  hay: boolean
  borrado: boolean
  clientes: number
  pedidos: number
  campanas: number
}
export const datosEjemploApi = {
  estado: (token: string) =>
    fetchApi<{ success: boolean; data: EstadoDatosEjemplo }>('/datos-ejemplo', { headers: { Authorization: `Bearer ${token}` } }),
  borrar: (token: string) =>
    fetchApi<{ success: boolean; borrados: boolean; data: EstadoDatosEjemplo }>('/datos-ejemplo', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }),
  cargar: (token: string) =>
    fetchApi<{ success: boolean; data: EstadoDatosEjemplo }>('/datos-ejemplo', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }),
}

export class ApiError extends Error {
  status: number
  response?: any

  constructor(message: string, status: number, response?: any) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.response = response
  }
}

// Función para hacer logout cuando el token expira
export function handleUnauthorized() {
  const authStore = useAuthStore.getState()
  const restauranteStore = useRestauranteStore.getState()

  // Solo hacer logout si el usuario estaba autenticado
  if (authStore.isAuthenticated) {
    authStore.logout()
    restauranteStore.reset()
    // Redirigir al login
    window.location.href = '/login'
  }
}

// Función para verificar si el token JWT está expirado
export function isTokenExpired(token: string): boolean {
  try {
    // El JWT tiene 3 partes separadas por puntos: header.payload.signature
    const payload = token.split('.')[1]
    if (!payload) return true

    // Decodificar el payload (base64url)
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))

    // Verificar expiración (exp está en segundos)
    if (!decoded.exp) return true

    // Agregar un margen de 60 segundos para evitar problemas de sincronización
    const now = Math.floor(Date.now() / 1000)
    return decoded.exp < now + 60
  } catch {
    return true
  }
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_URL}${endpoint}`

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })

    // Hono devuelve texto plano para excepciones no manejadas. Intentar
    // decodificar siempre como JSON convertía un 500 real en un falso
    // "Error de conexión con el servidor" en el POS y en el resto del admin.
    const rawBody = await response.text()
    let data: any = null
    if (rawBody) {
      try {
        data = JSON.parse(rawBody)
      } catch {
        data = { message: rawBody }
      }
    }

    if (!response.ok) {
      // Si es un error 401 (Unauthorized), hacer logout automático
      if (response.status === 401 && new Headers(options.headers).get('Authorization') === `Bearer ${useAuthStore.getState().token}`) {
        handleUnauthorized()
      }

      const errorMessage = typeof data?.error === 'string'
        ? data.error
        : data?.message
        ? data.message
        : data?.error?.message
        ? data.error.message
        : data?.error?.issues
        ? data.error.issues.map((i: { message?: string; path?: string[] }) => i.message || i.path?.join('.')).join('; ') || 'Error de validación'
        : 'Error en la solicitud'

      throw new ApiError(errorMessage, response.status, data)
    }

    return data
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    throw new ApiError(
      'Error de conexión con el servidor',
      0,
      error
    )
  }
}

// Auth API
export const authApi = {
  /** "Crear tienda gratis" (self-serve): nace en el plan Inicial y entra directo al panel. */
  crearTienda: async (datos: { email: string; nombre: string; password: string; aceptaTerminos: true }) =>
    fetchApi<{ success: boolean; token: string; restaurante: any; message?: string }>('/auth/crear-tienda', {
      method: 'POST',
      body: JSON.stringify(datos),
    }),

  login: async (email: string, password: string) => {
    return fetchApi('/auth/login-restaurante', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },

  register: async (email: string, password: string, nombre: string) => {
    return fetchApi('/auth/register-restaurante', {
      method: 'POST',
      body: JSON.stringify({ email, password, nombre }),
    })
  },

  // Registro por WhatsApp (self-serve): envía un código al celular y devuelve un verificationId único.
  // Sólo pide el teléfono; el resto de los datos se completan en el onboarding.
  registerTelefonoStart: async (telefono: string) => {
    return fetchApi('/auth/register-telefono/start', {
      method: 'POST',
      body: JSON.stringify({ telefono }),
    })
  },

  // Reenvía el código para una sesión de verificación existente.
  registerTelefonoResend: async (verificationId: string) => {
    return fetchApi('/auth/register-telefono/resend', {
      method: 'POST',
      body: JSON.stringify({ verificationId }),
    })
  },

  // Verifica el código de 6 dígitos y crea la cuenta.
  registerTelefonoVerify: async (verificationId: string, codigo: string) => {
    return fetchApi('/auth/register-telefono/verify', {
      method: 'POST',
      body: JSON.stringify({ verificationId, codigo }),
    })
  },

  // Login por WhatsApp (para cuentas registradas con celular, sin contraseña).
  // Envía un código a un número que YA tiene cuenta. El reenvío reutiliza registerTelefonoResend.
  loginTelefonoStart: async (telefono: string) => {
    return fetchApi('/auth/login-telefono/start', {
      method: 'POST',
      body: JSON.stringify({ telefono }),
    })
  },

  // Verifica el código y devuelve el token de la cuenta existente.
  loginTelefonoVerify: async (verificationId: string, codigo: string) => {
    return fetchApi('/auth/login-telefono/verify', {
      method: 'POST',
      body: JSON.stringify({ verificationId, codigo }),
    })
  },

  changePassword: async (token: string, currentPassword: string | undefined, newPassword: string) => {
    return fetchApi('/auth/change-password', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  },

  changeEmail: async (token: string, email: string) => {
    return fetchApi<{ message: string; success: boolean; email: string }>('/auth/change-email', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email }),
    })
  },
}

// Sesión de operador separada de la sesión del local. No invalida el login del
// dueño cuando una credencial interna vence o se escribe mal.
export const altaInternaApi = {
  login: (password: string) => fetchApi<{ data: { token: string } }>('/interno/login', { method: 'POST', body: JSON.stringify({ password }) }),
  crear: (token: string, telefono: string) => fetchApi<{ token: string; restaurante: { id: number; nombre: string; email: string }; claimUrl: string }>('/interno/locales/crear-telefono', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ telefono }),
  }),
}

/** JSON del local subido en el alta interna; el onboarding lo usa para precargar negocio y carta. */
export const altaJsonKey = (restauranteId: number) => `piru:alta-json:${restauranteId}`

export function esConstructorInterno(token: string | null): boolean {
  if (!token || isTokenExpired(token)) return false
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.altaInterna === true || payload.accesoTemporalInterno === true
  } catch { return false }
}

/** ¿La sesión es la de la demo de prospección (`/demo/:username`)? */
export function esSesionDemo(token: string | null): boolean {
  if (!token || isTokenExpired(token)) return false
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.demo === true
  } catch { return false }
}

// Onboarding API
export const onboardingApi = {
  // Cierra el alta asistida. No inicia la prueba: arranca cuando el dueño verifica su WhatsApp (claim).
  terminarAlta: (token: string) => fetchApi('/onboarding/terminar-alta', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }),
  complete: async (token: string, data: any) => {
    return fetchApi('/onboarding/complete', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    })
  },
  // Claim outbound (Tarea 5): cierra el onboarding de reclamo sin tocar datos de la tienda
  // (ya construida por el fundador). Solo setea completedOnboarding=true.
  marcarCompletado: async (token: string) => {
    return fetchApi('/onboarding/marcar-completado', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// Carta IA — extracción automática del menú desde imágenes con Claude
export const cartaIaApi = {
  // Instructivo descargable (.md) para que una IA arme la carta en JSON.
  instructivoUrl: `${API_URL}/carta-ia/instructivo`,
  // Envía las imágenes (data URLs base64) y devuelve la carta detectada
  extraer: async (token: string, imagenes: string[]) => {
    return fetchApi('/carta-ia/extraer', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ imagenes }),
    })
  },
  // Valida una carta en JSON (armada por una IA o a mano) y la normaliza
  importar: async (token: string, carta: unknown) => {
    return fetchApi('/carta-ia/importar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ carta }),
    })
  },
  // Crea todos los productos (con categorías, ingredientes, variantes y extras)
  crear: async (token: string, carta: any) => {
    return fetchApi('/carta-ia/crear', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ carta }),
    })
  },
}

export type SegmentoRecompra = 'primer_pedido' | 'en_riesgo' | 'dormido' | 'perdido'
export type EstadoClienteRecompra = 'pendiente' | 'enviado' | 'control' | 'salido_por_pedido' | 'fallido'
export type ModoRecompra = 'automatico' | 'manual'
/**
 * Una receta del Motor de Recompra: el mensaje preparado para un segmento. El beneficio que
 * muestra (`descuento`) ya viene resuelto por el backend: la escalera manda y la receta sólo
 * puede bajarlo, así que elegir una receta sin descuento apaga el cupón y cambia el link.
 */
export interface RecetaRecompraOpcion {
  codigo: SegmentoRecompra
  nombre: string
  descripcion: string
  /** Hook del segmento: la primera línea del mensaje, sin la línea del cupón. */
  textoBase: string
  /** true si es la receta del segmento del cliente: la que el motor recomienda. */
  esRecomendada: boolean
  /** true si es la que se aplicó al mensaje devuelto. */
  esSeleccionada: boolean
  descuento: number
  expiraHoras: number | null
  nivel: number
}

/** `lo-mismo` abre el carrito de siempre y NUNCA lleva descuento; `reactivacion` abre con el elegido. */
export type ModalidadLinkRecompra = 'lo-mismo' | 'reactivacion'
/** De dónde salió el `%` que se va a mandar: la escalera, el techo de la receta o el operador. */
export type OrigenDescuentoRecompra = 'escalon' | 'receta' | 'manual'

/**
 * Un toque del goteo. El SEGMENTO elige la voz y el TOQUE elige el trabajo (1º relato + antojo,
 * 2º recordatorio corto, 3º cierre): son dos ejes independientes, así que `toque` y `nivel` pueden
 * diferir — el operador puede mandar el texto del 3º sin adelantar la escalera del cliente.
 */
export interface OpcionToqueRecompra {
  toque: number
  /** "1º toque", "2º toque", "3º toque". */
  titulo: string
  /** Qué trabajo hace ese toque ("recordatorio corto", "cierre"). */
  descripcion: string
  /** `%` del escalón de ese toque: el que aplicaría el motor si se lo deja por defecto. */
  descuento: number
  expiraHoras: number | null
  esActual: boolean
  /** true si es el toque que la escalera marca hoy para este cliente: el DEFAULT del diálogo. */
  esDeLaEscalera: boolean
}
export interface OpcionLinkRecompra {
  modalidad: ModalidadLinkRecompra
  titulo: string
  descripcion: string
  esActual: boolean
}
/** El catálogo de las tres decisiones, con sus defaults ya resueltos por el backend. */
export interface OpcionesMensajeRecompra {
  segmentos: { codigo: SegmentoRecompra; nombre: string; esDelCliente: boolean; esActual: boolean }[]
  toques: OpcionToqueRecompra[]
  links: OpcionLinkRecompra[]
  descuentos: { min: number; max: number; sugeridos: number[]; recomendado: number }
}

/**
 * Lo que el operador decide antes de mandar: el MENSAJE (`segmento` × `toque`), el LINK y el
 * DESCUENTO. Todo opcional: lo que no se manda queda en el default del motor (segmento recalculado
 * en vivo, toque de la escalera, `%` de ese escalón).
 */
export interface DecisionesRecompra {
  segmento?: SegmentoRecompra
  toque?: number
  link?: ModalidadLinkRecompra
  descuento?: number
}

export interface MensajeColaData {
  toqueHasta?: number;
  tipoMensaje?: string;
  segmentoCliente?: string;
  clienteId: number
  clienteNombre: string
  telefono: string
  segmento: SegmentoRecompra
  tiempoSinPedir: string
  productoFavorito: string
  incentivo: string
  /** `%` del beneficio que se va a mandar. 0 = sin descuento. */
  descuento: number
  codigoDescuento: string | null
  nivel: number
  /** Toque efectivamente aplicado a este mensaje (1..3). */
  toque: number
  /** Toque que traía la fila de la cola. Si difiere de `toque`, el operador lo cambió a mano. */
  toquePlanificado: number | null
  /** Plantilla de Meta que corresponde a (segmento × toque): qué se va a mandar si sale automático. */
  plantillaWhatsapp: string
  /** ¿La plantilla lleva encabezado con la foto del producto? Sólo el 1º toque. */
  conImagen: boolean
  /** Con qué modalidad abre el link. */
  link: ModalidadLinkRecompra
  /** De dónde salió el descuento aplicado. */
  descuentoOrigen: OrigenDescuentoRecompra
  expiraHoras: number | null
  /** Segmento que clasificó la campaña. Difiere del vivo si el cliente cambió de hábito. */
  segmentoFila: SegmentoRecompra | null
  /** Receta aplicada al mensaje (la recomendada salvo que se haya pedido otra). */
  receta: RecetaRecompraOpcion
  /** Todas las recetas disponibles con su beneficio: el menú de "cambiar mensaje". */
  recetas: RecetaRecompraOpcion[]
  /** El catálogo de las tres decisiones: con esto el diálogo no inventa defaults. */
  opciones: OpcionesMensajeRecompra
  urlTienda: string
  texto: string
  waMeUrl: string | null
  horarioSugerido?: string | null
  /** Si se puede mandar ahora y, si no, por qué. Sin permiso no viene `waMeUrl`. */
  envio?: PermisoEnvioManual
}

/** Si un mensaje manual puede salir ahora: se decide antes de abrir WhatsApp, no al registrarlo. */
export interface PermisoEnvioManual {
  puedeEnviar: boolean
  motivo: string | null
  /** Si sólo falta que llegue su hora: desde cuándo puede salir. */
  desde?: string
}

/** Lo que el backend registró al marcar una fila como enviada: es la auditoría del envío manual. */
export interface EnvioManualRecompra {
  toque: number | null
  nivel: number | null
  descuento: number
  link: ModalidadLinkRecompra | null
  codigoDescuento: string | null
}
export interface PaginadoRecompra<T> { items: T[]; pagina: number; limite: number; total: number; paginas: number }
export interface ColaRecompraItem {
  diaSemana: number;
  minutoDia: number;
  tipoMensaje?: string;
  id: number; clienteId: number; clienteNombre: string; telefono: string | null
  segmento: SegmentoRecompra | 'activo' | 'vip'; poblacion: 'flujo' | 'stock'; rol: 'contactado'
  /** Toque que le toca a esta fila (1..3). Null sólo en las filas de control. */
  toque: number | null
  prioridad: number; dueDate: string | null; fechaProyectada: string; posicionPrioridad: number
  horarioSugerido?: string | null
  totalGastado: number; ultimoPedidoAt: string | null; createdAt: string | null
}
export interface HistorialRecompraItem {
  tipoMensaje?: string

  id: number; clienteId: number; clienteNombre: string; telefono: string | null
  segmento: SegmentoRecompra | 'activo' | 'vip'; poblacion: 'flujo' | 'stock'; origenContacto: 'automatico' | 'manual'
  estadoDespacho: 'entregado' | 'fallido'; plantillaWhatsapp: string; codigoDescuento: string | null
  nivel: number | null; fechaHora: string | null; errorEnvio: string | null
  /** Toque que salió en este despacho. */
  toque: number | null
  /** Con qué link salió (`lo-mismo` no lleva descuento). */
  linkModalidad: string | null
  /** `%` que se mandó. 0 = sin descuento. */
  descuentoEnviado: number | null
}
export interface ClienteMotorRecompra {
  id: number; clienteId: number; clienteNombre: string; telefono: string | null
  segmento: SegmentoRecompra; poblacion: 'flujo' | 'stock'; rol: 'contactado' | 'control'
  estado: EstadoClienteRecompra; prioridad: number; ticketPromedio: number; ultimoPedidoAt: string | null
  dueDate: string | null; enviadoAt: string | null
  /** Toque de esta fila (1..3): permite leer el recorrido "1º enviado · 2º pendiente". */
  toque: number | null
  /** Cuántos toques lleva desde su último pedido: es el avance crudo de la escalera. */
  toquesDesdeUltimoPedido: number
  protecciones: { horarioSilencioActivo: boolean; cooldownHasta: string | null; topeFrecuenciaAlcanzado: boolean; toques30Dias: number; maximoToques30Dias: number; optOut: boolean }
}

// ── Motor de Recompra · agenda continua e historial ──
// Los tipos de programaciones se conservan para el historial anterior.

export type EstadoMotorLocal = 'activa' | 'pausada_sin_saldo' | 'pausada_manual'
export type EstadoProgramacion = 'activa' | 'completada' | 'pausada_sin_saldo' | 'pausada_manual' | 'cancelada'
export type OrigenProgramacion = 'goteo' | 'programada' | 'dia_flojo' | 'semanal'

export interface ConfigMotorRecompra {
  toqueHasta: number;
  automaticoDisponible?: boolean
  restauranteId: number
  estado: EstadoMotorLocal
  modo: ModoRecompra
  cupoDiario: number
  /** Días entre el 1º y el 2º toque (y entre el 2º y el 3º). Piso anti-spam: nunca menos de 2. */
  diasToque2: number
  diasToque3: number
  porcentajeControl: number
  ultimoDrenajeDia: string | null
  avisoSinSaldoAt: string | null
}

export interface ProgramacionResumen {
  id: number
  origen: OrigenProgramacion
  fechaObjetivo?: string | null
  horaObjetivo?: number | null
  mensaje?: string | null
  descuentoPorcentaje?: number | null
  estado: EstadoProgramacion
  segmento: SegmentoRecompra | null
  /** N que pidió el dueño (mensajes a enviar). Null en las campañas legacy. */
  cantidadObjetivo: number | null
  /** Hasta qué toque llega la tanda (1..3). */
  toqueHasta: number
  diasToque2: number
  diasToque3: number
  porcentajeControl: number
  programadaAt: string | null
  /** Clientes distintos que recibieron al menos un toque. */
  contactados: number
  control: number
  /** Toques enviados: una tanda de N con 3 toques puede llegar a 3N. */
  enviados: number
  pendientes: number
  fallidos: number
  /** Cuándo vuelve a salir algo de esta tanda (menor `dueDate` pendiente). */
  proximoDespachoAt: string | null
  /** Techo de mensajes de la tanda: `cantidadObjetivo × toqueHasta`. */
  mensajesObjetivo: number
}

export interface CandidatoLote {
  motivo?: string | null
  optOut?: boolean
  topeAlcanzado?: boolean
  cooldownHasta?: string | null
  yaEnTanda?: boolean
  clienteId: number; nombre: string; telefono: string; segmento: SegmentoRecompra
  diasDesdeUltimo: number | null; totalGastado: number; ticketPromedio: number
  toquesDesdeUltimoPedido: number; proximoNivel: number
  /** El día y la hora en que le tocaría salir si se lo programa ahora ("Viernes 21:00 hs"). */
  horarioSugerido: string
  dueDate: string
  /** false = ya está comprometido en otra tanda viva: la UI no lo deja elegir. */
  elegible: boolean
}

export interface PreviewProgramacion {
  segmento: SegmentoRecompra | null
  candidatos: CandidatoLote[]
  /** Ids que se apartarían como grupo de control si se programara así. */
  controlSugerido: number[]
  /** Coincidencias de `buscar` en TODA la cohorte, para agregar a alguien puntual. */
  busqueda: CandidatoLote[]
  resumen: {
    porSegmento: { segmento: SegmentoRecompra; elegibles: number; facturacionEnJuego: number }[]
    totalElegibles: number
    totalEnTanda: number
    cantidad: number; cantidadMin: number; cantidadMax: number
    cupoDiario: number; enviadosHoy: number; cupoRestanteHoy: number
    saldoMarketing: number; modo: ModoRecompra
    diasToque2: number; diasToque3: number; diasMinEntreToques: number
    porcentajeControl: number
    horarioSilencio: boolean
  }
}

/** Lo que el dueño elige en el asistente. Todo opcional salvo la cantidad. */
export interface EspecificacionProgramacion {
  soloIncluidos?: boolean
  fechaObjetivo?: string | null
  horaObjetivo?: number | null
  mensaje?: string | null
  descuentoPorcentaje?: number | null
  segmento?: SegmentoRecompra | null
  cantidad?: number | null
  toqueHasta?: number | null
  diasToque2?: number | null
  diasToque3?: number | null
  porcentajeControl?: number | null
  incluirIds?: number[] | null
  excluirIds?: number[] | null
}

export interface ResultadoProgramacion {
  ok: boolean
  campanaId?: number
  cantidad: number
  control: number
  filasCreadas: number
  omitidos: { clienteId: number; motivo: 'no_elegible' | 'ya_en_tanda' | 'excluido' }[]
  porSegmento: { segmento: SegmentoRecompra; contactar: number; control: number }[]
  primerDespachoAt: string | null
  cupoDiario: number
  diasToque2: number
  diasToque3: number
  porcentajeControl: number
  toqueHasta: number
}

/** El universo disponible para programar cuando todavía no hay tandas vivas. */
export interface PlanActivacionRecompra {
  totalDetectados: number
  totalContactar: number
  totalControl: number
  porSegmento: { segmento: SegmentoRecompra; detectados: number; facturacionEnJuego: number }[]
  primerSegmento: SegmentoRecompra | null
  cupoSugerido: number
  saldoMarketing: number
  diasCubiertos: number
  /** Clientes ya comprometidos en una tanda viva: no se pueden volver a programar. */
  enTanda: number
}

/** Marcador AGREGADO de todas las tandas vivas (no de una sola). */
export interface DashboardRecompra {
  estado: EstadoMotorLocal
  modo: ModoRecompra
  cupoDiario: number
  /** Envíos de hoy contra el cupo del local, que es compartido por todas las tandas. */
  enviadosHoy: number
  totalEnviados: number
  enCola: number
  /** Clientes ÚNICOS con al menos un toque enviado. */
  contactados: number
  /** Toques enviados: `contactados` ≤ `toquesEnviados` ≤ 3 × `contactados`. */
  toquesEnviados: number
  volvieron: number
  plataRecuperada: number
  control: number
  controlVolvieron: number
  tasaContactados: number
  tasaControl: number
  saldoMarketing: number
  activadaAt: string | null
  pausadaAt: string | null
}

/** La pantalla del motor entera: config del local, tandas, marcador y universo disponible. */
export interface EstadoMotorRecompra {
  /** true si hay al menos una tanda viva: decide si la pantalla muestra el marcador o el plan. */
  activa: boolean
  config: ConfigMotorRecompra
  campana: DashboardRecompra | null
  programaciones: ProgramacionResumen[]
  /** Se devuelve SIEMPRE: es el insumo del asistente de programación. */
  plan: PlanActivacionRecompra
  saldoMarketing: number
}

function queryRecompra(params: Record<string, string | number | null | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value != null && value !== '') query.set(key, String(value))
  const serialized = query.toString()
  return serialized ? `?${serialized}` : ''
}

export const clientesApi = {
  indicePos: (token: string, sucursalId?: number) => fetchApi<{ success: boolean; data: unknown }>(`/clientes/indice-pos${sucursalId ? `?sucursalId=${sucursalId}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
  }),
  getAll: async (token: string, options?: { soloDespachados?: boolean }) => {
    const query = options?.soloDespachados ? '?soloDespachados=true' : ''
    return fetchApi(`/clientes/list${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
  eliminarPedido: async (token: string, clienteId: number, pedidoId: number) => {
    return fetchApi(`/clientes/${clienteId}/pedidos/${pedidoId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  eliminar: async (token: string, clienteId: number) => {
    return fetchApi(`/clientes/${clienteId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  // Motor de Recompra · 4.2 — envía el próximo toque de la escalera de recupero al cliente.
  enviarRecupero: async (token: string, clienteId: number) => {
    return fetchApi(`/clientes/${clienteId}/recupero`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID(),
      },
    })
  },
  // Motor de Recompra · programaciones — estado del motor: PLAN (sin tandas vivas) o DASHBOARD
  // agregado, más la config del local, las tandas y el universo disponible para programar.
  recompraEstado: async (token: string) => {
    return fetchApi<{ success: boolean; data: EstadoMotorRecompra }>('/clientes/recompra/estado', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  // El universo del asistente: candidatos en orden de prioridad con su día y hora, el control que se
  // apartaría y las coincidencias de `buscar` en toda la cohorte. No escribe nada.
  previewProgramacionRecompra: async (token: string, params: {
    segmento?: SegmentoRecompra | null; cantidad?: number | null; buscar?: string | null; limite?: number | null
  } = {}) => {
    return fetchApi<{ success: boolean; data: PreviewProgramacion }>(
      `/clientes/recompra/programar/preview${queryRecompra(params)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
  },
  // LA DECISIÓN: crea la tanda y deja agendados los envíos. No manda nada; el goteo lo hace el tick.
  programarRecompra: async (token: string, spec: EspecificacionProgramacion) => {
    return fetchApi<{ success: boolean; message: string; data: ResultadoProgramacion }>('/clientes/recompra/programar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(spec),
    })
  },
  programacionesRecompra: async (token: string, limite = 20) => {
    return fetchApi<{ success: boolean; data: ProgramacionResumen[] }>(
      `/clientes/recompra/programaciones?limite=${limite}`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
  },
  // Cancela una tanda: lo que todavía no salió, no sale. Lo ya enviado y el control se conservan.
  cancelarProgramacionRecompra: async (token: string, campanaId: number) => {
    return fetchApi<{ success: boolean; message: string; data: { ok: boolean; canceladas: number } }>(
      `/clientes/recompra/programaciones/${campanaId}/cancelar`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    )
  },
  pausarRecompra: async (token: string) => {
    return fetchApi('/clientes/recompra/pausar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  reanudarRecompra: async (token: string) => {
    return fetchApi('/clientes/recompra/reanudar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  // La config es del LOCAL (cupo, modo, días entre toques y % de control), no de una tanda.
  configRecompra: async (token: string, config: number | {
    cupoDiario?: number; modo?: ModoRecompra; diasToque2?: number; diasToque3?: number; porcentajeControl?: number
  }) => {
    const body = typeof config === 'number'
      ? { cupoDiario: config }
      : config
    return fetchApi<{ success: boolean; message: string; data: { config: ConfigMotorRecompra } }>('/clientes/recompra/config', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  },
  modoRecompra: async (token: string, modo: ModoRecompra) => {
    return fetchApi<{ success: boolean; data: { modo: ModoRecompra } }>('/clientes/recompra/modo', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo }),
    })
  },
  // Mensaje preparado de una fila de la cola, con las DECISIONES del operador aplicadas: `segmento`
  // (el mensaje), `toque` (el tramo), `link` y `descuento`. Sin decisiones devuelve los defaults del
  // motor: el segmento recalculado en vivo, el toque de la escalera y el `%` de ese escalón.
  mensajeColaRecompra: async (token: string, filaId: number, decisiones: DecisionesRecompra = {}) => {
    return fetchApi<{ success: boolean; data: MensajeColaData }>(`/clientes/recompra/cola/${filaId}/mensaje${queryRecompra({
      segmento: decisiones.segmento,
      toque: decisiones.toque,
      link: decisiones.link,
      descuento: decisiones.descuento,
    })}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  // El envío manual es donde el cupón se emite de verdad: el diálogo previsualiza, esto registra.
  // La respuesta devuelve lo que quedó grabado (toque, nivel, `%`, link y código) para poder auditarlo.
  marcarEnviadoColaRecompra: async (token: string, filaId: number, decisiones: DecisionesRecompra = {}) => {
    return fetchApi<{ success: boolean; message: string; data: EnvioManualRecompra }>(`/clientes/recompra/cola/${filaId}/marcar-enviado`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(decisiones),
    })
  },
  recompraCola: async (token: string, params: { pagina?: number; limite?: number; segmento?: string; poblacion?: string; campanaId?: number } = {}) => {
    return fetchApi<{ success: boolean; data: PaginadoRecompra<ColaRecompraItem> }>(`/clientes/recompra/cola${queryRecompra(params)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  recompraHistorial: async (token: string, params: { pagina?: number; limite?: number; segmento?: string; estado?: string; campanaId?: number } = {}) => {
    return fetchApi<{ success: boolean; data: PaginadoRecompra<HistorialRecompraItem> }>(`/clientes/recompra/historial${queryRecompra(params)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  recompraClientes: async (token: string, params: { pagina?: number; limite?: number; segmento?: string; poblacion?: string; rol?: string; estado?: string; campanaId?: number } = {}) => {
    return fetchApi<{ success: boolean; data: PaginadoRecompra<ClienteMotorRecompra> }>(`/clientes/recompra/clientes${queryRecompra(params)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// =============================================================================
// Crecimiento — contrato aditivo del MVP. Las pantallas consumen estos tipos
// en lugar de depender de detalles de tablas o de los aliases de recompra.
// =============================================================================
export type SegmentoCrecimiento = 'nuevo' | 'activo' | 'vip' | 'en_riesgo' | 'dormido' | 'perdido'
export type RecetaCrecimiento = 'segunda_compra' | 'mantener_ritmo' | 'beneficio_vip' | 'volver_a_tiempo' | 'recuperar_habito' | 'ultimo_intento'
export type DestinoCrecimiento =
  | { tipo: 'tienda' }
  | { tipo: 'producto'; productoId: number; nombreProducto?: string | null }
  | { tipo: 'carrito'; carritoRep: string }

export type CategoriaCampana =
  | 'historias_instagram'
  | 'reels_tiktok'
  | 'pauta_digital'
  | 'qr_salon_mostrador'
  | 'volantes_packaging'
  | 'whatsapp_difusion'
  | 'influencers_colaboraciones'

export interface CampanaCrecimiento {
  diaSemana?: number | null;
  id: number
  slug: string
  nombre: string
  tipo: 'adquisicion' | 'recompra' | 'retencion' | 'lo_mismo' | 'reactivacion'
  categoria?: CategoriaCampana | null
  recetaCodigo: RecetaCrecimiento | null
  estado: 'borrador' | 'activa' | 'inactiva'
  destinoTipo: DestinoCrecimiento['tipo']
  productoId: number | null
  carritoRep: string | null
  codigoDescuentoId: number | null
  descuentoProductoPorcentaje: number
  limiteUsos: number | null
  usosActuales: number
  fechaInicio: string | null
  fechaFin: string | null
  visitas: number
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  utmTerm: string | null
  utmContent: string | null
  inversionManual: number | string
  usaGrupoControl: boolean
  activadaAt?: string | null
  desactivadaAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface OportunidadCrecimiento {
  cliente: { id: number; nombre: string }
  diagnostico: {
    segmento: SegmentoCrecimiento; esVip: boolean; cadenciaDias: number | null
    diasDesdeUltimo: number | null; ticketPromedio: number; cantidadPedidos: number; totalGastado: number
  }
  receta: { codigo: RecetaCrecimiento; nombre: string; descripcion: string; metricaPrincipal: string }
  destino: DestinoCrecimiento
  incentivoSugerido: { descuentoPorcentaje: number; expiraHoras: number | null }
  textoSugerido: string
  prioridad: 'normal' | 'alta'
  tituloOportunidad: string
  elegibilidad: { elegible: boolean; bloqueos: Array<{ motivo: string; mensaje: string }> }
  ultimoEnlacePreparado: EnlaceCrecimiento | null
}

export interface EnlaceCrecimiento {
  id: number
  clienteId: number | null
  campanaId: number | null
  recetaCodigo: RecetaCrecimiento | null
  destinoTipo: DestinoCrecimiento['tipo']
  productoId: number | null
  carritoRep: string | null
  codigoDescuentoId: number | null
  activo: boolean
  expiraAt: string | null
  createdAt: string
}

export interface FiltrosCrecimiento { from?: string; to?: string; campaniaId?: number; sucursalId?: number }
export interface ResumenCrecimiento {
  filtros: { from: string | null; to: string | null; campaniaId: number | null; sucursalId: number | null }
  metricas: Record<'ventas' | 'pedidos' | 'ticketPromedio' | 'clientesNuevos' | 'clientesRecurrentes' | 'sesiones' | 'conversion' | 'revenueAtribuido' | 'descuentos' | 'descuentosAtribuidos' | 'enlacesCreados' | 'contactos' | 'mensajesPagos' | 'costoMensajes' | 'inversionManual' | 'costoTotal' | 'retorno', number> & { visitas?: number }
  funnel: Record<'session_start' | 'product_view' | 'add_to_cart' | 'checkout_start' | 'purchase' | 'add_other_product', number>
  oportunidades: { porSegmento: Record<string, number>; porReceta: Record<string, number>; total: number }
  recompra: { pedidosAtribuidos: number; revenueAtribuido: number }
  incremental: { disponible: boolean; motivo?: string }
  campanas: Array<Pick<CampanaCrecimiento, 'id' | 'nombre' | 'slug' | 'tipo'> & { metricas: ResumenCrecimiento['metricas']; incremental: ResumenCrecimiento['incremental'] }>
}

export interface PrepararEnlaceCrecimiento {
  clienteId: number
  campanaId?: number | null
  tipoCampana?: 'lo_mismo' | 'reactivacion'
  descuentoPorcentaje?: number
  expiraHoras?: number | null
  recetaCodigo?: RecetaCrecimiento
  codigoDescuentoId?: number | null
  incentivo?: { descuentoPorcentaje: number; expiraHoras: number | null }
  incentivoConfirmado?: boolean
  expiraEnHoras?: number
  idempotenciaClave: string
}
export interface ContactarEnlaceCrecimiento { token: string; idempotenciaClave: string }
export interface CrearCampanaCrecimiento {
  diaSemana?: number | null;
  slug: string; nombre: string; tipo: 'adquisicion' | 'recompra' | 'retencion' | 'lo_mismo' | 'reactivacion'; recetaCodigo?: RecetaCrecimiento | null
  categoria?: CategoriaCampana | null
  estado?: CampanaCrecimiento['estado']; destinoTipo: DestinoCrecimiento['tipo']; productoId?: number | null
  carritoRep?: string | null; codigoDescuentoId?: number | null; utmSource?: string | null; utmMedium?: string | null
  utmCampaign?: string | null; utmTerm?: string | null; utmContent?: string | null; inversionManual?: number; usaGrupoControl?: boolean
  descuentoProductoPorcentaje?: number; limiteUsos?: number | null; fechaInicio?: string | null; fechaFin?: string | null
}
type ActualizarCampanaCrecimiento = Partial<Omit<CrearCampanaCrecimiento, 'slug'>>

const queryCrecimiento = (filtros?: object) => {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(filtros ?? {})) if (valor != null) params.set(clave, String(valor))
  const query = params.toString()
  return query ? `?${query}` : ''
}
const authCrecimiento = (token: string) => ({ Authorization: `Bearer ${token}` })

export const crecimientoApi = {
  resumen: (token: string, filtros?: FiltrosCrecimiento) => fetchApi<{ success: boolean; data: ResumenCrecimiento }>(`/marketing/resumen${queryCrecimiento(filtros)}`, { headers: authCrecimiento(token) }),
  oportunidades: (token: string, filtros?: { segmento?: SegmentoCrecimiento; receta?: RecetaCrecimiento }) => fetchApi<{ success: boolean; data: { oportunidades: OportunidadCrecimiento[]; total: number } }>(`/marketing/oportunidades${queryCrecimiento(filtros)}`, { headers: authCrecimiento(token) }),
  recomendacion: (token: string, clienteId: number) => fetchApi<{ success: boolean; data: OportunidadCrecimiento }>(`/marketing/clientes/${clienteId}/recomendacion`, { headers: authCrecimiento(token) }),
  prepararEnlace: (token: string, data: PrepararEnlaceCrecimiento) => fetchApi<{ success: boolean; data: { enlace: EnlaceCrecimiento; token?: string; campanaSlug?: string; campanaCodigo?: string; modalidad?: string; dto?: number; idempotente: boolean; receta?: OportunidadCrecimiento['receta']; destino?: DestinoCrecimiento; textoSugerido?: string } }>('/marketing/enlaces', { method: 'POST', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  copiarEnlace: (token: string, enlaceId: number, data: ContactarEnlaceCrecimiento) => fetchApi<{ success: boolean; data: { url: string; entregado: false; idempotente: boolean } }>(`/marketing/enlaces/${enlaceId}/copiar`, { method: 'POST', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  abrirWaMe: (token: string, enlaceId: number, data: ContactarEnlaceCrecimiento) => fetchApi<{ success: boolean; data: { url: string; waMeUrl: string; entregado: false; idempotente: boolean } }>(`/marketing/enlaces/${enlaceId}/wa-me`, { method: 'POST', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  enviarConPiru: (token: string, enlaceId: number, data: ContactarEnlaceCrecimiento) => fetchApi<{ success: boolean; data: { entregado: boolean; idempotente: boolean } }>(`/marketing/enlaces/${enlaceId}/enviar-whatsapp`, { method: 'POST', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  listarCampanas: (token: string) => fetchApi<{ success: boolean; data: CampanaCrecimiento[] }>('/marketing/campanas', { headers: authCrecimiento(token) }),
  obtenerCampana: (token: string, id: number) => fetchApi<{ success: boolean; data: CampanaCrecimiento }>(`/marketing/campanas/${id}`, { headers: authCrecimiento(token) }),
  crearCampana: (token: string, data: CrearCampanaCrecimiento) => fetchApi<{ success: boolean; data: CampanaCrecimiento }>('/marketing/campanas', { method: 'POST', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  actualizarCampana: (token: string, id: number, data: ActualizarCampanaCrecimiento) => fetchApi<{ success: boolean; data: CampanaCrecimiento }>(`/marketing/campanas/${id}`, { method: 'PUT', headers: authCrecimiento(token), body: JSON.stringify(data) }),
  desactivarCampana: (token: string, id: number) => fetchApi<{ success: boolean; data: CampanaCrecimiento }>(`/marketing/campanas/${id}/desactivar`, { method: 'POST', headers: authCrecimiento(token) }),
  eliminarCampana: (token: string, id: number) => fetchApi<{ success: boolean; eliminada?: boolean; desactivada?: boolean; data?: CampanaCrecimiento }>(`/marketing/campanas/${id}`, { method: 'DELETE', headers: authCrecimiento(token) }),
  resultadosCampana: (token: string, id: number, filtros?: Omit<FiltrosCrecimiento, 'campaniaId'>) => fetchApi<{ success: boolean; data: ResumenCrecimiento }>(`/marketing/campanas/${id}/resultados${queryCrecimiento(filtros)}`, { headers: authCrecimiento(token) }),
  resultadosOrganico: (token: string, filtros?: Omit<FiltrosCrecimiento, 'campaniaId'>) => fetchApi<{ success: boolean; data: ResumenCrecimiento }>(`/marketing/organico/resultados${queryCrecimiento(filtros)}`, { headers: authCrecimiento(token) }),
}

// Restaurante API
export const restauranteApi = {
  getProfile: async (token: string) => {
    return fetchApi('/restaurante/profile', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Inventario del claim para la cuenta autenticada (checklist "esto ya está listo" del onboarding
  // outbound, Tarea 5). Mismo shape que el preview público (ClaimInventario).
  inventarioClaim: async (token: string) => {
    return fetchApi<{ success: boolean; inventario: ClaimInventario }>('/restaurante/inventario-claim', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  completeProfile: async (
    token: string,
    data: {
      nombre: string
      direccion: string
      telefono: string
      imagenUrl: string
    }
  ) => {
    return fetchApi('/restaurante/complete-profile', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    data: {
      nombre?: string
      direccion?: string
      telefono?: string
      image?: string // Base64 de la imagen
      imageLight?: string // Base64 del logo modo claro
      username?: string
      tienda?: TiendaConfig | null
      colorPrimario?: string
      colorSecundario?: string
      usarColorUnico?: boolean
      direccionTexto?: string | null
      direccionLat?: number | null
      direccionLng?: number | null
      direccionSoloTexto?: boolean
      envioCobraCadeteria?: boolean
      envioCoordinarFueraZona?: boolean
      envioCoordinarRadioKm?: number
      deliveryFee?: string
      /** ID público del contenedor GTM; null o vacío lo desconfigura. */
      gtmContainerId?: string | null
      /** ID público del pixel de Meta; null o vacío lo desconfigura. */
      metaPixelId?: string | null
    }
  ) => {
    return fetchApi('/restaurante/update', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  toggleCarrito: async (token: string) => {
    return fetchApi('/restaurante/toggle-carrito', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleSplitPayment: async (token: string) => {
    return fetchApi('/restaurante/toggle-split-payment', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleItemTracking: async (token: string) => {
    return fetchApi('/restaurante/toggle-item-tracking', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleSoloCartaDigital: async (token: string) => {
    return fetchApi('/restaurante/toggle-solo-carta-digital', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleSistemaPuntos: async (token: string) => {
    return fetchApi('/restaurante/toggle-sistema-puntos', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleDisenoAlternativo: async (token: string) => {
    return fetchApi('/restaurante/toggle-diseno-alternativo', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleOrderGroupEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-order-group-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleNotificarClientesWhatsapp: async (token: string) => {
    return fetchApi('/restaurante/toggle-notificar-clientes-whatsapp', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleModoConfirmacionManual: async (token: string) => {
    return fetchApi('/restaurante/toggle-modo-confirmacion-manual', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleWhatsappEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-whatsapp-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleCardsPaymentsEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-cards-payments-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleCucuruEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-cucuru-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleDeliveryEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-delivery-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  toggleTakeawayEnabled: async (token: string) => {
    return fetchApi('/restaurante/toggle-takeaway-enabled', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  getHorarios: async (token: string) => {
    return fetchApi('/restaurante/horarios', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  updateHorarios: async (
    token: string,
    horarios: Array<{ diaSemana: number; horaApertura: string; horaCierre: string }>
  ) => {
    return fetchApi('/restaurante/horarios', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ horarios }),
    })
  },

  configurarRapiboy: async (token: string, rapiboyToken: string) => {
    return fetchApi('/restaurante/configurar-rapiboy', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ token: rapiboyToken })
    })
  },

  borrarRapiboy: async (token: string) => {
    return fetchApi('/restaurante/borrar-rapiboy', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  },

  configurarTalo: async (token: string, taloClientId: string, taloClientSecret: string, taloUserId: string) => {
    return fetchApi('/restaurante/configurar-talo', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ taloClientId, taloClientSecret, taloUserId })
    })
  },

  updatePasarelaPago: async (
    token: string,
    data: {
      proveedorPago?: 'cucuru' | 'talo' | 'mercadopago' | 'manual'
      taloClientId?: string | null
      taloClientSecret?: string | null
      taloUserId?: string | null
    }
  ) => {
    return fetchApi('/restaurante/pasarela-pago', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  updateMetodosPago: async (
    token: string,
    data: {
      mercadopagoCheckout?: boolean
      mercadopagoBricks?: boolean
      transferenciaAutomatica?: boolean
      transferenciaManual?: boolean
      efectivo?: boolean
      transferenciaAlias?: string
    }
  ) => {
    return fetchApi('/restaurante/metodos-pago', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  togglePermitirPedidosProgramados: async (token: string) => {
    return fetchApi('/restaurante/toggle-permitir-pedidos-programados', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  toggleUsarFranjasHorario: async (token: string) => {
    return fetchApi('/restaurante/toggle-usar-franjas-horario', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  toggleSoloPedidosProgramados: async (token: string) => {
    return fetchApi('/restaurante/toggle-solo-pedidos-programados', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  getFranjasHorario: async (token: string) => {
    return fetchApi('/restaurante/franjas-horario', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  createFranjaHorario: async (token: string, data: { nombre: string; horaInicio: string; horaFin: string; activo?: boolean; cupo?: number | null }) => {
    return fetchApi('/restaurante/franjas-horario', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },

  updateFranjaHorario: async (token: string, id: number, data: { nombre?: string; horaInicio?: string; horaFin?: string; activo?: boolean; cupo?: number | null }) => {
    return fetchApi(`/restaurante/franjas-horario/${id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },

  deleteFranjaHorario: async (token: string, id: number) => {
    return fetchApi(`/restaurante/franjas-horario/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  resetCupoFranjaHorario: async (token: string, id: number) => {
    return fetchApi(`/restaurante/franjas-horario/${id}/reset-cupo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// Cucuru API
export const cucuruApi = {
  configurar: async (token: string, apiKey: string, collectorId: string) => {
    return fetchApi('/restaurante/configurar-cucuru', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ apiKey, collectorId })
    })
  },
  reconfigurarWebhook: async (token: string) => {
    return fetchApi('/restaurante/reconfigurar-webhook-cucuru', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  }
}

// Categorías API
export const categoriasApi = {
  getAll: async (token: string) => {
    return fetchApi('/categoria', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (
    token: string,
    data: {
      nombre: string
      esBebida?: boolean
    }
  ) => {
    return fetchApi('/categoria/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    data: {
      id: number
      nombre?: string
      esBebida?: boolean
    }
  ) => {
    return fetchApi('/categoria/update', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  reorder: (token: string, categoriaIds: number[]) => {
    return fetchApi('/categoria/reorder', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ categoriaIds }),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/categoria/delete/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Productos API
export const productosApi = {
  getAll: async (token: string) => {
    return fetchApi('/producto', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  /** Copia a R2 fotos de producto que vienen por URL (importación de carta en JSON). */
  importarImagenes: async (token: string, urls: string[]) => {
    return fetchApi('/producto/imagenes/desde-url', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ urls }),
    })
  },

  create: async (
    token: string,
    data: {
      nombre: string
      descripcion: string
      precio: number
      image?: string // Data URL (se sube) o URL propia de R2 ya subida (se conserva)
      /** Fotos adicionales en orden: data URL nueva o URL ya subida (se conserva). */
      imagenesExtra?: string[]
      activo?: boolean
      categoriaId?: number | null
      ingredienteIds?: number[]
      agregadoIds?: number[]
      agregadoIdsSecundarios?: number[]
      variantes?: Array<{ id?: number; nombre: string; precio: number; puntosNecesarios?: number | null }>
      variantesSecundarias?: Array<{ id?: number; nombre: string; precio: number }>
      /** La posición define el grupo (0 → 3). [] borra todos; ausente no los toca. */
      gruposVariantesExtra?: Array<{ titulo: string; opciones: Array<{ id?: number; nombre: string; precio: number }> }>
      tituloVariantesPrimarias?: string
      tituloVariantesSecundarias?: string
      tituloExtrasPrimarios?: string
      tituloExtrasSecundarios?: string
      permiteNota?: boolean
      eventoSucursalId?: number | null
      tituloNota?: string
      etiquetas?: string[]
      puntosGanados?: number
      puntosNecesarios?: number
      soloCanjePuntos?: boolean
      descuento?: number
    }
  ) => {
    return fetchApi('/producto/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    data: {
      id: number
      nombre?: string
      descripcion?: string
      precio?: number
      image?: string // Data URL, URL propia de R2 o una URL que el producto ya tenía para promoverla a portada
      eliminarImagen?: boolean
      imagenesExtra?: string[]
      categoriaId?: number | null
      ingredienteIds?: number[]
      agregadoIds?: number[]
      agregadoIdsSecundarios?: number[]
      variantes?: Array<{ id?: number; nombre: string; precio: number; puntosNecesarios?: number | null }>
      variantesSecundarias?: Array<{ id?: number; nombre: string; precio: number }>
      /** La posición define el grupo (0 → 3). [] borra todos; ausente no los toca. */
      gruposVariantesExtra?: Array<{ titulo: string; opciones: Array<{ id?: number; nombre: string; precio: number }> }>
      tituloVariantesPrimarias?: string
      tituloVariantesSecundarias?: string
      tituloExtrasPrimarios?: string
      tituloExtrasSecundarios?: string
      permiteNota?: boolean
      eventoSucursalId?: number | null
      tituloNota?: string
      activo?: boolean
      etiquetas?: string[]
      puntosGanados?: number
      puntosNecesarios?: number
      soloCanjePuntos?: boolean
      descuento?: number
    }
  ) => {
    return fetchApi('/producto/update', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/producto/delete/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  backfillEtiquetas: async (token: string) => {
    return fetchApi('/producto/backfill-etiquetas', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  bulkDescuento: (token: string, data: { productoIds: number[], descuento: number, descuentoFechaInicio?: string | null, descuentoFechaFin?: string | null }) =>
    fetchApi('/producto/bulk-descuento', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    }),

  // Eliminar varios productos a la vez. El backend devuelve `eliminados` y
  // `bloqueados` (productos con pedidos asociados que no se pudieron borrar).
  bulkDelete: (token: string, productoIds: number[]) =>
    fetchApi('/producto/bulk-delete', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ productoIds }),
    }),

  // Quitar los productos de ejemplo de la tienda nueva. Los que ya se usaron en un pedido quedan
  // desactivados (`desactivados`) para conservar el historial.
  quitarEjemplos: (token: string) =>
    fetchApi<{ success: boolean; borrados: number; desactivados: number }>('/producto/ejemplos', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  // Reordenar productos (drag & drop): productoIds en el orden deseado
  reorder: (token: string, productoIds: number[]) =>
    fetchApi('/producto/reorder', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ productoIds }),
    }),
}

// ── Tienda de indumentaria (alfajor) ──
// Pantalla de un solo local: el backend rechaza con 403 a cualquier restaurante que no
// sea el id 6, así que estos métodos sólo sirven desde esa cuenta.

export interface RopaColor {
  nombre: string
  hex: string
}

export interface RopaProducto {
  id: number
  nombre: string
  subtitulo: string | null
  descripcion: string | null
  composicion: string | null
  fit: string | null
  precio: number
  precioAnterior: number | null
  categoria: string | null
  imagenes: string[]
  talles: string[]
  colores: RopaColor[]
  stock: number | null
  activo: boolean
  orden: number
}

export interface RopaProductoInput {
  nombre: string
  subtitulo?: string | null
  descripcion?: string | null
  composicion?: string | null
  fit?: string | null
  precio: number
  precioAnterior?: number | null
  categoria?: string | null
  /** Cada entrada es un data URL (se sube a R2) o una URL ya subida (se conserva). */
  imagenes?: string[]
  talles?: string[]
  colores?: RopaColor[]
  stock?: number | null
  activo?: boolean
  orden?: number
}

export interface RopaPedidoItem {
  id: number
  productoId: number
  nombreProducto: string
  imagenUrl: string | null
  talle: string | null
  colorNombre: string | null
  colorHex: string | null
  cantidad: number
  precioUnitario: number
}

export type RopaEstado = 'pendiente' | 'preparando' | 'enviado' | 'entregado' | 'cancelado'

export interface RopaPedido {
  id: number
  nombreCliente: string
  telefono: string
  email: string | null
  tipoEntrega: 'retiro' | 'envio'
  direccion: string | null
  ciudad: string | null
  codigoPostal: string | null
  notas: string | null
  subtotal: number
  costoEnvio: number
  total: number
  metodoPago: string | null
  pagado: boolean
  estadoPago: 'pendiente' | 'pagado' | 'fallido'
  estado: RopaEstado
  aliasTransferencia: string | null
  cvuTransferencia: string | null
  createdAt: string
  items: RopaPedidoItem[]
}

export const ropaApi = {
  resumen: (token: string) =>
    fetchApi<{ success: boolean; data: { pendientesPago: number; pendientesEntrega: number; totalPedidos: number; totalProductos: number } }>(
      '/ropa/admin/resumen',
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  productos: (token: string) =>
    fetchApi<{ success: boolean; productos: RopaProducto[] }>('/ropa/admin/productos', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),

  crearProducto: (token: string, data: RopaProductoInput) =>
    fetchApi<{ success: boolean; id: number }>('/ropa/admin/productos', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),

  actualizarProducto: (token: string, id: number, data: Partial<RopaProductoInput>) =>
    fetchApi<{ success: boolean }>(`/ropa/admin/productos/${id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),

  eliminarProducto: (token: string, id: number) =>
    fetchApi<{ success: boolean }>(`/ropa/admin/productos/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  pedidos: (token: string, estado?: RopaEstado) =>
    fetchApi<{ success: boolean; pedidos: RopaPedido[] }>(
      `/ropa/admin/pedidos${estado ? `?estado=${estado}` : ''}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  cambiarEstado: (token: string, id: number, estado: RopaEstado) =>
    fetchApi<{ success: boolean }>(`/ropa/admin/pedidos/${id}/estado`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ estado }),
    }),

  marcarPagado: (token: string, id: number, pagado: boolean) =>
    fetchApi<{ success: boolean }>(`/ropa/admin/pedidos/${id}/pagado`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pagado }),
    }),

  getConfig: (token: string) =>
    fetchApi<{ success: boolean; data: { ropaEnvioEnabled: boolean; ropaCostoEnvio: number } }>(
      '/ropa/admin/config',
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  setConfig: (token: string, data: { ropaEnvioEnabled?: boolean; ropaCostoEnvio?: number }) =>
    fetchApi<{ success: boolean }>('/ropa/admin/config', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),
}

// Ingredientes API
export const ingredientesApi = {
  getAll: async (token: string) => {
    return fetchApi('/ingrediente', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (
    token: string,
    data: {
      nombre: string
    }
  ) => {
    return fetchApi('/ingrediente/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/ingrediente/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  getByProducto: async (token: string, productoId: number) => {
    return fetchApi(`/ingrediente/producto/${productoId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Agregados API
export const agregadosApi = {
  getAll: async (token: string) => {
    return fetchApi('/agregado', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (
    token: string,
    data: {
      nombre: string
      precio: number
    }
  ) => {
    return fetchApi('/agregado/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (token: string, id: number, data: { nombre?: string; precio?: number; activo?: boolean }) => {
    return fetchApi(`/agregado/${id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/agregado/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  getByProducto: async (token: string, productoId: number) => {
    return fetchApi(`/agregado/producto/${productoId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Pedidos API
export const pedidosApi = {
  // Obtener todos los pedidos con paginación
  getAll: async (token: string, page = 1, limit = 20, estado?: string) => {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString()
    })
    if (estado) params.append('estado', estado)

    return fetchApi(`/pedido/list?${params}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Obtener un pedido específico
  getById: async (token: string, id: number) => {
    return fetchApi(`/pedido/${id}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Actualizar estado del pedido
  updateEstado: async (token: string, id: number, estado: string) => {
    return fetchApi(`/pedido/${id}/estado`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ estado }),
    })
  },

  // Actualizar estado de un item específico
  updateItemEstado: async (token: string, pedidoId: number, itemId: number, estado: string) => {
    return fetchApi(`/pedido/${pedidoId}/items/${itemId}/estado`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ estado }),
    })
  },

  // ==================== GESTIÓN MANUAL DE PEDIDOS ====================

  // Crear pedido manual para una mesa
  createManual: async (token: string, mesaId: number) => {
    return fetchApi('/pedido/create-manual', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mesaId }),
    })
  },

  // Agregar item a un pedido
  addItem: async (
    token: string,
    pedidoId: number,
    data: {
      productoId: number
      cantidad?: number
      clienteNombre?: string
      ingredientesExcluidos?: number[]
    }
  ) => {
    return fetchApi(`/pedido/${pedidoId}/items`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        productoId: data.productoId,
        cantidad: data.cantidad || 1,
        clienteNombre: data.clienteNombre || 'Mozo',
        ingredientesExcluidos: data.ingredientesExcluidos
      }),
    })
  },

  // Eliminar item de un pedido
  deleteItem: async (token: string, pedidoId: number, itemId: number) => {
    return fetchApi(`/pedido/${pedidoId}/items/${itemId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Actualizar cantidad de un item
  updateItemCantidad: async (token: string, pedidoId: number, itemId: number, cantidad: number) => {
    return fetchApi(`/pedido/${pedidoId}/items/${itemId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ cantidad }),
    })
  },

  // Confirmar pedido (pasar a 'preparing')
  confirmar: async (token: string, pedidoId: number) => {
    return fetchApi(`/pedido/${pedidoId}/confirmar`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Cerrar pedido
  cerrar: async (token: string, pedidoId: number) => {
    return fetchApi(`/pedido/${pedidoId}/cerrar`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Eliminar pedido
  delete: async (token: string, pedidoId: number) => {
    return fetchApi(`/pedido/delete/${pedidoId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Cierre de turno - obtener resumen de ventas del día
  cierreTurno: async (token: string, fecha?: string, turnoId?: number, sucursalId?: number | null) => {
    const params = new URLSearchParams()
    if (sucursalId != null) params.append('sucursalId', String(sucursalId))
    if (fecha) params.append('fecha', fecha)
    if (turnoId) params.append('turnoId', String(turnoId))
    const query = params.toString() ? `?${params}` : ''
    return fetchApi(`/pedido/cierre-turno${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Marcar/desmarcar pedido como pagado
  marcarPagado: async (token: string, pedidoId: number, metodoPago?: string) => {
    return fetchApi(`/pedido/marcar-pagado/${pedidoId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ metodoPago }),
    })
  },

  marcarImpreso: async (token: string, tipo: 'mesa' | 'delivery' | 'takeaway', id: number) => {
    return fetchApi(`/pedido/${tipo}/${id}/marcar-impreso`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Metricas API
export const metricasApi = {
  get: async (token: string, filters?: { month?: number; year?: number; from?: string; to?: string; sucursalId?: number }) => {
    const params = new URLSearchParams()
    if (filters?.month) params.append('month', String(filters.month))
    if (filters?.year) params.append('year', String(filters.year))
    if (filters?.from) params.append('from', filters.from)
    if (filters?.to) params.append('to', filters.to)
    if (filters?.sucursalId) params.append('sucursalId', String(filters.sucursalId))
    const query = params.toString() ? `?${params.toString()}` : ''

    return fetchApi(`/metricas${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// MercadoPago API
export const mercadopagoApi = {
  // Obtener estado de conexión
  getEstado: async (token: string) => {
    return fetchApi('/mp/estado', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Obtener subtotales de un pedido (split payment)
  getSubtotales: async (pedidoId: number) => {
    return fetchApi(`/mp/subtotales/${pedidoId}`, {
      method: 'GET',
    })
  },

  // Pagar en efectivo (o transferencia) (para admin - marca como pending_cash)
  pagarEfectivo: async (pedidoId: number, clientesAPagar: string[], qrToken: string, mozoItemIds?: number[], metodoPago: string = 'efectivo') => {
    return fetchApi('/mp/pagar-efectivo', {
      method: 'POST',
      body: JSON.stringify({
        pedidoId,
        clientesAPagar,
        qrToken,
        mozoItemIds,
        metodoPago
      }),
    })
  },

  // Confirmar pago en efectivo/transferencia (admin confirma que recibió el dinero)
  confirmarEfectivo: async (token: string, pedidoId: number, clienteNombre: string, metodoPago: string = 'efectivo') => {
    return fetchApi('/mp/confirmar-efectivo', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        pedidoId,
        clienteNombre,
        metodoPago
      }),
    })
  },

  // Desconectar MercadoPago
  desconectar: async (token: string) => {
    return fetchApi('/mp/desconectar', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// POS · cobro con el QR estático de Mercado Pago (cajas y cobro de un pedido). Ver docs/WHATSAPP_AND_PAYMENTS.md.
// El monto nunca viaja desde acá: el servidor cobra el total del pedido persistido.
const conToken = (token: string) => ({ Authorization: `Bearer ${token}` })

export const posQrApi = {
  /** URL de Mercado Pago a la que se lleva al vendedor para autorizar la aplicación de QR (state firmado por el servidor). */
  iniciarConexion: (token: string) =>
    fetchApi<{ success: boolean; data: { url: string } }>('/pos-qr/conexion/iniciar', { method: 'POST', headers: conToken(token), signal: AbortSignal.timeout(15_000) }),
  desconectar: (token: string) =>
    fetchApi<{ success: boolean }>('/pos-qr/conexion', { method: 'DELETE', headers: conToken(token), signal: AbortSignal.timeout(15_000) }),
  estado: (token: string) =>
    fetchApi<{ success: boolean; data: EstadoPosQrDto }>('/pos-qr/estado', { headers: conToken(token), signal: AbortSignal.timeout(15_000) }),
  cajasMp: (token: string) =>
    fetchApi<{ success: boolean; data: CajaMpDto[] }>('/pos-qr/mp/cajas', { headers: conToken(token), signal: AbortSignal.timeout(20_000) }),
  tiendasMp: (token: string) =>
    fetchApi<{ success: boolean; data: TiendaMpDto[] }>('/pos-qr/mp/tiendas', { headers: conToken(token), signal: AbortSignal.timeout(20_000) }),
  vincularCaja: (token: string, mpPosId: string) =>
    fetchApi<{ success: boolean; data: CajaQrDto }>('/pos-qr/cajas', {
      method: 'POST', headers: conToken(token), body: JSON.stringify({ mpPosId }), signal: AbortSignal.timeout(20_000),
    }),
  crearCaja: (token: string, datos: { nombre: string; tiendaId: string }) =>
    fetchApi<{ success: boolean; data: CajaQrDto }>('/pos-qr/cajas/nueva', {
      method: 'POST', headers: conToken(token), body: JSON.stringify(datos), signal: AbortSignal.timeout(30_000),
    }),
  desvincularCaja: (token: string, cajaId: number) =>
    fetchApi<{ success: boolean }>(`/pos-qr/cajas/${cajaId}`, { method: 'DELETE', headers: conToken(token) }),
  /** Crea (o retoma) el cobro QR del pedido en la caja: idempotente por pedido y caja. */
  iniciarCobro: (token: string, pedidoId: number, cajaId: number) =>
    fetchApi<{ success: boolean; data: CobroQrDto }>(`/pos-qr/pedidos/${pedidoId}/cobro`, {
      method: 'POST', headers: conToken(token), body: JSON.stringify({ cajaId }), signal: AbortSignal.timeout(30_000),
    }),
  /** Último cobro del pedido; el servidor lo sincroniza con Mercado Pago si sigue pendiente. */
  consultar: (token: string, pedidoId: number) =>
    fetchApi<{ success: boolean; data: CobroQrDto | null }>(`/pos-qr/pedidos/${pedidoId}/cobro`, {
      headers: conToken(token), signal: AbortSignal.timeout(15_000),
    }),
  cancelar: (token: string, pedidoId: number, cancelarPedido: boolean) =>
    fetchApi<{ success: boolean; data: ResultadoCancelacionQrDto }>(`/pos-qr/pedidos/${pedidoId}/cobro/cancelar`, {
      method: 'POST', headers: conToken(token), body: JSON.stringify({ cancelarPedido }), signal: AbortSignal.timeout(30_000),
    }),
}

// Mesas API
export const mesasApi = {
  getAll: async (token: string) => {
    return fetchApi('/mesa/list', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Obtener todas las mesas con su pedido actual
  getAllWithPedidos: async (token: string) => {
    return fetchApi('/mesa/list-with-pedidos', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Obtener detalle de una mesa específica con su pedido
  getPedido: async (token: string, mesaId: number) => {
    return fetchApi(`/mesa/${mesaId}/pedido`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (token: string, nombre: string) => {
    return fetchApi('/mesa/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ nombre }),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/mesa/delete/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Resetear mesa: cierra el pedido actual y crea uno nuevo vacío
  reset: async (token: string, id: number) => {
    return fetchApi(`/mesa/${id}/reset`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Notificaciones API
export const notificacionesApi = {
  // Obtener todas las notificaciones del restaurante
  getAll: async (token: string) => {
    return fetchApi('/notificacion', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Marcar una notificación como leída
  markAsRead: async (token: string, id: string) => {
    return fetchApi(`/notificacion/${id}/read`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Marcar todas las notificaciones como leídas
  markAllAsRead: async (token: string) => {
    return fetchApi('/notificacion/read-all', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Eliminar una notificación
  delete: async (token: string, id: string) => {
    return fetchApi(`/notificacion/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  // Eliminar todas las notificaciones
  deleteAll: async (token: string) => {
    return fetchApi('/notificacion/all', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

// Pedido Unificado API (delivery + takeaway + mesa) - backend único
export type PedidoUnificadoItemInput = {
  id?: number
  productoId: number
  varianteId?: number
  varianteSecundariaId?: number
  /** Una opción por grupo extra (3, 4…), en cualquier orden. */
  variantesExtraIds?: number[]
  cantidad: number
  ingredientesExcluidos?: number[]
  agregados?: Array<{ id: number; nombre: string; precio: string | number }>
  nota?: string
}

export const pedidoUnificadoApi = {
  getAll: async (
    token: string,
    tipo: 'delivery' | 'takeaway' | 'mesa' | 'all' = 'all',
    page = 1,
    limit = 20,
    estado?: string,
    sucursalId?: number | null,
  ) => {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
      tipo,
    })
    if (estado) params.append('estado', estado)
    if (sucursalId != null) params.append('sucursalId', String(sucursalId))
    return fetchApi(`/pedido-unificado/list?${params}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  // Pedidos de un solo día (día calendario AR YYYY-MM-DD). Endpoint aparte de /list.
  getByDia: async (
    token: string,
    dia: string,
    tipo: 'delivery' | 'takeaway' | 'mesa' | 'all' = 'all',
    page = 1,
    limit = 50,
    estado?: string,
    sucursalId?: number | null,
    turnoId?: number | null,
  ) => {
    const params = new URLSearchParams({
      dia,
      page: page.toString(),
      limit: limit.toString(),
      tipo,
    })
    if (estado) params.append('estado', estado)
    if (sucursalId != null) params.append('sucursalId', String(sucursalId))
    if (turnoId != null) params.append('turnoId', String(turnoId))
    return fetchApi(`/pedido-unificado/list-dia?${params}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  getActivos: async (
    token: string,
    tipo: 'delivery' | 'takeaway' | 'mesa' | 'all' = 'all',
    sucursalId?: number | null,
  ) => {
    const params = new URLSearchParams({ tipo })
    if (sucursalId != null) params.append('sucursalId', String(sucursalId))
    return fetchApi(`/pedido-unificado/activos?${params}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  historialMesa: async (token: string, mesaId: number, dia: string, turnoId?: number | null) => {
    const params = new URLSearchParams({ dia })
    if (turnoId != null) params.append('turnoId', String(turnoId))
    return fetchApi(`/pedido-unificado/mesa/${mesaId}/historial?${params}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  turnos: async (token: string) => fetchApi('/pedido-unificado/turnos', {
    method: 'GET', headers: { Authorization: `Bearer ${token}` },
  }),
  cerrarTurno: async (token: string, turnoId?: number, sucursalId?: number | null) => fetchApi('/pedido-unificado/turnos/cerrar', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ turnoId, sucursalId: sucursalId ?? undefined }),
  }),
  getById: async (token: string, id: number) => {
    return fetchApi(`/pedido-unificado/${id}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  clienteContexto: async (token: string, id: number) => {
    return fetchApi(`/pedido-unificado/${id}/cliente-contexto`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  create: async (
    token: string,
    data:
      | {
          clientRequestId?: string
          impresoOffline?: boolean
          tipo: 'delivery'
          direccion: string
          nombreCliente?: string
          telefono?: string
          notas?: string
          latitud?: string | number
          longitud?: string | number
          deliveryFee?: string | number
          anotadoManualmente?: boolean
          pagado?: boolean
          metodoPago?: string
          sucursalId?: number
          mesaLocalId?: number
          consumoEnLocal?: boolean
          notificarWhatsappPrueba?: boolean
          items: Array<PedidoUnificadoItemInput>
        }
      | {
          clientRequestId?: string
          impresoOffline?: boolean
          tipo: 'takeaway'
          nombreCliente?: string
          telefono?: string
          notas?: string
          anotadoManualmente?: boolean
          pagado?: boolean
          metodoPago?: string
          sucursalId?: number
          mesaLocalId?: number
          consumoEnLocal?: boolean
          notificarWhatsappPrueba?: boolean
          items: Array<PedidoUnificadoItemInput>
        }
      | {
          clientRequestId?: string
          impresoOffline?: boolean
          tipo: 'mesa'
          mesaLocalId: number
          consumoEnLocal?: true
          nombreCliente?: string
          telefono?: string
          notas?: string
          anotadoManualmente?: boolean
          pagado?: boolean
          metodoPago?: string
          sucursalId?: number
          notificarWhatsappPrueba?: boolean
          items: Array<PedidoUnificadoItemInput>
        }
  ) => {
    return fetchApi('/pedido-unificado/create', {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },
  updateFromPos: async (
    token: string,
    id: number,
    data: {
      version: number
      tipo: 'delivery' | 'takeaway' | 'mesa'
      mesaLocalId?: number | null
      nombreCliente?: string | null
      telefono?: string | null
      notas?: string | null
      direccion?: string | null
      latitud?: string | number | null
      longitud?: string | number | null
      deliveryFee?: string | number | null
      metodoPago?: string | null
      pagado?: boolean
      items: Array<PedidoUnificadoItemInput>
    },
  ) => fetchApi(`/pedido-unificado/${id}/pos`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  }),
  updateEstado: async (token: string, id: number, estado: string) => {
    return fetchApi(`/pedido-unificado/${id}/estado`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ estado }),
    })
  },
  marcarPagado: async (
    token: string,
    id: number,
    metodoPagoOrOpts?: string | { metodoPago?: string; pagado?: boolean }
  ) => {
    const opts =
      typeof metodoPagoOrOpts === 'string'
        ? { metodoPago: metodoPagoOrOpts }
        : metodoPagoOrOpts ?? {}
    const body: Record<string, unknown> = {}
    if (opts.metodoPago !== undefined) body.metodoPago = opts.metodoPago
    if (opts.pagado !== undefined) body.pagado = opts.pagado
    return fetchApi(`/pedido-unificado/${id}/pagado`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  },
  delete: async (token: string, id: number) => {
    return fetchApi(`/pedido-unificado/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  asignarRapiboy: async (token: string, pedidoId: number) => {
    return fetchApi('/pedido-unificado/rapiboy/asignar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pedidoId }),
    })
  },
  notificarCliente: async (token: string, pedidoId: number) => {
    return fetchApi(`/pedido-unificado/${pedidoId}/notificar-cliente`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  confirmarConDemora: async (token: string, pedidoId: number, demoraMinutos: number) => {
    return fetchApi(`/pedido-unificado/${pedidoId}/confirmar-con-demora`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ demoraMinutos }),
    })
  },
  asignarRepartidor: async (token: string, pedidoId: number, repartidorId: number | null) => {
    return fetchApi(`/pedido-unificado/${pedidoId}/repartidor`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ repartidorId }),
    })
  },
  /** Claim atómico de impresión: solo un dispositivo "gana" y debe imprimir (claimed: true) */
  claimImpreso: async (token: string, pedidoId: number) => {
    return fetchApi(`/pedido-unificado/${pedidoId}/impreso`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  /** Devuelve el claim si el spooler rechazó el trabajo para permitir un reintento real. */
  liberarImpreso: async (
    token: string,
    pedidoId: number,
    claimedItems: Array<{ id: number; cantidad: number }>,
  ) => {
    return fetchApi(`/pedido-unificado/${pedidoId}/impreso/liberar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ claimedItems }),
    })
  },
}

export const repartidoresApi = {
  list: async (token: string) =>
    fetchApi('/repartidores/list', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  create: async (token: string, nombre: string) =>
    fetchApi('/repartidores/create', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ nombre }),
    }),
  toggleEstado: async (token: string, id: number, estado: 'activo' | 'inactivo') =>
    fetchApi(`/repartidores/${id}/estado`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ estado }),
    }),
  stats: async (token: string, filters?: { from?: string; to?: string }) => {
    const params = new URLSearchParams()
    if (filters?.from) params.append('from', filters.from)
    if (filters?.to) params.append('to', filters.to)
    const query = params.toString() ? `?${params.toString()}` : ''
    return fetchApi(`/repartidores/stats${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  actualizarPagos: async (
    token: string,
    id: number,
    pagos: { precioEnvio: number; pagoDiaHabil: number; pagoFinDeSemana: number; pagoFeriado: number },
  ) =>
    fetchApi(`/repartidores/${id}/pagos`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(pagos),
    }),
  feriados: async (token: string, anio: number) =>
    fetchApi(`/repartidores/feriados?anio=${anio}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  crearFeriado: async (token: string, fecha: string, nombre: string) =>
    fetchApi('/repartidores/feriados', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fecha, nombre }),
    }),
  eliminarFeriado: async (token: string, id: number) =>
    fetchApi(`/repartidores/feriados/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),
}

// Delivery API - usa pedidoUnificado por detrás (compatibilidad)
export const deliveryApi = {
  asignarRapiboy: (token: string, pedidoId: number) => pedidoUnificadoApi.asignarRapiboy(token, pedidoId),
  getAll: (token: string, page = 1, limit = 20, estado?: string) =>
    pedidoUnificadoApi.getAll(token, 'delivery', page, limit, estado),
  getById: (token: string, id: number) => pedidoUnificadoApi.getById(token, id),
  create: (token: string, data: { direccion: string; nombreCliente?: string; telefono?: string; notas?: string; items: Array<{ productoId: number; cantidad: number; ingredientesExcluidos?: number[] }> }) =>
    pedidoUnificadoApi.create(token, { tipo: 'delivery', ...data }),
  updateEstado: (token: string, id: number, estado: string) => pedidoUnificadoApi.updateEstado(token, id, estado),
  delete: (token: string, id: number) => pedidoUnificadoApi.delete(token, id),
  marcarPagado: (
    token: string,
    id: number,
    metodoPagoOrOpts?: string | { metodoPago?: string; pagado?: boolean }
  ) => pedidoUnificadoApi.marcarPagado(token, id, metodoPagoOrOpts),
}

// Takeaway API - usa pedidoUnificado por detrás (compatibilidad)
export const takeawayApi = {
  getAll: (token: string, page = 1, limit = 20, estado?: string) =>
    pedidoUnificadoApi.getAll(token, 'takeaway', page, limit, estado),
  getById: (token: string, id: number) => pedidoUnificadoApi.getById(token, id),
  create: (token: string, data: { nombreCliente?: string; telefono?: string; notas?: string; items: Array<{ productoId: number; cantidad: number; ingredientesExcluidos?: number[] }> }) =>
    pedidoUnificadoApi.create(token, { tipo: 'takeaway', ...data }),
  updateEstado: (token: string, id: number, estado: string) => pedidoUnificadoApi.updateEstado(token, id, estado),
  delete: (token: string, id: number) => pedidoUnificadoApi.delete(token, id),
  marcarPagado: (
    token: string,
    id: number,
    metodoPagoOrOpts?: string | { metodoPago?: string; pagado?: boolean }
  ) => pedidoUnificadoApi.marcarPagado(token, id, metodoPagoOrOpts),
}

export const sucursalesApi = {
  list: async (token: string) => {
    return fetchApi('/sucursales/list?incluirEventos=1', {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  create: async (token: string, data: {
    nombre: string
    direccion?: string | null
    direccionLat?: number | null
    direccionLng?: number | null
    direccionCiudad?: string | null
    transferenciaAlias?: string | null
    whatsappEnabled?: boolean
    whatsappNumber?: string | null
    activo?: boolean
  }) => fetchApi<{ success: boolean; data: { id: number } }>('/sucursales/create', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  }),
}

export interface MesaLocal {
  id: number
  restauranteId: number
  sucursalId: number | null
  nombre: string
  posicionX: number
  posicionY: number
  ancho: number
  alto: number
  capacidad: number
  estadoManual: string | null
  activo: boolean
  orden: number
}

export const mesasLocalesApi = {
  list: (token: string, incluirInactivas = true) => fetchApi<{ success: boolean; data: MesaLocal[] }>(`/mesas-locales?incluirInactivas=${incluirInactivas}`, { headers: { Authorization: `Bearer ${token}` } }),
  create: (token: string, data: Partial<Omit<MesaLocal, 'id' | 'restauranteId'>>) => fetchApi<{ success: boolean; data: MesaLocal }>('/mesas-locales', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data) }),
  update: (token: string, id: number, data: Partial<Omit<MesaLocal, 'id' | 'restauranteId'>>) => fetchApi<{ success: boolean; data: MesaLocal }>(`/mesas-locales/${id}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data) }),
  guardarLayout: (token: string, mesas: Array<Pick<MesaLocal, 'id' | 'posicionX' | 'posicionY' | 'ancho' | 'alto' | 'orden'>>) => fetchApi<{ success: boolean }>('/mesas-locales/layout', { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ mesas }) }),
  desactivar: (token: string, id: number) => fetchApi<{ success: boolean }>(`/mesas-locales/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }),
}

// Códigos de Descuento API
export const codigosDescuentoApi = {
  // Devuelve sólo los cupones creados a mano. Los que el sistema emite solo
  // (Smart Links, micro-campañas, Motor de Recompra) quedan fuera del payload
  // salvo que se pida `incluirAutomaticos`.
  getAll: async (token: string, opciones?: { incluirAutomaticos?: boolean }) => {
    const query = opciones?.incluirAutomaticos ? '?incluirAutomaticos=1' : ''
    return fetchApi(`/codigo-descuento${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (
    token: string,
    data: {
      codigo: string
      tipo: 'porcentaje' | 'monto_fijo' | 'envio_gratis'
      valor: string
      limiteUsos?: number | null
      montoMinimo?: string
      fechaInicio?: string | null
      fechaFin?: string | null
    }
  ) => {
    return fetchApi('/codigo-descuento/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    id: number,
    data: {
      codigo?: string
      tipo?: 'porcentaje' | 'monto_fijo' | 'envio_gratis'
      valor?: string
      limiteUsos?: number | null
      montoMinimo?: string
      fechaInicio?: string | null
      fechaFin?: string | null
      activo?: boolean
    }
  ) => {
    return fetchApi(`/codigo-descuento/${id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  toggle: async (token: string, id: number) => {
    return fetchApi(`/codigo-descuento/${id}/toggle`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/codigo-descuento/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  resultados: (token: string, id: number, filtros?: { from?: string; to?: string; sucursalId?: number }) => fetchApi<{
    success: boolean
    data: {
      codigo: {
        id: number; restauranteId: number; codigo: string; tipo: 'porcentaje' | 'monto_fijo' | 'envio_gratis'; valor: string
        limiteUsos: number | null; usosActuales: number; montoMinimo: string; fechaInicio: string | null
        fechaFin: string | null; activo: boolean; generadoAutomaticamente: boolean; createdAt: string
      }
      filtros: { from: string | null; to: string | null; sucursalId: number | null }
      metricas: { usos: number; clientes: number; facturacionCobrada: number; ventasAntesDescuento: number; montoDescontado: number; ticketPromedio: number }
      clientes: Array<{ id: number; nombre: string; telefono: string; usos: number; facturacion: number; montoDescontado: number; ultimoUsoAt: string }>
      pedidos: Array<{ id: number; clienteId: number | null; sucursalId: number | null; total: number; montoDescuento: number; createdAt: string }>
    }
  }>(`/codigo-descuento/${id}/resultados${queryCrecimiento(filtros)}`, { headers: { Authorization: `Bearer ${token}` } }),
}

// Zonas de Delivery API
export const zonasDeliveryApi = {
  getAll: async (token: string) => {
    return fetchApi('/zona-delivery', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },

  create: async (
    token: string,
    data: {
      nombre: string
      precio: string
      poligono: Array<{ lat: number; lng: number }>
      color?: string
      sucursalId?: number | null
    }
  ) => {
    return fetchApi('/zona-delivery/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    id: number,
    data: {
      nombre?: string
      precio?: string
      poligono?: Array<{ lat: number; lng: number }>
      color?: string
      sucursalId?: number | null
    }
  ) => {
    return fetchApi(`/zona-delivery/${id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi(`/zona-delivery/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  },
}

export type ZonaEspecial = {
  id: number
  restauranteId: number
  nombre: string
  precio: string
  horaInicio: string
  horaFin: string
  /** Días de reparto (0 = domingo). */
  diasReparto: number[]
  activa: boolean
  createdAt: string
  enVentana?: boolean
  proximaVentana?: string | null
  pedidosPendientes?: number
}

export type DestinatarioZonaEspecial = {
  pedidoId: number
  nombre: string
  telefono: string
  telefonoWaMe: string | null
  mensaje: string
  waLink: string | null
  createdAt: string
}

export const zonasEspecialesApi = {
  getAll: async (token: string) => {
    return fetchApi<{ success: boolean; data: ZonaEspecial[] }>('/zonas-especiales', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  create: async (
    token: string,
    data: { nombre: string; precio: string; horaInicio: string; horaFin: string; diasReparto: number[]; activa?: boolean },
  ) => {
    return fetchApi<{ success: boolean; data: ZonaEspecial; message?: string }>('/zonas-especiales/create', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },

  update: async (
    token: string,
    id: number,
    data: Partial<{ nombre: string; precio: string; horaInicio: string; horaFin: string; diasReparto: number[]; activa: boolean }>,
  ) => {
    return fetchApi<{ success: boolean; data: ZonaEspecial; message?: string }>(`/zonas-especiales/${id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },

  delete: async (token: string, id: number) => {
    return fetchApi<{ success: boolean; message?: string }>(`/zonas-especiales/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  toggleHabilitadas: async (token: string) => {
    return fetchApi<{ success: boolean; zonasEspecialesHabilitadas: boolean }>('/zonas-especiales/habilitadas', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  togglePrepedidos: async (token: string) => {
    return fetchApi<{ success: boolean; permitirPrePedidosZonasEspeciales: boolean }>('/zonas-especiales/prepedidos', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  destinatarios: async (token: string, id: number) => {
    return fetchApi<{
      success: boolean
      data: { zona: Pick<ZonaEspecial, 'id' | 'nombre' | 'horaInicio' | 'horaFin'>; destinatarios: DestinatarioZonaEspecial[]; total: number }
    }>(`/zonas-especiales/${id}/destinatarios`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  enviarLlegada: async (token: string, id: number) => {
    return fetchApi<{
      success: boolean
      message: string
      saldoAgotado?: boolean
      data?: { enviados: number; errores: number; total: number }
    }>(`/zonas-especiales/${id}/enviar-llegada`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

export const facturacionApi = {
  getEstado: async (token: string) => {
    return fetchApi('/facturacion/estado', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  configurar: async (token: string, data: { afipCuit: string; afipClaveFiscal: string; afipCondicionIva: 'RI' | 'MO' }) => {
    return fetchApi('/facturacion/configurar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    })
  },
  desactivar: async (token: string) => {
    return fetchApi('/facturacion/desactivar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  facturarBatch: async (token: string, pedidoIds: number[]) => {
    return fetchApi('/facturacion/facturar-batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pedidoIds }),
    })
  },
  getPedidosSinFacturar: async (token: string) => {
    return fetchApi('/facturacion/pedidos-sin-facturar', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
  getPdfUrl: async (token: string, pedidoId: number) => {
    return fetchApi(`/facturacion/pedidos/${pedidoId}/factura/pdf`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// ── Planes y suscripción ──────────────────────────────────────────────────
// Cobro de la cuota del plan vía Checkout Pro (pago único a la cuenta de Piru).
export interface PlanCatalogo {
  id: number
  codigo: string
  nombre: string
  descripcion: string | null
  precioMensual: string
  // Descuento porcentual al pagar por año (0-20). Se usa para mostrar el ahorro anual.
  descuentoAnual: number
  mensajesIncluidos: number
  // Alias legacy de cupo marketing; los cupos vigentes salen de módulos.
  mensajesMarketingIncluidos: number
  // LEGACY: ya ningún plan es ilimitado; se conserva por retrocompat (siempre false).
  mensajesIlimitados: boolean
  orden: number
  activo: boolean
  features: string[]
}

export interface WalletResumen {
  ilimitado: boolean
  cicloRenuevaEn: string | null
  utility: {
    incluidosRestantes: number
    recargaSaldo: number
    disponible: number
    cupoPlan: number
    consumidoCupo: number
    pctConsumido: number
    negativo: boolean
    // Modo gracia (deuda acotada): campos aditivos, opcionales por retrocompat con backends viejos.
    enGracia?: boolean
    graciaAgotada?: boolean
    deudaMaxima?: number
  }
  marketing: {
    incluidosRestantes: number
    recargaSaldo: number
    disponible: number
    cupoPlan: number
    consumidoCupo: number
    negativo: boolean
  }
  alerta: '80' | '95' | null
  autoRecarga: { habilitada: boolean; umbral: number; cantidad: number; sugerida: boolean }
}

export interface MiSuscripcion {
  estado: string | null
  planId: number | null
  planCodigo: string | null
  planNombre: string | null
  conAccesoAPago: boolean
  sinSuscripcion: boolean
  // Hard paywall: si requiereSuscripcion y no hay acceso, el panel se bloquea (→ /suscribir).
  requiereSuscripcion?: boolean
  accesoPanel?: boolean
  telefonoPago?: string | null
  fechaProximoCobro: string | null
  // Contador de valor del trial (Claim Flow · Tarea 6). Sólo presentes en estado 'trial'.
  trialFin?: string | null
  trialValor?: { pedidos: number; monto: number } | null
  // Valor acumulado para la pantalla de reactivación de un local pausado (Claim Flow · Tarea 8).
  // Presente sólo en estado 'suspendida'/'cancelada'.
  valorPausa?: { pedidos: number; monto: number } | null
  graciaHasta: string | null
  fechaCancelacion: string | null
  precioMensual: string | null
  ciclo: string | null
  features: string[]
  wallet: WalletResumen
  // Contrato de suscripción única. Los campos `plan*` anteriores se conservan
  // arriba para compatibilidad con admins instalados.
  suscripcionBase?: ConfiguracionSuscripcion | null
  suscripcionId?: number | null
  precioBaseMensual?: string | null
  montoModulosMensual?: string | null
  montoTotalMensual?: string | null
  // Cotización actual del backend: refleja los entitlements facturables aun
  // antes de que exista una primera factura/snapshot de suscripción.
  cotizacionProximaFactura?: {
    montoBaseMensual: number
    montoModulosMensual: number
    montoTotalMensual: number
    modulosFacturables: Array<{ codigo: string; montoMensual: number }>
  }
}

export interface ConfiguracionSuscripcion {
  id: number
  codigo: string
  nombre: string
  descripcion: string | null
  precioMensual: string
  descuentoAnual: number
  activo: boolean
}

export type EstadoModulo = 'inactivo' | 'pendiente_pago' | 'activo' | 'cancelacion_programada' | 'suspendido' | null
export type OrigenModulo = 'usuario' | 'interno' | 'migracion' | 'trial' | 'legacy' | null

export interface Modulo {
  id: number
  codigo: string
  categoriaId: number
  nombre: string
  descripcion: string | null
  tipo: 'incluido' | 'pago'
  precioMensual: string
  mensajesUtilityIncluidos: number
  mensajesMarketingIncluidos: number
  estadoProducto: 'disponible' | 'beta' | 'proximamente'
  activable: boolean
  activoCatalogo: boolean
  icono?: string | null
  orden?: number
  estado: EstadoModulo
  origen: OrigenModulo
  precioMensualCongelado: string | null
  vigenteHasta: string | null
  activoAhora: boolean
  /** Lo incluye el plan de tienda del local (en Evolución, siempre). */
  incluidoEnPlan?: boolean
  /** Plan más barato que lo incluye. */
  planMinimo?: string | null
}

export interface CategoriaModulo {
  id: number
  codigo: string
  nombre: string
  descripcion: string | null
  orden: number
  activo: boolean
  modulos: Modulo[]
}

export interface CheckoutSuscripcion {
  pagoId: number
  url_pago: string
  preference_id?: string
  monto: string
  montoBase?: string
  montoModulos?: string
  montoRecarga?: string
  items: Array<{
    tipo: 'base' | 'modulo' | 'pack_mensajes'
    codigo?: string | null
    descripcion: string
    monto: string | number
    desde?: string | null
    hasta?: string | null
  }>
  ciclo?: 'mensual' | 'anual'
}

export interface PagoSuscripcionResumen {
  id: number
  estado: 'pending' | 'paid' | 'failed' | 'expired' | string
  monto?: string | null
  montoBase?: string | null
  montoModulos?: string | null
  montoRecarga?: string | null
  montoTotal?: string | null
  ciclo?: 'mensual' | 'anual' | string | null
  createdAt?: string | null
  paidAt?: string | null
}

export const planesApi = {
  catalogo: async (token: string) =>
    fetchApi<{ success: boolean; data: PlanCatalogo[] }>('/planes/catalogo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  miSuscripcion: async (token: string) =>
    fetchApi<{ success: boolean; data: MiSuscripcion }>('/planes/mi-suscripcion', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  // Inicia el pago de la cuota del plan → devuelve url_pago para redirigir a MP.
  suscribir: async (token: string, planId: number, ciclo: 'mensual' | 'anual' = 'mensual') =>
    fetchApi<{ success: boolean; data: { pagoId: number; url_pago: string; monto: string; ciclo: string } }>(
      '/planes/suscribir',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ planId, ciclo }),
      },
    ),
  // Envía el link de pago de la cuota del plan al WhatsApp del dueño (para pagar desde el celular).
  enviarPagoLinkWhatsapp: async (token: string, planId: number, ciclo: 'mensual' | 'anual' = 'mensual') =>
    fetchApi<{ success: boolean; data: { enviado: boolean; telefono: string } }>(
      '/planes/pago-link-whatsapp',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ planId, ciclo }),
      },
    ),
  cancelar: async (token: string) =>
    fetchApi<{ success: boolean; message: string }>('/planes/cancelar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  pagos: async (token: string) =>
    fetchApi<{ success: boolean; data: any[] }>('/planes/pagos', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
}

// Dominio canónico de suscripción. `/planes` se mantiene como alias para las
// versiones instaladas anteriores del admin.
// ── Planes de tienda (Inicial, Esencial, Impulso, Escala, Evolución) ──
// Precios y módulos de cada plan salen de la API (`plan_tienda`): la UI no escribe montos.
export type PlanCodigo = 'inicial' | 'esencial' | 'impulso' | 'escala' | 'evolucion'

export interface PlanTienda {
  codigo: PlanCodigo
  nombre: string
  descripcion: string | null
  /** null = a medida. 0 = gratis. */
  precioMensual: number | null
  descuentoAnual: number
  orden: number
  destacado: boolean
  modulos: string[]
  beneficios: string[]
}

export interface MiPlanTienda {
  contratado: PlanCodigo
  efectivo: PlanCodigo
  /** Evolución: los locales de siempre, con su suscripción de siempre. */
  esLegado: boolean
  catalogo: PlanTienda[]
  suscripcion: {
    estado: string
    ciclo: 'mensual' | 'anual' | null
    fechaProximoCobro: string | null
    fechaCancelacion: string | null
    cancelacionProgramada: boolean
  } | null
  pagosDisponibles: boolean
}

export type PasoId = 'crear_tienda' | 'productos' | 'whatsapp' | 'horarios' | 'entregas' | 'pagos'
export interface PrimerosPasos {
  visible: boolean
  pasos: Array<{ id: PasoId; hecho: boolean; opcional: boolean }>
  completados: number
  total: number
  terminado: boolean
  /** El dueño ya respondió las preguntas iniciales (rubro y entregas). */
  configurada: boolean
  /** Productos de ejemplo que siguen activos en la carta. */
  productosEjemplo: number
}

/** Rubros de las preguntas iniciales; deciden qué productos de ejemplo se cargan. */
export type Rubro = 'cafeteria' | 'rotiseria' | 'hamburgueseria' | 'pizzeria' | 'otro'
export interface ConfiguracionInicial {
  rubro: Rubro
  delivery: boolean
  takeaway: boolean
}

export type ResultadoElegirPlan =
  | { cambio: 'pago'; url_pago: string; pagoId: number; monto: string; ciclo: 'mensual' | 'anual' }
  | { cambio: 'inmediato' | 'baja_cancelada'; plan: PlanCodigo }
  | { cambio: 'al_fin_del_periodo'; plan: PlanCodigo; hasta: string | null }

export const planesTiendaApi = {
  miPlan: (token: string) =>
    fetchApi<{ success: boolean; data: MiPlanTienda }>('/planes-tienda', { headers: { Authorization: `Bearer ${token}` } }),
  primerosPasos: (token: string) =>
    fetchApi<{ success: boolean; data: PrimerosPasos }>('/planes-tienda/primeros-pasos', { headers: { Authorization: `Bearer ${token}` } }),
  configuracionInicial: (token: string, config: ConfiguracionInicial) =>
    fetchApi<{ success: boolean; data: { productosEjemplo: number } }>('/planes-tienda/configuracion-inicial', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(config),
    }),
  elegir: (token: string, codigo: PlanCodigo, ciclo: 'mensual' | 'anual' = 'mensual') =>
    fetchApi<{ success: boolean; data: ResultadoElegirPlan }>('/planes-tienda/elegir', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ codigo, ciclo }),
    }),
}

export const suscripcionApi = {
  // Catálogo canónico: contiene una única suscripción base. `/planes/catalogo`
  // queda disponible únicamente para admins instalados durante la transición.
  catalogo: async (token: string) =>
    fetchApi<{ success: boolean; data: PlanCatalogo[] }>('/suscripcion/catalogo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  miSuscripcion: async (token: string) =>
    fetchApi<{ success: boolean; data: MiSuscripcion }>('/suscripcion/mi-suscripcion', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  checkout: async (token: string, ciclo: 'mensual' | 'anual' = 'mensual', packId?: number) =>
    fetchApi<{ success: boolean; data: CheckoutSuscripcion }>('/suscripcion/checkout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ciclo, ...(packId ? { packId } : {}) }),
    }),
  enviarPagoLinkWhatsapp: async (token: string, ciclo: 'mensual' | 'anual' = 'mensual', opciones?: { packId?: number; telefonoDestino?: string }) =>
    fetchApi<{ success: boolean; data: { enviado: boolean; telefono: string; pagoId: number; monto: string } }>('/suscripcion/pago-link-whatsapp', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ciclo, ...opciones }),
    }),
  cancelar: async (token: string) =>
    fetchApi<{ success: boolean; message: string }>('/suscripcion/cancelar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  reactivar: async (token: string) =>
    fetchApi<{ success: boolean; message: string }>('/suscripcion/reactivar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  pagos: async (token: string) =>
    fetchApi<{ success: boolean; data: PagoSuscripcionResumen[] }>('/suscripcion/pagos', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
}

export const modulosApi = {
  catalogo: async (token: string) =>
    fetchApi<{ success: boolean; data: CategoriaModulo[] }>('/modulos/catalogo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  misModulos: async (token: string) =>
    fetchApi<{ success: boolean; data: CategoriaModulo[] }>('/modulos/mis-modulos', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  activar: async (token: string, codigo: string) =>
    fetchApi<{ success: boolean; idempotent?: boolean; data?: Modulo; paymentRequired?: boolean; module?: string }>(`/modulos/${codigo}/activar`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    }),
  desactivar: async (token: string, codigo: string) =>
    fetchApi<{ success: boolean; idempotent?: boolean; data?: Modulo }>(`/modulos/${codigo}/desactivar`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    }),
  checkout: async (token: string, codigo: string, ciclo?: 'mensual' | 'anual') =>
    fetchApi<{ success: boolean; data: CheckoutSuscripcion }>(`/modulos/${codigo}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(ciclo ? { ciclo } : {}),
    }),
  enviarPagoLinkWhatsapp: async (token: string, codigo: string, ciclo?: 'mensual' | 'anual') =>
    fetchApi<{ success: boolean; data: { enviado: boolean; telefono: string; pagoId: number; monto: string } }>(`/modulos/${codigo}/pago-link-whatsapp`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(ciclo ? { ciclo } : {}),
    }),
  reactivar: async (token: string, codigo: string) =>
    fetchApi<{ success: boolean; idempotent?: boolean; data?: Modulo | CheckoutSuscripcion }>(`/modulos/${codigo}/reactivar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
}

// ── Wallet de mensajes de WhatsApp (consumible) ───────────────────────────
export interface PackRecarga {
  id: number
  categoria: string
  nombre: string
  cantidad: number
  precio: string
  orden: number
  activo: boolean
}

// Mensajes enviados por período (cada bucket = utility/marketing).
export interface EstadisticasEnvios {
  utility: { hoy: number; semana: number; mes: number; total: number }
  marketing: { hoy: number; semana: number; mes: number; total: number }
}

/** Chats de sólo lectura: lo que los clientes le escriben al número del local por la API de Meta. */
export interface ResumenChatWhatsapp {
  clave: string
  telefono: string
  nombre: string | null
  clienteId: number | null
  ultimoTexto: string
  ultimoOrigen: 'cliente' | 'bot' | 'tanda'
  ultimoAt: string
  recibidos: number
}

export interface MensajeChatWhatsapp {
  id: number
  direccion: 'entrante' | 'saliente'
  origen: 'cliente' | 'bot' | 'tanda'
  texto: string
  imagenUrl: string | null
  createdAt: string
}

export interface ChatWhatsapp {
  clave: string
  telefono: string
  nombre: string | null
  clienteId: number | null
  mensajes: MensajeChatWhatsapp[]
}

export const mensajesApi = {
  chats: async (token: string) =>
    fetchApi<{ success: boolean; data: ResumenChatWhatsapp[] }>('/mensajes/chats', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  chat: async (token: string, clave: string) =>
    fetchApi<{ success: boolean; data: ChatWhatsapp }>(`/mensajes/chats/${encodeURIComponent(clave)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  saldo: async (token: string) =>
    fetchApi<{ success: boolean; data: WalletResumen }>('/mensajes/saldo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  // Cantidad de mensajes enviados por período (hoy / 7d / 30d / total).
  estadisticas: async (token: string) =>
    fetchApi<{ success: boolean; data: EstadisticasEnvios }>('/mensajes/estadisticas', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),
  transacciones: async (token: string, page = 1, limit = 50) =>
    fetchApi<{ success: boolean; data: any[]; pagination: { page: number; limit: number; hasMore: boolean } }>(
      `/mensajes/transacciones?page=${page}&limit=${limit}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } },
    ),
  packs: async (token: string, categoria?: 'utility' | 'marketing') =>
    fetchApi<{ success: boolean; data: PackRecarga[] }>(
      `/mensajes/packs${categoria ? `?categoria=${categoria}` : ''}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      },
    ),
  // Inicia la compra de un pack → devuelve url_pago para redirigir a MP.
  recargaCheckout: async (token: string, packId: number) =>
    fetchApi<{ success: boolean; data: { recargaId: number; url_pago: string; cantidad: number; monto: string } }>(
      '/mensajes/recarga/checkout',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ packId }),
      },
    ),
  setAutoRecarga: async (
    token: string,
    cfg: { habilitada: boolean; umbral?: number | null; cantidad?: number | null },
  ) =>
    fetchApi<{ success: boolean; data: WalletResumen }>('/mensajes/auto-recarga', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(cfg),
    }),
  // Auto-recarga asistida: el server elige el pack por config → devuelve url_pago.
  autoRecargaCheckout: async (token: string) =>
    fetchApi<{ success: boolean; data: { recargaId: number; url_pago: string; cantidad: number; monto: string } }>(
      '/mensajes/auto-recarga/checkout',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    ),
  // Genera un link/QR de pago para un pack (para pagar desde el celular, sin login).
  crearPagoQr: async (token: string, packId: number) =>
    fetchApi<{ success: boolean; data: { recargaId: number; token: string; url: string; expiraEn: string } }>(
      '/mensajes/pago-qr',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ packId }),
      },
    ),
  // Envía el link de pago del pack al WhatsApp del dueño (para pagar desde el celular).
  enviarPagoLinkWhatsapp: async (token: string, packId: number, opciones?: { telefonoDestino?: string }) =>
    fetchApi<{ success: boolean; data: { enviado: boolean; telefono: string } }>(
      '/mensajes/pago-link-whatsapp',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ packId, ...opciones }),
      },
    ),
}

// ── Link de pago público (/pago/:token) — SIN autenticación ───────────────
export interface PagoLinkInfo {
  // 'recarga' = pack de mensajes · 'suscripcion' = cuota del plan. En pagos de suscripción no hay
  // cantidad/categoria/unidad. `tipo` puede faltar en respuestas de backends viejos (default recarga).
  tipo?: 'recarga' | 'suscripcion'
  estado: 'pending' | 'paid' | 'expired'
  restauranteNombre: string
  concepto: string
  cantidad?: number
  categoria?: 'utility' | 'marketing'
  unidad?: string
  monto?: string
  // Link ABIERTO (aviso de saldo bajo por WhatsApp): todavía no se eligió pack. La página
  // muestra `packs` y recién al tocar uno se arma el pago (sin monto resuelto todavía).
  requiereSeleccionPack?: boolean
  packs?: PackRecarga[]
}

export const pagoApi = {
  info: async (token: string) =>
    fetchApi<{ success: boolean; data: PagoLinkInfo }>(`/pago/${token}`, { method: 'GET' }),
  // En los links ABIERTOS (requiereSeleccionPack) hay que pasar el packId elegido; en los
  // resueltos (pack ya definido) no se manda body.
  checkout: async (token: string, packId?: number) =>
    fetchApi<{ success: boolean; data: { url_pago: string } }>(`/pago/${token}/checkout`, {
      method: 'POST',
      ...(packId != null ? { body: JSON.stringify({ packId }) } : {}),
    }),
}

// ── Claim de tienda (onboarding outbound, /mi-tienda/:token) — SIN autenticación ──
// El dueño reclama la tienda que Facu le armó verificando su WhatsApp. SIEMPRE le pedimos el número
// (el código se manda ahí y queda como su login). Endpoints públicos montados en /api/public/claim.
export interface ClaimTienda {
  nombre: string | null
  username: string | null
  imagenUrl: string | null
  imagenLightUrl: string | null
  telefonoEnmascarado: string | null
  /** WhatsApp cargado, sólo dígitos. Aditivo: backends previos sólo mandan el enmascarado. */
  telefono?: string | null
  /** Base pública real (`https://<tienda>.piru.app/` si tiene página propia). Aditivo: puede faltar. */
  urlTienda?: string | null
  /** El local tiene página propia (dominio_tienda): no se le muestra el link compartido. */
  tienePagina?: boolean
}

export interface ClaimInventario {
  productos: number
  tieneImagen: boolean
  tieneCobros: boolean
  zonasDelivery: number
  primerPedido: boolean
  tieneNombre: boolean
  tieneLink: boolean
}

// Config editable de la tienda expuesta en el preview del claim (pagos, delivery, productos).
export interface ClaimZona {
  id: number
  nombre: string
  precio: string
  poligono: Array<{ lat: number; lng: number }>
  color: string | null
}
export interface ClaimConfig {
  pagos: {
    efectivo: boolean
    transferenciaManual: boolean
    transferenciaAutomatica: boolean
    mercadopagoCheckout: boolean
    transferenciaAlias: string | null
    autoTransferAvailable: boolean
    mpConnected: boolean
  }
  delivery: {
    deliveryEnabled: boolean
    /** Opcional para mantener compatibilidad con backends previos a este campo aditivo. */
    takeawayEnabled?: boolean
    /** Dirección del local como texto. Aditivo: backends previos no la mandan. */
    direccion?: string | null
    lat: number | null
    lng: number | null
    zonas: ClaimZona[]
  }
  productos: Array<{
    id: number
    nombre: string
    precio: string
    descripcion: string | null
    imagenUrl: string | null
    tituloVariantesPrimarias?: string
    tituloVariantesSecundarias?: string
    tituloExtrasPrimarios?: string
    tituloExtrasSecundarios?: string
    permiteNota?: boolean
    tituloNota?: string
    variantes: Array<{ nombre: string; precio: number }>
    variantesPrimarias?: Array<{ nombre: string; precio: number }>
    variantesSecundarias?: Array<{ nombre: string; precio: number }>
    ingredientes: string[]
    extras: Array<{ nombre: string; precio: number }>
    extrasPrimarios?: Array<{ nombre: string; precio: number }>
    extrasSecundarios?: Array<{ nombre: string; precio: number }>
  }>
}

// Usuarios de staff para la PWA de mozos. numeroMozo es el identificador corto
// por local; codigoAcceso sólo se conserva para clientes legacy.
export interface UsuarioStaff {
  id: number
  nombre: string
  rol: 'owner' | 'admin' | 'mozo'
  sucursalId: number | null
  codigoAcceso: string | null
  numeroMozo: number | null
  activo: boolean
  bloqueadoHasta: string | null
  ultimoAccesoAt: string | null
  createdAt: string
}

/** WhatsApp del local vinculado como dispositivo (backend/src/routes/whatsapp-vinculado.ts). */
export type EstadoSesionVinculada = {
  estado: 'desvinculado' | 'preparando' | 'esperando_qr' | 'conectado' | 'desconectado'
  qr?: string
  telefono?: string
}

/** Un número que se vincula aparte: 0 = el principal del local; N = la sucursal N con WhatsApp propio. */
export type LineaWhatsappVinculado = EstadoSesionVinculada & {
  sucursalId: number
  nombre: string
  /** El número al que la tienda manda esos pedidos, tal como está cargado. */
  numero: string | null
  /** Sucursales cuyos pedidos llegan a esta línea. */
  sucursales: string[]
  /** Quedó vinculada pero la sucursal ya no tiene WhatsApp propio: sólo se puede desvincular. */
  huerfana: boolean
}

export type EstadoWhatsappVinculado = EstadoSesionVinculada & {
  /** false = el local tiene avisos automáticos: no aplica. */
  aplica: boolean
  /** false = el servicio no está configurado en este servidor. */
  disponible: boolean
  limiteDiario: number
  /** Backend anterior a las líneas por sucursal: no viene y la sesión de arriba es la única. */
  lineas?: LineaWhatsappVinculado[]
}

export const whatsappVinculadoApi = {
  estado: (token: string) =>
    fetchApi<{ success: boolean; data: EstadoWhatsappVinculado }>('/whatsapp-vinculado', { headers: { Authorization: `Bearer ${token}` } }),
  vincular: (token: string, sucursalId = 0) =>
    fetchApi<{ success: boolean; data: EstadoWhatsappVinculado }>('/whatsapp-vinculado/vincular', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ sucursalId }),
    }),
  desvincular: (token: string, sucursalId = 0) =>
    fetchApi<{ success: boolean; data: EstadoWhatsappVinculado }>('/whatsapp-vinculado/desvincular', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ sucursalId }),
    }),
}

export const staffApi = {
  list: (token: string) =>
    fetchApi<{ success: boolean; data: UsuarioStaff[]; ownerId: number }>(
      '/staff/usuarios',
      { headers: { Authorization: `Bearer ${token}` } },
    ),
  create: (token: string, data: { nombre: string; rol: 'admin' | 'mozo'; sucursalId?: number | null }) =>
    fetchApi<{ success: boolean; data: { id: number; codigoAcceso: string | null; numeroMozo: number } }>(
      '/staff/usuarios',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data) },
    ),
  update: (token: string, id: number, data: { nombre?: string; sucursalId?: number | null; activo?: boolean; pin?: string }) =>
    fetchApi<{ success: boolean }>(
      `/staff/usuarios/${id}`,
      { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data) },
    ),
}

export const claimApi = {
  // 404 con flags distintivos en err.response: { yaReclamada?: true } o { vencido?: true }.
  // `config` es aditivo: admins viejos que no lo lean siguen funcionando.
  preview: (token: string) =>
    fetchApi<{ success: boolean; tienda: ClaimTienda; inventario: ClaimInventario; config?: ClaimConfig }>(
      `/public/claim/${token}`,
      { method: 'GET' },
    ),
  // Sin `telefono`, el código va al número que ya tiene la tienda.
  start: (token: string, telefono?: string) =>
    fetchApi<{
      success: boolean
      verificationId: string
      telefonoEnmascarado: string | null
      expiraEnSegundos: number
    }>(`/public/claim/${token}/start`, {
      method: 'POST',
      body: JSON.stringify(telefono ? { telefono } : {}),
    }),
  verify: (token: string, verificationId: string, codigo: string) =>
    fetchApi<{ success: boolean; token: string; restaurante: any }>(
      `/public/claim/${token}/verify`,
      { method: 'POST', body: JSON.stringify({ verificationId, codigo }) },
    ),
  // Reclamo con mail y contraseña (sin código). `telefono` es el WhatsApp de pedidos si lo cambió.
  credenciales: (token: string, data: { email: string; password: string; telefono?: string }) =>
    fetchApi<{ success: boolean; token: string; restaurante: any }>(
      `/public/claim/${token}/credenciales`,
      { method: 'POST', body: JSON.stringify(data) },
    ),
}

export interface ConfiguracionPuntosData {
  modoAcumulacion?: 'monto' | 'producto' | 'ambos'
  id?: number
  restauranteId?: number
  activo: boolean
  pesosPorPunto: number
  puntosPrimerPedido: number
  puntosMinimosCanje: number
  permiteCanjeEnvioGratis: boolean
  permitirCanjeEnvioGratis?: boolean
  puntosEnvioGratis: number
  permiteCanjeDescuento: boolean
  permitirCanjeDescuento?: boolean
  descuentoPuntosCosto: number
  descuentoTipo: 'porcentaje' | 'monto_fijo' | 'fijo'
  descuentoValor: number | string
  descuentoMontoMinimo: number | string
}

export interface TransaccionPuntosData {
  id: number
  clienteId: number
  pedidoUnificadoId?: number | null
  tipo: string
  puntos: number
  saldoResultante: number
  motivo: string
  createdAt: string
}

/** Tipos del ledger de puntos (`transaccion_puntos.tipo` en el backend). */
export type TipoTransaccionPuntos =
  | 'suma_compra'
  | 'canje_producto'
  | 'canje_envio'
  | 'canje_descuento'
  | 'bonus_bienvenida'
  | 'ajuste_manual'
  | 'devolucion_cancelacion'
  | 'expiracion'

/** `canje` no existe en la base: agrupa los tres canjes. `todos` es la ausencia de filtro. */
export type FiltroTipoMovimientoPuntos = TipoTransaccionPuntos | 'canje' | 'todos'

export interface ResumenPuntosData {
  clientesConPuntos: number
  clientesConHistorial: number
  puntosEnCirculacion: number
  puntosOtorgados: number
  puntosCanjeados: number
  canjes: number
  movimientos: number
  canjesProducto: number
  canjesEnvio: number
  canjesDescuento: number
  puntosOtorgados30Dias: number
  canjes30Dias: number
  ultimoMovimientoAt: string | null
}

export interface ClienteConPuntosData {
  id: number
  nombre: string
  telefono: string
  telefonoNormalizado: string | null
  puntos: number
  puntosOtorgados: number
  puntosCanjeados: number
  canjes: number
  movimientos: number
  ultimoMovimientoAt: string | null
}

export interface MovimientoPuntosData {
  id: number
  clienteId: number
  clienteNombre: string
  telefono: string | null
  pedidoUnificadoId: number | null
  tipo: TipoTransaccionPuntos
  puntos: number
  saldoResultante: number
  motivo: string
  createdAt: string | null
}

export interface PaginadoPuntos<T> { items: T[]; pagina: number; limite: number; total: number; paginas: number }

export interface FiltrosClientesPuntos {
  busqueda?: string
  /** `saldo` = sólo con puntos disponibles; `historial` = con saldo o con movimientos. */
  alcance?: 'saldo' | 'historial'
  orden?: 'puntos' | 'reciente' | 'nombre'
  pagina?: number
  limite?: number
}

export interface FiltrosMovimientosPuntos {
  clienteId?: number
  tipo?: FiltroTipoMovimientoPuntos
  busqueda?: string
  pagina?: number
  limite?: number
}

function queryPuntos(params: Record<string, string | number | undefined | null>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== '' && value !== 'todos') query.set(key, String(value))
  }
  const serialized = query.toString()
  return serialized ? `?${serialized}` : ''
}

export const puntosApi = {
  getConfig: (token: string) =>
    fetchApi<{ success: boolean; data: ConfiguracionPuntosData }>(
      '/puntos/config',
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  updateConfig: (token: string, data: Partial<ConfiguracionPuntosData>) =>
    fetchApi<{ success: boolean; message: string; data: ConfiguracionPuntosData }>(
      '/puntos/config',
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
      }
    ),

  getResumen: (token: string) =>
    fetchApi<{ success: boolean; data: ResumenPuntosData }>(
      '/puntos/resumen',
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  getClientes: (token: string, filtros: FiltrosClientesPuntos = {}) =>
    fetchApi<{ success: boolean; data: PaginadoPuntos<ClienteConPuntosData> }>(
      `/puntos/clientes${queryPuntos({
        busqueda: filtros.busqueda,
        alcance: filtros.alcance,
        orden: filtros.orden,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  getMovimientos: (token: string, filtros: FiltrosMovimientosPuntos = {}) =>
    fetchApi<{ success: boolean; data: PaginadoPuntos<MovimientoPuntosData> }>(
      `/puntos/movimientos${queryPuntos({
        clienteId: filtros.clienteId,
        tipo: filtros.tipo,
        busqueda: filtros.busqueda,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  getHistorialCliente: (token: string, clienteId: number) =>
    fetchApi<{
      success: boolean
      data: {
        cliente: { id: number; nombre: string; telefono: string; puntos: number }
        transacciones: TransaccionPuntosData[]
      }
    }>(
      `/puntos/cliente/${clienteId}/historial`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    ),

  ajusteManual: (token: string, clienteId: number, data: { puntos: number; motivo: string }) =>
    fetchApi<{
      success: boolean
      message: string
      data: { clienteId: number; puntosActuales: number; saldoResultante: number; transaccionId: number }
    }>(
      `/puntos/cliente/${clienteId}/ajuste`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
      }
    ),
}

// ─── Control de stock (módulo `gestion_stock`) ─────────────────────────────
export type UnidadStock = 'unidad' | 'gramo' | 'kilogramo' | 'mililitro' | 'litro'

export interface InsumoStock {
  id: number
  nombre: string
  unidad: UnidadStock
  stockActual: number
  stockMinimo: number | null
  stockMinimoEfectivo: number | null
  stockMaximo: number
  costoUltimo: number | null
  activo: boolean
  bajoStock: boolean
  sinStock: boolean
}

export interface ConsumoStock {
  insumoId: number
  varianteId: number | null
  cantidad: number
}

export interface VarianteStock {
  id: number
  nombre: string
  grupo: number
  activo: boolean
}

export interface ProductoStock {
  id: number
  nombre: string
  activo: boolean
  categoriaId: number | null
  categoria: string | null
  variantes: VarianteStock[]
  consumos: ConsumoStock[]
  tieneConsumos: boolean
}

export interface GastoStockItem {
  insumoId: number
  insumoNombre: string
  unidad: UnidadStock
  cantidad: number
  costoUnitario: number
  subtotal: number
}

export interface GastoStock {
  id: number
  descripcion: string
  proveedor: string | null
  fecha: string
  total: number
  items: GastoStockItem[]
}

export interface MovimientoStock {
  id: number
  insumoId: number
  insumoNombre: string
  unidad: UnidadStock
  tipo: 'compra' | 'consumo' | 'ajuste' | 'devolucion'
  cantidad: number
  nota: string | null
  createdAt: string
}

export interface ResumenStock {
  insumos: InsumoStock[]
  productos: ProductoStock[]
  gastos: GastoStock[]
  alertas: { total: number; insumos: InsumoStock[] }
  movimientos: MovimientoStock[]
}

export interface CrearInsumoPayload {
  nombre: string
  unidad: UnidadStock
  stockInicial?: number | null
  stockMinimo?: number | null
  costoUnitario?: number | null
}

export interface ActualizarInsumoPayload {
  nombre?: string
  unidad?: UnidadStock
  stockActual?: number
  stockMinimo?: number | null
  costoUnitario?: number | null
  activo?: boolean
}

export interface CargarGastoPayload {
  descripcion: string
  proveedor?: string | null
  fecha?: string | null
  items: Array<{ insumoId: number; cantidad: number; costoUnitario: number }>
}

export const stockApi = {
  resumen: (token: string) =>
    fetchApi<{ success: boolean; data: ResumenStock }>('/stock', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  alertas: (token: string) =>
    fetchApi<{ success: boolean; data: { total: number; insumos: InsumoStock[] } }>('/stock/alertas', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  crearInsumo: (token: string, data: CrearInsumoPayload) =>
    fetchApi<{ success: boolean; data: InsumoStock }>('/stock/insumos', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),

  actualizarInsumo: (token: string, id: number, data: ActualizarInsumoPayload) =>
    fetchApi<{ success: boolean; data: InsumoStock }>(`/stock/insumos/${id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),

  eliminarInsumo: (token: string, id: number) =>
    fetchApi<{ success: boolean }>(`/stock/insumos/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  cargarGasto: (token: string, data: CargarGastoPayload) =>
    fetchApi<{ success: boolean; data: { id: number; total: number } }>('/stock/gastos', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    }),

  guardarConsumos: (token: string, productoId: number, consumos: ConsumoStock[]) =>
    fetchApi<{ success: boolean }>(`/stock/productos/${productoId}/consumos`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ consumos }),
    }),
}

// Pantalla de cocina (módulo `kds`). Los estados se cambian con pedidoUnificadoApi.updateEstado.
export interface KdsPedidosRespuesta {
  success: boolean
  data: {
    pedidos: import('@/components/kds/kdsLib').KdsPedido[]
    categorias: import('@/components/kds/kdsLib').KdsCategoria[]
  }
}

export const kdsApi = {
  pedidos: (token: string, sucursalId?: number | null) => {
    const params = new URLSearchParams()
    if (sucursalId != null) params.set('sucursalId', String(sucursalId))
    const qs = params.toString()
    return fetchApi<KdsPedidosRespuesta>(`/kds/pedidos${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  marcarItem: (token: string, pedidoId: number, itemId: number, listo: boolean) =>
    fetchApi<{ success: boolean }>(`/kds/pedidos/${pedidoId}/items/${itemId}/listo`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ listo }),
    }),
}
