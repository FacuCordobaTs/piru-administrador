import { useEffect, useLayoutEffect, useState, type ElementType, type ReactNode, type RefObject } from 'react'
import type { useRestauranteStore } from '@/store/restauranteStore'

/** Producto tal como lo entrega el store (misma forma que usa el POS de escritorio). */
export type ProductoPos = ReturnType<typeof useRestauranteStore.getState>['productos'][number]

export type TipoPedidoPos = 'delivery' | 'takeaway' | 'mesa'

/** Pasos del panel de pedido en tablet: primero los productos, después cliente, entrega y pago. */
export type PasoPedidoPos = 'productos' | 'datos'

/** Acción del Dashboard que el menú del POS móvil ofrece (caja, mapa, mesas…). */
export interface PosAccionExtra {
    id: string
    label: string
    icon: ElementType
    onSelect: () => void
}

/** Fila del pedido tal como la necesita la UI móvil (sin detalles internos del carrito). */
export interface PosItemVista {
    key: string
    nombre: string
    varianteNombre?: string
    varianteSecundariaNombre?: string
    /** Opciones de los grupos 3, 4…, en orden de grupo. */
    variantesExtraNombres?: string[]
    agregadosNombres: string[]
    ingredientesExcluidosNombres: string[]
    cantidad: number
    precioUnitario: number
    /** El producto tiene variantes, ingredientes o extras para ajustar. */
    editable: boolean
}

export const BEEPERS = Array.from({ length: 14 }, (_, i) => `B${i + 1}`)

export const formatoPesos = (valor: number) =>
    `$${valor.toLocaleString('es-AR', { minimumFractionDigits: 0 })}`

export interface PosMetodoVista {
    id: string
    label: string
    icon: ElementType
}

/** Todo lo que el panel de pedido muestra; PuntoDeVenta sigue siendo dueño del estado. */
export interface PosPedidoDatos {
    tipo: TipoPedidoPos
    /** Tipos que el local habilitó para el POS (sin "mesa", que sólo se asigna desde el plano). */
    tiposHabilitados: Array<'delivery' | 'takeaway'>
    mesaNombre: string | null
    modoEdicion: boolean
    nombre: string
    telefono: string
    direccion: string
    costoEnvio: string
    notas: string
    /** Beeper elegido para el takeaway (B1…B14), `null` sin beeper. */
    beeper?: string | null
    metodoPago: string
    metodos: PosMetodoVista[]
    campos: { nombre: boolean; telefono: boolean; direccion: boolean }
    mostrarNotas: boolean
    direccionSoloTexto: boolean
    /** El último intento de anotar un delivery falló por falta de dirección. */
    direccionFaltante: boolean
    guardando: boolean
    hayCambios: boolean
    /** El alta con Mercado Pago pasa por el cobro con QR y el botón se llama "Cobrar". */
    confirmaCobro?: boolean
    subtotal: number
    envio: number
    descuento: number
    total: number
    /** Tablet: paso visible del panel. La hoja del celular lo ignora y muestra todo junto. */
    paso: PasoPedidoPos
}

export interface PosPedidoAcciones {
    onCantidad: (key: string, delta: number) => void
    onQuitar: (key: string) => void
    onEditar: (key: string) => void
    onVaciar: () => void
    onTipo: (tipo: 'delivery' | 'takeaway') => void
    onCliente: (datos: { nombreCliente: string; telefono: string }) => void
    onDireccion: (direccion: string, lat: number | null, lng: number | null) => void
    onCostoEnvio: (valor: string) => void
    onNotas: (valor: string) => void
    onBeeper?: (beeper: string | null) => void
    onMetodoPago: (id: string) => void
    onPaso: (paso: PasoPedidoPos) => void
    onConfirmar: () => void
    onDespacharMesa?: () => void
    onImprimirNuevos?: () => void
    onReimprimirTodo?: () => void
}

// ─────────────────────────────────────────────
// Layout: dos paneles a partir de un ancho de contenedor
// ─────────────────────────────────────────────
/** Ancho del contenedor (no de la ventana: el menú lateral también le resta lugar) desde el
 *  cual el POS muestra catálogo y pedido lado a lado. Debajo, el pedido va en una hoja. */
export const ANCHO_DOS_PANELES = 700

export type LayoutPosMovil = 'telefono' | 'tablet'

const layoutPorAncho = (ancho: number): LayoutPosMovil => ancho >= ANCHO_DOS_PANELES ? 'tablet' : 'telefono'

/** Layout según el ancho real del contenedor. La primera medición ocurre antes del primer
 *  pintado, así que no hay un parpadeo entre el diseño de celular y el de tablet. */
export function useLayoutPosMovil(ref: RefObject<HTMLElement | null>): LayoutPosMovil {
    const [layout, setLayout] = useState<LayoutPosMovil>(() =>
        layoutPorAncho(typeof window === 'undefined' ? 0 : window.innerWidth))

    useLayoutEffect(() => {
        const elemento = ref.current
        if (!elemento) return
        const medir = (ancho: number) => { if (ancho > 0) setLayout(layoutPorAncho(ancho)) }
        medir(elemento.clientWidth)
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver((entries) => medir(entries[0]?.contentRect.width ?? 0))
        observer.observe(elemento)
        return () => observer.disconnect()
    }, [ref])

    return layout
}

/** Pantallas táctiles: el buscador no debe abrir el teclado en pantalla sin que se lo toque. */
export const esPantallaTactil = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches

// ─────────────────────────────────────────────
// Catálogo: búsqueda y agrupación por categoría
// ─────────────────────────────────────────────
export const SIN_CATEGORIA = 'Sin categoría'

/** Cada término debe aparecer en el nombre, la descripción, la categoría o las etiquetas,
 *  sin importar el orden: "gratinado milanesa" encuentra un "Sandwich gratinado" de "Milanesa". */
export function filtrarProductos(productos: ProductoPos[], consulta: string): ProductoPos[] {
    const terminos = consulta.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (terminos.length === 0) return productos
    return productos.filter((producto) => {
        const texto = [
            producto.nombre,
            producto.descripcion,
            producto.categoria,
            ...(producto.etiquetas ?? []).map((etiqueta) => etiqueta.nombre),
        ].filter(Boolean).join(' ').toLowerCase()
        return terminos.every((termino) => texto.includes(termino))
    })
}

export interface GrupoCatalogo {
    categoria: string
    productos: ProductoPos[]
}

/** Categorías en el orden que definió el local (Menú → Categorías) y productos en el orden
 *  de su categoría; lo que no tiene categoría va al final. */
export function agruparCatalogo(productos: ProductoPos[], ordenCategorias: Map<string, number>): GrupoCatalogo[] {
    const grupos = new Map<string, ProductoPos[]>()
    for (const producto of productos) {
        const categoria = producto.categoria || SIN_CATEGORIA
        const lista = grupos.get(categoria)
        if (lista) lista.push(producto)
        else grupos.set(categoria, [producto])
    }
    const posicion = (categoria: string) => categoria === SIN_CATEGORIA ? Number.MAX_SAFE_INTEGER : (ordenCategorias.get(categoria) ?? 0)
    return [...grupos.entries()]
        .sort(([a], [b]) => posicion(a) - posicion(b) || a.localeCompare(b))
        .map(([categoria, lista]) => ({
            categoria,
            productos: [...lista].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre) || a.id - b.id),
        }))
}

const CLAVE_FOTOS = 'piru:pos-movil-fotos'

/** Preferencia del cajero: ver las fotos de los productos o una grilla más densa sin ellas. */
export const leerVerFotos = () => {
    try { return localStorage.getItem(CLAVE_FOTOS) !== '0' } catch { return true }
}

export const guardarVerFotos = (ver: boolean) => {
    try { localStorage.setItem(CLAVE_FOTOS, ver ? '1' : '0') } catch { /* la preferencia sólo dura esta sesión */ }
}

/** El producto abre un selector antes de sumarse (tiene variantes). */
export const productoTieneOpciones = (producto: ProductoPos) =>
    (producto.variantes?.length ?? 0) > 0 || (producto.variantesSecundarias?.length ?? 0) > 0
    || gruposExtraDe(producto).length > 0

/** Opción elegida de un grupo extra (3, 4…): el mismo snapshot que guarda el ítem del pedido. */
export interface VarianteExtraElegida {
    grupo: number
    id: number
    nombre: string
    precio: number
}

/** Grupos extra del producto con opciones, en orden de grupo. */
export const gruposExtraDe = (producto: ProductoPos) =>
    (producto.gruposVariantesExtra ?? []).filter((grupo) => grupo.opciones.length > 0).sort((a, b) => a.grupo - b.grupo)

/** Arma el snapshot de las opciones extra elegidas (grupo → id), ordenado por grupo. */
export function variantesExtraElegidas(producto: ProductoPos, elegidas: Record<number, number | undefined>): VarianteExtraElegida[] {
    return gruposExtraDe(producto).flatMap((grupo) => {
        const opcion = grupo.opciones.find((candidata) => candidata.id === elegidas[grupo.grupo])
        return opcion ? [{ grupo: grupo.grupo, id: opcion.id, nombre: opcion.nombre, precio: Number(opcion.precio) || 0 }] : []
    })
}

/** Primera opción de cada grupo extra: la que el selector deja elegida de entrada. */
export const primerasVariantesExtra = (producto: ProductoPos) =>
    variantesExtraElegidas(producto, Object.fromEntries(gruposExtraDe(producto).map((grupo) => [grupo.grupo, grupo.opciones[0].id])))

/** Normaliza `variantesExtra` como llega del servidor (array, JSON en texto o null). */
export function leerVariantesExtra(valor: unknown): VarianteExtraElegida[] {
    if (typeof valor === 'string') {
        try { return leerVariantesExtra(JSON.parse(valor)) } catch { return [] }
    }
    if (!Array.isArray(valor)) return []
    return valor.flatMap((v) => {
        if (!v || typeof v !== 'object') return []
        const c = v as { grupo?: unknown; id?: unknown; nombre?: unknown; precio?: unknown }
        const id = Number(c.id)
        if (!Number.isInteger(id) || id <= 0) return []
        return [{ grupo: Number(c.grupo) || 0, id, nombre: String(c.nombre ?? ''), precio: Number(c.precio) || 0 }]
    }).sort((a, b) => a.grupo - b.grupo)
}

/** Nombres de las opciones extra, en orden de grupo ("Danny", "Bank"…). */


// ─────────────────────────────────────────────
// Selector de producto en tablet: extras y bebida junto a la variante
// ─────────────────────────────────────────────
export type VariantePos = NonNullable<ProductoPos['variantes']>[number]
export type AgregadoPos = NonNullable<ProductoPos['agregados']>[number]

/** Una bebida que se suma junto a otro producto. Las que tienen variantes se abren en una opción por
 *  variante, así elegirla sigue siendo un solo toque. */
export interface OpcionBebida {
    clave: string
    producto: ProductoPos
    variante?: VariantePos
    /** Con segunda variante va la primera, la misma que el selector común deja elegida de entrada. */
    varianteSecundaria?: VariantePos
    /** Igual con los grupos extra: la primera opción de cada uno. */
    variantesExtra?: VarianteExtraElegida[]
    /** Variante (y segunda variante) a la vista: "1 litro". */
    detalle: string
    precio: number
}

/** Lo que el selector de tablet suma al pedido de una vez: el producto con su variante y sus extras,
 *  y la bebida elegida como una fila aparte. */
export interface SeleccionProductoPos {
    variante?: VariantePos
    varianteSecundaria?: VariantePos
    variantesExtra?: VarianteExtraElegida[]
    agregados: AgregadoPos[]
    ingredientesExcluidos?: number[]
    bebida?: OpcionBebida
}

const aNumero = (precio: string | undefined) => parseFloat(precio ?? '') || 0

/** Bebidas activas (de categorías marcadas como bebida) en el orden del catálogo. Sin ninguna, el
 *  selector no ofrece la columna de bebida. */
export function opcionesDeBebida(productos: ProductoPos[], ordenCategorias: Map<string, number>): OpcionBebida[] {
    const bebidas = productos.filter((producto) => producto.categoriaEsBebida === true)
    return agruparCatalogo(bebidas, ordenCategorias).flatMap((grupo) => grupo.productos.flatMap((producto): OpcionBebida[] => {
        const varianteSecundaria = producto.variantesSecundarias?.[0]
        const variantesExtra = primerasVariantesExtra(producto)
        const recargo = aNumero(varianteSecundaria?.precio) + variantesExtra.reduce((suma, v) => suma + v.precio, 0)
        const nombresExtra = variantesExtra.map((v) => v.nombre)
        const variantes = producto.variantes ?? []
        if (variantes.length === 0) {
            return [{ clave: `${producto.id}`, producto, varianteSecundaria, variantesExtra, detalle: [varianteSecundaria?.nombre, ...nombresExtra].filter(Boolean).join(' · '), precio: aNumero(producto.precio) + recargo }]
        }
        return variantes.map((variante) => ({
            clave: `${producto.id}-${variante.id}`,
            producto,
            variante,
            varianteSecundaria,
            variantesExtra,
            detalle: [variante.nombre, varianteSecundaria?.nombre, ...nombresExtra].filter(Boolean).join(' · '),
            precio: aNumero(variante.precio) + recargo,
        }))
    }))
}

/** Desde este ancho de ventana el selector de producto es un diálogo centrado (debajo, una hoja). */
export const ANCHO_SELECTOR_CENTRADO = 640

/** Celular en vertical: el selector de producto va como hoja inferior, sin columnas extra. */
export function useVentanaCompacta(): boolean {
    const [compacta, setCompacta] = useState(() => typeof window !== 'undefined' && window.innerWidth < ANCHO_SELECTOR_CENTRADO)
    useEffect(() => {
        const medir = () => setCompacta(window.innerWidth < ANCHO_SELECTOR_CENTRADO)
        window.addEventListener('resize', medir)
        return () => window.removeEventListener('resize', medir)
    }, [])
    return compacta
}

// ─────────────────────────────────────────────
// Contrato de la pantalla completa (PosMovil)
// ─────────────────────────────────────────────
export interface PosMovilCatalogo {
    /** Productos disponibles en esta sede, sin filtrar por búsqueda ni por categoría. */
    productos: ProductoPos[]
    ordenCategorias: Map<string, number>
    consulta: string
    onConsulta: (valor: string) => void
    inputRef: RefObject<HTMLInputElement | null>
    categoria: string | null
    onCategoria: (categoria: string | null) => void
    /** Unidades ya cargadas en el pedido, por producto. */
    cantidades: Map<number, number>
    onProducto: (producto: ProductoPos, anchor: DOMRect) => void
    /** El menú todavía se está descargando: no es lo mismo que "no hay productos". */
    cargando?: boolean
}

export interface PosMovilProps {
    titulo: string
    subtitulo?: string
    /** Qué se está armando: un pedido nuevo, una mesa o la edición de un pedido existente. */
    contexto: 'nuevo' | 'mesa' | 'edicion'
    /** Botón de la izquierda: vuelve a la lista de pedidos (o al detalle, al editar). */
    volver?: { etiqueta: string; contador?: number; onClick: () => void }
    estado: {
        online: boolean
        pendientes: number
        sincronizando: boolean
        onPendientes: () => void
    }
    /** Panel de pedidos guardados sin conexión, ya armado; se muestra bajo la barra. */
    panelPendientes: ReactNode
    onCerrarPendientes: () => void
    menu: {
        onConfigurar: () => void
        onLimpiar?: () => void
        onCancelarEdicion?: () => void
        extras: PosAccionExtra[]
    }
    catalogo: PosMovilCatalogo
    items: PosItemVista[]
    datos: PosPedidoDatos
    acciones: PosPedidoAcciones
    hojaAbierta: boolean
    onHoja: (abierta: boolean) => void
    /** Hay un selector de producto encima: la hoja no debe reaccionar a Escape. */
    bloqueado: boolean
}

// ─────────────────────────────────────────────
// Pasos del pedido en pantalla grande
// ─────────────────────────────────────────────
export type PasoGrande = 'productos' | 'entrega' | 'cliente' | 'pago'

/** Una pantalla del flujo: uno o más pasos que se muestran juntos. `id` es el primero de `incluye`. */
export interface PasoInfo { id: PasoGrande; titulo: string; incluye: PasoGrande[] }

/**
 * Alto aproximado (px) de cada pregunta de los pasos, con su título. Sirve para juntar pasos en una
 * pantalla sólo si entran sin scrollear en una tablet o una compu chica.
 */
const ALTO_PREGUNTA = { tipo: 130, beeper: 190, cliente: 230, metodos: 150, notas: 130 }
const SEPARACION = 40
const ALTO_MAX_PANTALLA = 560

/**
 * Pantallas que tiene ESTE pedido: los pasos que no tienen nada para decidir no aparecen, y los que
 * tienen pocas opciones se juntan en una sola pantalla (por ejemplo, el beeper con el pago) para no
 * tener que apretar Continuar de más. Un delivery queda solo: la dirección necesita su lugar.
 */
export function pasosDelPedido(datos: PosPedidoDatos, conBeeper: boolean): PasoInfo[] {
    const esMesa = datos.tipo === 'mesa'
    const elegirTipo = !esMesa && datos.tiposHabilitados.length > 1
    const conBeeperTakeaway = conBeeper && datos.tipo === 'takeaway'
    const esDelivery = datos.tipo === 'delivery'
    const conEntrega = elegirTipo || esDelivery || conBeeperTakeaway
    const conCliente = datos.campos.nombre || datos.campos.telefono
    const conPago = datos.metodos.length > 1 || datos.mostrarNotas
    const alto = (...altos: number[]) => {
        const presentes = altos.filter((valor) => valor > 0)
        return presentes.reduce((total, valor) => total + valor, 0) + SEPARACION * Math.max(0, presentes.length - 1)
    }
    const pasos: Array<{ id: Exclude<PasoGrande, 'productos'>; titulo: string; alto: number; solo?: boolean }> = [
        ...(conEntrega ? [{
            id: 'entrega' as const, titulo: 'Entrega', solo: esDelivery,
            alto: alto(elegirTipo ? ALTO_PREGUNTA.tipo : 0, conBeeperTakeaway ? ALTO_PREGUNTA.beeper : 0),
        }] : []),
        ...(conCliente ? [{ id: 'cliente' as const, titulo: 'Cliente', alto: ALTO_PREGUNTA.cliente }] : []),
        ...(conPago ? [{
            id: 'pago' as const, titulo: 'Pago',
            alto: alto(datos.metodos.length > 1 ? ALTO_PREGUNTA.metodos : 0, datos.mostrarNotas ? ALTO_PREGUNTA.notas : 0),
        }] : []),
    ]
    const pantallas: Array<{ pasos: typeof pasos; alto: number }> = []
    for (const paso of pasos) {
        const ultima = pantallas[pantallas.length - 1]
        const entra = ultima && !paso.solo && !ultima.pasos.some((previo) => previo.solo)
            && alto(ultima.alto, paso.alto) <= ALTO_MAX_PANTALLA
        if (entra) {
            ultima.pasos.push(paso)
            ultima.alto = alto(ultima.alto, paso.alto)
        } else {
            pantallas.push({ pasos: [paso], alto: paso.alto })
        }
    }
    return [
        { id: 'productos', titulo: 'Productos', incluye: ['productos'] },
        ...pantallas.map(({ pasos: grupo }) => ({
            id: grupo[0].id,
            titulo: grupo.map((paso, i) => (i === 0 ? paso.titulo : paso.titulo.toLowerCase()))
                .join(', ').replace(/, ([^,]*)$/, ' y $1'),
            incluye: grupo.map((paso) => paso.id),
        })),
    ]
}
