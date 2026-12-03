import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BatteryCharging, MapPin, MessageCircle, Store } from 'lucide-react'
import { useRestauranteStore } from '@/store/restauranteStore'
import { Fila, Grupo } from '../components/Lista'
import { AjusteEditor } from '../components/AjusteEditor'
import { AjusteInput } from '../components/AjusteInput'
import { esAndroid, pedirExcepcionDeBateria } from '@/utils/piruAndroid'
import { WhatsappPedidosField } from './general/campos'

type EditorId = 'whatsapp' | 'nombre' | null

/**
 * Tu negocio: el WhatsApp donde llegan los pedidos y el nombre. Cada dato es una fila con su
 * valor a la derecha; tocarla abre el editor. La dirección del local y el envío viven en Entregas y zonas: la
 * fila de dirección de acá sólo la muestra y lleva ahí.
 */
export default function General() {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  const [editor, setEditor] = useState<EditorId>(null)
  const navigate = useNavigate()
  const cerrar = (o: boolean) => !o && setEditor(null)

  const telefono = restaurante?.telefono?.trim()
  const nombre = restaurante?.nombre?.trim()
  const direccion = restaurante?.direccionTexto?.trim() || restaurante?.direccion?.trim() || ''

  return (
    <>
      <Grupo titulo="Tu negocio" pie={!telefono ? 'Cargá el WhatsApp donde querés recibir los pedidos.' : undefined}>
        <Fila
          icono={MessageCircle}
          color="bg-green-500"
          titulo="WhatsApp de pedidos"
          valor={telefono || <span className="text-brand">Cargar</span>}
          atencion={!telefono}
          onClick={() => setEditor('whatsapp')}
        />
        <Fila
          icono={Store}
          color="bg-blue-500"
          titulo="Nombre del local"
          valor={nombre || <span className="text-brand">Cargar</span>}
          onClick={() => setEditor('nombre')}
        />
        <Fila
          icono={MapPin}
          color="bg-red-500"
          titulo="Dirección"
          valor={direccion || 'Sin cargar'}
          ariaLabel="Dirección: ver en Entregas y zonas"
          onClick={() => navigate('/dashboard/entregas')}
        />
        {esAndroid() && <AjusteBateriaAndroid />}
      </Grupo>

      <AjusteEditor
        open={editor === 'whatsapp'}
        onOpenChange={cerrar}
        titulo="WhatsApp para recibir pedidos"
        descripcion="Se guarda solo al salir del campo."
      >
        <WhatsappPedidosField conEtiqueta={false} autoFocus />
      </AjusteEditor>
      <AjusteEditor
        open={editor === 'nombre'}
        onOpenChange={cerrar}
        titulo="Nombre del local"
        descripcion="Se guarda solo al salir del campo."
      >
        <AjusteInput campo="nombre" label="Nombre del local" placeholder="Ej: Burger Bros" />
      </AjusteEditor>
    </>
  )
}

/**
 * Excepción de optimización de batería (sólo Android, o sea la tablet del local).
 *
 * Android duerme las apps en segundo plano para ahorrar batería, y una app dormida puede cortar
 * una comanda a mitad de camino. Se pide la excepción del sistema en vez de un foreground service
 * —que dejaría una notificación permanente—: con la excepción, la app sigue viva sin que nadie la
 * mire. El puente no devuelve nada, así que no hay estado que guardar: se avisa que se abrió el
 * diálogo y el usuario decide ahí.
 */
function AjusteBateriaAndroid() {
  const [aviso, setAviso] = useState<string | null>(null)

  return (
    <Fila
      icono={BatteryCharging}
      color="bg-green-600"
      titulo="Que Android no duerma la app"
      detalle={aviso ?? 'Así no se corta una impresión a mitad de camino. Elegí «No optimizar» para Piru.'}
      onClick={() =>
        setAviso(
          pedirExcepcionDeBateria()
            ? 'Listo: elegí «No optimizar» en el diálogo de Android.'
            : 'Esta versión de la app no lo incluye. Actualizá Piru para configurarlo.',
        )
      }
    />
  )
}
