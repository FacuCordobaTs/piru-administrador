import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { kdsApi, pedidoUnificadoApi } from '@/lib/api'
import { useAdminWebSocket } from '@/hooks/useAdminWebSocket'
import { sinClave, type KdsCategoria, type KdsPedido } from './kdsLib'

const RESPALDO_MS = 30_000

/**
 * Pedidos de la cocina en vivo. Carga `/kds/pedidos`, se refresca con cada aviso del WebSocket
 * del panel (y cada 30 s por las dudas) y aplica los cambios de esta pantalla al instante:
 * mientras el servidor confirma, lo elegido acá manda sobre lo que llegue de la red.
 */
export function useKdsPedidos(token: string | null, sucursalId: number | null) {
  const [pedidosServidor, setPedidosServidor] = useState<KdsPedido[]>([])
  const [categorias, setCategorias] = useState<KdsCategoria[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Cambios de esta pantalla todavía sin confirmar.
  const [estadosPendientes, setEstadosPendientes] = useState<Record<number, string>>({})
  const [itemsPendientes, setItemsPendientes] = useState<Record<number, string | null>>({})

  // Una respuesta pedida antes de que terminara el último cambio puede traer el estado viejo:
  // se descarta y vale la siguiente.
  const finUltimoCambio = useRef(0)
  const cargaEnCurso = useRef(false)
  const otraCarga = useRef(false)
  const { lastUpdate, isConnected } = useAdminWebSocket()

  const cargar = useCallback(async () => {
    if (!token) return
    if (cargaEnCurso.current) {
      otraCarga.current = true
      return
    }
    cargaEnCurso.current = true
    const inicio = Date.now()
    try {
      const res = await kdsApi.pedidos(token, sucursalId)
      if (inicio >= finUltimoCambio.current) {
        setPedidosServidor(res.data.pedidos)
        setCategorias(res.data.categorias)
        setError(null)
      } else {
        otraCarga.current = true
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los pedidos')
    } finally {
      cargaEnCurso.current = false
      setCargando(false)
      if (otraCarga.current) {
        otraCarga.current = false
        void cargar()
      }
    }
  }, [token, sucursalId])

  useEffect(() => {
    setCargando(true)
    void cargar()
    const id = setInterval(() => void cargar(), RESPALDO_MS)
    return () => clearInterval(id)
  }, [cargar])

  // Cada aviso del panel (pedido nuevo, cambio de estado, ítem tachado en otra pantalla).
  useEffect(() => {
    if (!lastUpdate) return
    if (lastUpdate.sucursalId != null && sucursalId != null && lastUpdate.sucursalId !== sucursalId) return
    const id = setTimeout(() => void cargar(), 150)
    return () => clearTimeout(id)
  }, [lastUpdate, cargar, sucursalId])

  // Al volver la conexión, ponerse al día.
  useEffect(() => {
    if (isConnected) void cargar()
  }, [isConnected, cargar])

  const pedidos = useMemo(() => {
    if (Object.keys(estadosPendientes).length === 0 && Object.keys(itemsPendientes).length === 0) return pedidosServidor
    return pedidosServidor.map((p) => ({
      ...p,
      estado: estadosPendientes[p.id] ?? p.estado,
      items: p.items.map((i) => (i.id in itemsPendientes ? { ...i, listoAt: itemsPendientes[i.id] } : i)),
    }))
  }, [pedidosServidor, estadosPendientes, itemsPendientes])

  const cambiarEstado = useCallback(async (pedido: KdsPedido, estado: string): Promise<boolean> => {
    if (!token || pedido.estado === estado) return true
    setEstadosPendientes((m) => ({ ...m, [pedido.id]: estado }))
    try {
      await pedidoUnificadoApi.updateEstado(token, pedido.id, estado)
      // El servidor ya lo tiene: se lo deja reflejado hasta que llegue la lista nueva.
      setPedidosServidor((lista) => lista.map((p) => (p.id === pedido.id ? { ...p, estado } : p)))
      return true
    } catch {
      toast.error(`No se pudo mover el pedido #${pedido.id}`, { description: 'Volvió a su lugar. Probá de nuevo.' })
      return false
    } finally {
      finUltimoCambio.current = Date.now()
      setEstadosPendientes((m) => sinClave(m, pedido.id))
      void cargar()
    }
  }, [token, cargar])

  const marcarItem = useCallback(async (pedido: KdsPedido, itemId: number, listo: boolean): Promise<boolean> => {
    if (!token) return false
    const listoAt = listo ? new Date().toISOString() : null
    setItemsPendientes((m) => ({ ...m, [itemId]: listoAt }))
    try {
      await kdsApi.marcarItem(token, pedido.id, itemId, listo)
      setPedidosServidor((lista) => lista.map((p) => (p.id !== pedido.id ? p : {
        ...p,
        items: p.items.map((i) => (i.id === itemId ? { ...i, listoAt } : i)),
      })))
      return true
    } catch {
      toast.error('No se pudo marcar el producto')
      return false
    } finally {
      finUltimoCambio.current = Date.now()
      setItemsPendientes((m) => sinClave(m, itemId))
      void cargar()
    }
  }, [token, cargar])

  return { pedidos, categorias, cargando, error, conectado: isConnected, recargar: cargar, cambiarEstado, marcarItem }
}
