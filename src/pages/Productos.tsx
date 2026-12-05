import { useState, useEffect } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useRestauranteStore } from '@/store/restauranteStore'
import { useAuthStore } from '@/store/authStore'
import { productosApi, categoriasApi, ingredientesApi, agregadosApi, sucursalesApi } from '@/lib/api'
import { toast } from 'sonner'
import FotosProducto from '@/components/FotosProducto'
import { AvisoProductosEjemplo, EtiquetaEjemplo } from '@/components/ProductosEjemplo'
import { cn } from '@/lib/utils'
import {
  Plus, Edit, Trash2, Search, Loader2, UtensilsCrossed, CheckCircle2,
  X, AlertTriangle, Percent,
  ChevronDown, GripVertical, ArrowUpDown, Check, SquareCheck
} from 'lucide-react'

// ─────────────────────────────────────────────
// Helper: tiempo restante del descuento
// ─────────────────────────────────────────────
function formatTimeLeft(fechaFin: string | Date | null): string | null {
  if (!fechaFin) return null
  const now = Date.now()
  const end = new Date(fechaFin).getTime()
  const diff = end - now
  if (diff <= 0) return null
  const hours = Math.floor(diff / 3600000)
  if (hours < 1) return 'menos de 1h'
  if (hours < 24) return `${hours}h restantes`
  return `Vence ${new Date(fechaFin).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}`
}

// ─────────────────────────────────────────────
// Estilos base
// ─────────────────────────────────────────────
const panelInputClass = "h-12 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-transparent focus:border-[#FF7A00] dark:focus:border-white/20 focus:ring-2 focus:ring-[#FF7A00]/20 dark:focus:ring-white/10 transition-all text-base px-4 w-full"
const panelLabelClass = "text-xs font-semibold text-muted-foreground dark:text-zinc-400 uppercase tracking-wide mb-1.5 block"
const phantomInputClass = "h-14 rounded-2xl bg-white dark:bg-zinc-900/50 border-transparent focus:bg-background focus:border-[#FF7A00] focus:ring-2 focus:ring-[#FF7A00]/20 transition-all text-base px-5 w-full"

/**
 * Mueve el elemento `id` a la posición `destino` sin mutar la lista original.
 * Se identifica por id (no por índice) para que los `dragover` seguidos no
 * muevan el elemento equivocado cuando el estado todavía no se actualizó.
 */
function moverPorId<T extends { id: number }>(lista: T[], id: number, destino: number): T[] {
  const desde = lista.findIndex((item) => item.id === id)
  if (desde === -1) return lista
  const hasta = Math.max(0, Math.min(destino, lista.length - 1))
  if (desde === hasta) return lista
  const siguiente = [...lista]
  const [movido] = siguiente.splice(desde, 1)
  siguiente.splice(hasta, 0, movido)
  return siguiente
}

/** "300 pts" o "desde 300 pts" si el canje cuesta distinto según la variante (vacía = el del producto). */
function puntosCanjeTexto(producto: { puntosNecesarios?: number | null, variantes?: Array<{ puntosNecesarios?: number | null }> }) {
  const base = Number(producto.puntosNecesarios ?? 0)
  const variantes = producto.variantes ?? []
  const costos = variantes.length ? variantes.map(v => (v.puntosNecesarios == null ? base : Number(v.puntosNecesarios))).filter(n => n > 0) : [base]
  if (!costos.length) return '0 pts'
  const minimo = Math.min(...costos)
  return new Set(costos).size > 1 ? `desde ${minimo} pts` : `${minimo} pts`
}

const Productos = () => {
  const { productos, categorias, isLoading, fetchData, restaurante, setCategorias } = useRestauranteStore()
  const token = useAuthStore((state) => state.token)
  const [searchParams] = useSearchParams()
  const [busqueda, setBusqueda] = useState('')
  const [eventos, setEventos] = useState<Array<{ id: number; nombre: string; activo: boolean; soloPos: boolean }>>([])
  useEffect(() => {
    if (!token) return
    let vigente = true
    sucursalesApi.list(token).then((response) => {
      const result = response as { success: boolean; data?: typeof eventos }
      if (vigente && result.success) setEventos((result.data ?? []).filter(s => s.soloPos))
    }).catch(() => { if (vigente) toast.error('No se pudieron cargar los eventos') })
    return () => { vigente = false }
  }, [token])

  // ─── Panel states ───
  const [panelProductoId, setPanelProductoId] = useState<number | null>(null)
  const [activePanelType, setActivePanelType] = useState<'product' | 'discounts' | 'extras' | null>(null)
  const [panelModo, setPanelModo] = useState<'vista' | 'edicion'>('vista')
  const [panelNuevo, setPanelNuevo] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  // ─── Selección múltiple / borrado masivo ───
  const [seleccionando, setSeleccionando] = useState(false)
  const [productosSeleccionados, setProductosSeleccionados] = useState<number[]>([])
  const [dialogEliminarMasivoAbierto, setDialogEliminarMasivoAbierto] = useState(false)
  const [isEliminandoMasivo, setIsEliminandoMasivo] = useState(false)
  const [seccionesAbiertas, setSeccionesAbiertas] = useState<Set<string>>(new Set(['info']))
  const [isDirty, setIsDirty] = useState(false)
  const [isTogglingActivo, setIsTogglingActivo] = useState(false)
  const [isEliminando, setIsEliminando] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // `variantes`: se editó el canje de alguna variante (sólo entonces se envía, como el resto de los puntos).
  const [puntosEditados, setPuntosEditados] = useState({ puntosGanados: false, puntosNecesarios: false, variantes: false })

  // Derived
  const panelProducto = panelProductoId !== null ? productos.find(p => p.id === panelProductoId) ?? null : null

  // ─── Form state ───
  const [formData, setFormData] = useState<{
    nombre: string
    descripcion: string
    precio: string
    eventoSucursalId: string
    categoriaId: string
    puntosGanados: string
    puntosNecesarios: string
    soloCanjePuntos: boolean
    descuento: string
    descuentoFechaInicio: string
    descuentoFechaFin: string
    // `puntosNecesarios` vacío = la variante cuesta lo mismo que el producto en un canje.
    variantes: Array<{ id?: number, nombre: string, precio: string, puntosNecesarios?: string }>
    variantesSecundarias: Array<{ id?: number, nombre: string, precio: string }>
    // Grupos 3, 4, 5…: misma lógica que la segunda elección (una opción, precio adicional).
    gruposVariantesExtra: Array<{ titulo: string, opciones: Array<{ id?: number, nombre: string, precio: string }> }>
    tituloVariantesPrimarias: string
    tituloVariantesSecundarias: string
    tituloExtrasPrimarios: string
    tituloExtrasSecundarios: string
    permiteNota: boolean
    tituloNota: string
  }>({
    nombre: '',
    descripcion: '',
    precio: '',
    eventoSucursalId: '0',
    categoriaId: '0',
    puntosGanados: '',
    puntosNecesarios: '',
    soloCanjePuntos: false,
    descuento: '',
    descuentoFechaInicio: '',
    descuentoFechaFin: '',
    variantes: [],
    variantesSecundarias: [],
    gruposVariantesExtra: [],
    tituloVariantesPrimarias: 'Elegí una opción',
    tituloVariantesSecundarias: 'Elegí también una segunda opción',
    tituloExtrasPrimarios: 'Extras',
    tituloExtrasSecundarios: 'Extras',
    permiteNota: false,
    tituloNota: '¿Querés aclarar algo?'
  })
  const [imageBase64, setImageBase64] = useState<string | null>(null)
  const [imagenesExtra, setImagenesExtra] = useState<string[]>([])
  const [etiquetasProducto, setEtiquetasProducto] = useState<string[]>([])

  // ─── Descuentos masivos ───
  const [descuentoMasivoPct, setDescuentoMasivoPct] = useState('')
  const [descuentoMasivoInicio, setDescuentoMasivoInicio] = useState('')
  const [descuentoMasivoFin, setDescuentoMasivoFin] = useState('')
  const [productosDescuentoSeleccionados, setProductosDescuentoSeleccionados] = useState<number[]>([])
  const [busquedaDescuento, setBusquedaDescuento] = useState('')
  const [aplicandoDescuento, setIsAplicandoDescuento] = useState(false)

  // ─── Categorias ───
  const [dialogCategoriaAbierto, setDialogCategoriaAbierto] = useState(false)
  const [nuevaCategoriaNombre, setNuevaCategoriaNombre] = useState('')
  const [nuevaCategoriaEsBebida, setNuevaCategoriaEsBebida] = useState(false)
  const [isCreandoCategoria, setIsCreandoCategoria] = useState(false)
  const [dialogGestionCategoriasAbierto, setDialogGestionCategoriasAbierto] = useState(false)
  const [dialogEliminarCategoriaAbierto, setDialogEliminarCategoriaAbierto] = useState(false)
  const [categoriaAEliminar, setCategoriaAEliminar] = useState<typeof categorias[0] | null>(null)
  const [isEliminandoCategoria, setIsEliminandoCategoria] = useState(false)
  const [ordenCategoriasLocal, setOrdenCategoriasLocal] = useState<typeof categorias>([])
  const [categoriaArrastradaId, setCategoriaArrastradaId] = useState<number | null>(null)
  const [isGuardandoOrdenCategorias, setIsGuardandoOrdenCategorias] = useState(false)
  const [categoriaBebidaActualizandoId, setCategoriaBebidaActualizandoId] = useState<number | null>(null)
  const [categoriaEditandoId, setCategoriaEditandoId] = useState<number | null>(null)
  const [categoriaEditandoNombre, setCategoriaEditandoNombre] = useState('')
  const [isGuardandoCategoriaNombre, setIsGuardandoCategoriaNombre] = useState(false)

  // ─── Ingredientes ───
  const [ingredientes, setIngredientes] = useState<Array<{ id: number; nombre: string }>>([])
  const [ingredientesSeleccionados, setIngredientesSeleccionados] = useState<number[]>([])
  const [nuevoIngredienteNombre, setNuevoIngredienteNombre] = useState('')
  const [dialogIngredienteAbierto, setDialogIngredienteAbierto] = useState(false)
  const [isCreandoIngrediente, setIsCreandoIngrediente] = useState(false)
  const [busquedaIngrediente, setBusquedaIngrediente] = useState('')

  // ─── Agregados ───
  const [agregados, setAgregados] = useState<Array<{ id: number; nombre: string; precio: string; activo?: boolean }>>([])
  const [agregadosSeleccionados, setAgregadosSeleccionados] = useState<number[]>([])
  const [agregadosSecundariosSeleccionados, setAgregadosSecundariosSeleccionados] = useState<number[]>([])
  const [nuevoAgregadoNombre, setNuevoAgregadoNombre] = useState('')
  const [nuevoAgregadoPrecio, setNuevoAgregadoPrecio] = useState('')
  const [dialogAgregadoAbierto, setDialogAgregadoAbierto] = useState(false)
  const [isCreandoAgregado, setIsCreandoAgregado] = useState(false)
  const [dialogEliminarAgregadoAbierto, setDialogEliminarAgregadoAbierto] = useState(false)
  const [agregadoAEliminar, setAgregadoAEliminar] = useState<{ id: number; nombre: string } | null>(null)
  const [isEliminandoAgregado, setIsEliminandoAgregado] = useState(false)
  const [extrasEditandoId, setExtrasEditandoId] = useState<number | null>(null)
  const [extrasEditNombre, setExtrasEditNombre] = useState('')
  const [extrasEditPrecio, setExtrasEditPrecio] = useState('')
  const [isGuardandoExtraInline, setIsGuardandoExtraInline] = useState(false)

  // ─── Backfill etiquetas ───
  const [isBackfillingEtiquetas, setIsBackfillingEtiquetas] = useState(false)

  // ─── Reordenar productos por categoría (drag & drop) ───
  const [reordenandoCategoria, setReordenandoCategoria] = useState<string | null>(null)
  const [ordenLocal, setOrdenLocal] = useState<typeof productos>([])
  const [productoArrastradoId, setProductoArrastradoId] = useState<number | null>(null)
  const [isGuardandoOrden, setIsGuardandoOrden] = useState(false)

  useEffect(() => {
    if (!restaurante) fetchData()
  }, [])

  useEffect(() => {
    const cargarIngredientes = async () => {
      if (!token) return
      try {
        const response = await ingredientesApi.getAll(token) as {
          success: boolean
          ingredientes?: Array<{ id: number; nombre: string }>
        }
        if (response.success && response.ingredientes) setIngredientes(response.ingredientes)
      } catch (error) {
        console.error('Error cargando ingredientes:', error)
      }
    }
    cargarIngredientes()

    const cargarAgregados = async () => {
      if (!token) return
      try {
        const response = await agregadosApi.getAll(token) as {
          success: boolean
          agregados?: Array<{ id: number; nombre: string; precio: string; activo?: boolean }>
        }
        if (response.success && response.agregados) setAgregados(response.agregados)
      } catch (error) {
        console.error('Error cargando agregados:', error)
      }
    }
    cargarAgregados()
  }, [token])

  // ─────────────────────────────────────────────
  // Panel actions
  // ─────────────────────────────────────────────
  const abrirPanel = (producto: typeof productos[0]) => {
    setPanelProductoId(producto.id)
    setActivePanelType('product')
    setPanelModo('vista')
    setPanelNuevo(false)
    setConfirmandoEliminar(false)
  }

  const cerrarPanel = () => {
    setActivePanelType(null)
    setConfirmandoEliminar(false)
    setPanelNuevo(false)
    setExtrasEditandoId(null)
  }

  const abrirPanelNuevo = () => {
    setPuntosEditados({ puntosGanados: false, puntosNecesarios: false, variantes: false })
    setPanelProductoId(null)
    setPanelNuevo(true)
    setActivePanelType('product')
    setPanelModo('edicion')
    setFormData({ eventoSucursalId: '0', nombre: '', descripcion: '', precio: '', categoriaId: '0', puntosGanados: '', puntosNecesarios: '', soloCanjePuntos: false, descuento: '', descuentoFechaInicio: '', descuentoFechaFin: '', variantes: [], variantesSecundarias: [], gruposVariantesExtra: [], tituloVariantesPrimarias: 'Elegí una opción', tituloVariantesSecundarias: 'Elegí también una segunda opción', tituloExtrasPrimarios: 'Extras', tituloExtrasSecundarios: 'Extras', permiteNota: false, tituloNota: '¿Querés aclarar algo?' })
    setImageBase64(null)
    setImagenesExtra([])
    setIngredientesSeleccionados([])
    setAgregadosSeleccionados([])
    setAgregadosSecundariosSeleccionados([])
    setEtiquetasProducto([])
    setBusquedaIngrediente('')
    setSeccionesAbiertas(new Set(['info']))
    setIsDirty(false)
  }

  const entrarEdicion = async (producto: typeof productos[0]) => {
    setPuntosEditados({ puntosGanados: false, puntosNecesarios: false, variantes: false })
    setFormData({
      eventoSucursalId: String(producto.eventoSucursalId ?? 0),
      nombre: producto.nombre,
      descripcion: producto.descripcion || '',
      precio: producto.precio.toString(),
      categoriaId: producto.categoriaId ? producto.categoriaId.toString() : '0',
      puntosGanados: producto.puntosGanados?.toString() ?? '',
      puntosNecesarios: producto.puntosNecesarios?.toString() ?? '',
      soloCanjePuntos: producto.soloCanjePuntos ?? false,
      descuento: (producto as any).descuento !== undefined && (producto as any).descuento !== null ? (producto as any).descuento.toString() : '',
      descuentoFechaInicio: (producto as any).descuentoFechaInicio ? new Date((producto as any).descuentoFechaInicio).toISOString().slice(0, 16) : '',
      descuentoFechaFin: (producto as any).descuentoFechaFin ? new Date((producto as any).descuentoFechaFin).toISOString().slice(0, 16) : '',
      variantes: (producto as any).variantes ? (producto as any).variantes.map((v: any) => ({ id: v.id, nombre: v.nombre, precio: v.precio.toString(), puntosNecesarios: v.puntosNecesarios == null ? '' : String(v.puntosNecesarios) })) : [],
      variantesSecundarias: (producto as any).variantesSecundarias ? (producto as any).variantesSecundarias.map((v: any) => ({ id: v.id, nombre: v.nombre, precio: v.precio.toString() })) : [],
      gruposVariantesExtra: (producto.gruposVariantesExtra ?? []).map(g => ({
        titulo: g.titulo,
        opciones: g.opciones.map(o => ({ id: o.id, nombre: o.nombre, precio: String(o.precio) })),
      })),
      tituloVariantesPrimarias: (producto as any).tituloVariantesPrimarias || 'Elegí una opción',
      tituloVariantesSecundarias: (producto as any).tituloVariantesSecundarias || 'Elegí también una segunda opción',
      tituloExtrasPrimarios: (producto as any).tituloExtrasPrimarios || 'Extras',
      tituloExtrasSecundarios: (producto as any).tituloExtrasSecundarios || 'Extras',
      permiteNota: (producto as any).permiteNota === true,
      tituloNota: (producto as any).tituloNota || '¿Querés aclarar algo?'
    })
    setImageBase64(producto.imagenUrl || null)
    setImagenesExtra(producto.imagenesExtra ?? [])
    setEtiquetasProducto(producto.etiquetas?.map(e => e.nombre) || [])
    setBusquedaIngrediente('')

    if (token) {
      try {
        const response = await ingredientesApi.getByProducto(token, producto.id) as any
        setIngredientesSeleccionados(response.success && response.ingredientes ? response.ingredientes.map((ing: any) => ing.id) : [])
      } catch { setIngredientesSeleccionados([]) }

      try {
        const response2 = await agregadosApi.getByProducto(token, producto.id) as any
        const asignados = response2.success && response2.agregados ? response2.agregados : []
        setAgregadosSeleccionados(asignados.filter((ag: any) => (ag.grupo ?? 1) === 1).map((ag: any) => ag.id))
        setAgregadosSecundariosSeleccionados(asignados.filter((ag: any) => ag.grupo === 2).map((ag: any) => ag.id))
      } catch { setAgregadosSeleccionados([]); setAgregadosSecundariosSeleccionados([]) }
    }

    setPanelModo('edicion')
    setIsDirty(false)
    setSeccionesAbiertas(new Set(['info']))
  }

  const toggleSeccion = (id: string) => {
    setSeccionesAbiertas(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const markDirty = () => { if (!isDirty) setIsDirty(true) }

  // ─────────────────────────────────────────────
  // Toggle activo directo (sin dialog)
  // ─────────────────────────────────────────────
  const toggleActivoDirecto = async (producto: typeof productos[0]) => {
    if (!token) return
    const nuevoEstado = !producto.activo
    setIsTogglingActivo(true)
    try {
      await productosApi.update(token, { id: producto.id, activo: nuevoEstado })
      toast.success(nuevoEstado ? 'Producto activado' : 'Producto desactivado')
      await fetchData()
    } catch (error: any) {
      toast.error('Error al cambiar estado', { description: error.message || 'Error de conexión' })
    } finally {
      setIsTogglingActivo(false)
    }
  }

  // ─────────────────────────────────────────────
  // Eliminar directo (inline confirm)
  // ─────────────────────────────────────────────
  const eliminarProductoDirecto = async () => {
    if (!token || !panelProducto) return
    setIsEliminando(true)
    try {
      await productosApi.delete(token, panelProducto.id)
      toast.success('Producto eliminado correctamente')
      cerrarPanel()
      await fetchData()
    } catch (error: any) {
      const errorMessage = error.message || error.response?.message || ''
      if (errorMessage.includes('pedidos asociados') || errorMessage.includes('pedido')) {
        toast.error('No se puede eliminar el producto', {
          description: 'Este producto tiene pedidos asociados. Desactívalo en su lugar para ocultarlo del menú sin perder el historial.'
        })
      } else {
        toast.error('Error al eliminar producto', { description: errorMessage })
      }
    } finally {
      setIsEliminando(false)
    }
  }

  // ─────────────────────────────────────────────
  // Selección múltiple / borrado masivo
  // ─────────────────────────────────────────────
  const entrarModoSeleccion = () => {
    cerrarPanel()
    setProductosSeleccionados([])
    setSeleccionando(true)
  }

  const salirModoSeleccion = () => {
    setSeleccionando(false)
    setProductosSeleccionados([])
  }

  const toggleSeleccionProducto = (id: number) => {
    setProductosSeleccionados(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const seleccionarTodosVisibles = () => {
    setProductosSeleccionados(productosFiltrados.map(p => p.id))
  }

  const eliminarSeleccionados = async () => {
    if (!token || productosSeleccionados.length === 0) return
    setIsEliminandoMasivo(true)
    try {
      const response = await productosApi.bulkDelete(token, productosSeleccionados) as {
        success: boolean
        message: string
        eliminados: number
        bloqueados: string[]
      }
      toast.success(response.message || `${response.eliminados} producto(s) eliminado(s)`)
      if (response.bloqueados && response.bloqueados.length > 0) {
        const nombres = response.bloqueados.slice(0, 3).join(', ')
        const restantes = response.bloqueados.length > 3 ? ` y ${response.bloqueados.length - 3} más` : ''
        toast.warning('Algunos productos no se eliminaron', {
          description: `${nombres}${restantes} tienen pedidos asociados. Desactivalos en su lugar para ocultarlos sin perder el historial.`
        })
      }
      setDialogEliminarMasivoAbierto(false)
      salirModoSeleccion()
      await fetchData()
    } catch (error: any) {
      const errorMessage = error.message || error.response?.message || ''
      if (errorMessage.includes('pedidos asociados') || errorMessage.includes('pedido')) {
        toast.error('No se pudieron eliminar los productos', {
          description: 'Algunos tienen pedidos asociados. Desactivalos en su lugar para ocultarlos del menú sin perder el historial.'
        })
      } else {
        toast.error('Error al eliminar productos', { description: errorMessage || 'Error de conexión' })
      }
    } finally {
      setIsEliminandoMasivo(false)
    }
  }

  // ─────────────────────────────────────────────
  // Guardar producto (crear / actualizar)
  // ─────────────────────────────────────────────
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) { toast.error('No hay sesión activa'); return }
    if (!formData.nombre.trim()) { toast.error('El nombre es requerido'); return }
    if (!formData.descripcion.trim()) { toast.error('La descripción es requerida'); return }
    const precio = parseFloat(formData.precio)
    if (isNaN(precio) || precio < 0 || (!formData.soloCanjePuntos && precio === 0)) { toast.error('El precio debe ser mayor a 0, salvo productos sólo canjeables por puntos'); return }
    // Con variantes basta una canjeable: la vacía hereda el costo del producto (backend/src/lib/puntos-variantes.ts).
    const costoBase = Number(formData.puntosNecesarios) || 0
    const algunaCanjeable = formData.variantes.length > 0
      ? formData.variantes.some(v => (v.puntosNecesarios?.trim() ? Number(v.puntosNecesarios) : costoBase) > 0)
      : costoBase > 0
    if (formData.soloCanjePuntos && !algunaCanjeable) { toast.error('Indicá cuántos puntos cuesta el canje'); return }
    if (formData.variantes.some(v => v.puntosNecesarios?.trim() && !(Number.isInteger(Number(v.puntosNecesarios)) && Number(v.puntosNecesarios) >= 0))) {
      toast.error('Los puntos de cada variante deben ser un entero mayor o igual a 0'); return
    }
    const opcionesExtra = formData.gruposVariantesExtra.flatMap(g => g.opciones)
    const variantesInvalidas = [...formData.variantes, ...formData.variantesSecundarias, ...opcionesExtra]
      .some(v => !v.nombre.trim() || !Number.isFinite(Number(v.precio)) || Number(v.precio) < 0)
    if (variantesInvalidas) { toast.error('Completá el nombre y precio de todas las variantes'); return }
    if (formData.variantesSecundarias.length > 0 && formData.variantes.length === 0) {
      toast.error('La segunda elección requiere al menos una variante principal')
      return
    }
    if (formData.gruposVariantesExtra.length > 0 && formData.variantes.length === 0) {
      toast.error('Los grupos de opciones extra necesitan al menos una variante principal')
      return
    }
    if (formData.gruposVariantesExtra.some(g => g.opciones.length === 0)) {
      toast.error('Cada grupo de opciones necesita al menos una opción')
      return
    }
    const titulosInvalidos = [
      formData.tituloVariantesPrimarias,
      formData.tituloVariantesSecundarias,
      formData.tituloExtrasPrimarios,
      formData.tituloExtrasSecundarios,
      ...formData.gruposVariantesExtra.map(g => g.titulo),
    ].some(titulo => !titulo.trim())
    if (titulosInvalidos) { toast.error('Las frases de cada paso no pueden estar vacías'); return }
    if (formData.permiteNota && !formData.tituloNota.trim()) {
      toast.error('La frase del paso de nota no puede estar vacía')
      return
    }

    setIsSubmitting(true)
    try {
      const parsedCategoriaId = parseInt(formData.categoriaId)
      const categoriaId = (parsedCategoriaId && parsedCategoriaId > 0) ? parsedCategoriaId : undefined
      const productoGuardado = !panelNuevo && panelProductoId !== null ? productos.find(p => p.id === panelProductoId) : undefined
      const payload = {
        nombre: formData.nombre,
        descripcion: formData.descripcion,
        precio: precio,
        // Una foto nueva se sube; una URL distinta de la portada guardada es una extra promovida.
        image: imageBase64 && imageBase64 !== productoGuardado?.imagenUrl ? imageBase64 : undefined,
        ...(productoGuardado?.imagenUrl && !imageBase64 ? { eliminarImagen: true } : {}),
        imagenesExtra,
        categoriaId: categoriaId !== undefined ? categoriaId : null,
        ingredienteIds: ingredientesSeleccionados,
        agregadoIds: agregadosSeleccionados,
        agregadoIdsSecundarios: agregadosSecundariosSeleccionados,
        etiquetas: etiquetasProducto.length > 0 ? etiquetasProducto : undefined,
        variantes: formData.variantes.length > 0 ? formData.variantes.map(v => ({
          id: v.id, nombre: v.nombre, precio: parseFloat(v.precio),
          // Sólo si se tocó: sin el campo el backend conserva lo guardado (el club también se edita en Puntos).
          ...(panelNuevo || puntosEditados.variantes || !v.id ? { puntosNecesarios: v.puntosNecesarios?.trim() ? parseInt(v.puntosNecesarios, 10) : null } : {}),
        })) : [],
        variantesSecundarias: formData.variantesSecundarias.length > 0 ? formData.variantesSecundarias.map(v => ({ id: v.id, nombre: v.nombre, precio: parseFloat(v.precio) })) : [],
        gruposVariantesExtra: formData.gruposVariantesExtra.map(g => ({
          titulo: g.titulo.trim(),
          opciones: g.opciones.map(o => ({ id: o.id, nombre: o.nombre, precio: parseFloat(o.precio) })),
        })),
        tituloVariantesPrimarias: formData.tituloVariantesPrimarias.trim(),
        tituloVariantesSecundarias: formData.tituloVariantesSecundarias.trim(),
        tituloExtrasPrimarios: formData.tituloExtrasPrimarios.trim(),
        tituloExtrasSecundarios: formData.tituloExtrasSecundarios.trim(),
        eventoSucursalId: formData.eventoSucursalId === '0' ? null : Number(formData.eventoSucursalId),
        permiteNota: formData.permiteNota,
        soloCanjePuntos: formData.soloCanjePuntos,
        tituloNota: formData.tituloNota.trim() || '¿Querés aclarar algo?',
        // Sólo escribir los puntos editados: el club también se configura desde Marketing.
        ...(panelNuevo || puntosEditados.puntosGanados ? { puntosGanados: formData.puntosGanados ? parseInt(formData.puntosGanados, 10) : 0 } : {}),
        ...(panelNuevo || puntosEditados.puntosNecesarios ? { puntosNecesarios: formData.puntosNecesarios ? parseInt(formData.puntosNecesarios, 10) : 0 } : {}),
        descuento: formData.descuento ? parseInt(formData.descuento, 10) : 0,
        descuentoFechaInicio: formData.descuentoFechaInicio || null,
        descuentoFechaFin: formData.descuentoFechaFin || null,
      }

      if (!panelNuevo && panelProductoId !== null) {
        await productosApi.update(token, { id: panelProductoId, ...payload } as any)
        toast.success('Producto actualizado')
        await fetchData()
        setIsDirty(false)
        setPanelModo('vista')
      } else {
        await productosApi.create(token, payload as any)
        toast.success('Producto creado')
        await fetchData()
        cerrarPanel()
      }
    } catch (error: any) {
      toast.error('Error al guardar', { description: error.message || 'Error de conexión' })
    } finally {
      setIsSubmitting(false)
    }
  }

  // ─────────────────────────────────────────────
  // Ingredientes
  // ─────────────────────────────────────────────
  const crearIngrediente = async () => {
    if (!token || !nuevoIngredienteNombre.trim()) {
      toast.error('El nombre del ingrediente es requerido')
      return
    }
    setIsCreandoIngrediente(true)
    try {
      const response = await ingredientesApi.create(token, { nombre: nuevoIngredienteNombre.trim() }) as { success: boolean; data?: any }
      if (response.success) {
        toast.success('Ingrediente creado')
        setNuevoIngredienteNombre('')
        setDialogIngredienteAbierto(false)
        const r = await ingredientesApi.getAll(token) as any
        if (r.success && r.ingredientes) setIngredientes(r.ingredientes)
      }
    } catch (error: any) {
      toast.error('Error al crear ingrediente', { description: error.message || 'Error de conexión' })
    } finally {
      setIsCreandoIngrediente(false)
    }
  }

  // ─────────────────────────────────────────────
  // Agregados
  // ─────────────────────────────────────────────
  const crearAgregado = async () => {
    if (!token || !nuevoAgregadoNombre.trim() || !nuevoAgregadoPrecio) {
      toast.error('Nombre y precio del agregado son requeridos')
      return
    }
    const precio = parseFloat(nuevoAgregadoPrecio)
    if (isNaN(precio) || precio < 0) {
      toast.error('El precio debe ser un número válido')
      return
    }
    setIsCreandoAgregado(true)
    try {
      const response = await agregadosApi.create(token, { nombre: nuevoAgregadoNombre.trim(), precio }) as { success: boolean; data?: any }
      if (response.success) {
        toast.success('Agregado creado')
        setNuevoAgregadoNombre('')
        setNuevoAgregadoPrecio('')
        setDialogAgregadoAbierto(false)
        const r = await agregadosApi.getAll(token) as any
        if (r.success && r.agregados) setAgregados(r.agregados)
      }
    } catch (error: any) {
      toast.error('Error al crear agregado', { description: error.message || 'Error de conexión' })
    } finally {
      setIsCreandoAgregado(false)
    }
  }

  const iniciarEditInlineExtra = (ag: { id: number; nombre: string; precio: string }) => {
    setExtrasEditandoId(ag.id)
    setExtrasEditNombre(ag.nombre)
    setExtrasEditPrecio(ag.precio)
  }

  const guardarEditInlineExtra = async () => {
    if (!token || extrasEditandoId === null) return
    if (!extrasEditNombre.trim()) { toast.error('El nombre es requerido'); return }
    const precio = parseFloat(extrasEditPrecio)
    if (isNaN(precio) || precio < 0) { toast.error('El precio debe ser un número válido'); return }
    setIsGuardandoExtraInline(true)
    try {
      const response = await agregadosApi.update(token, extrasEditandoId, { nombre: extrasEditNombre.trim(), precio }) as { success: boolean }
      if (response.success) {
        toast.success('Extra actualizado')
        setExtrasEditandoId(null)
        const res = await agregadosApi.getAll(token) as any
        if (res.success && res.agregados) setAgregados(res.agregados)
      }
    } catch (error: any) {
      toast.error('Error al actualizar extra', { description: error.message || 'Error de conexión' })
    } finally {
      setIsGuardandoExtraInline(false)
    }
  }

  const toggleActivoExtra = async (ag: { id: number; nombre: string; activo?: boolean }) => {
    if (!token) return
    const nuevoActivo = ag.activo === false
    // Optimistic update
    setAgregados(prev => prev.map(a => a.id === ag.id ? { ...a, activo: nuevoActivo } : a))
    try {
      const response = await agregadosApi.update(token, ag.id, { activo: nuevoActivo }) as { success: boolean }
      if (response.success) {
        toast.success(nuevoActivo ? 'Extra activado' : 'Extra desactivado')
      } else {
        setAgregados(prev => prev.map(a => a.id === ag.id ? { ...a, activo: !nuevoActivo } : a))
      }
    } catch (error: any) {
      setAgregados(prev => prev.map(a => a.id === ag.id ? { ...a, activo: !nuevoActivo } : a))
      toast.error('Error al cambiar el estado del extra', { description: error.message || 'Error de conexión' })
    }
  }

  const confirmarEliminarAgregado = (ag: { id: number; nombre: string }) => {
    setAgregadoAEliminar(ag)
    setDialogEliminarAgregadoAbierto(true)
  }

  const eliminarAgregadoGlobal = async () => {
    if (!token || !agregadoAEliminar) return
    setIsEliminandoAgregado(true)
    try {
      const response = await agregadosApi.delete(token, agregadoAEliminar.id) as { success: boolean }
      if (response.success) {
        toast.success('Extra eliminado')
        setDialogEliminarAgregadoAbierto(false)
        setAgregadoAEliminar(null)
        const res = await agregadosApi.getAll(token) as any
        if (res.success && res.agregados) setAgregados(res.agregados)
        setAgregadosSeleccionados(prev => prev.filter(id => id !== agregadoAEliminar.id))
        setAgregadosSecundariosSeleccionados(prev => prev.filter(id => id !== agregadoAEliminar.id))
      }
    } catch (error: any) {
      toast.error('Error al eliminar extra', { description: error.message || 'Error de conexión' })
    } finally {
      setIsEliminandoAgregado(false)
    }
  }

  // ─────────────────────────────────────────────
  // Categorías
  // ─────────────────────────────────────────────
  const crearCategoria = async () => {
    if (!token || !nuevaCategoriaNombre.trim()) {
      toast.error('El nombre de la categoría es requerido')
      return
    }
    setIsCreandoCategoria(true)
    try {
      const response = await categoriasApi.create(token, {
        nombre: nuevaCategoriaNombre.trim(),
        esBebida: nuevaCategoriaEsBebida,
      }) as { success: boolean; data?: any }
      if (response.success) {
        toast.success('Categoría creada')
        setNuevaCategoriaNombre('')
        setNuevaCategoriaEsBebida(false)
        setDialogCategoriaAbierto(false)
        const r = await categoriasApi.getAll(token) as any
        if (r.success && r.categorias) setCategorias(r.categorias)
      }
    } catch (error: any) {
      toast.error('Error al crear categoría', { description: error.message || 'Error de conexión' })
    } finally {
      setIsCreandoCategoria(false)
    }
  }

  const eliminarCategoria = async () => {
    if (!token || !categoriaAEliminar) return
    setIsEliminandoCategoria(true)
    try {
      const response = await categoriasApi.delete(token, categoriaAEliminar.id) as any
      if (response.success) {
        const mensaje = response.productosActualizados && response.productosActualizados > 0
          ? `Categoría eliminada. ${response.productosActualizados} producto(s) movido(s) a "Sin categoría"`
          : 'Categoría eliminada correctamente'
        toast.success(mensaje)
        setDialogEliminarCategoriaAbierto(false)
        setCategoriaAEliminar(null)
        setOrdenCategoriasLocal((actual) => actual.filter((categoria) => categoria.id !== categoriaAEliminar.id))
        await fetchData()
      }
    } catch (error: any) {
      toast.error('Error al eliminar categoría', { description: error.message || 'Error de conexión' })
    } finally {
      setIsEliminandoCategoria(false)
    }
  }

  const contarProductosPorCategoria = (categoriaId: number) => productos.filter(p => p.categoriaId === categoriaId).length

  const actualizarCategoriaEsBebida = async (categoria: typeof categorias[0], esBebida: boolean) => {
    if (!token) return
    setCategoriaBebidaActualizandoId(categoria.id)
    try {
      await categoriasApi.update(token, { id: categoria.id, esBebida })
      setOrdenCategoriasLocal((actual) => actual.map((item) =>
        item.id === categoria.id ? { ...item, esBebida } : item
      ))
      setCategorias(categorias.map((item) =>
        item.id === categoria.id ? { ...item, esBebida } : item
      ))
      await fetchData()
      toast.success(esBebida ? 'La categoría se imprimirá como bebida' : 'La categoría ya no se imprimirá como bebida')
    } catch (error: unknown) {
      toast.error('No se pudo actualizar la categoría', {
        description: error instanceof Error ? error.message : 'Error de conexión',
      })
    } finally {
      setCategoriaBebidaActualizandoId(null)
    }
  }

  const comenzarEdicionCategoria = (categoria: typeof categorias[0]) => {
    setCategoriaEditandoId(categoria.id)
    setCategoriaEditandoNombre(categoria.nombre)
  }

  const cancelarEdicionCategoria = () => {
    setCategoriaEditandoId(null)
    setCategoriaEditandoNombre('')
  }

  const guardarNombreCategoria = async (categoria: typeof categorias[0]) => {
    if (!token || isGuardandoCategoriaNombre) return
    const nombre = categoriaEditandoNombre.trim()
    if (!nombre) {
      toast.error('El nombre de la categoría no puede estar vacío')
      return
    }
    if (nombre === categoria.nombre) {
      cancelarEdicionCategoria()
      return
    }

    setIsGuardandoCategoriaNombre(true)
    try {
      await categoriasApi.update(token, { id: categoria.id, nombre })
      setOrdenCategoriasLocal((actual) => actual.map((item) =>
        item.id === categoria.id ? { ...item, nombre } : item
      ))
      setCategorias(categorias.map((item) =>
        item.id === categoria.id ? { ...item, nombre } : item
      ))
      cancelarEdicionCategoria()
      toast.success('Nombre de categoría actualizado')
    } catch (error: unknown) {
      toast.error('No se pudo renombrar la categoría', {
        description: error instanceof Error ? error.message : 'Error de conexión',
      })
    } finally {
      setIsGuardandoCategoriaNombre(false)
    }
  }

  const abrirGestionCategorias = () => {
    setOrdenCategoriasLocal([...categorias].sort((a, b) =>
      (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre) || a.id - b.id
    ))
    setCategoriaArrastradaId(null)
    cancelarEdicionCategoria()
    setDialogGestionCategoriasAbierto(true)
  }

  const empezarArrastreCategoria = (e: React.DragEvent, categoria: typeof categorias[0]) => {
    setCategoriaArrastradaId(categoria.id)
    // Firefox no inicia un arrastre nativo sin datos en el dataTransfer.
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(categoria.id))
  }

  const arrastrarCategoriaSobre = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (categoriaArrastradaId === null) return
    setOrdenCategoriasLocal((actual) => moverPorId(actual, categoriaArrastradaId, index))
  }

  const soltarCategoria = (e: React.DragEvent) => {
    e.preventDefault()
    setCategoriaArrastradaId(null)
  }

  const guardarOrdenCategorias = async () => {
    if (!token || ordenCategoriasLocal.length === 0) return
    setIsGuardandoOrdenCategorias(true)
    try {
      await categoriasApi.reorder(token, ordenCategoriasLocal.map((categoria) => categoria.id))
      setCategorias(ordenCategoriasLocal.map((categoria, orden) => ({ ...categoria, orden })))
      toast.success('Orden de categorías actualizado')
      setDialogGestionCategoriasAbierto(false)
    } catch (error: unknown) {
      toast.error('Error al ordenar categorías', { description: error instanceof Error ? error.message : 'Error de conexión' })
    } finally {
      setIsGuardandoOrdenCategorias(false)
      setCategoriaArrastradaId(null)
    }
  }

  // ─────────────────────────────────────────────
  // Etiquetas backfill
  // ─────────────────────────────────────────────
  const backfillEtiquetas = async () => {
    if (!token) return
    setIsBackfillingEtiquetas(true)
    try {
      const response = await productosApi.backfillEtiquetas(token) as any
      if (response.success) {
        toast.success(response.message || `Etiquetas asignadas: ${response.asignadas || 0}`)
        await fetchData()
      }
    } catch (error: any) {
      toast.error('Error al asignar etiquetas', { description: error.message || 'Error de conexión' })
    } finally {
      setIsBackfillingEtiquetas(false)
    }
  }

  // ─────────────────────────────────────────────
  // Reordenar productos (drag & drop)
  // ─────────────────────────────────────────────
  const iniciarReorden = (categoriaNombre: string, productosCat: typeof productos) => {
    cerrarPanel()
    setReordenandoCategoria(categoriaNombre)
    setOrdenLocal(productosCat)
    setProductoArrastradoId(null)
  }

  const cancelarReorden = () => {
    setReordenandoCategoria(null)
    setOrdenLocal([])
    setProductoArrastradoId(null)
  }

  const empezarArrastreProducto = (e: React.DragEvent, producto: typeof productos[0]) => {
    setProductoArrastradoId(producto.id)
    // Firefox no inicia un arrastre nativo sin datos en el dataTransfer.
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(producto.id))
  }

  // Reordenado en vivo: al pasar por encima de otro item, el arrastrado toma su lugar.
  const arrastrarProductoSobre = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (productoArrastradoId === null) return
    setOrdenLocal((actual) => moverPorId(actual, productoArrastradoId, index))
  }

  const soltarProducto = (e: React.DragEvent) => {
    e.preventDefault()
    setProductoArrastradoId(null)
  }

  const guardarOrden = async () => {
    if (!token || ordenLocal.length === 0) return
    setIsGuardandoOrden(true)
    try {
      await productosApi.reorder(token, ordenLocal.map(p => p.id))
      toast.success('Orden actualizado')
      await fetchData()
      cancelarReorden()
    } catch (error: any) {
      toast.error('Error al guardar el orden', { description: error.message || 'Error de conexión' })
    } finally {
      setIsGuardandoOrden(false)
    }
  }

  // ─────────────────────────────────────────────
  // Filtered
  // ─────────────────────────────────────────────
  const productosFiltrados = productos
    .filter(p => {
      const term = busqueda.toLowerCase()
      return p.nombre.toLowerCase().includes(term) ||
        (p.descripcion && p.descripcion.toLowerCase().includes(term)) ||
        (p.etiquetas && p.etiquetas.some(e => e.nombre.toLowerCase().includes(term)))
    })
    // El perfil ya llega ordenado, pero ordenamos también acá para respetar el
    // orden manual en catálogos guardados antes de que el perfil devolviera `orden`.
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)

  const productosSinEtiqueta = productos.filter(p => !p.etiquetas || p.etiquetas.length === 0).length

  // ─────────────────────────────────────────────
  // Sección summaries
  // ─────────────────────────────────────────────
  const summaryDescuento = formData.descuento && parseInt(formData.descuento) > 0 ? `${formData.descuento}% activo` : 'Sin descuento'
  const summaryVariantes = formData.variantes.length > 0
    ? [formData.variantes.length, formData.variantesSecundarias.length, ...formData.gruposVariantesExtra.map(g => g.opciones.length)].join(' + ') + ' opciones'
    : 'Sin variantes'
  const summaryIngredientes = ingredientesSeleccionados.length > 0 ? `${ingredientesSeleccionados.length} ingrediente${ingredientesSeleccionados.length !== 1 ? 's' : ''}` : 'Sin ingredientes'
  const totalExtrasSeleccionados = agregadosSeleccionados.length + agregadosSecundariosSeleccionados.length
  const summaryExtras = totalExtrasSeleccionados > 0 ? `${agregadosSeleccionados.length} + ${agregadosSecundariosSeleccionados.length} extras` : 'Sin extras'
  const cantidadFotos = (imageBase64 && imageBase64.length > 10 ? 1 : 0) + imagenesExtra.length
  const summaryImagen = cantidadFotos === 0 ? 'Sin imagen' : cantidadFotos === 1 ? 'Con imagen' : `${cantidadFotos} fotos`

  // Stock se mudó a su propia pantalla; los enlaces viejos siguen funcionando.
  if (searchParams.get('tab') === 'stock') {
    return <Navigate to="/dashboard/stock" replace />
  }

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#FFFBF0] dark:bg-[#0A0A0A]">
        <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
      </div>
    )
  }

  return (
    <div className="h-full flex overflow-hidden bg-[#FFFBF0] dark:bg-[#0A0A0A] selection:bg-[#FF7A00]/20 selection:text-[#FF7A00]">

      {/* ── Left: content area (shrinks when panel opens). En móvil se oculta
          (el panel full-width la reemplaza en el flujo); en md+ se comprime a
          60% — nunca queda debajo de un overlay. ── */}
      <div className={cn(
        "h-full transition-[width] duration-300 ease-out overflow-y-auto min-w-0",
        activePanelType ? "hidden md:block md:w-[60%]" : "w-full"
      )}>

        {/* ── Header (not sticky — flows with document) ── */}
        <div>
          <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-56 sm:pt-72 pb-8">
            {/* Line 1: title */}
            <div className="text-center">
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Catálogo
              </h1>
              <p className="text-sm text-muted-foreground dark:text-zinc-500 mt-2">
                Gestiona el menú de tu restaurante
              </p>
            </div>

            {/* Line 2: search + secondary actions */}
            <div className="flex flex-col items-center gap-3 mt-6">
                <div className="relative w-full sm:w-1/2">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:text-zinc-500" />
                  <Input
                    placeholder="Buscar productos..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="pl-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-transparent focus:border-[#FF7A00] dark:focus:border-white/20 transition-colors text-zinc-950 dark:text-white placeholder:text-muted-foreground dark:placeholder:text-zinc-500 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={seleccionando ? salirModoSeleccion : entrarModoSeleccion}
                    className={cn("h-9 px-4 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5", seleccionando ? "bg-zinc-700 text-white" : "bg-white text-muted-foreground hover:bg-zinc-200 hover:text-foreground dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white")}
                  >
                    <SquareCheck className="h-4 w-4" />
                    {seleccionando ? 'Cancelar selección' : 'Seleccionar'}
                  </button>
                  <button
                    onClick={abrirPanelNuevo}
                    className="h-9 px-4 rounded-lg text-sm font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white transition-colors flex items-center gap-1.5 shadow-md shadow-orange-500/20"
                  >
                    <Plus className="h-4 w-4" />
                    Nuevo Plato
                  </button>
                  <button
                    onClick={() => setActivePanelType(activePanelType === 'extras' ? null : 'extras')}
                    className={cn("h-9 px-4 rounded-lg text-sm font-medium transition-colors", activePanelType === 'extras' ? "bg-zinc-700 text-white" : "bg-white text-muted-foreground hover:bg-zinc-200 hover:text-foreground dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white")}
                  >
                    Extras
                  </button>
                  <button
                    onClick={() => setActivePanelType(activePanelType === 'discounts' ? null : 'discounts')}
                    className={cn("h-9 px-4 rounded-lg text-sm font-medium transition-colors", activePanelType === 'discounts' ? "bg-zinc-700 text-white" : "bg-white text-muted-foreground hover:bg-zinc-200 hover:text-foreground dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white")}
                  >
                    Descuentos
                  </button>
                  <button
                    onClick={abrirGestionCategorias}
                    className="h-9 px-4 rounded-lg text-sm font-medium bg-white text-muted-foreground hover:bg-zinc-200 hover:text-foreground dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white transition-colors"
                  >
                    Categorías
                  </button>
                  {productosSinEtiqueta > 0 && (
                    <button
                      onClick={backfillEtiquetas}
                      disabled={isBackfillingEtiquetas}
                      className="h-9 px-4 rounded-lg text-sm font-medium bg-white text-muted-foreground hover:bg-zinc-200 hover:text-foreground dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white transition-colors disabled:opacity-50 flex items-center gap-1.5"
                    >
                      {isBackfillingEtiquetas && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Autocompletar ({productosSinEtiqueta})
                    </button>
                  )}
                </div>
            </div>
          </div>
        </div>

        {/* ── Grid ── */}
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pb-24">
          <AvisoProductosEjemplo enCarta className="mb-6" />
          {productosFiltrados.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl flex flex-col items-center justify-center py-20 text-center">
              <div className="h-20 w-20 rounded-full bg-white dark:bg-zinc-800 flex items-center justify-center mb-6">
                <UtensilsCrossed className="h-10 w-10 text-zinc-600" />
              </div>
              <h3 className="text-xl font-bold mb-2 text-zinc-950 dark:text-white">{busqueda ? 'No hay resultados' : 'Tu menú está vacío'}</h3>
              <p className="text-muted-foreground dark:text-zinc-500 mb-8 max-w-sm">
                {busqueda ? 'Intenta buscar con otros términos.' : 'Comienza a agregar los deliciosos platos que ofreces a tus clientes.'}
              </p>
              {!busqueda && (
                <Button onClick={abrirPanelNuevo} className="h-12 rounded-lg px-8 bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold shadow-lg shadow-orange-500/20">
                  <Plus className="mr-2 h-5 w-5" /> Crear Primer Producto
                </Button>
              )}
            </div>
          ) : (
            <div>
              {(() => {
                const porCategoria = productosFiltrados.reduce((acc, producto) => {
                  const cat = producto.categoria || 'Sin categoría'
                  if (!acc[cat]) acc[cat] = []
                  acc[cat].push(producto)
                  return acc
                }, {} as Record<string, typeof productosFiltrados>)

                const categoriasOrdenadas = Object.keys(porCategoria).sort((a, b) => {
                  if (a === 'Sin categoría') return 1
                  if (b === 'Sin categoría') return -1
                  const ordenA = categorias.find((categoria) => categoria.nombre === a)?.orden ?? 0
                  const ordenB = categorias.find((categoria) => categoria.nombre === b)?.orden ?? 0
                  return ordenA - ordenB || a.localeCompare(b)
                })

                return categoriasOrdenadas.map((categoriaNombre) => {
                  const enReorden = reordenandoCategoria === categoriaNombre
                  return (
                  <div key={categoriaNombre}>
                    <div className="flex items-center justify-between gap-3 pt-10 mb-3">
                      <h2 className="text-[11px] font-semibold tracking-[0.12em] uppercase text-muted-foreground dark:text-zinc-500">
                        {categoriaNombre} <span className="text-zinc-600">{porCategoria[categoriaNombre].length}</span>
                      </h2>
                      {enReorden ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={cancelarReorden}
                            disabled={isGuardandoOrden}
                            className="h-7 px-3 rounded-lg text-[11px] font-medium text-muted-foreground dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={guardarOrden}
                            disabled={isGuardandoOrden}
                            className="h-7 px-3 rounded-lg text-[11px] font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white transition-colors flex items-center gap-1.5 disabled:opacity-60"
                          >
                            {isGuardandoOrden ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            Guardar orden
                          </button>
                        </div>
                      ) : (
                        !busqueda && !reordenandoCategoria && porCategoria[categoriaNombre].length > 1 && (
                          <button
                            onClick={() => iniciarReorden(categoriaNombre, porCategoria[categoriaNombre])}
                            className="h-7 px-2.5 rounded-lg text-[11px] font-medium text-muted-foreground dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5"
                          >
                            <ArrowUpDown className="h-3.5 w-3.5" />
                            Reordenar
                          </button>
                        )
                      )}
                    </div>

                    {enReorden ? (
                      <>
                        <p className="text-xs text-muted-foreground dark:text-zinc-500 mb-3">
                          Arrastrá los platos para cambiar el orden en que se muestran a tus clientes.
                        </p>
                        <div className="space-y-2 max-w-2xl">
                          {ordenLocal.map((producto, index) => (
                            <div
                              key={producto.id}
                              draggable
                              onDragStart={(e) => empezarArrastreProducto(e, producto)}
                              onDragOver={(e) => arrastrarProductoSobre(e, index)}
                              onDrop={soltarProducto}
                              onDragEnd={() => setProductoArrastradoId(null)}
                              className={cn(
                                "flex items-center gap-3 p-2 pr-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-transparent transition-all select-none cursor-grab active:cursor-grabbing",
                                productoArrastradoId === producto.id ? "border-orange-500/70 opacity-60 shadow-lg" : "border-zinc-200 dark:border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/70",
                                !producto.activo && "opacity-50"
                              )}
                            >
                              <GripVertical className="h-5 w-5 shrink-0 text-zinc-600" />
                              <div className="h-6 w-6 shrink-0 rounded-md bg-white dark:bg-zinc-800 flex items-center justify-center text-[11px] font-bold text-muted-foreground dark:text-zinc-400">
                                {index + 1}
                              </div>
                              {producto.imagenUrl && (
                                <div className="h-11 w-11 shrink-0 rounded-xl overflow-hidden bg-white dark:bg-zinc-800">
                                  <img src={producto.imagenUrl} alt={producto.nombre} className="w-full h-full object-cover pointer-events-none" />
                                </div>
                              )}
                              <span className="flex-1 text-sm font-medium text-zinc-950 dark:text-white truncate">{producto.nombre}</span>
                              {producto.esEjemplo && <EtiquetaEjemplo />}
                              <span className="text-sm font-bold text-muted-foreground dark:text-zinc-400 shrink-0">{producto.soloCanjePuntos ? `${puntosCanjeTexto(producto)} · Sólo canje` : `$${parseFloat(producto.precio).toFixed(0)}`}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                    <div className={cn(
                      "grid gap-3 grid-cols-2 sm:grid-cols-3",
                      activePanelType ? "lg:grid-cols-4" : "lg:grid-cols-4 xl:grid-cols-5"
                    )}>
                      {porCategoria[categoriaNombre].map((producto) => {
                        const isSelected = activePanelType === 'product' && panelProductoId === producto.id
                        const isChecked = seleccionando && productosSeleccionados.includes(producto.id)
                        const tieneDescuento = !!(producto.descuento && producto.descuento > 0)
                        const precioOriginal = parseFloat(producto.precio)
                        const precioFinal = tieneDescuento
                          ? precioOriginal * (1 - (producto.descuento ?? 0) / 100)
                          : precioOriginal
                        return (
                          <div
                            key={producto.id}
                            onClick={() => seleccionando ? toggleSeleccionProducto(producto.id) : abrirPanel(producto)}
                            className={cn(
                              "group relative bg-white dark:bg-zinc-900 cursor-pointer transition-all hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:shadow-md active:scale-[0.98]",
                              producto.imagenUrl
                                ? "rounded-4xl overflow-hidden"
                                : "min-h-[140px] rounded-[24px] border border-zinc-200/70 dark:border-white/5 p-4 flex flex-col justify-between hover:border-orange-500/30",
                              // Ejemplo: borde punteado neutro, junto con la etiqueta "Ejemplo".
                              producto.esEjemplo && "border border-dashed border-zinc-300 dark:border-zinc-700",
                              seleccionando && isChecked && "ring-2 ring-[#FF7A00]",
                              !seleccionando && isSelected && "border-l-2 border-orange-500",
                              !producto.activo && "opacity-50"
                            )}
                          >
                            {producto.imagenUrl ? (
                              <>
                                {/* Producto con imagen */}
                                <div className="aspect-[3/2] w-full bg-white dark:bg-zinc-800 relative overflow-hidden">
                                <img
                                  src={producto.imagenUrl}
                                  alt={producto.nombre}
                                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                                  {tieneDescuento && (
                                    <div className="absolute top-2 left-2">
                                      <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold border-none shadow-sm text-[10px] px-1.5 py-0.5">
                                        -{producto.descuento}%
                                      </Badge>
                                    </div>
                                  )}
                                  {producto.esEjemplo && (
                                    <EtiquetaEjemplo className="absolute top-2 right-2 bg-white/95 shadow-sm dark:bg-zinc-900/90" />
                                  )}
                                </div>

                                <div className="px-3 pt-2 pb-3">
                                  <h3 className="text-xs font-semibold leading-tight pt-2 text-zinc-950 dark:text-white truncate pl-2">{producto.nombre}</h3>
                                  {producto.eventoSucursalId != null && <Badge variant="outline" className="ml-2 mt-1 text-[10px]">Sólo evento</Badge>}
                                  <p className="text-sm font-bold text-zinc-950 dark:text-white mt-1 pl-2 pb-2">
                                    {producto.soloCanjePuntos ? `${puntosCanjeTexto(producto)} · Sólo canje` : `$${precioFinal.toFixed(0)}`}
                                  </p>
                                </div>
                              </>
                            ) : (
                              <>
                                {/* Producto sin imagen: tarjeta tipografica, como en MenuDelivery */}
                                <div className="flex-1">
                                  {producto.esEjemplo && <EtiquetaEjemplo className="mb-2" />}
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <h3 className="min-w-0 break-words text-sm font-bold leading-snug text-zinc-950 dark:text-white [overflow-wrap:anywhere]">
                                      {producto.nombre}
                                      {producto.eventoSucursalId != null && <Badge variant="outline" className="ml-2 text-[10px]">Sólo evento</Badge>}
                                    </h3>
                                    {tieneDescuento && (
                                      <span className="shrink-0 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                        -{producto.descuento}%
                                      </span>
                                    )}
                                  </div>
                                  {producto.descripcion && (
                                    <p className="line-clamp-3 text-xs font-medium leading-relaxed text-muted-foreground dark:text-zinc-400">
                                      {producto.descripcion}
                                    </p>
                                  )}
                                </div>

                                <div className="mt-4 flex items-end gap-1.5">
                                  <span className={cn(
                                    "text-lg font-black",
                                    tieneDescuento ? "text-emerald-600 dark:text-emerald-400" : "text-[#FF7A00]"
                                  )}>
                                    {producto.soloCanjePuntos ? `${puntosCanjeTexto(producto)} · Sólo canje` : `$${precioFinal.toFixed(0)}`}
                                  </span>
                                  {tieneDescuento && (
                                    <span className="mb-0.5 text-[11px] font-semibold text-muted-foreground line-through opacity-70">
                                      ${precioOriginal.toFixed(0)}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}

                            {seleccionando && (
                              <div className={cn(
                                "absolute top-2 right-2 h-6 w-6 rounded-full border-2 flex items-center justify-center transition-colors",
                                isChecked ? "bg-[#FF7A00] border-[#FF7A00]" : "bg-white/90 dark:bg-zinc-900/90 border-zinc-400 dark:border-zinc-600"
                              )}>
                                {isChecked && <Check className="h-3.5 w-3.5 text-white" />}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    )}
                  </div>
                  )
                })
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Barra de selección múltiple — visible solo en modo selección */}
      {seleccionando && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 sm:gap-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 rounded-2xl shadow-xl px-3 py-2.5 sm:px-4">
          <span className="text-sm font-semibold text-zinc-950 dark:text-white whitespace-nowrap">
            {productosSeleccionados.length} seleccionado{productosSeleccionados.length !== 1 ? 's' : ''}
          </span>
          <button
            onClick={seleccionarTodosVisibles}
            className="text-xs font-medium text-[#FF7A00] hover:text-orange-400 transition-colors whitespace-nowrap"
          >
            Seleccionar todos
          </button>
          <button
            onClick={salirModoSeleccion}
            className="text-xs font-medium text-muted-foreground dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            onClick={() => setDialogEliminarMasivoAbierto(true)}
            disabled={productosSeleccionados.length === 0}
            className="h-9 px-3 sm:px-4 rounded-lg text-sm font-bold bg-red-500 hover:bg-red-600 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            Eliminar
          </button>
        </div>
      )}

      {/* FAB (Mobile Only) — oculto mientras el panel full-width está abierto */}
      <Button
        className={cn("sm:hidden fixed bottom-6 right-6 h-14 w-14 rounded-full bg-[#FF7A00] hover:bg-[#E66E00] text-white shadow-xl shadow-orange-500/30 z-50", activePanelType && "hidden", seleccionando && "hidden")}
        onClick={abrirPanelNuevo}
      >
        <Plus className="h-6 w-6" />
      </Button>

      {/* ─────────────────────────────────────────────
          SIDE PANEL (shared container)
          En el flujo flex (no fixed): se extiende a la misma altura que el
          contenido y lo desplaza a la izquierda, como el sidebar del layout.
          Cerrado = w-0; abierto = full-width en móvil / 40% en md+.
      ───────────────────────────────────────────── */}
      <div
        className={cn(
          "relative h-full shrink-0 bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-white/5 overflow-hidden",
          "transition-[width] duration-300 ease-out",
          activePanelType ? "w-full md:w-[40%]" : "w-0"
        )}
      >
        {/* X button */}
        <button
          onClick={cerrarPanel}
          className="absolute top-4 right-4 z-10 h-8 w-8 rounded-full bg-white hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 flex items-center justify-center transition-colors"
        >
          <X className="h-4 w-4 text-muted-foreground dark:text-zinc-400" />
        </button>

        {/* ── PANEL: PRODUCT VISTA ── */}
        {activePanelType === 'product' && panelModo === 'vista' && panelProducto && (
          <div className="h-full flex flex-col overflow-y-auto">
            {/* La cabecera visual solo existe cuando el producto tiene imagen. */}
            {panelProducto.imagenUrl && (
              <div className="h-48 w-full bg-white dark:bg-zinc-800 shrink-0 overflow-hidden relative">
                <img src={panelProducto.imagenUrl} alt={panelProducto.nombre} className="w-full h-full object-cover" />
              </div>
            )}

            <div className="p-6 flex flex-col gap-4 flex-1">
              <div>
                <span className="text-xs text-muted-foreground dark:text-zinc-500">{panelProducto.categoria || 'Sin categoría'}</span>
                <h2 className="text-xl font-bold text-zinc-950 dark:text-white mt-1">{panelProducto.nombre}</h2>
                {panelProducto.esEjemplo && (
                  <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <EtiquetaEjemplo />
                    Lo cargamos para mostrarte cómo se arma. Editalo o quitá los ejemplos desde la carta.
                  </p>
                )}
                {panelProducto.eventoSucursalId != null && <Badge variant="outline" className="mt-2">Sólo {eventos.find(e => e.id === panelProducto.eventoSucursalId)?.nombre ?? 'evento'} · Oculto en web</Badge>}
                {panelProducto.descripcion && (
                  <p className="text-sm text-muted-foreground dark:text-zinc-400 mt-1">{panelProducto.descripcion}</p>
                )}
                <p className="text-2xl font-bold text-zinc-950 dark:text-white mt-3">
                  {panelProducto.soloCanjePuntos ? `${puntosCanjeTexto(panelProducto)} · Sólo canje` : `$${parseFloat(panelProducto.precio).toFixed(0)}`}
                </p>
              </div>

              <div className="border-t border-zinc-200 dark:border-white/5" />

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-300">
                  {panelProducto.activo ? 'Activo' : 'Inactivo'}
                </span>
                <Switch
                  checked={panelProducto.activo}
                  onCheckedChange={() => toggleActivoDirecto(panelProducto)}
                  disabled={isTogglingActivo}
                />
              </div>

              <Button
                onClick={() => entrarEdicion(panelProducto)}
                className="w-full h-12 rounded-lg bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold"
              >
                <Edit className="h-4 w-4 mr-2" />
                Editar producto
              </Button>

              <div className="flex justify-center">
                {!confirmandoEliminar ? (
                  <button
                    onClick={() => setConfirmandoEliminar(true)}
                    className="text-sm text-red-500 hover:text-red-400 transition-colors"
                  >
                    Eliminar
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-zinc-800 dark:text-zinc-300">¿Confirmar eliminación?</span>
                    <button
                      onClick={eliminarProductoDirecto}
                      disabled={isEliminando}
                      className="text-sm font-semibold text-red-500 hover:text-red-400 transition-colors disabled:opacity-50"
                    >
                      {isEliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sí, eliminar'}
                    </button>
                    <button
                      onClick={() => setConfirmandoEliminar(false)}
                      className="text-sm text-muted-foreground dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── PANEL: PRODUCT EDICION ── */}
        {activePanelType === 'product' && panelModo === 'edicion' && (
          <div className="h-full flex flex-col">
            {/* Header */}
            <div className="px-6 pt-6 pb-4 shrink-0 border-b border-zinc-200 dark:border-white/5">
              {!panelNuevo && (
                <button
                  onClick={() => setPanelModo('vista')}
                  className="flex items-center gap-1 text-sm text-muted-foreground dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors mb-3"
                >
                  <ChevronDown className="h-4 w-4 rotate-90" />
                  Volver
                </button>
              )}
              <h2 className="text-lg font-bold text-zinc-950 dark:text-white pr-8">
                {panelNuevo ? 'Nuevo producto' : 'Editar producto'}
              </h2>
            </div>

            {/* Scrollable form */}
            <form id="panelForm" onSubmit={handleSalvar} className="flex-1 overflow-y-auto pb-24">

              {(eventos.length > 0 || formData.eventoSucursalId !== '0') && (
                <div className="px-6 py-4 space-y-2 border-b border-zinc-200 dark:border-white/5">
                  <Label htmlFor="producto-evento">Dónde se vende</Label>
                  <Select value={formData.eventoSucursalId} onValueChange={(value) => { setFormData({ ...formData, eventoSucursalId: value }); markDirty() }}>
                    <SelectTrigger id="producto-evento" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Catálogo habitual (web y POS)</SelectItem>
                      {eventos.map(evento => <SelectItem key={evento.id} value={String(evento.id)}>Sólo {evento.nombre}{!evento.activo ? ' (cerrado)' : ''}</SelectItem>)}
                      {formData.eventoSucursalId !== '0' && !eventos.some(e => String(e.id) === formData.eventoSucursalId) &&
                        <SelectItem value={formData.eventoSucursalId}>Evento asignado #{formData.eventoSucursalId}</SelectItem>}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">{formData.eventoSucursalId === '0' ? 'Disponible en la tienda y en los puntos de venta, incluidos los eventos.' : 'Exclusivo de este evento. No aparece en la web ni en otros puntos de venta.'}</p>
                </div>
              )}
              {/* ── SECCIÓN: INFO ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('info')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Información</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">
                    {formData.nombre || 'Sin nombre'}
                  </span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('info') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('info') && (
                <div className="px-6 py-4 space-y-4 border-b border-zinc-200 dark:border-white/5">
                  <div>
                    <Label className={panelLabelClass}>Nombre <span className="text-red-500">*</span></Label>
                    <Input
                      value={formData.nombre}
                      onChange={(e) => { setFormData({ ...formData, nombre: e.target.value }); markDirty() }}
                      placeholder="Ej: Burger Triple Cheddar"
                      className={panelInputClass}
                    />
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Descripción <span className="text-red-500">*</span></Label>
                    <Textarea
                      value={formData.descripcion}
                      onChange={(e) => { setFormData({ ...formData, descripcion: e.target.value }); markDirty() }}
                      placeholder="Describe el plato..."
                      rows={3}
                      className="rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-transparent focus:border-[#FF7A00] dark:focus:border-white/20 transition-all text-sm px-4 py-3 w-full resize-none"
                    />
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Precio ($) <span className="text-red-500">*</span></Label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted-foreground dark:text-zinc-400 text-sm">$</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.precio}
                        onChange={(e) => { setFormData({ ...formData, precio: e.target.value }); markDirty() }}
                        placeholder="0.00"
                        className={cn(panelInputClass, "pl-8 font-bold")}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <Label className={cn(panelLabelClass, "mb-0")}>Categoría</Label>
                      <button
                        type="button"
                        onClick={abrirGestionCategorias}
                        className="text-xs text-orange-500 hover:text-orange-400 transition-colors"
                      >
                        Gestionar categorías
                      </button>
                    </div>
                    <Select
                      value={formData.categoriaId}
                      onValueChange={(value) => { setFormData({ ...formData, categoriaId: value }); markDirty() }}
                    >
                      <SelectTrigger className="h-12 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-transparent focus:ring-2 focus:ring-[#FF7A00]/20 dark:focus:ring-white/10 text-sm px-4">
                        <SelectValue placeholder="Sin categoría" />
                      </SelectTrigger>
                      <SelectContent className="rounded-lg border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                        <SelectItem value="0">Sin categoría</SelectItem>
                        {categorias.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id.toString()}>{cat.nombre}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {/* ── SECCIÓN: DESCUENTO ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('descuento')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Descuento</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{summaryDescuento}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('descuento') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('descuento') && (
                <div className="px-6 py-4 space-y-4 border-b border-zinc-200 dark:border-white/5">
                  <div>
                    <Label className={panelLabelClass}>Porcentaje (%)</Label>
                    <div className="relative">
                      <Percent className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:text-zinc-400" />
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={formData.descuento}
                        onChange={(e) => { setFormData({ ...formData, descuento: e.target.value }); markDirty() }}
                        placeholder="0"
                        className={cn(panelInputClass, "pl-10")}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Fecha inicio (opcional)</Label>
                    <Input
                      type="datetime-local"
                      value={formData.descuentoFechaInicio}
                      onChange={(e) => { setFormData({ ...formData, descuentoFechaInicio: e.target.value }); markDirty() }}
                      className={panelInputClass}
                    />
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Fecha fin (opcional)</Label>
                    <Input
                      type="datetime-local"
                      value={formData.descuentoFechaFin}
                      onChange={(e) => { setFormData({ ...formData, descuentoFechaFin: e.target.value }); markDirty() }}
                      className={panelInputClass}
                    />
                  </div>
                  <p className="text-xs text-zinc-600">Si no defines fechas, el descuento es permanente.</p>
                </div>
              )}

              {/* ── SECCIÓN: VARIANTES ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('variantes')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Variantes</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{summaryVariantes}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('variantes') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('variantes') && (
                <div className="px-6 py-4 space-y-3 border-b border-zinc-200 dark:border-white/5">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Primera elección</p>
                    <p className="text-xs text-muted-foreground dark:text-zinc-500">Define el precio base (Ej: Simple, Doble, Triple).</p>
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Frase para el cliente</Label>
                    <Input
                      value={formData.tituloVariantesPrimarias}
                      maxLength={120}
                      onChange={(e) => { setFormData({ ...formData, tituloVariantesPrimarias: e.target.value }); markDirty() }}
                      placeholder="Elegí una opción"
                      className={panelInputClass}
                    />
                  </div>
                  {formData.variantes.map((variante, index) => (
                    <div key={index} className="flex gap-2 items-center">
                      <Input
                        placeholder="Nombre"
                        value={variante.nombre}
                        onChange={(e) => {
                          const nuevas = [...formData.variantes]
                          nuevas[index].nombre = e.target.value
                          setFormData({ ...formData, variantes: nuevas })
                          markDirty()
                        }}
                        className={cn(panelInputClass, "flex-1")}
                      />
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground dark:text-zinc-400 text-sm">$</span>
                        <Input
                          placeholder="Precio"
                          type="number"
                          step="0.01"
                          min="0"
                          value={variante.precio}
                          onChange={(e) => {
                            const nuevas = [...formData.variantes]
                            nuevas[index].precio = e.target.value
                            setFormData({ ...formData, variantes: nuevas })
                            markDirty()
                          }}
                          className={cn(panelInputClass, "pl-7 font-bold")}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nuevas = formData.variantes.filter((_, i) => i !== index)
                          setFormData({ ...formData, variantes: nuevas })
                          markDirty()
                        }}
                        className="h-10 w-10 shrink-0 rounded-lg bg-red-100 hover:bg-red-200 dark:bg-red-950/30 dark:hover:bg-red-900/50 text-red-500 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => { setFormData({ ...formData, variantes: [...formData.variantes, { nombre: '', precio: '' }] }); markDirty() }}
                    className="flex items-center gap-1 text-sm text-orange-500 hover:text-orange-400 transition-colors"
                  >
                    <Plus className="h-4 w-4" /> Agregar variante
                  </button>

                  <div className="border-t border-zinc-200 pt-4 dark:border-white/10">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Segunda elección</p>
                    <p className="text-xs text-muted-foreground dark:text-zinc-500">Opcional. Se muestra después de la primera y su importe se suma al precio (Ej: Carne $0, Vegana +$500).</p>
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Frase para el cliente</Label>
                    <Input
                      value={formData.tituloVariantesSecundarias}
                      maxLength={120}
                      onChange={(e) => { setFormData({ ...formData, tituloVariantesSecundarias: e.target.value }); markDirty() }}
                      placeholder="Elegí también una segunda opción"
                      className={panelInputClass}
                    />
                  </div>
                  {formData.variantesSecundarias.map((variante, index) => (
                    <div key={variante.id ?? `sec-${index}`} className="flex gap-2 items-center">
                      <Input
                        placeholder="Nombre"
                        value={variante.nombre}
                        onChange={(e) => {
                          const nuevas = [...formData.variantesSecundarias]
                          nuevas[index] = { ...nuevas[index], nombre: e.target.value }
                          setFormData({ ...formData, variantesSecundarias: nuevas }); markDirty()
                        }}
                        className={cn(panelInputClass, "flex-1")}
                      />
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground dark:text-zinc-400 text-sm">+$</span>
                        <Input
                          aria-label="Precio adicional"
                          placeholder="Adicional"
                          type="number"
                          step="0.01"
                          min="0"
                          value={variante.precio}
                          onChange={(e) => {
                            const nuevas = [...formData.variantesSecundarias]
                            nuevas[index] = { ...nuevas[index], precio: e.target.value }
                            setFormData({ ...formData, variantesSecundarias: nuevas }); markDirty()
                          }}
                          className={cn(panelInputClass, "pl-9 font-bold")}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label="Eliminar variante secundaria"
                        onClick={() => { setFormData({ ...formData, variantesSecundarias: formData.variantesSecundarias.filter((_, i) => i !== index) }); markDirty() }}
                        className="h-10 w-10 shrink-0 rounded-lg bg-red-100 hover:bg-red-200 dark:bg-red-950/30 dark:hover:bg-red-900/50 text-red-500 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={formData.variantes.length === 0}
                    onClick={() => { setFormData({ ...formData, variantesSecundarias: [...formData.variantesSecundarias, { nombre: '', precio: '0' }] }); markDirty() }}
                    className="flex items-center gap-1 text-sm text-orange-500 hover:text-orange-400 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" /> Agregar segunda variante
                  </button>

                  {formData.gruposVariantesExtra.map((grupo, gi) => {
                    const cambiarGrupo = (cambio: Partial<typeof grupo>) => {
                      const grupos = formData.gruposVariantesExtra.map((g, i) => i === gi ? { ...g, ...cambio } : g)
                      setFormData({ ...formData, gruposVariantesExtra: grupos }); markDirty()
                    }
                    return (
                      <div key={`grupo-${gi}`} className="space-y-3 border-t border-zinc-200 pt-4 dark:border-white/10">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-zinc-900 dark:text-white">Elección {gi + 3}</p>
                            <p className="text-xs text-muted-foreground dark:text-zinc-500">Se muestra después de las anteriores y su importe se suma al precio.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, gruposVariantesExtra: formData.gruposVariantesExtra.filter((_, i) => i !== gi) }); markDirty() }}
                            className="shrink-0 text-xs text-red-500 hover:text-red-400 transition-colors"
                          >
                            Quitar grupo
                          </button>
                        </div>
                        <div>
                          <Label className={panelLabelClass}>Frase para el cliente</Label>
                          <Input
                            value={grupo.titulo}
                            maxLength={120}
                            onChange={(e) => cambiarGrupo({ titulo: e.target.value })}
                            placeholder="Ej: Elegí la salsa"
                            className={panelInputClass}
                          />
                        </div>
                        {grupo.opciones.map((opcion, oi) => (
                          <div key={opcion.id ?? `extra-${gi}-${oi}`} className="flex gap-2 items-center">
                            <Input
                              placeholder="Nombre"
                              value={opcion.nombre}
                              onChange={(e) => cambiarGrupo({ opciones: grupo.opciones.map((o, i) => i === oi ? { ...o, nombre: e.target.value } : o) })}
                              className={cn(panelInputClass, "flex-1")}
                            />
                            <div className="relative flex-1">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground dark:text-zinc-400 text-sm">+$</span>
                              <Input
                                aria-label="Precio adicional"
                                placeholder="Adicional"
                                type="number"
                                step="0.01"
                                min="0"
                                value={opcion.precio}
                                onChange={(e) => cambiarGrupo({ opciones: grupo.opciones.map((o, i) => i === oi ? { ...o, precio: e.target.value } : o) })}
                                className={cn(panelInputClass, "pl-9 font-bold")}
                              />
                            </div>
                            <button
                              type="button"
                              aria-label="Eliminar opción"
                              onClick={() => cambiarGrupo({ opciones: grupo.opciones.filter((_, i) => i !== oi) })}
                              className="h-10 w-10 shrink-0 rounded-lg bg-red-100 hover:bg-red-200 dark:bg-red-950/30 dark:hover:bg-red-900/50 text-red-500 flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => cambiarGrupo({ opciones: [...grupo.opciones, { nombre: '', precio: '0' }] })}
                          className="flex items-center gap-1 text-sm text-orange-500 hover:text-orange-400 transition-colors"
                        >
                          <Plus className="h-4 w-4" /> Agregar opción
                        </button>
                      </div>
                    )
                  })}
                  <div className="border-t border-zinc-200 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      disabled={formData.variantes.length === 0}
                      onClick={() => { setFormData({ ...formData, gruposVariantesExtra: [...formData.gruposVariantesExtra, { titulo: '', opciones: [{ nombre: '', precio: '0' }] }] }); markDirty() }}
                      className="flex items-center gap-1 text-sm text-orange-500 hover:text-orange-400 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" /> Agregar otro grupo de opciones
                    </button>
                    <p className="mt-1 text-xs text-muted-foreground dark:text-zinc-500">Por ejemplo, para elegir la salsa o la bebida del combo.</p>
                  </div>
                </div>
              )}

              {/* ── SECCIÓN: INGREDIENTES ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('ingredientes')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Ingredientes</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{summaryIngredientes}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('ingredientes') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('ingredientes') && (
                <div className="px-6 py-4 space-y-3 border-b border-zinc-200 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground dark:text-zinc-500">El cliente podrá quitarlos (Ej: Sin Cebolla).</p>
                    <button
                      type="button"
                      onClick={() => setDialogIngredienteAbierto(true)}
                      className="text-xs text-orange-500 hover:text-orange-400 transition-colors"
                    >
                      + Nuevo
                    </button>
                  </div>
                  {ingredientes.length > 5 && (
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:text-zinc-500" />
                      <Input
                        value={busquedaIngrediente}
                        onChange={(e) => setBusquedaIngrediente(e.target.value)}
                        placeholder="Buscar ingrediente..."
                        className="h-10 pl-9 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-transparent text-sm"
                      />
                    </div>
                  )}
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {ingredientes.length === 0 ? (
                      <p className="text-sm text-zinc-600 italic py-2 text-center">No hay ingredientes creados.</p>
                    ) : (() => {
                      const filtrados = ingredientes.filter(ing =>
                        ing.nombre.toLowerCase().includes(busquedaIngrediente.toLowerCase())
                      )
                      const ordenados = [...filtrados].sort((a, b) => {
                        const aS = ingredientesSeleccionados.includes(a.id) ? 0 : 1
                        const bS = ingredientesSeleccionados.includes(b.id) ? 0 : 1
                        return aS - bS
                      })
                      if (ordenados.length === 0) return <p className="text-sm text-zinc-600 italic py-2 text-center">Sin resultados.</p>
                      return ordenados.map((ing) => {
                        const isSelected = ingredientesSeleccionados.includes(ing.id)
                        return (
                          <div
                            key={ing.id}
                            className={cn(
                              "flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-all",
                              isSelected ? "bg-orange-100 dark:bg-orange-950/20 border-orange-500/50" : "bg-white dark:bg-zinc-800/50 border-transparent hover:border-zinc-200 dark:hover:border-white/10"
                            )}
                            onClick={() => {
                              if (isSelected) setIngredientesSeleccionados(prev => prev.filter(id => id !== ing.id))
                              else setIngredientesSeleccionados(prev => [...prev, ing.id])
                              markDirty()
                            }}
                          >
                            <span className={cn("text-sm font-medium", isSelected ? "text-orange-600 dark:text-orange-400" : "text-zinc-800 dark:text-zinc-300")}>{ing.nombre}</span>
                            {isSelected && <CheckCircle2 className="h-4 w-4 text-orange-500" />}
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>
              )}

              {/* ── SECCIÓN: EXTRAS ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('extras')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Extras / Agregados</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{summaryExtras}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('extras') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('extras') && (
                <div className="px-6 py-4 space-y-3 border-b border-zinc-200 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">Extras primarios</p>
                      <p className="text-xs text-muted-foreground dark:text-zinc-500">Aparecen antes que los extras secundarios.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDialogAgregadoAbierto(true)}
                      className="text-xs text-orange-500 hover:text-orange-400 transition-colors"
                    >
                      + Nuevo
                    </button>
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Frase para el cliente</Label>
                    <Input
                      value={formData.tituloExtrasPrimarios}
                      maxLength={120}
                      onChange={(e) => { setFormData({ ...formData, tituloExtrasPrimarios: e.target.value }); markDirty() }}
                      placeholder="Extras"
                      className={panelInputClass}
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {agregados.length === 0 ? (
                      <p className="text-sm text-zinc-600 italic py-2 text-center">No hay extras creados.</p>
                    ) : (
                      agregados.map((ag) => {
                        const isSelected = agregadosSeleccionados.includes(ag.id)
                        return (
                          <div
                            key={ag.id}
                            className={cn(
                              "flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-all",
                              isSelected ? "bg-emerald-100 dark:bg-emerald-950/20 border-emerald-500/50" : "bg-white dark:bg-zinc-800/50 border-transparent hover:border-zinc-200 dark:hover:border-white/10"
                            )}
                            onClick={() => {
                              if (isSelected) setAgregadosSeleccionados(prev => prev.filter(id => id !== ag.id))
                              else {
                                setAgregadosSeleccionados(prev => [...prev, ag.id])
                                setAgregadosSecundariosSeleccionados(prev => prev.filter(id => id !== ag.id))
                              }
                              markDirty()
                            }}
                          >
                            <span className={cn("text-sm font-medium", isSelected ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-800 dark:text-zinc-300")}>
                              {ag.nombre} <span className="opacity-60 ml-1 text-xs">+${ag.precio}</span>
                              {ag.activo === false && (
                                <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground dark:text-zinc-400 bg-white dark:bg-white/5 border border-zinc-200 dark:border-white/10 rounded px-1.5 py-0.5">
                                  Desactivado
                                </span>
                              )}
                            </span>
                            {isSelected && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                          </div>
                        )
                      })
                    )}
                  </div>

                  <div className="border-t border-zinc-200 pt-4 dark:border-white/10">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Extras secundarios</p>
                    <p className="text-xs text-muted-foreground dark:text-zinc-500">Opcional. Se muestran en un paso posterior a los extras primarios.</p>
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Frase para el cliente</Label>
                    <Input
                      value={formData.tituloExtrasSecundarios}
                      maxLength={120}
                      onChange={(e) => { setFormData({ ...formData, tituloExtrasSecundarios: e.target.value }); markDirty() }}
                      placeholder="Extras"
                      className={panelInputClass}
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {agregados.length === 0 ? (
                      <p className="text-sm text-zinc-600 italic py-2 text-center">No hay extras creados.</p>
                    ) : (
                      agregados.map((ag) => {
                        const isSelected = agregadosSecundariosSeleccionados.includes(ag.id)
                        return (
                          <div
                            key={`sec-${ag.id}`}
                            className={cn(
                              "flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-all",
                              isSelected ? "bg-violet-100 dark:bg-violet-950/20 border-violet-500/50" : "bg-white dark:bg-zinc-800/50 border-transparent hover:border-zinc-200 dark:hover:border-white/10"
                            )}
                            onClick={() => {
                              if (isSelected) setAgregadosSecundariosSeleccionados(prev => prev.filter(id => id !== ag.id))
                              else {
                                setAgregadosSecundariosSeleccionados(prev => [...prev, ag.id])
                                setAgregadosSeleccionados(prev => prev.filter(id => id !== ag.id))
                              }
                              markDirty()
                            }}
                          >
                            <span className={cn("text-sm font-medium", isSelected ? "text-violet-600 dark:text-violet-400" : "text-zinc-800 dark:text-zinc-300")}>
                              {ag.nombre} <span className="opacity-60 ml-1 text-xs">+${ag.precio}</span>
                              {ag.activo === false && <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground dark:text-zinc-400">Desactivado</span>}
                            </span>
                            {isSelected && <CheckCircle2 className="h-4 w-4 text-violet-500" />}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )}

              {/* ── SECCIÓN: NOTA DEL CLIENTE ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('nota')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Nota del cliente</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{formData.permiteNota ? 'Activada' : 'Desactivada'}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('nota') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('nota') && (
                <div className="px-6 py-4 space-y-4 border-b border-zinc-200 dark:border-white/5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">Permitir una aclaración</p>
                      <p className="text-xs text-muted-foreground dark:text-zinc-500">Se mostrará como último paso al personalizar este producto.</p>
                    </div>
                    <Switch
                      checked={formData.permiteNota}
                      onCheckedChange={(checked) => {
                        setFormData({ ...formData, permiteNota: checked })
                        markDirty()
                      }}
                    />
                  </div>
                  {formData.permiteNota && (
                    <div>
                      <Label className={panelLabelClass}>Frase para el cliente</Label>
                      <Input
                        value={formData.tituloNota}
                        maxLength={120}
                        onChange={(e) => { setFormData({ ...formData, tituloNota: e.target.value }); markDirty() }}
                        placeholder="¿Querés aclarar algo?"
                        className={panelInputClass}
                      />
                      <p className="mt-1.5 text-xs text-muted-foreground dark:text-zinc-500">La respuesta es opcional y admite hasta 500 caracteres.</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── SECCIÓN: IMAGEN ── */}
              <div
                className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                onClick={() => toggleSeccion('imagen')}
              >
                <span className="text-sm font-semibold text-zinc-950 dark:text-white">Fotos</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">{summaryImagen}</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('imagen') && "rotate-180")} />
                </div>
              </div>
              {seccionesAbiertas.has('imagen') && (
                <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/5">
                  <FotosProducto
                    portada={imageBase64}
                    extras={imagenesExtra}
                    onChange={(portada, extras) => { setImageBase64(portada); setImagenesExtra(extras); markDirty() }}
                  />
                </div>
              )}

              {/* ── SISTEMA DE PUNTOS (si aplica) ── */}
              {restaurante?.sistemaPuntos && (
                <>
                  <div
                    className="px-6 py-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-white/5 flex items-center justify-between border-b border-zinc-200 dark:border-white/5"
                    onClick={() => toggleSeccion('puntos')}
                  >
                    <span className="text-sm font-semibold text-zinc-950 dark:text-white">Sistema de Puntos</span>
                    <ChevronDown className={cn("h-4 w-4 text-muted-foreground dark:text-zinc-500 transition-transform", seccionesAbiertas.has('puntos') && "rotate-180")} />
                  </div>
                  {seccionesAbiertas.has('puntos') && (
                    <div className="px-6 py-4 space-y-4 border-b border-zinc-200 dark:border-white/5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <Label htmlFor="solo-canje-puntos" className={panelLabelClass}>Sólo canjeable por puntos</Label>
                          <p className="text-sm text-muted-foreground">Aparece en Canjes y no se puede comprar con dinero.</p>
                        </div>
                        <Switch id="solo-canje-puntos" checked={formData.soloCanjePuntos} onCheckedChange={checked => { setFormData({ ...formData, soloCanjePuntos: checked }); markDirty() }} />
                      </div>
                      <div>
                        <Label className={panelLabelClass}>Puntos que otorga</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={formData.puntosGanados}
                          onChange={(e) => { setFormData({ ...formData, puntosGanados: e.target.value }); setPuntosEditados(p => ({ ...p, puntosGanados: true })); markDirty() }}
                          placeholder="0"
                          className={panelInputClass}
                        />
                      </div>
                      <div>
                        <Label className={panelLabelClass}>Costo en puntos</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={formData.puntosNecesarios}
                          onChange={(e) => { setFormData({ ...formData, puntosNecesarios: e.target.value }); setPuntosEditados(p => ({ ...p, puntosNecesarios: true })); markDirty() }}
                          placeholder="0"
                          className={panelInputClass}
                        />
                      </div>
                      {formData.variantes.length > 0 && (
                        <div className="space-y-2">
                          <div>
                            <Label className={panelLabelClass}>Costo en puntos por variante</Label>
                            <p className="text-xs text-muted-foreground dark:text-zinc-500">Vacío: cuesta lo mismo que el producto. Con 0, esa variante no se canjea.</p>
                          </div>
                          {formData.variantes.map((variante, index) => (
                            <div key={variante.id ?? `nueva-${index}`} className="flex items-center gap-3">
                              <span className="min-w-0 flex-1 truncate text-sm text-zinc-900 dark:text-white">{variante.nombre || `Variante ${index + 1}`}</span>
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Costo en puntos de ${variante.nombre || `la variante ${index + 1}`}`}
                                value={variante.puntosNecesarios ?? ''}
                                onChange={(e) => {
                                  const nuevas = formData.variantes.map((v, i) => (i === index ? { ...v, puntosNecesarios: e.target.value } : v))
                                  setFormData({ ...formData, variantes: nuevas })
                                  setPuntosEditados(p => ({ ...p, variantes: true }))
                                  markDirty()
                                }}
                                placeholder={formData.puntosNecesarios || '0'}
                                className={cn(panelInputClass, "w-28")}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

            </form>

            {/* Sticky footer — only when dirty */}
            {isDirty && (
              <div className="absolute bottom-0 left-0 right-0 px-6 py-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-white/5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => { setIsDirty(false); if (panelNuevo) cerrarPanel(); else setPanelModo('vista') }}
                  className="text-sm text-muted-foreground dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 transition-colors"
                >
                  Cancelar
                </button>
                <Button
                  type="submit"
                  form="panelForm"
                  disabled={isSubmitting}
                  className="h-10 px-6 rounded-lg bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold"
                >
                  {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Guardar cambios
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ── PANEL: DESCUENTOS MASIVOS ── */}
        {activePanelType === 'discounts' && (
          <div className="h-full flex flex-col">
            <div className="px-6 pt-6 pb-4 shrink-0 border-b border-zinc-200 dark:border-white/5">
              <h2 className="text-lg font-bold text-zinc-950 dark:text-white pr-8">Descuentos masivos</h2>
              <p className="text-xs text-muted-foreground dark:text-zinc-500 mt-1">Aplicá un descuento a varios productos a la vez.</p>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 pb-32">
              {/* Configurar */}
              <div className="space-y-4">
                <p className="text-xs font-semibold text-muted-foreground dark:text-zinc-500 uppercase tracking-wide">Configurar</p>
                <div>
                  <Label className={panelLabelClass}>Porcentaje (%) <span className="normal-case font-normal text-zinc-600">— 0 = quitar descuento</span></Label>
                  <div className="relative">
                    <Percent className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:text-zinc-400" />
                    <Input type="number" min="0" max="100" step="1" value={descuentoMasivoPct} onChange={(e) => setDescuentoMasivoPct(e.target.value)} placeholder="0" className={cn(panelInputClass, "pl-10")} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className={panelLabelClass}>Inicio (opcional)</Label>
                    <Input type="datetime-local" value={descuentoMasivoInicio} onChange={(e) => setDescuentoMasivoInicio(e.target.value)} className={panelInputClass} />
                  </div>
                  <div>
                    <Label className={panelLabelClass}>Fin (opcional)</Label>
                    <Input type="datetime-local" value={descuentoMasivoFin} onChange={(e) => setDescuentoMasivoFin(e.target.value)} className={panelInputClass} />
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-wrap text-sm">
                  <span className="text-zinc-600 text-xs mr-1">Presets:</span>
                  {[{ label: '1h', ms: 3600000 }, { label: '8h', ms: 28800000 }, { label: '24h', ms: 86400000 }, { label: '7 días', ms: 604800000 }].map(({ label, ms }, i, arr) => (
                    <span key={label}>
                      <button type="button" className="text-muted-foreground dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => setDescuentoMasivoFin(new Date(Date.now() + ms).toISOString().slice(0, 16))}>
                        {label}
                      </button>
                      {i < arr.length - 1 && <span className="mx-1.5 text-zinc-700">·</span>}
                    </span>
                  ))}
                  {descuentoMasivoFin && (
                    <>
                      <span className="mx-1.5 text-zinc-700">·</span>
                      <button type="button" className="text-muted-foreground dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => setDescuentoMasivoFin('')}>quitar</button>
                    </>
                  )}
                </div>
              </div>

              {/* Productos */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-muted-foreground dark:text-zinc-500 uppercase tracking-wide">Productos</p>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:text-zinc-500" />
                  <Input placeholder="Buscar producto..." value={busquedaDescuento} onChange={(e) => setBusquedaDescuento(e.target.value)} className="h-10 pl-9 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-transparent text-sm" />
                </div>
                <div className="flex items-center gap-1 text-xs">
                  <button type="button" className="text-[#FF7A00] hover:text-orange-400 transition-colors" onClick={() => setProductosDescuentoSeleccionados(productos.map(p => p.id))}>Seleccionar todos</button>
                  <span className="mx-1.5 text-zinc-700">·</span>
                  <button type="button" className="text-muted-foreground dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => setProductosDescuentoSeleccionados([])}>Deseleccionar todos</button>
                  <span className="ml-auto text-muted-foreground dark:text-zinc-500">{productosDescuentoSeleccionados.length} seleccionados</span>
                </div>
                <div className="space-y-1.5">
                  {productos.filter(p => p.nombre.toLowerCase().includes(busquedaDescuento.toLowerCase())).map((p) => {
                    const isSelected = productosDescuentoSeleccionados.includes(p.id)
                    return (
                      <div
                        key={p.id}
                        className={cn("flex items-center justify-between px-3 py-2.5 rounded-lg border cursor-pointer transition-all", isSelected ? "bg-orange-100 dark:bg-orange-950/20 border-orange-500/50" : "bg-white dark:bg-zinc-800/50 border-transparent hover:border-zinc-200 dark:hover:border-white/10")}
                        onClick={() => setProductosDescuentoSeleccionados(prev => isSelected ? prev.filter(id => id !== p.id) : [...prev, p.id])}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={cn("h-4 w-4 rounded border flex items-center justify-center shrink-0", isSelected ? "bg-[#FF7A00] border-[#FF7A00]" : "border-zinc-400 dark:border-zinc-600")}>
                            {isSelected && <CheckCircle2 className="h-3 w-3 text-white" />}
                          </div>
                          <span className={cn("text-sm font-medium truncate", isSelected ? "text-orange-600 dark:text-orange-400" : "text-zinc-800 dark:text-zinc-300")}>{p.nombre}</span>
                        </div>
                        <div className="shrink-0 ml-2 flex items-center gap-1">
                          {(p as any).descuento > 0 && <Badge className="bg-emerald-500 text-white text-[10px] border-none px-1.5">-{(p as any).descuento}%</Badge>}
                          {(p as any).descuentoFechaFin && formatTimeLeft((p as any).descuentoFechaFin) && (
                            <span className="text-[10px] text-amber-500">⏱ {formatTimeLeft((p as any).descuentoFechaFin)}</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Sticky footer */}
            <div className="absolute bottom-0 left-0 right-0 px-6 py-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-white/5 space-y-2">
              <Button
                disabled={productosDescuentoSeleccionados.length === 0 || descuentoMasivoPct === '' || aplicandoDescuento}
                onClick={async () => {
                  if (!token) return
                  setIsAplicandoDescuento(true)
                  try {
                    await productosApi.bulkDescuento(token, {
                      productoIds: productosDescuentoSeleccionados,
                      descuento: parseInt(descuentoMasivoPct, 10),
                      descuentoFechaInicio: descuentoMasivoInicio || null,
                      descuentoFechaFin: descuentoMasivoFin || null,
                    })
                    toast.success(`Descuento aplicado a ${productosDescuentoSeleccionados.length} producto(s)`)
                    await fetchData()
                    cerrarPanel()
                    setProductosDescuentoSeleccionados([])
                    setDescuentoMasivoPct('')
                    setDescuentoMasivoInicio('')
                    setDescuentoMasivoFin('')
                  } catch (error: any) {
                    toast.error('Error al aplicar descuento', { description: error.message || 'Error de conexión' })
                  } finally {
                    setIsAplicandoDescuento(false)
                  }
                }}
                className="w-full h-11 rounded-lg font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white"
              >
                {aplicandoDescuento ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Aplicar a {productosDescuentoSeleccionados.length} producto{productosDescuentoSeleccionados.length !== 1 ? 's' : ''}
              </Button>
              <button type="button" onClick={cerrarPanel} className="w-full text-sm text-muted-foreground dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 transition-colors text-center">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* ── PANEL: EXTRAS ── */}
        {activePanelType === 'extras' && (
          <div className="h-full flex flex-col">
            <div className="px-6 pt-6 pb-4 shrink-0 border-b border-zinc-200 dark:border-white/5">
              <h2 className="text-lg font-bold text-zinc-950 dark:text-white pr-8">Gestión de Extras</h2>
              <p className="text-xs text-muted-foreground dark:text-zinc-500 mt-1">Los cambios se aplican a todos los productos que usen cada extra.</p>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-2 pb-28">
              {agregados.length === 0 ? (
                <p className="text-center text-zinc-600 py-8">No hay extras creados.</p>
              ) : (
                agregados.map((ag) => (
                  <div key={ag.id} className="rounded-lg border border-zinc-200 dark:border-white/5 bg-white dark:bg-zinc-900 overflow-hidden">
                    {extrasEditandoId === ag.id ? (
                      /* Inline edit form */
                      <div className="p-4 space-y-3">
                        <Input
                          value={extrasEditNombre}
                          onChange={(e) => setExtrasEditNombre(e.target.value)}
                          placeholder="Nombre del extra"
                          className={panelInputClass}
                          disabled={isGuardandoExtraInline}
                        />
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted-foreground dark:text-zinc-400 text-sm">$</span>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={extrasEditPrecio}
                            onChange={(e) => setExtrasEditPrecio(e.target.value)}
                            placeholder="0.00"
                            className={cn(panelInputClass, "pl-8 font-bold")}
                            disabled={isGuardandoExtraInline}
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={guardarEditInlineExtra} disabled={isGuardandoExtraInline || !extrasEditNombre.trim()} className="flex-1 h-9 rounded-lg bg-[#FF7A00] hover:bg-[#E66E00] text-white text-sm font-bold">
                            {isGuardandoExtraInline ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Guardar'}
                          </Button>
                          <button type="button" onClick={() => setExtrasEditandoId(null)} className="flex-1 h-9 rounded-lg text-sm text-muted-foreground dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors">
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Normal row */
                      <div className="flex items-center justify-between px-4 py-3">
                        <div className={ag.activo === false ? 'opacity-50' : ''}>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-zinc-950 dark:text-white">{ag.nombre}</p>
                            {ag.activo === false && (
                              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground dark:text-zinc-400 bg-white dark:bg-white/5 border border-zinc-200 dark:border-white/10 rounded px-1.5 py-0.5">
                                Desactivado
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground dark:text-zinc-500">+${ag.precio}</p>
                        </div>
                        <div className="flex items-center gap-3 text-sm">
                          <button
                            type="button"
                            onClick={() => toggleActivoExtra(ag)}
                            className={ag.activo === false ? 'text-emerald-500 hover:text-emerald-400 transition-colors' : 'text-amber-500 hover:text-amber-400 transition-colors'}
                          >
                            {ag.activo === false ? 'activar' : 'desactivar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => iniciarEditInlineExtra(ag)}
                            className="text-muted-foreground dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                          >
                            editar
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmarEliminarAgregado(ag)}
                            className="text-red-500 hover:text-red-400 transition-colors"
                          >
                            eliminar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Sticky footer */}
            <div className="absolute bottom-0 left-0 right-0 px-6 py-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-white/5">
              <Button
                onClick={() => setDialogAgregadoAbierto(true)}
                className="w-full h-11 rounded-lg font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white"
              >
                <Plus className="mr-2 h-4 w-4" /> Nuevo Extra
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────
          MODAL: NUEVO INGREDIENTE
      ───────────────────────────────────────────── */}
      <Dialog open={dialogIngredienteAbierto} onOpenChange={setDialogIngredienteAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-zinc-200 dark:border-zinc-800">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold">Nuevo Ingrediente</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input value={nuevoIngredienteNombre} onChange={(e) => setNuevoIngredienteNombre(e.target.value)} placeholder="Ej: Tomate, Cheddar..." disabled={isCreandoIngrediente} className={phantomInputClass} onKeyDown={(e) => { if (e.key === 'Enter') crearIngrediente() }} />
            <Button className="w-full h-14 rounded-2xl font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white" onClick={crearIngrediente} disabled={isCreandoIngrediente || !nuevoIngredienteNombre.trim()}>
              {isCreandoIngrediente ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Crear Ingrediente'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────
          MODAL: NUEVO AGREGADO
      ───────────────────────────────────────────── */}
      <Dialog open={dialogAgregadoAbierto} onOpenChange={setDialogAgregadoAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-zinc-200 dark:border-zinc-800">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold text-emerald-600 dark:text-emerald-500">Nuevo Extra</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input value={nuevoAgregadoNombre} onChange={(e) => setNuevoAgregadoNombre(e.target.value)} placeholder="Nombre (Ej: Doble carne)" disabled={isCreandoAgregado} className={phantomInputClass} />
            <div className="relative">
              <span className="absolute left-5 top-1/2 -translate-y-1/2 font-bold text-muted-foreground">$</span>
              <Input type="number" step="0.01" value={nuevoAgregadoPrecio} onChange={(e) => setNuevoAgregadoPrecio(e.target.value)} placeholder="Precio" disabled={isCreandoAgregado} className={cn(phantomInputClass, "pl-9 font-bold")} onKeyDown={(e) => { if (e.key === 'Enter') crearAgregado() }} />
            </div>
            <Button className="w-full h-14 rounded-2xl font-bold bg-zinc-700 hover:bg-zinc-600 text-white" onClick={crearAgregado} disabled={isCreandoAgregado || !nuevoAgregadoNombre.trim() || !nuevoAgregadoPrecio}>
              {isCreandoAgregado ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Crear Extra'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────
          MODAL: GESTIONAR CATEGORÍAS
      ───────────────────────────────────────────── */}
      <Dialog open={dialogGestionCategoriasAbierto} onOpenChange={(abierto) => {
        if (!isGuardandoOrdenCategorias && !isGuardandoCategoriaNombre) {
          setDialogGestionCategoriasAbierto(abierto)
          if (!abierto) cancelarEdicionCategoria()
        }
      }}>
        <DialogContent className="max-w-md max-h-[80dvh] overflow-hidden flex flex-col rounded-[32px] p-0 border-zinc-200 dark:border-zinc-800">
          <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 shrink-0 bg-white dark:bg-zinc-950">
            <DialogTitle className="text-xl font-bold">Gestión de Categorías</DialogTitle>
            <DialogDescription className="mt-1 text-sm">Arrastrá las categorías para definir cómo aparecen en la carta.</DialogDescription>
          </div>
          <div className="flex-1 overflow-y-auto p-6 space-y-2">
            {ordenCategoriasLocal.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">No hay categorías creadas.</p>
            ) : (
              ordenCategoriasLocal.map((categoria, index) => (
                <div
                  key={categoria.id}
                  draggable={!isGuardandoOrdenCategorias && categoriaEditandoId !== categoria.id}
                  onDragStart={(e) => empezarArrastreCategoria(e, categoria)}
                  onDragOver={(e) => arrastrarCategoriaSobre(e, index)}
                  onDrop={soltarCategoria}
                  onDragEnd={() => setCategoriaArrastradaId(null)}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-2xl border bg-white dark:bg-[#121212] select-none cursor-grab active:cursor-grabbing transition-all",
                    categoriaArrastradaId === categoria.id ? "border-orange-500/70 opacity-60 shadow-md" : "border-zinc-200 dark:border-zinc-800"
                  )}
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <GripVertical className="h-5 w-5 shrink-0 text-zinc-400" />
                    <span className="h-6 w-6 shrink-0 rounded-md bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-[11px] font-bold text-muted-foreground">{index + 1}</span>
                    <div className="min-w-0">
                      {categoriaEditandoId === categoria.id ? (
                        <div className="flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                          <Input
                            autoFocus
                            value={categoriaEditandoNombre}
                            onChange={(e) => setCategoriaEditandoNombre(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') guardarNombreCategoria(categoria)
                              if (e.key === 'Escape') cancelarEdicionCategoria()
                            }}
                            disabled={isGuardandoCategoriaNombre}
                            className="h-8 min-w-0 px-2"
                            aria-label={`Nuevo nombre para ${categoria.nombre}`}
                          />
                          <Button
                            type="button"
                            size="icon"
                            className="h-8 w-8 shrink-0 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={() => guardarNombreCategoria(categoria)}
                            disabled={isGuardandoCategoriaNombre || !categoriaEditandoNombre.trim()}
                            aria-label="Guardar nombre"
                          >
                            {isGuardandoCategoriaNombre ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg" onClick={cancelarEdicionCategoria} disabled={isGuardandoCategoriaNombre} aria-label="Cancelar edición">
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex min-w-0 items-center gap-1">
                          <div className="font-semibold text-foreground truncate">{categoria.nombre} <span className="text-xs font-normal text-muted-foreground ml-2">{contarProductosPorCategoria(categoria.id)} ítems</span></div>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 rounded-lg" onClick={() => comenzarEdicionCategoria(categoria)} disabled={isGuardandoOrdenCategorias || isGuardandoCategoriaNombre} aria-label={`Editar nombre de ${categoria.nombre}`}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <Switch
                          checked={categoria.esBebida ?? false}
                          disabled={categoriaBebidaActualizandoId !== null || isGuardandoOrdenCategorias || isGuardandoCategoriaNombre}
                          onCheckedChange={(checked) => actualizarCategoriaEsBebida(categoria, checked)}
                          aria-label={`Marcar ${categoria.nombre} como bebidas`}
                        />
                        <span className="text-xs text-muted-foreground">Bebidas (destacar en comanda)</span>
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg" onClick={() => { setCategoriaAEliminar(categoria); setDialogEliminarCategoriaAbierto(true) }} disabled={isGuardandoCategoriaNombre}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
          <div className="p-6 border-t border-zinc-100 dark:border-zinc-800 shrink-0 bg-white dark:bg-zinc-950 space-y-2">
            {ordenCategoriasLocal.length > 0 && (
              <Button className="w-full h-12 rounded-lg font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white" onClick={guardarOrdenCategorias} disabled={isGuardandoOrdenCategorias || isGuardandoCategoriaNombre || categoriaEditandoId !== null}>
                {isGuardandoOrdenCategorias ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Check className="h-5 w-5 mr-2" />}
                Guardar orden
              </Button>
            )}
            <Button variant="outline" className="w-full h-12 rounded-lg font-bold" onClick={() => { setDialogGestionCategoriasAbierto(false); setDialogCategoriaAbierto(true) }} disabled={isGuardandoOrdenCategorias || isGuardandoCategoriaNombre}>
              <Plus className="h-5 w-5 mr-2" /> Nueva Categoría
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Crear Categoría */}
      <Dialog open={dialogCategoriaAbierto} onOpenChange={setDialogCategoriaAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-zinc-200 dark:border-zinc-800">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold">Nueva Categoría</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input value={nuevaCategoriaNombre} onChange={(e) => setNuevaCategoriaNombre(e.target.value)} placeholder="Ej: Pizzas, Bebidas..." disabled={isCreandoCategoria} className={phantomInputClass} onKeyDown={(e) => { if (e.key === 'Enter') crearCategoria() }} />
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
              <div>
                <Label htmlFor="nueva-categoria-bebida" className="font-semibold">Es una categoría de bebidas</Label>
                <p className="mt-1 text-xs text-muted-foreground">Sus productos saldrán más grandes y en negrita en la comanda.</p>
              </div>
              <Switch id="nueva-categoria-bebida" checked={nuevaCategoriaEsBebida} onCheckedChange={setNuevaCategoriaEsBebida} disabled={isCreandoCategoria} />
            </div>
            <Button className="w-full h-14 rounded-2xl font-bold bg-[#FF7A00] hover:bg-[#E66E00] text-white" onClick={crearCategoria} disabled={isCreandoCategoria || !nuevaCategoriaNombre.trim()}>
              {isCreandoCategoria ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Crear Categoría'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────
          MODAL: ELIMINAR CATEGORÍA
      ───────────────────────────────────────────── */}
      <Dialog open={dialogEliminarCategoriaAbierto} onOpenChange={setDialogEliminarCategoriaAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-none bg-white dark:bg-zinc-900 text-center">
          <div className="h-16 w-16 bg-red-100 dark:bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="h-8 w-8 text-red-600 dark:text-red-500" />
          </div>
          <DialogTitle className="text-xl font-bold mb-2">Eliminar Categoría</DialogTitle>
          <DialogDescription className="text-sm mb-8">
            Los {categoriaAEliminar && contarProductosPorCategoria(categoriaAEliminar.id)} productos en <strong>{categoriaAEliminar?.nombre}</strong> quedarán "Sin categoría".
          </DialogDescription>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1 h-12 rounded-lg font-bold" onClick={() => setDialogEliminarCategoriaAbierto(false)}>Cancelar</Button>
            <Button variant="destructive" className="flex-1 h-12 rounded-lg font-bold" onClick={eliminarCategoria} disabled={isEliminandoCategoria}>
              {isEliminandoCategoria ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Eliminar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>


{/* ─────────────────────────────────────────────
          MODAL: ELIMINAR PRODUCTOS (masivo)
      ───────────────────────────────────────────── */}
      <Dialog open={dialogEliminarMasivoAbierto} onOpenChange={setDialogEliminarMasivoAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-none bg-white dark:bg-zinc-900 text-center">
          <div className="h-16 w-16 bg-red-100 dark:bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="h-8 w-8 text-red-600 dark:text-red-500" />
          </div>
          <DialogTitle className="text-xl font-bold mb-2">
            Eliminar {productosSeleccionados.length} producto{productosSeleccionados.length !== 1 ? 's' : ''}
          </DialogTitle>
          <DialogDescription className="text-sm mb-8">
            Esta acción es permanente. Los productos que tengan pedidos asociados no se eliminarán.
          </DialogDescription>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1 h-12 rounded-lg font-bold border-zinc-200 dark:border-zinc-800" onClick={() => setDialogEliminarMasivoAbierto(false)}>Cancelar</Button>
            <Button variant="destructive" className="flex-1 h-12 rounded-lg font-bold" onClick={eliminarSeleccionados} disabled={isEliminandoMasivo}>
              {isEliminandoMasivo ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Eliminar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

{/* Modal: Confirmar Eliminar Extra */}
      <Dialog open={dialogEliminarAgregadoAbierto} onOpenChange={setDialogEliminarAgregadoAbierto}>
        <DialogContent className="max-w-sm rounded-[32px] p-8 border-none bg-white dark:bg-zinc-900 text-center">
          <div className="h-16 w-16 bg-red-100 dark:bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Trash2 className="h-8 w-8 text-red-600 dark:text-red-500" />
          </div>
          <DialogTitle className="text-xl font-bold mb-2">Eliminar Extra</DialogTitle>
          <DialogDescription className="text-sm mb-8">
            ¿Eliminar <strong>{agregadoAEliminar?.nombre}</strong>? Se quitará de todos los productos que lo tengan asignado.
          </DialogDescription>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1 h-12 rounded-lg font-bold border-zinc-200 dark:border-zinc-800" onClick={() => setDialogEliminarAgregadoAbierto(false)}>Cancelar</Button>
            <Button variant="destructive" className="flex-1 h-12 rounded-lg font-bold" onClick={eliminarAgregadoGlobal} disabled={isEliminandoAgregado}>
              {isEliminandoAgregado ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Eliminar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>


    </div>
  )
}

export default Productos
