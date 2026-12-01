import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MessageCircle, RefreshCw, ShieldCheck, Smartphone, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  whatsappVinculadoApi,
  type EstadoSesionVinculada,
  type EstadoWhatsappVinculado,
  type LineaWhatsappVinculado,
} from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { ConfirmDialog } from '../components/ConfirmDialog'

/**
 * WhatsApp del local vinculado como dispositivo (como WhatsApp Web). Sólo para locales sin avisos
 * automáticos. Sirve para dos cosas: confirmar que el cliente mandó su pedido (y tomar su número
 * sin pedírselo en el checkout) y mandar solas las tandas de recompra con un tope diario.
 *
 * Con sucursales, cada número al que la tienda manda pedidos (el del local y el de cada sucursal con
 * WhatsApp propio) se vincula aparte: una tarjeta por línea.
 */
export default function WhatsAppVinculado() {
  const token = useAuthStore((s) => s.token)
  const [estado, setEstado] = useState<EstadoWhatsappVinculado | null>(null)
  const [error, setError] = useState('')
  const [pidiendo, setPidiendo] = useState<number | null>(null)
  const [confirmarDesvincular, setConfirmarDesvincular] = useState<LineaWhatsappVinculado | null>(null)

  const leer = useCallback(async () => {
    if (!token) return
    try {
      const res = await whatsappVinculadoApi.estado(token)
      setEstado(res.data)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos leer el estado de tu WhatsApp.')
    }
  }, [token])

  useEffect(() => {
    void leer()
  }, [leer])

  const lineas = estado ? lineasDe(estado) : []
  const varias = lineas.length > 1

  // Mientras se espera el escaneo, el código rota cada ~20 segundos.
  const esperando = lineas.some((l) => l.estado === 'esperando_qr' || l.estado === 'preparando')
  useEffect(() => {
    if (!esperando) return
    const t = window.setInterval(() => void leer(), 3000)
    return () => clearInterval(t)
  }, [esperando, leer])

  const vincular = async (sucursalId: number) => {
    if (!token) return
    setPidiendo(sucursalId)
    try {
      const res = await whatsappVinculadoApi.vincular(token, sucursalId)
      setEstado(res.data)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No pudimos generar el código.')
    } finally {
      setPidiendo(null)
    }
  }

  const desvincular = async (sucursalId: number) => {
    if (!token) return
    try {
      const res = await whatsappVinculadoApi.desvincular(token, sucursalId)
      setEstado(res.data)
      toast.success('Desvinculamos ese WhatsApp')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No pudimos desvincular tu WhatsApp.')
    }
  }

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp del local</h1>
        <p className="text-sm text-muted-foreground">
          {varias
            ? 'Vinculá cada WhatsApp donde te llegan pedidos: el del local y el de cada sucursal que tiene uno propio. Es como abrir WhatsApp Web; los celulares siguen andando como siempre.'
            : 'Vinculá el WhatsApp donde te llegan los pedidos, igual que cuando abrís WhatsApp Web. Tu celular sigue andando como siempre.'}
        </p>
      </header>

      {error && <div role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm">{error}</div>}

      {!estado ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : !estado.aplica ? (
        <p className="rounded-2xl bg-muted/60 p-5 text-sm">
          Tu local tiene los <b>avisos automáticos</b> de WhatsApp: los pedidos y las tandas ya salen por ahí, así que no hace falta vincular nada.
        </p>
      ) : !estado.disponible ? (
        <p className="rounded-2xl bg-muted/60 p-5 text-sm">Esta función todavía no está disponible. Escribinos y te avisamos cuando esté.</p>
      ) : varias ? (
        <div className="space-y-4">
          {lineas.map((linea) => (
            <Linea
              key={linea.sucursalId}
              linea={linea}
              pidiendo={pidiendo === linea.sucursalId}
              otraEsperando={esperando && linea.estado !== 'esperando_qr' && linea.estado !== 'preparando'}
              onVincular={() => vincular(linea.sucursalId)}
              onDesvincular={() => setConfirmarDesvincular(linea)}
            />
          ))}
        </div>
      ) : lineas[0].estado === 'conectado' || lineas[0].estado === 'desconectado' ? (
        <Conectado estado={lineas[0]} onDesvincular={() => setConfirmarDesvincular(lineas[0])} />
      ) : (
        <Vincular estado={lineas[0]} pidiendo={pidiendo === lineas[0].sucursalId} onVincular={() => vincular(lineas[0].sucursalId)} />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Para qué lo usamos</h2>
        <ul className="space-y-3 text-sm">
          <li className="flex gap-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <span>
              <b>Confirmar pedidos sin pedir el celular.</b> Cuando el cliente te manda el mensaje del pedido («Pedido #123»), lo marcamos como recibido y
              guardamos su número. Así la tienda no le pregunta el celular en el checkout.
              {varias && ' Con sucursales, eso pasa sólo en las que tienen su WhatsApp vinculado; en las demás la tienda lo sigue pidiendo.'}
            </span>
          </li>
          <li className="flex gap-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <span>
              <b>Mandar solas las tandas de recompra</b>, con la foto del producto, desde tu mismo número. Salen de a una, repartidas durante el día y como mucho{' '}
              {estado?.limiteDiario ?? 30} por día{varias ? ' por cada número' : ''}, para cuidar tu WhatsApp.
            </span>
          </li>
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">
              No leemos ni guardamos tus otras conversaciones: sólo miramos si un mensaje trae el número de un pedido de tu tienda. Grupos, estados y lo que
              escribís vos quedan afuera.
            </span>
          </li>
        </ul>
      </section>

      <ConfirmDialog
        open={confirmarDesvincular != null}
        onOpenChange={(abierto) => { if (!abierto) setConfirmarDesvincular(null) }}
        titulo={varias && confirmarDesvincular ? `¿Desvincular el WhatsApp de ${confirmarDesvincular.nombre}?` : '¿Desvincular tu WhatsApp?'}
        descripcion="La tienda vuelve a pedirle el celular al cliente y las tandas que estaban saliendo solas desde ese número se frenan. Podés vincularlo de nuevo cuando quieras."
        confirmLabel="Desvincular"
        destructivo
        onConfirm={() => { if (confirmarDesvincular) void desvincular(confirmarDesvincular.sucursalId) }}
      />
    </div>
  )
}

/** Un backend anterior a las líneas por sucursal no manda `lineas`: su única sesión es la principal. */
function lineasDe(estado: EstadoWhatsappVinculado): LineaWhatsappVinculado[] {
  if (estado.lineas && estado.lineas.length > 0) return estado.lineas
  return [{ estado: estado.estado, qr: estado.qr, telefono: estado.telefono, sucursalId: 0, nombre: 'WhatsApp del local', numero: null, sucursales: [], huerfana: false }]
}

function Linea({
  linea,
  pidiendo,
  otraEsperando,
  onVincular,
  onDesvincular,
}: {
  linea: LineaWhatsappVinculado
  pidiendo: boolean
  otraEsperando: boolean
  onVincular: () => void
  onDesvincular: () => void
}) {
  const vinculada = linea.estado === 'conectado' || linea.estado === 'desconectado'
  const vinculando = linea.estado === 'esperando_qr' || linea.estado === 'preparando' || pidiendo
  const deDonde = linea.huerfana
    ? 'Esta sucursal ya no tiene WhatsApp propio: sus pedidos van al del local. Desvinculalo.'
    : linea.sucursales.length > 0
      ? `Pedidos de ${linea.sucursales.join(', ')}`
      : linea.sucursalId === 0 ? 'Pedidos sin sucursal' : ''
  return (
    <div className="space-y-4 rounded-2xl border border-border/60 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`flex size-10 items-center justify-center rounded-full ${linea.estado === 'conectado' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40' : 'bg-muted text-muted-foreground'}`}>
          <MessageCircle className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{linea.nombre}</p>
          <p className="text-sm text-muted-foreground">
            {vinculada ? `+${linea.telefono}` : linea.numero ?? 'Sin número cargado'}
            {deDonde && ` · ${deDonde}`}
          </p>
        </div>
        <Badge variant="secondary" className={linea.estado === 'conectado' ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' : ''}>
          {linea.estado === 'conectado' ? 'Conectado' : linea.estado === 'desconectado' ? 'Sin conexión' : vinculando ? 'Vinculando…' : 'Sin vincular'}
        </Badge>
      </div>
      {vinculada ? (
        <>
          {linea.estado === 'desconectado' && (
            <p className="text-sm text-muted-foreground">
              Revisá que ese celular tenga internet. Si lo sacaste desde «Dispositivos vinculados», desvinculalo acá y volvé a escanear el código.
            </p>
          )}
          <Button variant="outline" onClick={onDesvincular} className="gap-2">
            <Unlink className="size-4" />
            Desvincular
          </Button>
        </>
      ) : vinculando ? (
        <Vincular estado={linea} pidiendo={pidiendo} onVincular={onVincular} />
      ) : linea.huerfana ? null : (
        <Button onClick={onVincular} disabled={otraEsperando} className="gap-2">
          <RefreshCw className="size-4" />
          Vincular este WhatsApp
        </Button>
      )}
    </div>
  )
}

function Conectado({ estado, onDesvincular }: { estado: EstadoSesionVinculada; onDesvincular: () => void }) {
  const conectado = estado.estado === 'conectado'
  return (
    <div className="space-y-4 rounded-2xl border border-border/60 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40">
          <MessageCircle className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">+{estado.telefono}</p>
          <p className="text-sm text-muted-foreground">{conectado ? 'Vinculado y funcionando' : 'Vinculado, reconectando…'}</p>
        </div>
        <Badge variant="secondary" className={conectado ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' : ''}>
          {conectado ? 'Conectado' : 'Sin conexión'}
        </Badge>
      </div>
      {!conectado && (
        <p className="text-sm text-muted-foreground">
          Revisá que el celular tenga internet. Si lo sacaste desde «Dispositivos vinculados», desvinculalo acá y volvé a escanear el código.
        </p>
      )}
      <Button variant="outline" onClick={onDesvincular} className="gap-2">
        <Unlink className="size-4" />
        Desvincular
      </Button>
    </div>
  )
}

function Vincular({ estado, pidiendo, onVincular }: { estado: EstadoSesionVinculada; pidiendo: boolean; onVincular: () => void }) {
  const qr = estado.estado === 'esperando_qr' ? estado.qr : undefined
  return (
    <div className="grid gap-6 rounded-2xl border border-border/60 p-5 md:grid-cols-[1fr_auto]">
      <ol className="space-y-4 text-sm">
        <Paso n={1}>
          Agarrá el celular del local y abrí <b>WhatsApp</b> o <b>WhatsApp Business</b>: el número donde te llegan los pedidos.
        </Paso>
        <Paso n={2}>
          <b>Android:</b> tocá los tres puntos <b>⋮</b> arriba a la derecha y entrá en <b>Dispositivos vinculados</b>.
          <br />
          <b>iPhone:</b> tocá <b>Configuración</b> abajo a la derecha y entrá en <b>Dispositivos vinculados</b>.
        </Paso>
        <Paso n={3}>
          Tocá <b>Vincular un dispositivo</b>. Si te pide la huella o el PIN del celular, ponelo.
        </Paso>
        <Paso n={4}>Apuntá la cámara del celular al código de esta pantalla. En unos segundos aparece «Piru» en la lista y listo.</Paso>
        <li className="flex gap-3 text-muted-foreground">
          <Smartphone className="mt-0.5 size-4 shrink-0" />
          <span>Tu celular tiene que conectarse a internet al menos una vez cada 14 días para que la vinculación no se corte.</span>
        </li>
      </ol>

      <div className="flex flex-col items-center justify-center gap-3 md:w-64">
        {qr ? (
          <>
            <img src={qr} alt="Código QR para vincular WhatsApp" className="size-56 rounded-xl bg-white p-2" />
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />
              Esperando que lo escanees…
            </p>
          </>
        ) : estado.estado === 'preparando' || pidiendo ? (
          <div className="flex size-56 items-center justify-center rounded-xl bg-muted/60">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="flex size-56 flex-col items-center justify-center gap-3 rounded-xl bg-muted/60 p-4 text-center">
            <p className="text-sm text-muted-foreground">Cuando tengas el celular a mano, mostrá el código.</p>
            <Button onClick={onVincular} className="gap-2">
              <RefreshCw className="size-4" />
              Mostrar código
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function Paso({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  )
}
