import { useEffect, useRef } from 'react'
import { CheckCircle, Loader2, Minus, Pencil, Plus, Printer, ReceiptText, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatoPesos, type PosItemVista, type PosPedidoAcciones, type PosPedidoDatos } from './posMovilLib'

// Un doble toque en "Continuar" no debe anotar el pedido cuando el último paso cambia el botón.
const RESGUARDO_DOBLE_TOQUE_MS = 400

function FilaComanda({ item, acciones, deshabilitado }: { item: PosItemVista; acciones: PosPedidoAcciones; deshabilitado: boolean }) {
    const variantes = [item.varianteNombre, item.varianteSecundariaNombre, ...(item.variantesExtraNombres ?? [])].filter(Boolean)
    return (
        <li className="group py-3.5">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug text-foreground">{item.nombre}</p>
                    {(variantes.length > 0 || item.agregadosNombres.length > 0 || item.ingredientesExcluidosNombres.length > 0) && (
                        <ul className="mt-1 space-y-0.5 text-[13px] leading-snug text-muted-foreground">
                            {variantes.map((variante) => <li key={variante}>{variante}</li>)}
                            {item.agregadosNombres.map((extra) => <li key={`+${extra}`}>+ {extra}</li>)}
                            {item.ingredientesExcluidosNombres.length > 0 && <li>Sin {item.ingredientesExcluidosNombres.join(', ').toLowerCase()}</li>}
                        </ul>
                    )}
                </div>
                <div className="shrink-0 text-right">
                    <p className="text-[15px] font-bold tabular-nums text-foreground">{formatoPesos(item.precioUnitario * item.cantidad)}</p>
                    {item.cantidad > 1 && <p className="text-xs tabular-nums text-muted-foreground">{formatoPesos(item.precioUnitario)} c/u</p>}
                </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between">
                <div className="flex items-center rounded-full border border-border bg-background">
                    <button
                        type="button"
                        disabled={deshabilitado}
                        aria-label={`Quitar una unidad de ${item.nombre}`}
                        onClick={() => acciones.onCantidad(item.key, -1)}
                        className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                    >
                        <Minus className="h-4 w-4" />
                    </button>
                    <span aria-label={`${item.cantidad} unidades`} className="w-8 text-center text-[15px] font-bold tabular-nums">{item.cantidad}</span>
                    <button
                        type="button"
                        disabled={deshabilitado}
                        aria-label={`Sumar una unidad de ${item.nombre}`}
                        onClick={() => acciones.onCantidad(item.key, 1)}
                        className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex items-center gap-0.5">
                    {item.editable && (
                        <button
                            type="button"
                            disabled={deshabilitado}
                            aria-label={`Editar ${item.nombre}`}
                            onClick={() => acciones.onEditar(item.key)}
                            className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                        >
                            <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={deshabilitado}
                        aria-label={`Eliminar ${item.nombre}`}
                        onClick={() => acciones.onQuitar(item.key)}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </li>
    )
}

interface PosComandaProps {
    items: PosItemVista[]
    datos: PosPedidoDatos
    acciones: PosPedidoAcciones
    /** Lo ya decidido en los pasos: "Takeaway · B3 · Efectivo". */
    resumen: string
    /** Texto y acción del botón principal: avanzar al paso siguiente o anotar. */
    boton: { etiqueta: string; onClick: () => void; confirma: boolean }
}

/** Comanda fija de la pantalla grande: lo que lleva el pedido, el total en vivo y la acción. */
export function PosComanda({ items, datos, acciones, resumen, boton }: PosComandaProps) {
    const unidades = items.reduce((suma, item) => suma + item.cantidad, 0)
    const guardadoAutomatico = datos.modoEdicion || datos.tipo === 'mesa'
    const confirmaDesde = useRef(0)
    useEffect(() => { if (boton.confirma) confirmaDesde.current = Date.now() }, [boton.confirma])
    const tocarBoton = () => {
        if (boton.confirma && Date.now() - confirmaDesde.current < RESGUARDO_DOBLE_TOQUE_MS) return
        boton.onClick()
    }
    const deshabilitado = datos.guardando || items.length === 0 || (boton.confirma && guardadoAutomatico && !datos.hayCambios)

    return (
        <div role="region" aria-label="Comanda" className="flex h-full min-h-0 flex-col bg-card">
            <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-3 pt-5">
                <div className="flex items-baseline gap-2">
                    <h2 className="text-xl font-black tracking-tight">{datos.modoEdicion ? 'Pedido' : 'Comanda'}</h2>
                    {unidades > 0 && <span className="text-sm font-semibold tabular-nums text-muted-foreground">{unidades} {unidades === 1 ? 'producto' : 'productos'}</span>}
                </div>
                {items.length > 0 && !guardadoAutomatico && (
                    <button
                        type="button"
                        disabled={datos.guardando}
                        onClick={acciones.onVaciar}
                        className="h-8 rounded-full px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                    >
                        Vaciar
                    </button>
                )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
                {items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 pb-10 text-center">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                            <ReceiptText className="h-7 w-7" />
                        </span>
                        <p className="text-[15px] font-semibold text-foreground">Todavía no hay productos</p>
                        <p className="max-w-[220px] text-sm text-muted-foreground">Tocá un producto del menú para sumarlo a la comanda.</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-border/70">
                        {items.map((item) => <FilaComanda key={item.key} item={item} acciones={acciones} deshabilitado={datos.guardando} />)}
                    </ul>
                )}
            </div>

            <div className="shrink-0 space-y-3 border-t border-border bg-muted/30 px-5 pb-5 pt-4">
                {(datos.envio > 0 || datos.descuento > 0) && (
                    <div className="space-y-1 text-sm text-muted-foreground">
                        <div className="flex justify-between"><span>Productos</span><span className="tabular-nums">{formatoPesos(datos.subtotal)}</span></div>
                        {datos.envio > 0 && <div className="flex justify-between"><span>Envío</span><span className="tabular-nums">{formatoPesos(datos.envio)}</span></div>}
                        {datos.descuento > 0 && <div className="flex justify-between"><span>Descuento</span><span className="tabular-nums">-{formatoPesos(datos.descuento)}</span></div>}
                    </div>
                )}
                <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-muted-foreground">Total</p>
                        <p className="truncate text-xs text-muted-foreground">{resumen}</p>
                    </div>
                    <p className="text-[32px] font-black leading-none tabular-nums tracking-tight text-foreground">{formatoPesos(datos.total)}</p>
                </div>
                {guardadoAutomatico && items.length > 0 && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {datos.guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                        {datos.guardando ? 'Guardando…' : datos.hayCambios ? 'Hay cambios sin guardar' : 'Todo guardado'}
                    </p>
                )}
                <button
                    type="button"
                    onClick={tocarBoton}
                    disabled={deshabilitado}
                    className={cn(
                        'flex h-14 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl bg-[#FF7A00] text-[17px] font-bold text-white shadow-lg shadow-[#FF7A00]/20 transition-all hover:bg-[#E66E00] active:scale-[0.99] disabled:opacity-50 disabled:shadow-none',
                    )}
                >
                    {datos.guardando && boton.confirma ? <><Loader2 className="h-5 w-5 animate-spin" /> Guardando…</> : boton.etiqueta}
                </button>
                {datos.modoEdicion && (
                    <div className={cn('grid gap-2', acciones.onDespacharMesa && datos.tipo === 'mesa' ? 'grid-cols-3' : 'grid-cols-2')}>
                        {acciones.onDespacharMesa && datos.tipo === 'mesa' && (
                            <button type="button" disabled={datos.guardando || items.length === 0} onClick={acciones.onDespacharMesa} className="h-10 rounded-xl border border-border bg-card text-xs font-bold hover:bg-muted disabled:opacity-50">
                                Despachar
                            </button>
                        )}
                        <button type="button" disabled={datos.guardando} onClick={acciones.onImprimirNuevos} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card text-xs font-bold hover:bg-muted disabled:opacity-50">
                            <Printer className="h-3.5 w-3.5" /> Nuevos
                        </button>
                        <button type="button" disabled={datos.guardando} onClick={acciones.onReimprimirTodo} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card text-xs font-bold hover:bg-muted disabled:opacity-50">
                            <Printer className="h-3.5 w-3.5" /> Todo
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
