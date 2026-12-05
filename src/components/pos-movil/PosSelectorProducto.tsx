import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatoPesos, gruposExtraDe, variantesExtraElegidas, type OpcionBebida, type ProductoPos, type SeleccionProductoPos } from './posMovilLib'

interface PosSelectorProductoProps {
    producto: ProductoPos
    /** Bebidas activas del local, para sumar una junto al producto. Vacío si no hay ninguna. */
    bebidas: OpcionBebida[]
    onCerrar: () => void
    onAgregar: (seleccion: SeleccionProductoPos) => void
}

const aNumero = (precio: string | undefined) => parseFloat(precio ?? '') || 0

/** Un grupo del producto: título, si es obligatorio u opcional, y sus opciones en grilla. */
function Grupo({ numero, titulo, detalle, obligatorio, children }: { numero: number; titulo: string; detalle?: string; obligatorio?: boolean; children: ReactNode }) {
    return (
        <section aria-label={titulo} className="space-y-3">
            <header className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-black text-background">{numero}</span>
                <h3 className="text-base font-bold text-foreground">{titulo}</h3>
                <span className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                    obligatorio ? 'bg-[#FF7A00]/10 text-[#C45F00] dark:text-orange-300' : 'bg-muted text-muted-foreground',
                )}>
                    {obligatorio ? 'Obligatorio' : 'Opcional'}
                </span>
                {detalle && <span className="ml-auto text-xs text-muted-foreground">{detalle}</span>}
            </header>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">{children}</div>
        </section>
    )
}

/** Opción de un grupo: redonda si se elige una sola, cuadrada si se pueden marcar varias. */
function Eleccion({ activa, multiple, onClick, nombre, detalle, precio }: {
    activa: boolean
    multiple?: boolean
    onClick: () => void
    nombre: string
    detalle?: string
    precio: string
}) {
    return (
        <button
            type="button"
            aria-pressed={activa}
            onClick={onClick}
            className={cn(
                'flex min-h-[64px] touch-manipulation items-center gap-3 rounded-xl border bg-card px-3.5 py-2.5 text-left transition-colors active:scale-[0.98]',
                activa ? 'border-[#FF7A00] bg-[#FF7A00]/[0.06] ring-1 ring-[#FF7A00] dark:bg-[#FF7A00]/10' : 'border-border hover:border-foreground/25',
            )}
        >
            <span
                aria-hidden
                className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center border transition-colors',
                    multiple ? 'rounded-md' : 'rounded-full',
                    activa ? 'border-[#FF7A00] bg-[#FF7A00] text-white' : 'border-muted-foreground/40',
                )}
            >
                {activa && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-foreground">{nombre}</span>
                {(detalle || precio) && (
                    <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px]">
                        {detalle && <span className="text-muted-foreground">{detalle}</span>}
                        {precio && <span className={cn('font-bold tabular-nums', precio.startsWith('+') ? 'text-[#C45F00] dark:text-orange-300' : 'text-muted-foreground')}>{precio}</span>}
                    </span>
                )}
            </span>
        </button>
    )
}

/**
 * Alta de un producto con opciones en pantalla grande. Los grupos van en orden —tamaño/variante,
 * segunda variante, extras, ingredientes, bebida—, cada uno con su recargo a la vista, y abajo el
 * precio total en vivo con "Agregar". La bebida entra como una fila propia en la comanda.
 */
export function PosSelectorProducto({ producto, bebidas, onCerrar, onAgregar }: PosSelectorProductoProps) {
    const dialogo = useRef<HTMLDivElement>(null)
    const variantes = producto.variantes ?? []
    const secundarias = producto.variantesSecundarias ?? []
    const gruposExtra = gruposExtraDe(producto)
    const extras = producto.agregados ?? []
    const ingredientes = producto.ingredientes ?? []
    // Una bebida no se acompaña con otra bebida.
    const opcionesBebida = producto.categoriaEsBebida ? [] : bebidas
    const [varianteId, setVarianteId] = useState<number | null>(variantes[0]?.id ?? null)
    const [secundariaId, setSecundariaId] = useState<number | null>(secundarias[0]?.id ?? null)
    const [extraElegidas, setExtraElegidas] = useState<Record<number, number>>(() => Object.fromEntries(gruposExtra.map((grupo) => [grupo.grupo, grupo.opciones[0].id])))
    const [extrasIds, setExtrasIds] = useState<number[]>([])
    const [sinIds, setSinIds] = useState<number[]>([])
    const [bebidaClave, setBebidaClave] = useState<string | null>(null)

    useEffect(() => { dialogo.current?.focus({ preventScroll: true }) }, [])

    const variante = variantes.find((opcion) => opcion.id === varianteId)
    const secundaria = secundarias.find((opcion) => opcion.id === secundariaId)
    const variantesExtra = variantesExtraElegidas(producto, extraElegidas)
    const agregados = extras.filter((extra) => extrasIds.includes(extra.id))
    const bebida = opcionesBebida.find((opcion) => opcion.clave === bebidaClave)
    const base = variantes.length ? Math.min(...variantes.map((opcion) => aNumero(opcion.precio))) : aNumero(producto.precio)
    const total = (variante ? aNumero(variante.precio) : aNumero(producto.precio))
        + aNumero(secundaria?.precio)
        + variantesExtra.reduce((suma, opcion) => suma + opcion.precio, 0)
        + agregados.reduce((suma, extra) => suma + aNumero(extra.precio), 0)
        + (bebida?.precio ?? 0)
    const resumen = [
        variante?.nombre,
        secundaria?.nombre,
        ...variantesExtra.map((opcion) => opcion.nombre),
        ...agregados.map((extra) => `+ ${extra.nombre}`),
        ...ingredientes.filter((ingrediente) => sinIds.includes(ingrediente.id)).map((ingrediente) => `sin ${ingrediente.nombre.toLowerCase()}`),
        bebida ? [bebida.producto.nombre, bebida.detalle].filter(Boolean).join(' ') : null,
    ].filter(Boolean).join(' · ')

    const agregar = () => onAgregar({ variante, varianteSecundaria: secundaria, variantesExtra, agregados, bebida, ingredientesExcluidos: sinIds })
    const alternar = (lista: number[], id: number) => lista.includes(id) ? lista.filter((actual) => actual !== id) : [...lista, id]

    const alTeclear = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape') { event.preventDefault(); onCerrar() }
        if (event.key === 'Enter' && !(event.target as HTMLElement).closest('button')) { event.preventDefault(); agregar() }
    }

    let numero = 0
    return (
        <div className="fixed inset-0 z-[1002] flex animate-in items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] duration-150 fade-in" onClick={onCerrar}>
            <div
                ref={dialogo}
                role="dialog"
                aria-modal="true"
                aria-label={`Configurar ${producto.nombre}`}
                tabIndex={-1}
                onKeyDown={alTeclear}
                onClick={(event) => event.stopPropagation()}
                className="flex max-h-[min(820px,calc(100dvh-32px))] w-full max-w-3xl animate-in flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl outline-none duration-200 fade-in zoom-in-95"
            >
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-5">
                    <div className="min-w-0">
                        <h2 className="text-2xl font-black tracking-tight text-foreground">{producto.nombre}</h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            {variantes.length > 1 ? `Desde ${formatoPesos(base)}` : formatoPesos(base)}
                            {producto.descripcion ? ` · ${producto.descripcion}` : ''}
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="Cerrar"
                        onClick={onCerrar}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-6 py-6">
                    {variantes.length > 0 && (
                        <Grupo numero={++numero} titulo="Elegí la opción" obligatorio>
                            {variantes.map((opcion) => {
                                const diferencia = aNumero(opcion.precio) - base
                                return (
                                    <Eleccion
                                        key={opcion.id}
                                        activa={opcion.id === varianteId}
                                        onClick={() => setVarianteId(opcion.id)}
                                        nombre={opcion.nombre}
                                        precio={diferencia > 0 ? `+${formatoPesos(diferencia)}` : formatoPesos(aNumero(opcion.precio))}
                                    />
                                )
                            })}
                        </Grupo>
                    )}

                    {secundarias.length > 0 && (
                        <Grupo numero={++numero} titulo="Elegí también" obligatorio>
                            {secundarias.map((opcion) => {
                                const recargo = aNumero(opcion.precio)
                                return (
                                    <Eleccion
                                        key={opcion.id}
                                        activa={opcion.id === secundariaId}
                                        onClick={() => setSecundariaId(opcion.id)}
                                        nombre={opcion.nombre}
                                        precio={recargo > 0 ? `+${formatoPesos(recargo)}` : 'Incluido'}
                                    />
                                )
                            })}
                        </Grupo>
                    )}

                    {gruposExtra.map((grupo) => (
                        <Grupo key={grupo.grupo} numero={++numero} titulo={grupo.titulo || 'Elegí también'} obligatorio>
                            {grupo.opciones.map((opcion) => {
                                const recargo = Number(opcion.precio) || 0
                                return (
                                    <Eleccion
                                        key={opcion.id}
                                        activa={opcion.id === extraElegidas[grupo.grupo]}
                                        onClick={() => setExtraElegidas((actuales) => ({ ...actuales, [grupo.grupo]: opcion.id }))}
                                        nombre={opcion.nombre}
                                        precio={recargo > 0 ? `+${formatoPesos(recargo)}` : 'Incluido'}
                                    />
                                )
                            })}
                        </Grupo>
                    ))}

                    {extras.length > 0 && (
                        <Grupo numero={++numero} titulo="Extras" detalle="Podés marcar varios">
                            {extras.map((extra) => (
                                <Eleccion
                                    key={extra.id}
                                    multiple
                                    activa={extrasIds.includes(extra.id)}
                                    onClick={() => setExtrasIds((actuales) => alternar(actuales, extra.id))}
                                    nombre={extra.nombre}
                                    precio={aNumero(extra.precio) > 0 ? `+${formatoPesos(aNumero(extra.precio))}` : 'Sin cargo'}
                                />
                            ))}
                        </Grupo>
                    )}

                    {ingredientes.length > 0 && (
                        <Grupo numero={++numero} titulo="Sacar ingredientes" detalle="Marcá lo que no lleva">
                            {ingredientes.map((ingrediente) => (
                                <Eleccion
                                    key={ingrediente.id}
                                    multiple
                                    activa={sinIds.includes(ingrediente.id)}
                                    onClick={() => setSinIds((actuales) => alternar(actuales, ingrediente.id))}
                                    nombre={`Sin ${ingrediente.nombre.toLowerCase()}`}
                                    precio=""
                                />
                            ))}
                        </Grupo>
                    )}

                    {opcionesBebida.length > 0 && (
                        <Grupo numero={++numero} titulo="Bebida" detalle="Se suma como otro producto">
                            {opcionesBebida.map((opcion) => (
                                <Eleccion
                                    key={opcion.clave}
                                    activa={opcion.clave === bebidaClave}
                                    onClick={() => setBebidaClave(opcion.clave === bebidaClave ? null : opcion.clave)}
                                    nombre={opcion.producto.nombre}
                                    detalle={opcion.detalle || undefined}
                                    precio={`+${formatoPesos(opcion.precio)}`}
                                />
                            ))}
                        </Grupo>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-4 border-t border-border bg-muted/30 px-6 py-4">
                    <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-snug text-muted-foreground line-clamp-2">
                        {resumen || producto.nombre}
                    </p>
                    <button
                        type="button"
                        onClick={agregar}
                        className="flex h-14 shrink-0 touch-manipulation items-center gap-3 rounded-2xl bg-[#FF7A00] pl-6 pr-5 text-[17px] font-bold text-white shadow-lg shadow-[#FF7A00]/20 transition-all hover:bg-[#E66E00] active:scale-[0.98]"
                    >
                        Agregar
                        <span className="rounded-lg bg-white/20 px-2.5 py-1 text-base tabular-nums">{formatoPesos(total)}</span>
                    </button>
                </div>
            </div>
        </div>
    )
}
