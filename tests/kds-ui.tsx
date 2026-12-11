// Pantalla de cocina real con la API y el WebSocket simulados en el navegador: sirve para mirarla
// y probarla a mano (`/tests/kds-ui.html` con el dev server del admin). `window.kdsNuevoPedido()`
// simula que entra un pedido.
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { Toaster } from 'sonner'
import { PantallaCocina } from '../src/pages/Cocina'
import { useAuthStore } from '../src/store/authStore'
import type { KdsItem, KdsPedido } from '../src/components/kds/kdsLib'
import '../src/index.css'

useAuthStore.getState().setAuth('test-token', { id: 1, nombre: 'Local fixture', email: 'test@example.test' } as never)
if (new URLSearchParams(location.search).has('oscuro')) document.documentElement.classList.add('dark')

// Hora AR etiquetada como UTC, como la manda el backend.
const hace = (min: number) => new Date(Date.now() - min * 60_000 - 3 * 3600_000).toISOString()
let nItem = 100
const it = (nombre: string, extra: Partial<KdsItem> = {}): KdsItem => ({
  id: nItem++, productoId: 1, cantidad: 1, nombreProducto: nombre, categoriaId: 1, listoAt: null, ...extra,
})
const categorias = [
  { id: 1, nombre: 'Hamburguesas', esBebida: false },
  { id: 2, nombre: 'Pizzas', esBebida: false },
  { id: 3, nombre: 'Bebidas', esBebida: true },
]
let pedidos: KdsPedido[] = [
  { id: 15, tipo: 'delivery', estado: 'pending', createdAt: hace(2), nombreCliente: 'Facundo Noriega', total: '18600', notas: 'Tocar timbre 2B', items: [
    it('Cheese Burger', { varianteNombre: 'Doble', agregados: [{ nombre: 'Cheddar extra' }], ingredientesExcluidosNombres: ['cebolla'] }),
    it('Papas fritas', { cantidad: 2 }),
    it('Coca Cola 500', { categoriaId: 3 }),
  ] },
  { id: 14, tipo: 'takeaway', estado: 'pending', createdAt: hace(9), nombreCliente: 'Pablo Jerez', total: '65850', notas: 'BEEPER B3 · sin sal en las papas', items: [
    it('Pizza Mitad y mitad', { categoriaId: 2, varianteNombre: 'Grande', varianteSecundariaNombre: 'Jamón y morrón' }),
    it('Crispy Burger', { nota: 'bien cocida' }),
    it('Cerveza', { categoriaId: 3, cantidad: 2 }),
  ] },
  { id: 13, tipo: 'mesa', estado: 'preparing', createdAt: hace(17), nombreCliente: null, mesaNombre: '4', total: '54665', items: [
    it('Bacon & Cheese', { listoAt: hace(1) }),
    it('Cuarter Burger', { cantidad: 2 }),
    it('Ensalada César'),
  ] },
  { id: 12, tipo: 'takeaway', estado: 'preparing', createdAt: hace(6), nombreCliente: 'Gabriel', total: '43950', horarioProgramado: '21:30', items: [
    it('Pizza Muzza', { categoriaId: 2, varianteNombre: 'Grande' }),
  ] },
  { id: 10, tipo: 'delivery', estado: 'ready', createdAt: hace(24), nombreCliente: 'Mauro Lolluper', total: '20700', items: [
    it('Cuarter Burger'), it('Agua mineral', { categoriaId: 3 }),
  ] },
]
let siguienteId = 16

const responder = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const fetchReal = window.fetch.bind(window)
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input)
  const metodo = (init?.method ?? 'GET').toUpperCase()
  if (url.includes('/kds/pedidos') && metodo === 'GET') return responder({ success: true, data: { pedidos, categorias } })
  const item = url.match(/\/kds\/pedidos\/(\d+)\/items\/(\d+)\/listo/)
  if (item) {
    const { listo } = JSON.parse(String(init?.body))
    pedidos = pedidos.map((p) => ({ ...p, items: p.items.map((i) => (i.id === Number(item[2]) ? { ...i, listoAt: listo ? hace(0) : null } : i)) }))
    return responder({ success: true })
  }
  const estado = url.match(/\/pedido-unificado\/(\d+)\/estado/)
  if (estado) {
    const nuevo = JSON.parse(String(init?.body)).estado
    pedidos = pedidos.map((p) => (p.id === Number(estado[1]) ? { ...p, estado: nuevo } : p))
    return responder({ success: true })
  }
  if (url.includes('/api/')) return responder({ success: true, data: [] })
  return fetchReal(input, init)
}

// WebSocket del panel: siempre conectado, sin servidor.
class WsFalso {
  static OPEN = 1
  readyState = 1
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() { setTimeout(() => this.onopen?.(), 10); sockets.push(this) }
  send() {}
  close() {}
}
const sockets: WsFalso[] = []
;(window as unknown as { WebSocket: unknown }).WebSocket = WsFalso

;(window as unknown as { kdsNuevoPedido: () => void }).kdsNuevoPedido = () => {
  pedidos = [...pedidos, { id: siguienteId++, tipo: 'delivery', estado: 'pending', createdAt: hace(0), nombreCliente: 'Nuevo cliente', total: '9900', items: [it('Cheese Burger'), it('Sprite', { categoriaId: 3 })] }]
  for (const s of sockets) s.onmessage?.({ data: JSON.stringify({ type: 'ADMIN_ORDER_EVENT', payload: { tipo: 'delivery', pedidoId: siguienteId - 1 } }) })
}

createRoot(document.getElementById('root')!).render(
  <MemoryRouter><div className="h-screen"><PantallaCocina /></div><Toaster /></MemoryRouter>,
)
