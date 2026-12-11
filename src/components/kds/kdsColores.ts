import { Armchair, BellRing, CircleCheckBig, Flame, ShoppingBag, Truck, type LucideIcon } from 'lucide-react'
import type { ColumnaId, NivelTiempo, PedidoTipo, TamanoTexto } from './kdsLib'

/**
 * Lenguaje visual de la pantalla de cocina: los colores de sistema de iOS/macOS (azul, naranja,
 * verde, rojo), superficies blancas con sombra de medio punto y radios grandes. Todo el tablero
 * se mide en `em` para que el tamaño de texto de la pantalla lo escale entero.
 */
export const TAMANO_TEXTO_PX: Record<TamanoTexto, number> = { chico: 13, normal: 15, grande: 18, enorme: 22 }

export const COLUMNA_ESTILO: Record<ColumnaId, { icono: LucideIcon; fondo: string; texto: string; suave: string; anillo: string }> = {
  nuevos: { icono: BellRing, fondo: 'bg-[#007AFF]', texto: 'text-[#007AFF] dark:text-[#0A84FF]', suave: 'bg-[#007AFF]/[0.07]', anillo: 'ring-[#007AFF]/45' },
  preparando: { icono: Flame, fondo: 'bg-[#FF9500]', texto: 'text-[#C93400] dark:text-[#FF9F0A]', suave: 'bg-[#FF9500]/[0.08]', anillo: 'ring-[#FF9500]/50' },
  listos: { icono: CircleCheckBig, fondo: 'bg-[#34C759]', texto: 'text-[#248A3D] dark:text-[#30D158]', suave: 'bg-[#34C759]/[0.08]', anillo: 'ring-[#34C759]/50' },
}

export const NIVEL_ESTILO: Record<NivelTiempo, { pastilla: string; barra: string; nombre: string }> = {
  ok: { pastilla: 'bg-[#34C759]/[0.14] text-[#248A3D] dark:text-[#30D158]', barra: 'bg-[#34C759]', nombre: 'A tiempo' },
  atento: { pastilla: 'bg-[#FF9500]/[0.16] text-[#C93400] dark:text-[#FF9F0A]', barra: 'bg-[#FF9500]', nombre: 'Atención' },
  demorado: { pastilla: 'bg-[#FF3B30] text-white', barra: 'bg-[#FF3B30]', nombre: 'Demorado' },
}

export const TIPO_ESTILO: Record<PedidoTipo, { icono: LucideIcon; nombre: string; clase: string }> = {
  delivery: { icono: Truck, nombre: 'Delivery', clase: 'bg-[#AF52DE]/[0.12] text-[#8944AB] dark:text-[#BF5AF2]' },
  takeaway: { icono: ShoppingBag, nombre: 'Retiro', clase: 'bg-[#5AC8FA]/[0.16] text-[#0071A4] dark:text-[#64D2FF]' },
  mesa: { icono: Armchair, nombre: 'Mesa', clase: 'bg-[#FF2D55]/[0.10] text-[#D30F45] dark:text-[#FF375F]' },
}
