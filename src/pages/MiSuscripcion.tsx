import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { AlertTriangle, CreditCard, Loader2, ReceiptText, Sparkles } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/settings-dialog'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsDetail } from '@/components/SettingsNavigation'
import type { Ciclo } from '@/components/CicloToggle'
import { cn, descuentoAnualEfectivo, precioAnual } from '@/lib/utils'
import { mensajesApi, suscripcionApi, type PackRecarga, type PagoSuscripcionResumen } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { useModulosStore } from '@/store/modulosStore'
import { usePlanTienda } from '@/store/planTiendaStore'
import { Fila, Grupo, TituloAjustes } from './ajustes/components/Lista'
import { SectionSkeleton } from './ajustes/components/SectionSkeleton'
import { ESTADOS_SUSCRIPCION, renovacionProxima, useSuscripcion } from './ajustes/hooks/useSuscripcion'

const fmtARS = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(value ?? 0))

const fmtFecha = (iso: string | null | undefined) => {
  if (!iso) return null
  const fecha = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
}

type Suscripcion = NonNullable<ReturnType<typeof useSuscripcion>['data']>
type Pantalla = 'pagar' | 'comprobantes' | null

/**
 * Suscripción (Ajustes → Suscripción, `/dashboard/ajustes/suscripcion`), al estilo de la
 * pantalla de suscripciones de iOS: una tarjeta con lo que pagás y el estado, el detalle de la
 * cuota, y dos pantallas aparte para pagar (período, pack de avisos y a qué WhatsApp va el link)
 * y para los comprobantes. Con un plan de tienda la cuota vive en Planes.
 */
export default function MiSuscripcion() {
  const { data, loading, refetch } = useSuscripcion()
  const { plan } = usePlanTienda()
  const categorias = useModulosStore((state) => state.categorias)
  const [ciclo, setCiclo] = useState<Ciclo>('mensual')
  const [pagos, setPagos] = useState<PagoSuscripcionResumen[]>([])
  const [cargandoPagos, setCargandoPagos] = useState(true)
  const [errorPagos, setErrorPagos] = useState(false)
  const [confirmarBaja, setConfirmarBaja] = useState(false)
  const [procesando, setProcesando] = useState<'checkout' | 'cancelar' | 'reactivar' | null>(null)
  const [packs, setPacks] = useState<PackRecarga[]>([])
  const [packId, setPackId] = useState<number | null>(null)
  const [usarOtroTelefono, setUsarOtroTelefono] = useState(false)
  const [otroTelefono, setOtroTelefono] = useState('')
  const [pantalla, setPantalla] = useState<Pantalla>(null)
  const [searchParams, setSearchParams] = useSearchParams()

  const cargarPagos = async () => {
    const token = useAuthStore.getState().token
    if (!token) return
    setCargandoPagos(true)
    setErrorPagos(false)
    try { setPagos((await suscripcionApi.pagos(token)).data ?? []) }
    catch { setErrorPagos(true) }
    finally { setCargandoPagos(false) }
  }

  useEffect(() => {
    void cargarPagos()
    const token = useAuthStore.getState().token
    if (token) mensajesApi.packs(token, 'utility').then((r) => setPacks(r.data)).catch(() => setPacks([]))
  }, [])
  useEffect(() => { if (data?.ciclo) setCiclo(data.ciclo === 'anual' ? 'anual' : 'mensual') }, [data?.ciclo])
  useEffect(() => { if (data && !data.telefonoPago) setUsarOtroTelefono(true) }, [data])
  useEffect(() => {
    if (searchParams.get('plan') !== 'success') return
    toast.info('Estamos verificando la acreditación de tu pago…')
    const next = new URLSearchParams(searchParams)
    next.delete('plan')
    const cleanup = setTimeout(() => setSearchParams(next, { replace: true }), 9000)
    const timers = [1500, 4000, 8000].map((ms) => setTimeout(() => { void refetch().catch(() => {}); void cargarPagos() }, ms))
    return () => { timers.forEach(clearTimeout); clearTimeout(cleanup) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const modulosPagos = useMemo(() => categorias.flatMap((categoria) => categoria.modulos)
    .filter((modulo) => modulo.tipo === 'pago' && (modulo.estado === 'activo' || modulo.estado === 'cancelacion_programada')),
  [categorias])

  // Con un plan de tienda la cuota es la del plan y los módulos vienen incluidos.
  if (plan && !plan.esLegado) return <Navigate to="/dashboard/planes" replace />

  if (loading && !data) return <><TituloAjustes>Suscripción</TituloAjustes><SectionSkeleton rows={4} /></>

  if (!data) return <div className="space-y-6">
    <TituloAjustes descripcion="No pudimos consultar tu suscripción.">Suscripción</TituloAjustes>
    <Grupo><Fila titulo="Reintentar" tono="accion" onClick={() => void refetch().catch(() => {})} /></Grupo>
  </div>

  const descuento = descuentoAnualEfectivo(data.suscripcionBase?.descuentoAnual ?? 0)
  // La configuración comercial es la fuente vigente; `precioBaseMensual` es
  // sólo el snapshot de la última factura y puede conservar un precio anterior.
  const precioBase = Number(data.suscripcionBase?.precioMensual ?? data.cotizacionProximaFactura?.montoBaseMensual ?? data.precioBaseMensual ?? 0)
  const sinSuscripcion = data.sinSuscripcion || !data.suscripcionId
  const cancelacionProgramada = !!data.fechaCancelacion && new Date(data.fechaCancelacion) > new Date()
  const necesitaCheckout = sinSuscripcion || data.estado === 'trial' || data.estado === 'pago_pendiente' || data.estado === 'suspendida' || data.estado === 'cancelada'
  // La cobertura de una cuota anticipada comienza cuando termina la actual.
  const puedeRenovarAnticipadamente = data.estado === 'activa' && !sinSuscripcion && !cancelacionProgramada && !!data.fechaProximoCobro
  const puedeCancelar = !sinSuscripcion && !cancelacionProgramada && !necesitaCheckout
  // `montoTotalMensual` es el snapshot de la última factura. Para una cuenta
  // que todavía no pagó (por ejemplo, una migrada desde el modelo anterior),
  // el importe vigente se arma con los entitlements activos para que el primer
  // checkout muestre exactamente lo que el backend va a cobrar.
  const modulosMensuales = modulosPagos.reduce((total, modulo) => total + Number(modulo.precioMensualCongelado ?? modulo.precioMensual), 0)
  const totalMensual = Number(data.cotizacionProximaFactura?.montoTotalMensual ?? (precioBase + modulosMensuales))
  const enCiclo = (mensual: number, c: Ciclo) => c === 'anual' ? precioAnual(mensual, descuento) : mensual
  const tieneAvisos = modulosPagos.some((modulo) => modulo.codigo === 'avisos_automaticos_whatsapp' && modulo.estado === 'activo')
  const cicloActual: Ciclo = data.ciclo === 'anual' ? 'anual' : 'mensual'
  const porCiclo = cicloActual === 'anual' ? 'año' : 'mes'
  const esTrial = data.estado === 'trial'
  const accionPago = sinSuscripcion || esTrial ? 'Activar suscripción'
    : data.estado === 'pago_pendiente' ? 'Pagar ahora'
    : necesitaCheckout ? 'Reactivar suscripción'
    : 'Pagar próxima cuota'

  const iniciarCheckout = async () => {
    const token = useAuthStore.getState().token
    if (!token) return
    if (usarOtroTelefono && otroTelefono.replace(/\D/g, '').length < 8) {
      toast.error('Ingresá un número de WhatsApp válido')
      return
    }
    setProcesando('checkout')
    try {
      const respuesta = await suscripcionApi.enviarPagoLinkWhatsapp(token, ciclo, {
        ...(packId ? { packId } : {}),
        ...(usarOtroTelefono ? { telefonoDestino: otroTelefono } : {}),
      })
      toast.success(`Te enviamos el link de pago a WhatsApp (${respuesta.data.telefono})`)
      setPantalla(null)
    } catch (error) { toast.error(error instanceof Error && error.message ? error.message : 'No se pudo enviar el link de pago') }
    finally { setProcesando(null) }
  }
  const cancelar = async () => {
    const token = useAuthStore.getState().token
    if (!token) return
    setProcesando('cancelar')
    try { toast.success((await suscripcionApi.cancelar(token)).message); setConfirmarBaja(false); await refetch() }
    catch (error) { toast.error(error instanceof Error && error.message ? error.message : 'No se pudo programar la baja') }
    finally { setProcesando(null) }
  }
  const reactivar = async () => {
    const token = useAuthStore.getState().token
    if (!token) return
    setProcesando('reactivar')
    try { toast.success((await suscripcionApi.reactivar(token)).message); await refetch() }
    catch (error) { toast.error(error instanceof Error && error.message ? error.message : 'No se pudo reactivar la suscripción') }
    finally { setProcesando(null) }
  }

  return <div className="space-y-8">
    <TituloAjustes>Suscripción</TituloAjustes>

    <Tarjeta data={data} total={enCiclo(totalMensual, cicloActual)} porCiclo={porCiclo} necesitaCheckout={necesitaCheckout} />

    <Aviso data={data} />

    {necesitaCheckout && <BotonPrincipal onClick={() => setPantalla('pagar')}>{accionPago}</BotonPrincipal>}

    <Grupo titulo="Qué pagás" pie={cicloActual === 'anual' && descuento > 0 ? `Pagás por año y ahorrás ${descuento}%.` : undefined}>
      <Fila titulo={data.suscripcionBase?.nombre ?? 'Piru'} detalle={modulosPagos.length > 0 ? 'Base' : undefined} valor={fmtARS(enCiclo(precioBase, cicloActual))} />
      {modulosPagos.map((modulo) => (
        <Fila
          key={modulo.codigo}
          titulo={modulo.nombre}
          detalle={modulo.estado === 'cancelacion_programada' ? `Se da de baja el ${fmtFecha(modulo.vigenteHasta) ?? 'final del período'}` : undefined}
          valor={fmtARS(enCiclo(Number(modulo.precioMensualCongelado ?? modulo.precioMensual), cicloActual))}
        />
      ))}
      {modulosPagos.length > 0 && <Fila titulo={<span className="font-semibold">Total</span>} valor={<span className="font-semibold text-foreground">{fmtARS(enCiclo(totalMensual, cicloActual))} / {porCiclo}</span>} />}
    </Grupo>

    <Grupo>
      {puedeRenovarAnticipadamente && <Fila icono={CreditCard} color="bg-brand" titulo="Pagar próxima cuota" detalle="Se suma al final de tu cobertura, sin perder días." onClick={() => setPantalla('pagar')} />}
      <Fila icono={ReceiptText} color="bg-zinc-500" titulo="Comprobantes" valor={!cargandoPagos && pagos.length > 0 ? pagos.length : undefined} onClick={() => setPantalla('comprobantes')} />
    </Grupo>

    {cancelacionProgramada
      ? <Grupo pie="Seguís con Piru sin cortes y se cancela la baja programada.">
          <Fila titulo={procesando === 'reactivar' ? 'Guardando…' : 'Continuar suscripción'} tono="accion" centrado disabled={!!procesando} onClick={() => void reactivar()} />
        </Grupo>
      : puedeCancelar && <Grupo pie="Conservás el servicio hasta el final del período que ya pagaste.">
          <Fila titulo="Cancelar suscripción" tono="peligro" centrado onClick={() => setConfirmarBaja(true)} />
        </Grupo>}

    {pantalla === 'pagar' && <SettingsDetail onBack={() => setPantalla(null)}>
      <Pagar
        titulo={accionPago}
        renovacion={puedeRenovarAnticipadamente}
        ciclo={ciclo} onCiclo={setCiclo}
        totalMensual={totalMensual} descuento={descuento}
        packs={tieneAvisos ? packs : []} packId={packId} onPackId={setPackId}
        telefonoCuenta={data.telefonoPago} usarOtroTelefono={usarOtroTelefono} onUsarOtroTelefono={setUsarOtroTelefono}
        otroTelefono={otroTelefono} onOtroTelefono={setOtroTelefono}
        enviando={procesando === 'checkout'} onEnviar={() => void iniciarCheckout()}
      />
    </SettingsDetail>}

    {pantalla === 'comprobantes' && <SettingsDetail onBack={() => setPantalla(null)}>
      <Comprobantes pagos={pagos} cargando={cargandoPagos} error={errorPagos} onReintentar={() => void cargarPagos()} />
    </SettingsDetail>}

    <Dialog open={confirmarBaja} onOpenChange={open => !procesando && setConfirmarBaja(open)}><DialogContent><DialogHeader><DialogTitle>¿Cancelar la suscripción?</DialogTitle><DialogDescription>Vas a conservar el servicio hasta el final del período ya pagado. Después se deshabilitan las herramientas del negocio. Tus datos quedan guardados.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={!!procesando} onClick={() => setConfirmarBaja(false)}>Seguir con Piru</Button><Button variant="destructive" disabled={!!procesando} onClick={() => void cancelar()}>{procesando ? 'Guardando…' : 'Cancelar suscripción'}</Button></DialogFooter></DialogContent></Dialog>
  </div>
}

/** Tarjeta principal: nombre, cuánto pagás y en qué estado está. */
function Tarjeta({ data, total, porCiclo, necesitaCheckout }: { data: Suscripcion; total: number; porCiclo: string; necesitaCheckout: boolean }) {
  const esTrial = data.estado === 'trial'
  const fecha = esTrial ? fmtFecha(data.trialFin ?? data.fechaProximoCobro) : fmtFecha(data.fechaProximoCobro)
  const cuando = esTrial
    ? fecha && `Gratis hasta el ${fecha}`
    : data.estado === 'pago_pendiente' && data.graciaHasta
      ? `Tenés hasta el ${fmtFecha(data.graciaHasta)}`
      : fecha && `Próximo pago: ${fecha}`
  return <div className="rounded-2xl bg-card px-6 py-7 text-center shadow-[0_0_0_0.5px_rgb(0_0_0/0.08)] dark:shadow-none">
    <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-[14px] bg-gradient-to-b from-orange-400 to-brand text-white shadow-sm"><Sparkles className="size-7" /></span>
    <p className="mt-3 text-[17px] font-semibold text-foreground">{data.suscripcionBase?.nombre ?? 'Suscripción Piru'}</p>
    <p className="mt-1 text-[34px] font-bold leading-tight tracking-tight text-foreground tabular-nums">
      {fmtARS(total)}<span className="text-[17px] font-normal tracking-normal text-muted-foreground"> / {porCiclo}</span>
    </p>
    <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[13px] font-medium text-foreground">
      <span aria-hidden className={cn('size-2 rounded-full', necesitaCheckout ? 'bg-amber-500' : 'bg-green-500')} />
      {ESTADOS_SUSCRIPCION[data.estado ?? ''] ?? 'Sin activar'}
    </p>
    {cuando && <p className="mt-2 text-[13px] text-muted-foreground">{cuando}</p>}
  </div>
}

function Aviso({ data }: { data: Suscripcion }) {
  const renovacion = renovacionProxima(data)
  let mensaje: string | null = null
  if (data.fechaCancelacion && new Date(data.fechaCancelacion) > new Date()) mensaje = `La baja está programada para el ${fmtFecha(data.fechaCancelacion)}. Hasta entonces seguís usando Piru.`
  else if (data.estado === 'suspendida') mensaje = 'Tu suscripción está suspendida por falta de pago. Reactivala para volver a operar.'
  else if (data.estado === 'pago_pendiente') mensaje = data.graciaHasta ? `Tu pago está pendiente. Tenés hasta el ${fmtFecha(data.graciaHasta)} para regularizarlo.` : 'Tu pago está pendiente.'
  else if (data.estado === 'cancelada') mensaje = 'Tus datos siguen guardados. Reactivá tu suscripción para volver a operar.'
  else if (renovacion && data.estado === 'activa') mensaje = renovacion.diasRestantes <= 0 ? 'Tu suscripción se renueva hoy.' : `Tu suscripción se renueva en ${renovacion.diasRestantes} ${renovacion.diasRestantes === 1 ? 'día' : 'días'}.`
  if (!mensaje) return null
  return <div role="status" className="flex items-start gap-3 rounded-xl bg-amber-500/10 px-4 py-3 text-[15px] leading-snug text-foreground">
    <AlertTriangle aria-hidden className="mt-0.5 size-[18px] shrink-0 text-amber-500" />{mensaje}
  </div>
}

function BotonPrincipal({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[17px] font-semibold text-white transition-opacity hover:opacity-90 active:opacity-80 disabled:opacity-50"
  >{children}</button>
}

/** Pagar: período, pack de avisos opcional y a qué WhatsApp mandamos el link de Mercado Pago. */
function Pagar({
  titulo, renovacion, ciclo, onCiclo, totalMensual, descuento, packs, packId, onPackId,
  telefonoCuenta, usarOtroTelefono, onUsarOtroTelefono, otroTelefono, onOtroTelefono, enviando, onEnviar,
}: {
  titulo: string; renovacion: boolean; ciclo: Ciclo; onCiclo: (c: Ciclo) => void; totalMensual: number; descuento: number
  packs: PackRecarga[]; packId: number | null; onPackId: (id: number | null) => void
  telefonoCuenta?: string | null; usarOtroTelefono: boolean; onUsarOtroTelefono: (v: boolean) => void
  otroTelefono: string; onOtroTelefono: (v: string) => void; enviando: boolean; onEnviar: () => void
}) {
  const anual = precioAnual(totalMensual, descuento)
  const pack = packs.find((p) => p.id === packId)
  const total = (ciclo === 'anual' ? anual : totalMensual) + Number(pack?.precio ?? 0)
  return <div className="space-y-8">
    <TituloAjustes descripcion={renovacion ? 'Se suma al final de tu cobertura actual, sin perder días.' : 'Te mandamos el link de Mercado Pago por WhatsApp.'}>{titulo}</TituloAjustes>

    <Grupo titulo="Período">
      <Fila titulo="Mensual" valor={fmtARS(totalMensual)} marcada={ciclo === 'mensual'} onClick={() => onCiclo('mensual')} />
      <Fila
        titulo="Anual"
        detalle={descuento > 0 ? `Ahorrás ${descuento}% · ${fmtARS(anual / 12)} por mes` : undefined}
        valor={fmtARS(anual)}
        marcada={ciclo === 'anual'}
        onClick={() => onCiclo('anual')}
      />
    </Grupo>

    {packs.length > 0 && <Grupo titulo="Sumar avisos" pie="El pack se acredita junto con la suscripción, en el mismo pago.">
      <Fila titulo="Sin avisos" marcada={packId == null} onClick={() => onPackId(null)} />
      {packs.map((p) => <Fila key={p.id} titulo={`${p.cantidad.toLocaleString('es-AR')} avisos`} valor={`+ ${fmtARS(p.precio)}`} marcada={packId === p.id} onClick={() => onPackId(p.id)} />)}
    </Grupo>}

    <Grupo titulo="Mandar el link a" pie={usarOtroTelefono ? 'Ese número se usa sólo para este link; no cambia tu cuenta.' : undefined}>
      <Fila titulo="Mi WhatsApp" valor={telefonoCuenta || 'Sin número'} marcada={!usarOtroTelefono} disabled={!telefonoCuenta} onClick={() => onUsarOtroTelefono(false)} />
      <Fila titulo="Otro número" marcada={usarOtroTelefono} onClick={() => onUsarOtroTelefono(true)} />
      {usarOtroTelefono && <div className="pl-4">
        <div data-cuerpo className="border-border/70 py-1.5 pr-4">
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-label="Otro número de WhatsApp"
            value={otroTelefono}
            onChange={(event) => onOtroTelefono(event.target.value)}
            placeholder="Ej. 5491123456789"
            className="h-10 w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground/70"
          />
        </div>
      </div>}
    </Grupo>

    <BotonPrincipal disabled={enviando} onClick={onEnviar}>
      {enviando && <Loader2 className="size-5 animate-spin" />}Enviar link de {fmtARS(total)}
    </BotonPrincipal>
  </div>
}

function Comprobantes({ pagos, cargando, error, onReintentar }: { pagos: PagoSuscripcionResumen[]; cargando: boolean; error: boolean; onReintentar: () => void }) {
  return <div className="space-y-8">
    <TituloAjustes>Comprobantes</TituloAjustes>
    {cargando ? <SectionSkeleton rows={3} />
      : error ? <Grupo pie="No pudimos cargar el historial."><Fila titulo="Reintentar" tono="accion" onClick={onReintentar} /></Grupo>
      : pagos.length === 0 ? <Grupo><Fila titulo={<span className="text-muted-foreground">Todavía no hay pagos</span>} /></Grupo>
      : <Grupo>
          {[...pagos].reverse().map((pago) => (
            <Fila
              key={pago.id}
              titulo={pago.estado === 'paid' ? 'Pago acreditado' : pago.estado === 'pending' ? 'Pago pendiente' : `Pago ${pago.estado}`}
              detalle={`${fmtFecha(pago.paidAt ?? pago.createdAt) ?? 'Sin fecha'} · ${pago.ciclo === 'anual' ? 'Anual' : 'Mensual'}`}
              valor={<span className="text-foreground tabular-nums">{fmtARS(pago.montoTotal ?? pago.monto)}</span>}
            />
          ))}
        </Grupo>}
  </div>
}
