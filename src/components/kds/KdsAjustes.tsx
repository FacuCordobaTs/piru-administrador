import type { ReactNode } from 'react'
import {
  Armchair, BellRing, CircleCheckBig, Clock, Eye, Flame, Hand, LayoutGrid, MessageSquareText, Moon, RotateCcw,
  Send, ShoppingBag, Sparkles, Tags, Timer, Truck, Type, User, Volume2, Wallet, type LucideIcon,
} from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Grupo, Fila, Interruptor } from '@/pages/ajustes/components/Lista'
import { cn } from '@/lib/utils'
import { COLUMNAS, tituloColumna, type ColumnaId, type KdsCategoria, type KdsConfig, type SonidoNuevo } from './kdsLib'
import { Segmentado, Stepper } from './KdsControles'
import { desbloquearSonido, sonar } from './kdsSonido'

interface Props {
  abierto: boolean
  onAbierto: (v: boolean) => void
  config: KdsConfig
  setConfig: (cambio: Partial<KdsConfig> | ((c: KdsConfig) => Partial<KdsConfig>)) => void
  categorias: KdsCategoria[]
  onRestablecer: () => void
}

/** Fila con contenido libre que respeta el separador de `Grupo` (arranca después del ícono). */
function FilaLibre({ icono: Icono, color, children }: { icono?: LucideIcon; color?: string; children: ReactNode }) {
  return (
    <div className="flex w-full items-center gap-3 pl-4 text-[15px] text-foreground">
      {Icono && (
        <span aria-hidden className={cn('grid size-[29px] shrink-0 place-items-center rounded-[7px] text-white', color ?? 'bg-zinc-400')}>
          <Icono className="size-[17px]" strokeWidth={2.1} />
        </span>
      )}
      <div data-cuerpo className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 border-border/70 py-2 pr-3.5">{children}</div>
    </div>
  )
}

function FilaInterruptor({ titulo, detalle, icono, color, checked, onChange }: {
  titulo: string
  detalle?: string
  icono: LucideIcon
  color: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <Fila
      titulo={titulo}
      detalle={detalle}
      icono={icono}
      color={color}
      extremo={<Interruptor checked={checked} onCheckedChange={onChange} aria-label={titulo} />}
    />
  )
}

const COLUMNA_ICONO: Record<ColumnaId, [LucideIcon, string]> = {
  nuevos: [BellRing, 'bg-[#007AFF]'],
  preparando: [Flame, 'bg-[#FF9500]'],
  listos: [CircleCheckBig, 'bg-[#34C759]'],
}

const SONIDOS: { valor: SonidoNuevo; nombre: string }[] = [
  { valor: 'campana', nombre: 'Campana' },
  { valor: 'doble', nombre: 'Doble timbre' },
  { valor: 'suave', nombre: 'Suave' },
]

const OCULTAR_LISTOS = [0, 2, 5, 10, 15, 30]

export function KdsAjustes({ abierto, onAbierto, config, setConfig, categorias, onRestablecer }: Props) {
  const columnasVisibles = COLUMNAS.filter((c) => config.columnas[c].visible).length
  const setColumna = (id: ColumnaId, cambio: Partial<KdsConfig['columnas'][ColumnaId]>) =>
    setConfig((c) => ({ columnas: { ...c.columnas, [id]: { ...c.columnas[id], ...cambio } } }))
  const areas = config.areas
  const alternarArea = (id: number) => setConfig((c) => {
    const actuales = c.areas ?? categorias.map((cat) => cat.id)
    const siguiente = actuales.includes(id) ? actuales.filter((x) => x !== id) : [...actuales, id]
    // Todas marcadas = "todas" (incluye las categorías que se creen después).
    return { areas: siguiente.length === categorias.length && categorias.every((cat) => siguiente.includes(cat.id)) ? null : siguiente }
  })
  const probarSonido = async (tipo: SonidoNuevo, volumen = config.volumen) => {
    if (await desbloquearSonido()) sonar(tipo, volumen)
  }

  return (
    <Sheet open={abierto} onOpenChange={onAbierto}>
      <SheetContent side="right" className="w-full gap-0 bg-[#F2F2F7] p-0 sm:max-w-[440px] dark:bg-black">
        <div className="px-5 pb-2 pt-6">
          <SheetTitle className="text-[28px] font-bold tracking-tight">Personalizar pantalla</SheetTitle>
          <SheetDescription className="mt-1 text-[15px]">
            Cada pantalla guarda lo suyo: la de la plancha y la de la barra pueden mostrar cosas distintas.
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto px-4 pb-10 pt-4">
          <Grupo titulo="Pantalla">
            <FilaLibre icono={Moon} color="bg-[#5856D6]">
              <span className="flex-1">Apariencia</span>
              <Segmentado
                etiqueta="Apariencia"
                valor={config.tema}
                onChange={(tema) => setConfig({ tema })}
                opciones={[{ valor: 'panel', etiqueta: 'Como el panel' }, { valor: 'oscuro', etiqueta: 'Oscura' }]}
              />
            </FilaLibre>
            <FilaLibre icono={Type} color="bg-[#007AFF]">
              <span className="flex-1">Texto</span>
              <Segmentado
                etiqueta="Tamaño del texto"
                valor={config.tamanoTexto}
                onChange={(tamanoTexto) => setConfig({ tamanoTexto })}
                opciones={[
                  { valor: 'chico', etiqueta: <span className="text-[11px]">A</span>, titulo: 'Chico' },
                  { valor: 'normal', etiqueta: <span className="text-[13px]">A</span>, titulo: 'Normal' },
                  { valor: 'grande', etiqueta: <span className="text-[16px]">A</span>, titulo: 'Grande' },
                  { valor: 'enorme', etiqueta: <span className="text-[19px] leading-none">A</span>, titulo: 'Enorme' },
                ]}
              />
            </FilaLibre>
            <FilaLibre icono={LayoutGrid} color="bg-[#8E8E93]">
              <span className="flex-1">Densidad</span>
              <Segmentado
                etiqueta="Densidad"
                valor={config.densidad}
                onChange={(densidad) => setConfig({ densidad })}
                opciones={[{ valor: 'comoda', etiqueta: 'Cómoda' }, { valor: 'compacta', etiqueta: 'Compacta' }]}
              />
            </FilaLibre>
          </Grupo>

          <Grupo titulo="Columnas" pie="Cambiales el nombre a tu manera. Si ocultás una, sus pedidos no se ven en esta pantalla.">
            {COLUMNAS.map((id) => {
              const [Icono, color] = COLUMNA_ICONO[id]
              const col = config.columnas[id]
              return (
                <FilaLibre key={id} icono={Icono} color={color}>
                  <input
                    value={col.titulo}
                    maxLength={30}
                    placeholder={tituloColumna(config, id)}
                    aria-label={`Nombre de la columna ${tituloColumna(config, id)}`}
                    onChange={(e) => setConfig((c) => ({ columnas: { ...c.columnas, [id]: { ...c.columnas[id], titulo: e.target.value } } }))}
                    className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                  />
                  <Interruptor
                    checked={col.visible}
                    disabled={col.visible && columnasVisibles === 1}
                    onCheckedChange={(visible) => setColumna(id, { visible })}
                    aria-label={`Mostrar ${tituloColumna(config, id)}`}
                  />
                </FilaLibre>
              )
            })}
            <Fila titulo="Más antiguos primero" icono={Clock} color="bg-[#FF9500]" marcada={config.orden === 'antiguos'} onClick={() => setConfig({ orden: 'antiguos' })} />
            <Fila titulo="Más nuevos primero" icono={Sparkles} color="bg-[#AF52DE]" marcada={config.orden === 'recientes'} onClick={() => setConfig({ orden: 'recientes' })} />
          </Grupo>

          <Grupo titulo="Tiempos" pie="Desde que entra el pedido. El cronómetro pasa de verde a naranja y después a rojo, y los demorados se marcan en su columna.">
            <FilaLibre icono={Timer} color="bg-[#FF9500]">
              <span className="flex-1">Atención desde</span>
              <Stepper etiqueta="minutos de atención" valor={config.tiempos.atentoMin} min={1} max={config.tiempos.demoradoMin - 1} sufijo=" min"
                onChange={(atentoMin) => setConfig((c) => ({ tiempos: { ...c.tiempos, atentoMin } }))} />
            </FilaLibre>
            <FilaLibre icono={Timer} color="bg-[#FF3B30]">
              <span className="flex-1">Demorado desde</span>
              <Stepper etiqueta="minutos de demora" valor={config.tiempos.demoradoMin} min={config.tiempos.atentoMin + 1} max={180} sufijo=" min"
                onChange={(demoradoMin) => setConfig((c) => ({ tiempos: { ...c.tiempos, demoradoMin } }))} />
            </FilaLibre>
          </Grupo>

          <Grupo titulo="Pedidos que muestra">
            <FilaInterruptor titulo="Delivery" icono={Truck} color="bg-[#AF52DE]" checked={config.tipos.delivery} onChange={(v) => setConfig((c) => ({ tipos: { ...c.tipos, delivery: v } }))} />
            <FilaInterruptor titulo="Retiro en el local" icono={ShoppingBag} color="bg-[#32ADE6]" checked={config.tipos.takeaway} onChange={(v) => setConfig((c) => ({ tipos: { ...c.tipos, takeaway: v } }))} />
            <FilaInterruptor titulo="Mesas" icono={Armchair} color="bg-[#FF2D55]" checked={config.tipos.mesa} onChange={(v) => setConfig((c) => ({ tipos: { ...c.tipos, mesa: v } }))} />
          </Grupo>

          <Grupo
            titulo="Áreas de esta pantalla"
            pie="Elegí qué categorías prepara esta pantalla (la plancha, la barra, postres…). Un pedido sólo aparece si tiene algo de estas categorías. Con todas, es la pantalla de expedición."
          >
            <Fila titulo="Todas las categorías" icono={Tags} color="bg-[#34C759]" marcada={areas === null} onClick={() => setConfig({ areas: null })} />
            {categorias.map((cat) => (
              <Fila
                key={cat.id}
                titulo={cat.nombre}
                detalle={cat.esBebida ? 'Bebidas' : undefined}
                marcada={areas === null || areas.includes(cat.id)}
                onClick={() => alternarArea(cat.id)}
              />
            ))}
            {areas !== null && (
              <FilaInterruptor titulo="Productos sin categoría" icono={Tags} color="bg-[#8E8E93]" checked={config.mostrarSinCategoria} onChange={(mostrarSinCategoria) => setConfig({ mostrarSinCategoria })} />
            )}
          </Grupo>

          <Grupo titulo="En la cocina">
            <FilaInterruptor titulo="Tachar productos al tocarlos" detalle="Se ve en todas las pantallas" icono={Hand} color="bg-[#007AFF]" checked={config.tacharItems} onChange={(tacharItems) => setConfig({ tacharItems })} />
            <FilaInterruptor titulo="Pasar a Listos al tachar todo" icono={CircleCheckBig} color="bg-[#34C759]" checked={config.autoListo} onChange={(autoListo) => setConfig({ autoListo })} />
            <FilaInterruptor titulo="Nombre del cliente" icono={User} color="bg-[#8E8E93]" checked={config.mostrarCliente} onChange={(mostrarCliente) => setConfig({ mostrarCliente })} />
            <FilaInterruptor titulo="Notas y aclaraciones" icono={MessageSquareText} color="bg-[#FFCC00]" checked={config.mostrarNotas} onChange={(mostrarNotas) => setConfig({ mostrarNotas })} />
            <FilaInterruptor titulo="Total del pedido" icono={Wallet} color="bg-[#30B0C7]" checked={config.mostrarTotal} onChange={(mostrarTotal) => setConfig({ mostrarTotal })} />
          </Grupo>

          <Grupo
            titulo="Pedidos listos"
            pie={config.despacharDesdeCocina
              ? 'Despachar cierra el pedido igual que en Pedidos. Las mesas se siguen cerrando desde Pedidos.'
              : 'Los listos quedan hasta que los despachen en Pedidos. Con «Despachar desde la cocina», la cocina los puede cerrar.'}
          >
            <FilaInterruptor titulo="Despachar desde la cocina" icono={Send} color="bg-[#34C759]" checked={config.despacharDesdeCocina} onChange={(despacharDesdeCocina) => setConfig({ despacharDesdeCocina })} />
            <FilaLibre icono={Eye} color="bg-[#8E8E93]">
              <span className="flex-1">Sacarlos de la pantalla</span>
              <select
                value={config.ocultarListosMin}
                onChange={(e) => setConfig({ ocultarListosMin: Number(e.target.value) })}
                aria-label="Sacar los listos de la pantalla"
                className="cursor-pointer rounded-md bg-transparent py-1 text-right text-[15px] text-muted-foreground outline-none"
              >
                {OCULTAR_LISTOS.map((m) => <option key={m} value={m}>{m === 0 ? 'Nunca' : `A los ${m} min`}</option>)}
              </select>
            </FilaLibre>
          </Grupo>

          <Grupo titulo="Sonido" pie="Suena cuando entra un pedido a esta pantalla. El navegador pide un toque en la página antes de dejarlo sonar.">
            <FilaInterruptor titulo="Avisar pedidos nuevos" icono={BellRing} color="bg-[#FF3B30]" checked={config.sonidoNuevo} onChange={(sonidoNuevo) => setConfig({ sonidoNuevo })} />
            {config.sonidoNuevo && SONIDOS.map((s) => (
              <Fila key={s.valor} titulo={s.nombre} marcada={config.sonido === s.valor} onClick={() => { setConfig({ sonido: s.valor }); void probarSonido(s.valor) }} />
            ))}
            {config.sonidoNuevo && (
              <FilaLibre icono={Volume2} color="bg-[#FF9500]">
                <input
                  type="range" min={0} max={1} step={0.05}
                  value={config.volumen}
                  aria-label="Volumen"
                  onChange={(e) => setConfig({ volumen: Number(e.target.value) })}
                  onPointerUp={() => void probarSonido(config.sonido)}
                  className="h-1 w-full cursor-pointer accent-[#007AFF]"
                />
              </FilaLibre>
            )}
          </Grupo>

          <Grupo>
            <Fila titulo="Restablecer esta pantalla" icono={RotateCcw} color="bg-[#FF3B30]" tono="peligro" onClick={onRestablecer} chevron={false} />
          </Grupo>
        </div>
      </SheetContent>
    </Sheet>
  )
}
