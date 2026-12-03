import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CreditCard, KeyRound, Mail, Moon } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useRestauranteStore } from '@/store/restauranteStore'
import { Fila, Grupo, Interruptor } from '../components/Lista'
import { CambiarEmailDialog } from '../components/CambiarEmailDialog'
import { CambiarPasswordDialog } from '../components/CambiarPasswordDialog'
import { ESTADOS_SUSCRIPCION, suscripcionNecesitaAtencion, useSuscripcion } from '../hooks/useSuscripcion'
import { nombrePlan, usePlanTienda } from '@/store/planTiendaStore'

/**
 * Cuenta: email, contraseña, modo oscuro y la suscripción (una fila que abre su pantalla, o la de
 * planes si el local tiene plan de tienda). Cerrar sesión va aparte, al final.
 */
export default function Cuenta() {
  const navigate = useNavigate()
  const { plan } = usePlanTienda()
  const { data: suscripcion } = useSuscripcion()
  const logout = useAuthStore((s) => s.logout)
  const reset = useRestauranteStore((s) => s.reset)
  const email = useRestauranteStore((s) => s.restaurante?.email)
  // Sin el flag (backend viejo o perfil aún sin cargar) se asume que ya tiene contraseña.
  const tienePassword = useRestauranteStore((s) => s.restaurante?.hasPassword !== false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [isDark, setIsDark] = useState(() => {
    const stored = localStorage.getItem('piru-theme')
    return stored ? stored === 'dark' : document.documentElement.classList.contains('dark')
  })

  const cerrarSesion = () => {
    logout()
    reset()
    navigate('/login')
  }

  const cambiarTema = (oscuro: boolean) => {
    setIsDark(oscuro)
    document.documentElement.classList.toggle('dark', oscuro)
    localStorage.setItem('piru-theme', oscuro ? 'dark' : 'light')
  }

  // Con un plan de tienda la cuota es la del plan; los módulos vienen incluidos.
  const conPlanTienda = !!plan && !plan.esLegado
  const filaSuscripcion = conPlanTienda
    ? { titulo: 'Plan', valor: nombrePlan(plan, plan.efectivo), atencion: false, ir: '/dashboard/planes' }
    : {
        titulo: 'Suscripción',
        valor: suscripcion ? ESTADOS_SUSCRIPCION[suscripcion.estado ?? ''] ?? 'Sin activar' : '',
        atencion: suscripcionNecesitaAtencion(suscripcion),
        ir: '/dashboard/ajustes/suscripcion',
      }

  return (
    <>
      <Grupo titulo="Cuenta">
        <Fila
          icono={Mail}
          color="bg-sky-500"
          titulo="Email"
          valor={email || <span className="text-brand">Agregar</span>}
          onClick={() => setEmailOpen(true)}
        />
        <Fila
          icono={KeyRound}
          color="bg-zinc-500"
          titulo="Contraseña"
          valor={tienePassword ? 'Cambiar' : <span className="text-brand">Crear</span>}
          onClick={() => setPasswordOpen(true)}
        />
        <Fila
          icono={Moon}
          color="bg-indigo-500"
          titulo="Modo oscuro"
          extremo={<Interruptor aria-label="Modo oscuro" checked={isDark} onCheckedChange={cambiarTema} />}
        />
        <Fila
          icono={CreditCard}
          color="bg-brand"
          titulo={filaSuscripcion.titulo}
          valor={filaSuscripcion.valor}
          atencion={filaSuscripcion.atencion}
          onClick={() => navigate(filaSuscripcion.ir)}
        />
      </Grupo>

      <Grupo>
        <Fila titulo="Cerrar sesión" tono="peligro" centrado onClick={cerrarSesion} />
      </Grupo>

      <CambiarEmailDialog open={emailOpen} onOpenChange={setEmailOpen} />
      <CambiarPasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
        tienePassword={tienePassword}
      />
    </>
  )
}
