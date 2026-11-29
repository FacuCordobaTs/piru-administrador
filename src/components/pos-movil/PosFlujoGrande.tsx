import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PosComanda } from './PosComanda'
import { PasoCliente, PasoEntrega, PasoPago } from './PosPasosPedido'
import { pasosDelPedido, type PasoGrande, type PosItemVista, type PosPedidoAcciones, type PosPedidoDatos } from './posMovilLib'

interface PosFlujoGrandeProps {
    items: PosItemVista[]
    datos: PosPedidoDatos
    acciones: PosPedidoAcciones
    /** El catálogo ya armado: es el contenido del paso Productos. */
    catalogo: ReactNode
}

/**
 * POS en pantalla grande (ventana de Pedidos, pantalla Punto de venta y tablet). El pedido se arma en
 * pasos —Productos, Entrega, Cliente, Pago, sólo los que este pedido necesita, y juntos en una
 * pantalla cuando tienen pocas opciones— que ocupan el área
 * principal, mientras la comanda queda fija a la derecha con los productos, el total y la acción.
 * `datos.paso` sigue siendo de `PuntoDeVenta` ('productos' | 'datos'): el subpaso de datos vive acá.
 */
export function PosFlujoGrande({ items, datos, acciones, catalogo }: PosFlujoGrandeProps) {
    const conBeeper = !datos.modoEdicion && !!acciones.onBeeper
    const pasos = pasosDelPedido(datos, conBeeper)
    const [subPasoElegido, setSubPaso] = useState<Exclude<PasoGrande, 'productos'>>('entrega')
    // Si anotar un delivery falla por la dirección, se muestra el paso donde se carga.
    const subPaso = datos.direccionFaltante && pasos.some((paso) => paso.id === 'entrega') ? 'entrega' : subPasoElegido
    // Cada pantalla puede juntar varios pasos (p. ej. el beeper con el pago): se busca la que tiene el elegido.
    const actual: PasoGrande = datos.paso === 'productos'
        ? 'productos'
        : (pasos.find((paso) => paso.incluye.includes(subPaso)) ?? pasos[1] ?? pasos[0]).id
    const indice = pasos.findIndex((paso) => paso.id === actual)
    const incluye = pasos[indice].incluye
    const siguiente = pasos[indice + 1]
    const sinProductos = items.length === 0

    const irA = (paso: PasoGrande) => {
        if (paso === 'productos') return acciones.onPaso('productos')
        setSubPaso(paso)
        acciones.onPaso('datos')
    }

    const { onPaso } = acciones
    useEffect(() => { if (datos.direccionFaltante) onPaso('datos') }, [datos.direccionFaltante, onPaso])

    const guardadoAutomatico = datos.modoEdicion || datos.tipo === 'mesa'
    const etiquetaFinal = guardadoAutomatico ? 'Guardar cambios' : datos.confirmaCobro ? 'Cobrar' : 'Anotar pedido'
    const boton = siguiente
        ? { etiqueta: `Continuar · ${siguiente.titulo}`, onClick: () => irA(siguiente.id), confirma: false }
        : { etiqueta: etiquetaFinal, onClick: acciones.onConfirmar, confirma: true }
    const etiquetaPago = datos.metodos.find((metodo) => metodo.id === datos.metodoPago)?.label
    const resumen = [
        datos.tipo === 'mesa' ? (datos.mesaNombre || 'Mesa') : datos.tipo === 'delivery' ? 'Delivery' : 'Takeaway',
        datos.tipo === 'takeaway' && datos.beeper ? `Beeper ${datos.beeper}` : null,
        etiquetaPago,
    ].filter(Boolean).join(' · ')

    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col bg-muted/40 dark:bg-background">
                <nav aria-label="Pasos del pedido" className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border/60 bg-background px-4 py-2.5 [scrollbar-width:none]">
                    {pasos.map((paso, posicion) => {
                        const esActual = paso.id === actual
                        const hecho = posicion < indice
                        return (
                            <div key={paso.id} className="flex shrink-0 items-center gap-1">
                                {posicion > 0 && <span aria-hidden className={cn('mx-1 h-px w-6', hecho || esActual ? 'bg-foreground/40' : 'bg-border')} />}
                                <button
                                    type="button"
                                    aria-current={esActual ? 'step' : undefined}
                                    disabled={paso.id !== 'productos' && sinProductos}
                                    onClick={() => irA(paso.id)}
                                    className={cn(
                                        'flex h-10 items-center gap-2 rounded-full pl-1.5 pr-4 text-sm font-semibold transition-colors disabled:opacity-40',
                                        esActual ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                    )}
                                >
                                    <span className={cn(
                                        'flex h-7 w-7 items-center justify-center rounded-full text-xs font-black tabular-nums',
                                        esActual ? 'bg-[#FF7A00] text-white' : hecho ? 'bg-foreground/10 text-foreground' : 'bg-muted text-muted-foreground',
                                    )}>
                                        {hecho ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : posicion + 1}
                                    </span>
                                    {paso.titulo}
                                </button>
                            </div>
                        )
                    })}
                </nav>

                {actual === 'productos' ? catalogo : (
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                        <div className="mx-auto w-full max-w-3xl px-6 py-8">
                            <button
                                type="button"
                                onClick={() => irA(pasos[indice - 1]?.id ?? 'productos')}
                                className="mb-6 flex h-9 items-center gap-1.5 rounded-full pr-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
                            >
                                <ArrowLeft className="h-4 w-4" /> {pasos[indice - 1]?.titulo ?? 'Productos'}
                            </button>
                            <div className="space-y-10">
                                {incluye.includes('entrega') && <PasoEntrega datos={datos} acciones={acciones} conBeeper={conBeeper} />}
                                {incluye.includes('cliente') && <PasoCliente datos={datos} acciones={acciones} />}
                                {incluye.includes('pago') && <PasoPago datos={datos} acciones={acciones} />}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <aside className="w-[clamp(300px,34%,420px)] shrink-0 border-l border-border">
                <PosComanda items={items} datos={datos} acciones={acciones} resumen={resumen} boton={boton} />
            </aside>
        </div>
    )
}
