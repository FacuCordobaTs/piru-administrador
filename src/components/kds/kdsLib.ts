/**
 * Pantalla de cocina (KDS): reglas puras, sin React. Columnas, semáforo de tiempos, áreas,
 * orden manual, "todo el día" y la configuración de cada pantalla. Test: tests/kds.test.ts.
 *
 * La configuración es de cada pantalla (localStorage), como en Toast o Square: la tablet de la
 * plancha y la de la barra muestran cosas distintas. Lo compartido entre pantallas (estado del
 * pedido e ítems terminados) vive en el servidor.
 */
import { formatNombreProductoConVariantes, nombresVariantesExtra, parseAgregadosPedido } from '@/utils/printerUtils'

export type PedidoTipo = 'delivery' | 'takeaway' | 'mesa'
export type ColumnaId = 'nuevos' | 'preparando' | 'listos'
export type NivelTiempo = 'ok' | 'atento' | 'demorado'

export interface KdsItem {
  id: number
  productoId: number
  cantidad: number
  nombreProducto: string | null
  varianteNombre?: string | null
  varianteSecundariaNombre?: string | null
  variantesExtra?: unknown
  agregados?: unknown
  ingredientesExcluidosNombres?: string[]
  nota?: string | null
  clienteNombre?: string | null
  categoriaId: number | null
  /** El ítem ya está terminado en la cocina (compartido entre pantallas). */
  listoAt: string | null
}

export interface KdsPedido {
  id: number
  tipo: PedidoTipo
  estado: string
  createdAt: string
  nombreCliente: string | null
  notas?: string | null
  total: string
  pagado?: boolean
  metodoPago?: string | null
  mesaNombre?: string | null
  mesaLocalId?: number | null
  horarioProgramado?: string | null
  sucursalId?: number | null
  sucursalNombre?: string | null
  direccion?: string | null
  creadoPorIa?: boolean | null
  grupal?: boolean | null
  items: KdsItem[]
}

export interface KdsCategoria {
  id: number
  nombre: string
  esBebida: boolean
}

// ─── Columnas ──────────────────────────────────────────────────────────────

export const COLUMNAS: readonly ColumnaId[] = ['nuevos', 'preparando', 'listos']

/** Estado que se guarda al soltar un pedido en la columna. */
export const ESTADO_DE_COLUMNA: Record<ColumnaId, string> = {
  nuevos: 'pending',
  preparando: 'preparing',
  listos: 'ready',
}

/**
 * En qué columna va cada estado. `received` es un nombre viejo de "nuevo". Despachado
 * (`dispatched`) ya salió de la cocina: no se muestra.
 */
export function columnaDe(estado: string): ColumnaId | null {
  if (estado === 'pending' || estado === 'received') return 'nuevos'
  if (estado === 'preparing') return 'preparando'
  if (estado === 'ready') return 'listos'
  return null
}

export const claveDe = (p: Pick<KdsPedido, 'tipo' | 'id'>) => `${p.tipo}-${p.id}`

/** Copia del objeto sin una clave. */
export function sinClave<T extends Record<string | number, unknown>>(obj: T, clave: string | number): T {
  const copia = { ...obj }
  delete copia[clave]
  return copia
}

// ─── Tiempo ────────────────────────────────────────────────────────────────

// Igual que el Dashboard: el backend manda la hora local AR etiquetada como UTC, así que el
// instante real está 3 h después de lo que dice el string. Un timestamp con zona explícita
// distinta de Z (o numérico) ya es correcto.
const DESFASE_AR_MS = 3 * 60 * 60 * 1000

export function instanteDePedido(valor: string | null | undefined): number {
  if (valor == null || String(valor).trim() === '') return NaN
  const s = String(valor).trim()
  if (/^\d+$/.test(s)) {
    const n = Number(s)
    return (n > 1e12 ? n : n * 1000) + DESFASE_AR_MS
  }
  if (/[zZ]$/.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s).getTime() + DESFASE_AR_MS
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
  // Sin zona: es hora AR. Se interpreta con -03:00 y ya es el instante correcto.
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}-03:00`).getTime()
  return new Date(s).getTime()
}

/** Segundos desde que entró el pedido (nunca negativo). */
export function segundosDesde(createdAt: string, ahora: number): number {
  const t = instanteDePedido(createdAt)
  if (Number.isNaN(t)) return 0
  return Math.max(0, Math.floor((ahora - t) / 1000))
}

/** "4:05", "12:30", "1:02:10": como un cronómetro. */
export function formatoCronometro(segundos: number): string {
  const h = Math.floor(segundos / 3600)
  const m = Math.floor((segundos % 3600) / 60)
  const s = segundos % 60
  const dos = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${dos(m)}:${dos(s)}` : `${m}:${dos(s)}`
}

export function nivelDeTiempo(segundos: number, tiempos: KdsConfig['tiempos']): NivelTiempo {
  const min = segundos / 60
  if (min >= tiempos.demoradoMin) return 'demorado'
  if (min >= tiempos.atentoMin) return 'atento'
  return 'ok'
}

/** Avance de 0 a 1 hacia "demorado", para la barrita de la tarjeta. */
export function avanceHaciaDemora(segundos: number, tiempos: KdsConfig['tiempos']): number {
  const limite = Math.max(1, tiempos.demoradoMin * 60)
  return Math.min(1, segundos / limite)
}

// ─── Configuración de la pantalla ──────────────────────────────────────────

export type TamanoTexto = 'chico' | 'normal' | 'grande' | 'enorme'
export type Densidad = 'comoda' | 'compacta'
export type Tema = 'panel' | 'oscuro'
export type Orden = 'antiguos' | 'recientes'
export type SonidoNuevo = 'campana' | 'doble' | 'suave'

export interface ConfigColumna {
  visible: boolean
  titulo: string
}

export interface KdsConfig {
  version: 1
  tema: Tema
  tamanoTexto: TamanoTexto
  densidad: Densidad
  columnas: Record<ColumnaId, ConfigColumna>
  /** Minutos desde que entró el pedido. */
  tiempos: { atentoMin: number; demoradoMin: number }
  tipos: Record<PedidoTipo, boolean>
  /** Categorías que muestra esta pantalla. `null` = todas (pantalla de expedición). */
  areas: number[] | null
  /** Productos sin categoría: se muestran salvo que la pantalla filtre áreas y lo apague. */
  mostrarSinCategoria: boolean
  orden: Orden
  sonidoNuevo: boolean
  sonido: SonidoNuevo
  volumen: number
  /** Tocar un ítem lo tacha (terminado). */
  tacharItems: boolean
  /** Con todos los ítems tachados, el pedido pasa solo a Listos. */
  autoListo: boolean
  /** Botón Despachar en Listos: cierra el pedido como en Pedidos (no aplica a mesas). */
  despacharDesdeCocina: boolean
  /** Minutos que un pedido listo se queda en esta pantalla. 0 = hasta que se despache. */
  ocultarListosMin: number
  mostrarCliente: boolean
  mostrarTotal: boolean
  mostrarNotas: boolean
  /** Panel lateral con el total de cada producto por hacer. */
  todoElDia: boolean
}

export const CONFIG_INICIAL: KdsConfig = {
  version: 1,
  tema: 'panel',
  tamanoTexto: 'normal',
  densidad: 'comoda',
  columnas: {
    nuevos: { visible: true, titulo: 'Nuevos' },
    preparando: { visible: true, titulo: 'En preparación' },
    listos: { visible: true, titulo: 'Listos' },
  },
  tiempos: { atentoMin: 8, demoradoMin: 15 },
  tipos: { delivery: true, takeaway: true, mesa: true },
  areas: null,
  mostrarSinCategoria: true,
  orden: 'antiguos',
  sonidoNuevo: true,
  sonido: 'campana',
  volumen: 0.8,
  tacharItems: true,
  autoListo: false,
  despacharDesdeCocina: false,
  ocultarListosMin: 0,
  mostrarCliente: true,
  mostrarTotal: false,
  mostrarNotas: true,
  todoElDia: false,
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const entero = (v: unknown, min: number, max: number, def: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}
const unoDe = <T extends string>(v: unknown, opciones: readonly T[], def: T): T =>
  opciones.includes(v as T) ? (v as T) : def
const booleano = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def)

/** Lo guardado (de cualquier versión, o roto) completado con lo inicial. Nunca tira. */
export function normalizarConfig(raw: unknown): KdsConfig {
  const c = esObjeto(raw) ? raw : {}
  const d = CONFIG_INICIAL
  const columnasRaw = esObjeto(c.columnas) ? c.columnas : {}
  const columnas = Object.fromEntries(COLUMNAS.map((id) => {
    const col = esObjeto(columnasRaw[id]) ? columnasRaw[id] as Record<string, unknown> : {}
    // Se guarda tal cual (puede quedar vacío mientras se escribe); `tituloColumna` pone el inicial.
    const titulo = typeof col.titulo === 'string' ? col.titulo.slice(0, 30) : d.columnas[id].titulo
    return [id, { visible: booleano(col.visible, d.columnas[id].visible), titulo }]
  })) as Record<ColumnaId, ConfigColumna>
  // Siempre queda al menos una columna a la vista.
  if (!COLUMNAS.some((id) => columnas[id].visible)) columnas.nuevos.visible = true

  const tiemposRaw = esObjeto(c.tiempos) ? c.tiempos : {}
  const atentoMin = entero(tiemposRaw.atentoMin, 1, 120, d.tiempos.atentoMin)
  const demoradoMin = Math.max(atentoMin + 1, entero(tiemposRaw.demoradoMin, 2, 180, d.tiempos.demoradoMin))

  const tiposRaw = esObjeto(c.tipos) ? c.tipos : {}
  const areas = Array.isArray(c.areas)
    ? [...new Set(c.areas.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : null

  return {
    version: 1,
    tema: unoDe(c.tema, ['panel', 'oscuro'] as const, d.tema),
    tamanoTexto: unoDe(c.tamanoTexto, ['chico', 'normal', 'grande', 'enorme'] as const, d.tamanoTexto),
    densidad: unoDe(c.densidad, ['comoda', 'compacta'] as const, d.densidad),
    columnas,
    tiempos: { atentoMin, demoradoMin },
    tipos: {
      delivery: booleano(tiposRaw.delivery, true),
      takeaway: booleano(tiposRaw.takeaway, true),
      mesa: booleano(tiposRaw.mesa, true),
    },
    areas,
    mostrarSinCategoria: booleano(c.mostrarSinCategoria, d.mostrarSinCategoria),
    orden: unoDe(c.orden, ['antiguos', 'recientes'] as const, d.orden),
    sonidoNuevo: booleano(c.sonidoNuevo, d.sonidoNuevo),
    sonido: unoDe(c.sonido, ['campana', 'doble', 'suave'] as const, d.sonido),
    volumen: Math.min(1, Math.max(0, Number.isFinite(Number(c.volumen)) ? Number(c.volumen) : d.volumen)),
    tacharItems: booleano(c.tacharItems, d.tacharItems),
    autoListo: booleano(c.autoListo, d.autoListo),
    despacharDesdeCocina: booleano(c.despacharDesdeCocina, d.despacharDesdeCocina),
    ocultarListosMin: entero(c.ocultarListosMin, 0, 240, d.ocultarListosMin),
    mostrarCliente: booleano(c.mostrarCliente, d.mostrarCliente),
    mostrarTotal: booleano(c.mostrarTotal, d.mostrarTotal),
    mostrarNotas: booleano(c.mostrarNotas, d.mostrarNotas),
    todoElDia: booleano(c.todoElDia, d.todoElDia),
  }
}

export const tituloColumna = (config: Pick<KdsConfig, 'columnas'>, id: ColumnaId) =>
  config.columnas[id].titulo.trim() || CONFIG_INICIAL.columnas[id].titulo

// ─── Áreas (estaciones) ────────────────────────────────────────────────────

/** Los ítems que le tocan a esta pantalla según sus áreas. */
export function itemsDelArea(pedido: KdsPedido, config: Pick<KdsConfig, 'areas' | 'mostrarSinCategoria'>): KdsItem[] {
  if (config.areas === null) return pedido.items
  const areas = new Set(config.areas)
  return pedido.items.filter((item) =>
    item.categoriaId == null ? config.mostrarSinCategoria : areas.has(item.categoriaId))
}

// ─── Pantalla: qué pedidos se ven y dónde ──────────────────────────────────

/** Huella de los ítems: si cambia (se sumó algo a la mesa), el pedido vuelve a la pantalla. */
export function firmaDe(pedido: Pick<KdsPedido, 'items'>): string {
  return pedido.items.map((i) => `${i.id}x${i.cantidad}`).sort().join(',')
}

export interface TarjetaKds {
  clave: string
  pedido: KdsPedido
  columna: ColumnaId
  /** Ítems de esta pantalla (según áreas). */
  items: KdsItem[]
  segundos: number
  nivel: NivelTiempo
  /** Volvió a la pantalla con ítems nuevos después de sacarla: ids de los que ya se habían visto. */
  itemsVistos: Set<number> | null
}

export interface EstadoPantalla {
  /** Pedidos sacados de esta pantalla a mano: clave → firma e ítems de ese momento. */
  quitados: Record<string, { firma: string; items: number[] }>
  /** Cuándo vio esta pantalla por primera vez cada pedido en Listos (ms). */
  listoDesde: Record<string, number>
}

export function armarTarjetas(
  pedidos: KdsPedido[],
  config: KdsConfig,
  pantalla: EstadoPantalla,
  ahora: number,
): TarjetaKds[] {
  const tarjetas: TarjetaKds[] = []
  for (const pedido of pedidos) {
    const columna = columnaDe(pedido.estado)
    if (!columna || !config.tipos[pedido.tipo]) continue
    const items = itemsDelArea(pedido, config)
    // Un pedido sin nada para esta área no es de esta pantalla.
    if (items.length === 0) continue
    const clave = claveDe(pedido)

    const quitado = pantalla.quitados[clave]
    let itemsVistos: Set<number> | null = null
    if (quitado) {
      if (quitado.firma === firmaDe(pedido)) continue
      itemsVistos = new Set(quitado.items)
    }

    if (columna === 'listos' && config.ocultarListosMin > 0 && !itemsVistos) {
      const desde = pantalla.listoDesde[clave]
      if (desde != null && ahora - desde >= config.ocultarListosMin * 60_000) continue
    }

    const segundos = segundosDesde(pedido.createdAt, ahora)
    tarjetas.push({ clave, pedido, columna, items, segundos, nivel: nivelDeTiempo(segundos, config.tiempos), itemsVistos })
  }
  return tarjetas
}

/**
 * Orden de una columna. Base: por hora de entrada (lo más viejo primero, como una fila de
 * comandas). Los que la cocina reordenó a mano conservan entre sí el orden elegido, ocupando
 * los lugares que les tocarían por hora; así un pedido nuevo entra donde le corresponde sin
 * desarmar lo que se acomodó.
 */
export function ordenarColumna(tarjetas: TarjetaKds[], ordenManual: string[] | undefined, orden: Orden): TarjetaKds[] {
  const porHora = [...tarjetas].sort((a, b) => {
    const dif = instanteDePedido(a.pedido.createdAt) - instanteDePedido(b.pedido.createdAt)
    const base = Number.isNaN(dif) || dif === 0 ? a.pedido.id - b.pedido.id : dif
    return orden === 'antiguos' ? base : -base
  })
  if (!ordenManual?.length) return porHora
  const posicion = new Map(ordenManual.map((clave, i) => [clave, i]))
  const manuales = porHora.filter((t) => posicion.has(t.clave)).sort((a, b) => posicion.get(a.clave)! - posicion.get(b.clave)!)
  let siguiente = 0
  return porHora.map((t) => (posicion.has(t.clave) ? manuales[siguiente++] : t))
}

// ─── Lectura de cada ítem ──────────────────────────────────────────────────

export interface LecturaItem {
  nombre: string
  variantes: string[]
  extras: string[]
  sin: string[]
  nota: string | null
}

export function leerItem(item: KdsItem): LecturaItem {
  const variantes = [item.varianteNombre, item.varianteSecundariaNombre, ...nombresVariantesExtra(item.variantesExtra)]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
  return {
    nombre: (item.nombreProducto || 'Producto').trim(),
    variantes,
    extras: parseAgregadosPedido(item.agregados as never).map((a) => a.nombre.trim()),
    sin: (item.ingredientesExcluidosNombres ?? []).filter(Boolean),
    nota: item.nota?.trim() || null,
  }
}

/** El POS anota el beeper como prefijo de las notas: «BEEPER B3 · sin sal». */
export function separarBeeper(notas: string | null | undefined): { beeper: string | null; notas: string | null } {
  const texto = (notas ?? '').trim()
  const m = texto.match(/^BEEPER\s+(\S+)(?:\s*·\s*)?/i)
  if (!m) return { beeper: null, notas: texto || null }
  const resto = texto.slice(m[0].length).trim()
  return { beeper: m[1], notas: resto || null }
}

export function tituloDe(pedido: Pick<KdsPedido, 'tipo' | 'id' | 'mesaNombre' | 'mesaLocalId'>): string {
  if (pedido.tipo !== 'mesa') return `#${pedido.id}`
  const mesa = pedido.mesaNombre?.trim()
  if (!mesa) return pedido.mesaLocalId != null ? `Mesa ${pedido.mesaLocalId}` : 'Mesa'
  return /^mesa\b/i.test(mesa) ? mesa : `Mesa ${mesa}`
}

// ─── Todo el día ───────────────────────────────────────────────────────────

export interface LineaTodoElDia {
  clave: string
  nombre: string
  cantidad: number
  pedidos: number
}

/**
 * Cuánto hay que hacer de cada cosa, sumando los pedidos Nuevos y En preparación de esta
 * pantalla, sin los ítems ya tachados. Agrupa por producto con sus variantes (como Toast
 * «item + modificadores»): dos «Hamburguesa (doble)» se suman; «(simple)» va aparte.
 */
export function todoElDia(tarjetas: TarjetaKds[]): LineaTodoElDia[] {
  const lineas = new Map<string, LineaTodoElDia & { ids: Set<string> }>()
  for (const t of tarjetas) {
    if (t.columna === 'listos') continue
    for (const item of t.items) {
      if (item.listoAt) continue
      const nombre = formatNombreProductoConVariantes(item.nombreProducto, item.varianteNombre, item.varianteSecundariaNombre, item.variantesExtra)
      const clave = nombre.toLowerCase()
      const linea = lineas.get(clave) ?? { clave, nombre, cantidad: 0, pedidos: 0, ids: new Set<string>() }
      linea.cantidad += Math.max(1, item.cantidad || 1)
      linea.ids.add(t.clave)
      linea.pedidos = linea.ids.size
      lineas.set(clave, linea)
    }
  }
  return [...lineas.values()]
    .map((l) => ({ clave: l.clave, nombre: l.nombre, cantidad: l.cantidad, pedidos: l.pedidos }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Todos los ítems de la pantalla tachados (y hay al menos uno). */
export function todosListos(items: KdsItem[]): boolean {
  return items.length > 0 && items.every((i) => !!i.listoAt)
}
