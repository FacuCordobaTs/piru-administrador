import type { ReactNode } from 'react'
import { Armchair, Check, ShoppingBag, Truck } from 'lucide-react'
import { AddressAutocomplete } from '@/components/AddressAutocomplete'
import { ClienteAutocomplete } from '@/components/ClienteAutocomplete'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { BEEPERS, type PosPedidoAcciones, type PosPedidoDatos } from './posMovilLib'

// Pasos del pedido en pantalla grande después de los productos: Entrega, Cliente y Pago. Cada uno
// ocupa el área principal, con preguntas cortas y opciones grandes que se eligen de un toque.

function Pregunta({ titulo, ayuda, opcional, children }: { titulo: string; ayuda?: string; opcional?: boolean; children: ReactNode }) {
    return (
        <section className="space-y-4">
            <header className="space-y-1">
                <h3 className="flex items-baseline gap-2 text-xl font-bold tracking-tight text-foreground">
                    {titulo}
                    {opcional && <span className="text-sm font-medium text-muted-foreground">Opcional</span>}
                </h3>
                {ayuda && <p className="text-sm text-muted-foreground">{ayuda}</p>}
            </header>
            {children}
        </section>
    )
}

/** Opción grande: elegida, con borde de marca, fondo suave y tilde. */
export function OpcionGrande({ activa, onClick, children, className }: { activa: boolean; onClick: () => void; children: ReactNode; className?: string }) {
    return (
        <button
            type="button"
            aria-pressed={activa}
            onClick={onClick}
            className={cn(
                'relative flex touch-manipulation items-center rounded-2xl border bg-card text-left text-foreground shadow-sm transition-all active:scale-[0.98]',
                activa
                    ? 'border-[#FF7A00] bg-[#FF7A00]/[0.06] ring-1 ring-[#FF7A00] dark:bg-[#FF7A00]/10'
                    : 'border-border hover:border-foreground/25 hover:shadow-md',
                className,
            )}
        >
            {children}
            <span
                aria-hidden
                className={cn(
                    'absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border transition-colors',
                    activa ? 'border-[#FF7A00] bg-[#FF7A00] text-white' : 'border-border',
                )}
            >
                {activa && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
        </button>
    )
}

interface PasoProps {
    datos: PosPedidoDatos
    acciones: PosPedidoAcciones
}

export function PasoEntrega({ datos, acciones, conBeeper }: PasoProps & { conBeeper: boolean }) {
    const esMesa = datos.tipo === 'mesa'
    const elegirTipo = !esMesa && datos.tiposHabilitados.length > 1
    return (
        <div className="space-y-10">
            {esMesa && (
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-lg font-bold shadow-sm">
                    <Armchair className="h-6 w-6 text-[#FF7A00]" /> {datos.mesaNombre || 'Mesa'}
                </div>
            )}
            {elegirTipo && (
                <Pregunta titulo="¿Cómo lo recibe?">
                    <div className="grid grid-cols-2 gap-3">
                        {datos.tiposHabilitados.map((tipo) => {
                            const Icono = tipo === 'delivery' ? Truck : ShoppingBag
                            return (
                                <OpcionGrande key={tipo} activa={datos.tipo === tipo} onClick={() => acciones.onTipo(tipo)} className="gap-4 p-5">
                                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted">
                                        <Icono className="h-6 w-6" />
                                    </span>
                                    <span>
                                        <span className="block text-lg font-bold">{tipo === 'delivery' ? 'Delivery' : 'Takeaway'}</span>
                                        <span className="block text-sm text-muted-foreground">{tipo === 'delivery' ? 'Se lo llevamos a domicilio' : 'Retira en el local'}</span>
                                    </span>
                                </OpcionGrande>
                            )
                        })}
                    </div>
                </Pregunta>
            )}

            {conBeeper && datos.tipo === 'takeaway' && (
                <Pregunta titulo="Beeper" ayuda="El número que se lleva el cliente para que le avisen." opcional>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2">
                        {BEEPERS.map((beeper) => {
                            const activo = datos.beeper === beeper
                            return (
                                <button
                                    key={beeper}
                                    type="button"
                                    aria-pressed={activo}
                                    onClick={() => acciones.onBeeper?.(activo ? null : beeper)}
                                    className={cn(
                                        'h-14 touch-manipulation rounded-xl border text-lg font-bold tabular-nums shadow-sm transition-all active:scale-95',
                                        activo ? 'border-[#FF7A00] bg-[#FF7A00] text-white' : 'border-border bg-card text-foreground hover:border-foreground/25',
                                    )}
                                >
                                    {beeper}
                                </button>
                            )
                        })}
                    </div>
                    {datos.beeper && (
                        <button type="button" onClick={() => acciones.onBeeper?.(null)} className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                            Quitar beeper
                        </button>
                    )}
                </Pregunta>
            )}

            {datos.tipo === 'delivery' && (
                <Pregunta titulo="¿Adónde lo llevamos?">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                        {datos.campos.direccion && (
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-muted-foreground">Dirección</label>
                                {datos.direccionSoloTexto ? (
                                    <Input
                                        value={datos.direccion}
                                        onChange={(event) => acciones.onDireccion(event.target.value, null, null)}
                                        placeholder="Calle, número, barrio y ciudad"
                                        autoComplete="street-address"
                                        aria-invalid={datos.direccionFaltante || undefined}
                                        className="h-14 rounded-xl bg-card text-base"
                                    />
                                ) : (
                                    <AddressAutocomplete
                                        value={datos.direccion}
                                        onChange={(direccion, lat, lng) => acciones.onDireccion(direccion, lat, lng)}
                                        placeholder="Calle y número"
                                        className={cn('h-14 rounded-xl bg-card text-base', datos.direccionFaltante && 'border-destructive')}
                                    />
                                )}
                                {datos.direccionFaltante && <p role="alert" className="text-sm font-semibold text-destructive">Falta la dirección de entrega</p>}
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <label htmlFor="pos-envio" className="text-sm font-semibold text-muted-foreground">Costo de envío</label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted-foreground">$</span>
                                <Input
                                    id="pos-envio"
                                    value={datos.costoEnvio}
                                    onChange={(event) => acciones.onCostoEnvio(event.target.value.replace(/[^\d.]/g, ''))}
                                    placeholder="0"
                                    inputMode="decimal"
                                    className="h-14 rounded-xl bg-card pl-8 text-base"
                                />
                            </div>
                        </div>
                    </div>
                </Pregunta>
            )}
        </div>
    )
}

export function PasoCliente({ datos, acciones }: PasoProps) {
    return (
        <Pregunta
            titulo="¿A nombre de quién?"
            ayuda={datos.tipo === 'delivery' ? 'Para llamarlo si hace falta durante la entrega.' : 'Para llamarlo cuando esté listo. Si ya compró, aparece al escribir.'}
            opcional={datos.tipo !== 'delivery'}
        >
            <div className="[&_input]:h-14 [&_input]:rounded-xl [&_input]:bg-card [&_input]:text-base">
                <ClienteAutocomplete
                    nombre={datos.nombre}
                    telefono={datos.telefono}
                    mostrarNombre={datos.campos.nombre}
                    mostrarTelefono={datos.campos.telefono}
                    onChange={acciones.onCliente}
                />
            </div>
        </Pregunta>
    )
}

export function PasoPago({ datos, acciones }: PasoProps) {
    return (
        <div className="space-y-10">
            {datos.metodos.length > 1 && (
                <Pregunta titulo="¿Cómo paga?">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {datos.metodos.map((metodo) => {
                            const Icono = metodo.icon
                            return (
                                <OpcionGrande key={metodo.id} activa={datos.metodoPago === metodo.id} onClick={() => acciones.onMetodoPago(metodo.id)} className="h-28 flex-col items-start justify-end gap-2 p-4">
                                    <Icono className="h-6 w-6" />
                                    <span className="text-base font-bold">{metodo.label}</span>
                                </OpcionGrande>
                            )
                        })}
                    </div>
                </Pregunta>
            )}
            {datos.mostrarNotas && (
                <Pregunta titulo="Nota para la cocina" opcional>
                    <Textarea
                        aria-label="Nota del pedido"
                        value={datos.notas}
                        onChange={(event) => acciones.onNotas(event.target.value)}
                        placeholder="Ej: sin sal, cortar al medio, tocar timbre B…"
                        rows={3}
                        className="resize-none rounded-xl bg-card text-base"
                    />
                </Pregunta>
            )}
        </div>
    )
}
