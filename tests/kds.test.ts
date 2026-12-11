import { describe, expect, test } from 'bun:test'
import {
  armarTarjetas, CONFIG_INICIAL, columnaDe, firmaDe, formatoCronometro, instanteDePedido, itemsDelArea,
  nivelDeTiempo, normalizarConfig, ordenarColumna, separarBeeper, todoElDia, tituloColumna,
  type KdsItem, type KdsPedido,
} from '../src/components/kds/kdsLib'

// El backend manda la hora AR etiquetada como UTC: "20:00Z" es 20:00 en Argentina = 23:00Z.
const AHORA = Date.parse('2026-12-10T23:10:00Z')
const haceMin = (min: number) => new Date(AHORA - min * 60_000 - 3 * 3600_000).toISOString()

let siguienteItem = 1
const item = (nombre: string, extra: Partial<KdsItem> = {}): KdsItem => ({
  id: siguienteItem++, productoId: 1, cantidad: 1, nombreProducto: nombre, categoriaId: 10, listoAt: null, ...extra,
})
const pedido = (id: number, estado: string, min: number, items: KdsItem[], extra: Partial<KdsPedido> = {}): KdsPedido => ({
  id, tipo: 'takeaway', estado, createdAt: haceMin(min), nombreCliente: 'Ana', total: '1000', items, ...extra,
})
const sinPantalla = { quitados: {}, listoDesde: {} }

describe('kdsLib', () => {
  test('lee la hora como el Dashboard (+3 h sobre la etiqueta UTC)', () => {
    expect(AHORA - instanteDePedido(haceMin(5))).toBe(5 * 60_000)
    // Sin zona: es hora argentina.
    expect(instanteDePedido('2026-12-10 20:00:00')).toBe(Date.parse('2026-12-10T23:00:00Z'))
  })

  test('columnas por estado; despachado y cerrado no se muestran', () => {
    expect(columnaDe('pending')).toBe('nuevos')
    expect(columnaDe('received')).toBe('nuevos')
    expect(columnaDe('preparing')).toBe('preparando')
    expect(columnaDe('ready')).toBe('listos')
    expect(columnaDe('dispatched')).toBeNull()
    expect(columnaDe('archived')).toBeNull()
  })

  test('semáforo y cronómetro', () => {
    const t = { atentoMin: 8, demoradoMin: 15 }
    expect(nivelDeTiempo(7 * 60 + 59, t)).toBe('ok')
    expect(nivelDeTiempo(8 * 60, t)).toBe('atento')
    expect(nivelDeTiempo(15 * 60, t)).toBe('demorado')
    expect(formatoCronometro(65)).toBe('1:05')
    expect(formatoCronometro(3725)).toBe('1:02:05')
  })

  test('la configuración rota o vieja se completa y nunca deja la pantalla sin columnas', () => {
    expect(normalizarConfig(undefined)).toEqual(CONFIG_INICIAL)
    const c = normalizarConfig({
      columnas: { nuevos: { visible: false }, preparando: { visible: false }, listos: { visible: false, titulo: '' } },
      tiempos: { atentoMin: 20, demoradoMin: 5 },
      areas: [3, '4', -1, 3],
      tamanoTexto: 'gigante',
    })
    expect(c.columnas.nuevos.visible).toBe(true)
    expect(c.tiempos.demoradoMin).toBeGreaterThan(c.tiempos.atentoMin)
    expect(c.areas).toEqual([3, 4])
    expect(c.tamanoTexto).toBe('normal')
    expect(tituloColumna(c, 'listos')).toBe('Listos')
  })

  test('las áreas filtran ítems y un pedido sin nada del área no se muestra', () => {
    const bebida = item('Coca', { categoriaId: 20 })
    const p = pedido(1, 'pending', 1, [item('Burger'), bebida])
    expect(itemsDelArea(p, { areas: [20], mostrarSinCategoria: true }).map((i) => i.nombreProducto)).toEqual(['Coca'])
    const config = { ...CONFIG_INICIAL, areas: [99] }
    expect(armarTarjetas([p], config, sinPantalla, AHORA)).toHaveLength(0)
  })

  test('un pedido sacado vuelve si le suman productos, marcando lo nuevo', () => {
    const a = item('Burger')
    const p = pedido(7, 'ready', 3, [a], { tipo: 'mesa' })
    const quitados = { 'mesa-7': { firma: firmaDe(p), items: [a.id] } }
    expect(armarTarjetas([p], CONFIG_INICIAL, { quitados, listoDesde: {} }, AHORA)).toHaveLength(0)
    const conMas = { ...p, items: [a, item('Papas')] }
    const [t] = armarTarjetas([conMas], CONFIG_INICIAL, { quitados, listoDesde: {} }, AHORA)
    expect(t.itemsVistos?.has(a.id)).toBe(true)
    expect(t.itemsVistos?.size).toBe(1)
  })

  test('los listos se van solos de la pantalla a los N minutos', () => {
    const p = pedido(2, 'ready', 20, [item('Burger')])
    const config = { ...CONFIG_INICIAL, ocultarListosMin: 5 }
    expect(armarTarjetas([p], config, { quitados: {}, listoDesde: { 'takeaway-2': AHORA - 4 * 60_000 } }, AHORA)).toHaveLength(1)
    expect(armarTarjetas([p], config, { quitados: {}, listoDesde: { 'takeaway-2': AHORA - 6 * 60_000 } }, AHORA)).toHaveLength(0)
  })

  test('orden manual: respeta lo acomodado y un pedido nuevo entra por hora', () => {
    const tarjetas = armarTarjetas([
      pedido(1, 'pending', 10, [item('A')]),
      pedido(2, 'pending', 8, [item('B')]),
      pedido(3, 'pending', 6, [item('C')]),
    ], CONFIG_INICIAL, sinPantalla, AHORA)
    expect(ordenarColumna(tarjetas, undefined, 'antiguos').map((t) => t.pedido.id)).toEqual([1, 2, 3])
    expect(ordenarColumna(tarjetas, undefined, 'recientes').map((t) => t.pedido.id)).toEqual([3, 2, 1])
    // La cocina subió el 3 arriba del 1; el 2 (sin tocar) queda en su lugar por hora.
    expect(ordenarColumna(tarjetas, ['takeaway-3', 'takeaway-1'], 'antiguos').map((t) => t.pedido.id)).toEqual([3, 2, 1])
  })

  test('todo el día suma por producto y variante, sin listos ni tachados', () => {
    const tarjetas = armarTarjetas([
      pedido(1, 'pending', 2, [item('Burger', { cantidad: 2, varianteNombre: 'Doble' }), item('Papas')]),
      pedido(2, 'preparing', 4, [item('Burger', { varianteNombre: 'Doble' }), item('Papas', { listoAt: 'x' })]),
      pedido(3, 'ready', 9, [item('Burger', { varianteNombre: 'Doble' })]),
    ], CONFIG_INICIAL, sinPantalla, AHORA)
    expect(todoElDia(tarjetas)).toEqual([
      { clave: 'burger (doble)', nombre: 'Burger (Doble)', cantidad: 3, pedidos: 2 },
      { clave: 'papas', nombre: 'Papas', cantidad: 1, pedidos: 1 },
    ])
  })

  test('separa el beeper que anota el POS', () => {
    expect(separarBeeper('BEEPER B3 · sin sal')).toEqual({ beeper: 'B3', notas: 'sin sal' })
    expect(separarBeeper('BEEPER B12')).toEqual({ beeper: 'B12', notas: null })
    expect(separarBeeper('tocar timbre')).toEqual({ beeper: null, notas: 'tocar timbre' })
  })
})
