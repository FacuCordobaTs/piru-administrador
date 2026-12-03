import type { LucideIcon } from 'lucide-react'
import { Fila } from './Lista'

export type AjusteEstado = 'configurado' | 'sin-configurar' | 'atencion'

interface AjusteRowProps {
  titulo: string
  /** Estado actual como frase legible, ej: "Cobrás con Mercado Pago y efectivo". */
  oracion: string
  estado?: AjusteEstado
  /** Qué hace tocar la fila. Por defecto se deriva del estado ("Cambiar" / "Configurar"). */
  accionLabel?: string
  /** Sin `onAccion` la fila es de solo lectura (sin chevron), ej: Email. */
  onAccion?: () => void
  icono?: LucideIcon
  color?: string
}

/**
 * Fila de ajuste en modo lectura, al estilo de Ajustes de iOS: el título, una oración con el
 * estado actual y un chevron. Toda la fila abre el editor (nunca un formulario abierto). Cuando
 * falta configurar algo, la acción («Configurar», «Conectar») aparece a la derecha.
 * Va dentro de un `<Grupo>`, que le da la tarjeta y los separadores.
 */
export function AjusteRow({ titulo, oracion, estado = 'configurado', accionLabel, onAccion, icono, color }: AjusteRowProps) {
  const sinConfigurar = estado === 'sin-configurar'
  const label = accionLabel ?? (sinConfigurar ? 'Configurar' : 'Cambiar')
  return (
    <Fila
      titulo={titulo}
      detalle={oracion}
      icono={icono}
      color={color}
      atencion={estado === 'atencion'}
      valor={onAccion && estado !== 'configurado' ? <span className="text-brand">{label}</span> : undefined}
      onClick={onAccion}
      ariaLabel={onAccion ? `${titulo}: ${label}` : undefined}
    />
  )
}
