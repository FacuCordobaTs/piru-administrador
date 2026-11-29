import { useCallback, useState, useEffect } from 'react'
import {
  Armchair,
  Banknote,
  CreditCard,
  Copy,
  Download,
  HandCoins,
  Loader2,
  Landmark,
  MapPin,
  Phone,
  ShoppingBag,
  Smartphone,
  StickyNote,
  Truck,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { PosCajasQrSection } from '@/components/PosCajasQrSection'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { descargarDirectorioPos } from '@/lib/directorioClientesPos'
import { descargarCatalogoPos, consultarEstadoCatalogoLocal } from '@/lib/catalogoLocalPos'
import { getPosConfig, POS_METODOS_ORDER, POS_TIPOS_ORDER, setPosConfig, type PosConfig, type PosMetodoPago, type PosTipo } from '@/lib/posConfig'

const TIPOS_POS: Array<{ id: PosTipo; label: string; icon: typeof Truck }> = [
  { id: 'delivery', label: 'Delivery', icon: Truck },
  { id: 'mesa', label: 'Mesa', icon: Armchair },
  { id: 'takeaway', label: 'Takeaway', icon: ShoppingBag },
]

const METODOS_POS: Array<{ id: PosMetodoPago; label: string; icon: typeof Banknote }> = [
  { id: 'cash', label: 'Efectivo', icon: Banknote },
  { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
  { id: 'manual_transfer', label: 'Transferencia', icon: Landmark },
  { id: 'mercadopago', label: 'Mercado Pago', icon: Smartphone },
]

function FilaConfig({
  icon: Icon,
  label,
  descripcion,
  checked,
  disabled,
  onCheckedChange,
}: {
  icon: typeof Truck
  label: string
  descripcion?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3 rounded-2xl border p-3.5', checked ? 'border-border' : 'border-border/60 bg-muted/30', disabled && 'opacity-60')}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{label}</p>
          {descripcion && <p className="mt-0.5 text-xs text-muted-foreground">{descripcion}</p>}
        </div>
      </div>
      <Switch aria-label={label} size="sm" checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
    </div>
  )
}

/**
 * Formulario de la configuración local del POS. Lo comparten este diálogo y la pantalla Punto de venta,
 * que lo muestra dentro de su propia vista: no debe haber otra copia, o las opciones nuevas no llegan a ese camino.
 */
export function PosConfigForm({ onSaved, enPagina = false }: { onSaved: () => void; enPagina?: boolean }) {
  const [config, setConfig] = useState<PosConfig>(getPosConfig)
  const restauranteId = useAuthStore(s => s.restaurante?.id)
  const token = useAuthStore(s => s.token)
  const [descargando, setDescargando] = useState(false)
  const [descargado, setDescargado] = useState(false)
  const [descargandoCatalogo, setDescargandoCatalogo] = useState(false)
  const [descargadoCatalogo, setDescargadoCatalogo] = useState(false)
  const [estadoLocal, setEstadoLocal] = useState<{ syncedAt: string | null; productosCount: number; categoriasCount: number }>({
    syncedAt: null,
    productosCount: 0,
    categoriasCount: 0,
  })

  useEffect(() => {
    if (restauranteId != null) {
      void consultarEstadoCatalogoLocal(restauranteId).then(setEstadoLocal)
    }
  }, [restauranteId])

  const descargarClientes = async () => {
    if (restauranteId == null || !token || descargando) return
    setDescargando(true)
    setDescargado(false)
    try {
      await descargarDirectorioPos(restauranteId)
      setDescargado(true)
      toast.success('Clientes guardados en este dispositivo para usar sin conexión')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron descargar los clientes. Intentá nuevamente.')
    } finally {
      setDescargando(false)
    }
  }

  const descargarCatalogo = async () => {
    if (restauranteId == null || !token || descargandoCatalogo) return
    setDescargandoCatalogo(true)
    setDescargadoCatalogo(false)
    try {
      const res = await descargarCatalogoPos(restauranteId)
      setDescargadoCatalogo(true)
      setEstadoLocal(res)
      toast.success('Catálogo de productos guardado en este dispositivo para usar sin conexión')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo descargar el catálogo. Intentá nuevamente.')
    } finally {
      setDescargandoCatalogo(false)
    }
  }

  const descargarTodo = async () => {
    if (restauranteId == null || !token || descargando || descargandoCatalogo) return
    setDescargandoCatalogo(true)
    setDescargando(true)
    try {
      const res = await descargarCatalogoPos(restauranteId)
      await descargarDirectorioPos(restauranteId)
      setDescargadoCatalogo(true)
      setDescargado(true)
      setEstadoLocal(res)
      toast.success('Catálogo y clientes guardados para operar sin conexión')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al descargar datos sin conexión.')
    } finally {
      setDescargandoCatalogo(false)
      setDescargando(false)
    }
  }

  const toggleTipo = (tipo: PosTipo) => {
    setConfig((prev) => {
      const quedan = POS_TIPOS_ORDER.some((t) => t !== tipo && prev.tipos[t])
      if (prev.tipos[tipo] && !quedan) {
        toast.error('Dejá al menos un tipo de pedido activo')
        return prev
      }
      const activo = !prev.tipos[tipo]
      return {
        ...prev,
        tipos: { ...prev.tipos, [tipo]: activo },
        camposCliente: {
          ...prev.camposCliente,
          direccion: tipo === 'delivery' && !activo ? false : prev.camposCliente.direccion,
        },
      }
    })
  }

  const toggleMetodoPago = (id: PosMetodoPago) => {
    setConfig((prev) => {
      const quedan = POS_METODOS_ORDER.some((m) => m !== id && prev.metodosPago[m])
      if (prev.metodosPago[id] && !quedan) {
        toast.error('Dejá al menos un método de pago activo')
        return prev
      }
      return { ...prev, metodosPago: { ...prev.metodosPago, [id]: !prev.metodosPago[id] } }
    })
  }

  // La caja de Mercado Pago de este dispositivo se guarda con el resto de la configuración local.
  const elegirCajaMpQr = useCallback((cajaId: number | null) => {
    setConfig((prev) => (prev.cajaMpQrId === cajaId ? prev : { ...prev, cajaMpQrId: cajaId }))
  }, [])

  const toggleCampo = (campo: keyof PosConfig['camposCliente']) => {
    setConfig((prev) => ({ ...prev, camposCliente: { ...prev.camposCliente, [campo]: !prev.camposCliente[campo] } }))
  }

  const guardar = () => {
    setPosConfig(config)
    toast.success('Configuración del punto de venta guardada')
    onSaved()
  }

  return (
    <div className={enPagina ? 'space-y-5' : 'max-h-[70vh] space-y-5 overflow-y-auto pr-1'}>
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Dónde se arman los pedidos en esta compu</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            { aparte: false, titulo: 'En Pedidos', texto: '"Nuevo pedido" abre el POS en una ventana sobre la lista de pedidos.' },
            { aparte: true, titulo: 'En Punto de venta', texto: 'El POS queda fijo en su propia pantalla; Pedidos sólo muestra y despacha.' },
          ]).map((opcion) => (
            <button
              key={opcion.titulo}
              type="button"
              aria-pressed={config.posEnPaginaAparte === opcion.aparte}
              onClick={() => setConfig((prev) => ({ ...prev, posEnPaginaAparte: opcion.aparte }))}
              className={`rounded-xl border p-3 text-left transition-colors ${config.posEnPaginaAparte === opcion.aparte ? 'border-[#FF7A00] bg-[#FF7A00]/10' : 'border-border hover:bg-muted/50'}`}
            >
              <p className="text-sm font-semibold text-foreground">{opcion.titulo}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{opcion.texto}</p>
            </button>
          ))}
        </div>
      </div>
      <FilaConfig
        icon={ShoppingBag}
        label="Sólo productos del evento"
        descripcion="Al seleccionar un evento, oculta los productos del catálogo web y muestra sólo los asignados a ese evento."
        checked={config.soloProductosEvento}
        onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, soloProductosEvento: checked }))}
      />
      <FilaConfig
        icon={Copy}
        label="Imprimir cada comanda dos veces"
        descripcion="Dos copias iguales: una para el cliente y otra para el local. Incluye impresión automática y reimpresiones en este dispositivo."
        checked={config.imprimirComandaDosVeces}
        onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, imprimirComandaDosVeces: checked }))}
      />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tipos de pedido</p>
        <div className="mt-2 space-y-2">
          {TIPOS_POS.map((t) => <FilaConfig key={t.id} icon={t.icon} label={t.label} checked={config.tipos[t.id]} onCheckedChange={() => toggleTipo(t.id)} />)}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Métodos de pago</p>
        <div className="mt-2 space-y-2">
          {METODOS_POS.map((m) => <FilaConfig key={m.id} icon={m.icon} label={m.label} checked={config.metodosPago[m.id]} onCheckedChange={() => toggleMetodoPago(m.id)} />)}
          <FilaConfig
            icon={HandCoins}
            label="Confirmar cobros manualmente"
            descripcion="Con Mercado Pago se abre el cobro con el QR de la caja y se espera la confirmación del pago. Efectivo, tarjeta y transferencia se anotan directamente."
            checked={config.confirmarCobrosManualmente}
            onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, confirmarCobrosManualmente: checked }))}
          />
          {config.confirmarCobrosManualmente && config.metodosPago.mercadopago && (
            <PosCajasQrSection cajaElegidaId={config.cajaMpQrId} onElegir={elegirCajaMpQr} antesDeConectar={() => setPosConfig(config)} />
          )}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datos del cliente</p>
        <div className="mt-2 space-y-2">
          <FilaConfig icon={User} label="Nombre" checked={config.camposCliente.nombre} onCheckedChange={() => toggleCampo('nombre')} />
          <FilaConfig icon={Phone} label="Celular" checked={config.camposCliente.telefono} onCheckedChange={() => toggleCampo('telefono')} />
          <FilaConfig icon={MapPin} label="Dirección" descripcion="Requiere el tipo de pedido Delivery" checked={config.camposCliente.direccion} disabled={!config.tipos.delivery} onCheckedChange={() => toggleCampo('direccion')} />
        </div>
      </div>
      <FilaConfig icon={StickyNote} label="Nota" checked={config.notas} onCheckedChange={() => setConfig((prev) => ({ ...prev, notas: !prev.notas }))} />
      <div className="space-y-4 rounded-2xl border p-3.5">
        <div>
          <p className="text-sm font-medium">Datos para usar sin conexión</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Descargá el catálogo de productos y tus clientes para tomar pedidos y comisionar ventas aunque se corte internet.
            Las ventas se imprimen por la comanda local y se sincronizan automáticamente al volver la red.
          </p>
        </div>

        <Button
          type="button"
          variant="default"
          className="h-auto w-full whitespace-normal bg-[#FF7A00] hover:bg-[#E66E00] text-white font-medium py-2.5"
          disabled={descargando || descargandoCatalogo || restauranteId == null || !token}
          onClick={descargarTodo}
        >
          {descargando || descargandoCatalogo ? <Loader2 className="h-4 w-4 shrink-0 animate-spin mr-2" /> : <Download className="h-4 w-4 shrink-0 mr-2" />}
          {descargando || descargandoCatalogo ? 'Descargando datos completos…' : 'Descargar todo (catálogo + clientes)'}
        </Button>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto w-full whitespace-normal text-xs py-2"
            disabled={descargandoCatalogo || restauranteId == null || !token}
            onClick={descargarCatalogo}
          >
            {descargandoCatalogo ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin mr-1.5" /> : <ShoppingBag className="h-3.5 w-3.5 shrink-0 mr-1.5" />}
            {descargandoCatalogo ? 'Descargando productos…' : 'Solo productos'}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto w-full whitespace-normal text-xs py-2"
            disabled={descargando || restauranteId == null || !token}
            onClick={descargarClientes}
          >
            {descargando ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin mr-1.5" /> : <User className="h-3.5 w-3.5 shrink-0 mr-1.5" />}
            {descargando ? 'Descargando clientes…' : 'Solo clientes'}
          </Button>
        </div>

        <div className="text-xs text-muted-foreground space-y-1 border-t pt-2.5">
          {estadoLocal.productosCount > 0 ? (
            <p className="text-foreground/80 font-medium">
              ✓ {estadoLocal.productosCount} producto{estadoLocal.productosCount === 1 ? '' : 's'} guardado{estadoLocal.productosCount === 1 ? '' : 's'} en este dispositivo
              {estadoLocal.syncedAt ? ` (${new Date(estadoLocal.syncedAt).toLocaleDateString('es-AR', { hour: '2-digit', minute: '2-digit' })})` : ''}.
            </p>
          ) : (
            <p>No hay copia de productos guardada en este dispositivo.</p>
          )}
          {descargadoCatalogo && (
            <p className="text-foreground/80 font-medium">✓ Catálogo actualizado en este dispositivo.</p>
          )}
          {descargado && (
            <p className="text-foreground/80 font-medium">✓ Copia de clientes guardada en este dispositivo.</p>
          )}
        </div>
      </div>
      <DialogFooter className="gap-2 sm:gap-2">
        {!enPagina && <Button variant="outline" onClick={onSaved}>Cancelar</Button>}
        <Button onClick={guardar}>{enPagina ? 'Guardar cambios' : 'Guardar'}</Button>
      </DialogFooter>
    </div>
  )
}

/** Configuración local del POS, compartida por Módulos y el flujo de venta. */
export function PosConfigDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Configurar punto de venta</DialogTitle>
          <DialogDescription>Elegí qué datos y opciones se cargan al anotar un pedido. La configuración se guarda en este dispositivo.</DialogDescription>
        </DialogHeader>
        {open && <PosConfigForm onSaved={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}
