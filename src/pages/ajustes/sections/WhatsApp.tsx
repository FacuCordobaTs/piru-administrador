import { BellRing, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { restauranteApi } from '@/lib/api'
import { useRestauranteStore } from '@/store/restauranteStore'
import { useModuloActivo } from '@/store/modulosStore'
import { AjusteRow } from '../components/AjusteRow'
import { Grupo, TituloAjustes } from '../components/Lista'
import { AjusteEditor } from '../components/AjusteEditor'
import { ToggleConExplicacion } from '../components/ToggleConExplicacion'
import { useWhatsApp } from '../hooks/useWhatsApp'
import { WhatsAppEditor } from './pagos/IntegracionEditors'

type WhatsAppEditorId = 'whatsapp' | 'avisos' | null

export default function WhatsApp() {
  const restaurante = useRestauranteStore((s) => s.restaurante)
  const [editor, setEditor] = useState<WhatsAppEditorId>(null)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const wa = useWhatsApp()

  const avisosActivos = useModuloActivo('avisos_automaticos_whatsapp')
  const avisosOn = restaurante?.notificarClientesWhatsapp !== false

  const waConectado = !!wa.status?.conectado
  const waVencido = waConectado && !!wa.status?.tokenVencido

  // Deep links directos desde Módulos o enlaces previos
  useEffect(() => {
    const config = searchParams.get('config')
    if (config === 'avisos' && avisosActivos) setEditor('avisos')
    if (config === 'whatsapp') setEditor('whatsapp')
  }, [searchParams, avisosActivos])

  return (
    <section className="space-y-8">
      <TituloAjustes descripcion="Tu número oficial de WhatsApp Business y los avisos automáticos a tus clientes.">
        WhatsApp
      </TituloAjustes>

      <Grupo>
        <AjusteRow
          icono={MessageCircle}
          color="bg-green-500"
          titulo="WhatsApp Business"
          oracion={
            waVencido
              ? 'La conexión venció'
              : waConectado
              ? `Conectado · ${wa.status?.phoneNumber ?? ''}`
              : 'Tu número oficial para recibir pedidos'
          }
          estado={waVencido ? 'atencion' : waConectado ? 'configurado' : 'sin-configurar'}
          accionLabel={waVencido ? 'Reconectar' : waConectado ? 'Cambiar' : 'Conectar'}
          onAccion={() => (waConectado ? setEditor('whatsapp') : wa.conectar())}
        />

        {avisosActivos ? (
          <AjusteRow
            icono={BellRing}
            color="bg-red-500"
            titulo="Avisos automáticos por WhatsApp"
            oracion={
              avisosOn
                ? 'Activos · pedido confirmado y en camino'
                : 'Pausados'
            }
            estado={avisosOn ? 'configurado' : 'sin-configurar'}
            accionLabel="Configurar"
            onAccion={() => setEditor('avisos')}
          />
        ) : (
          <AjusteRow
            icono={BellRing}
            color="bg-red-500"
            titulo="Avisos automáticos por WhatsApp"
            oracion="Avisale a tus clientes cómo va su pedido"
            estado="sin-configurar"
            accionLabel="Ver módulos"
            onAccion={() => navigate('/dashboard/modulos')}
          />
        )}
      </Grupo>

      {/* Editores modales */}
      <AjusteEditor
        open={editor === 'whatsapp'}
        onOpenChange={(o) => !o && setEditor(null)}
        titulo="WhatsApp Business"
        descripcion="Conexión de número oficial de WhatsApp para recepción de pedidos."
      >
        <WhatsAppEditor wa={wa} />
      </AjusteEditor>

      <AjusteEditor
        open={editor === 'avisos' && avisosActivos}
        onOpenChange={(o) => !o && setEditor(null)}
        titulo="Avisos automáticos por WhatsApp"
        descripcion="Mantené a tus comensales informados minuto a minuto durante la preparación y entrega."
      >
        <div className="space-y-2">
          <ToggleConExplicacion
            campo="notificarClientesWhatsapp"
            apiFn={restauranteApi.toggleNotificarClientesWhatsapp}
            titulo="Avisar por WhatsApp"
            explicacion="El cliente recibe un mensaje oficial de WhatsApp cuando confirmás su pedido y cuando sale en camino."
            defaultOn
          />
          {avisosOn && (
            <ToggleConExplicacion
              campo="modoConfirmacionManual"
              apiFn={restauranteApi.toggleModoConfirmacionManual}
              titulo="Confirmación manual con demora"
              explicacion="En lugar de enviar el aviso genérico automático, ingresás la demora en minutos desde el panel al aceptar el pedido."
              defaultOn={false}
            />
          )}
        </div>
      </AjusteEditor>
    </section>
  )
}
