import { useCallback, useEffect, useState } from 'react'
import {
  CONFIG_INICIAL,
  normalizarConfig,
  type ColumnaId,
  type EstadoPantalla,
  type KdsConfig,
  type PedidoTipo,
} from './kdsLib'

/**
 * Todo lo que es de esta pantalla y no del local: la configuración, el orden a mano, los pedidos
 * sacados y lo último que se terminó (para recuperarlo). Va en localStorage, por local.
 */
const clave = (restauranteId: number | null | undefined, que: string) => `piru:kds:${restauranteId ?? 'sin-local'}:${que}`

function leer<T>(key: string, normalizar: (raw: unknown) => T): T {
  try {
    const raw = localStorage.getItem(key)
    return normalizar(raw ? JSON.parse(raw) : undefined)
  } catch {
    return normalizar(undefined)
  }
}

function guardar(key: string, valor: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(valor))
  } catch {
    // Sin espacio o modo privado: la pantalla sigue andando, sólo no recuerda.
  }
}

function useGuardado<T>(key: string, normalizar: (raw: unknown) => T) {
  const [valor, setValor] = useState<T>(() => leer(key, normalizar))
  // Otro local (u otra sesión) en el mismo navegador: se relee con la clave nueva.
  const [keyActual, setKeyActual] = useState(key)
  if (key !== keyActual) {
    setKeyActual(key)
    setValor(leer(key, normalizar))
  }
  useEffect(() => { guardar(key, valor) }, [key, valor])
  return [valor, setValor] as const
}

export interface Terminado {
  clave: string
  pedidoId: number
  tipo: PedidoTipo
  titulo: string
  accion: 'despachado' | 'quitado' | 'listo'
  /** Estado del pedido antes de la acción, para volver atrás. */
  estadoAnterior: string
  at: number
}

const VENTANA_TERMINADOS_MS = 30 * 60_000

const normalizarPantalla = (raw: unknown): EstadoPantalla => {
  const r = raw && typeof raw === 'object' ? raw as Partial<EstadoPantalla> : {}
  return {
    quitados: r.quitados && typeof r.quitados === 'object' ? r.quitados : {},
    listoDesde: r.listoDesde && typeof r.listoDesde === 'object' ? r.listoDesde : {},
  }
}

const normalizarOrden = (raw: unknown): Partial<Record<ColumnaId, string[]>> =>
  raw && typeof raw === 'object' ? raw as Partial<Record<ColumnaId, string[]>> : {}

const normalizarTerminados = (raw: unknown): Terminado[] =>
  Array.isArray(raw) ? (raw as Terminado[]).filter((t) => t && Date.now() - t.at < VENTANA_TERMINADOS_MS) : []

export function useKdsPreferencias(restauranteId: number | null | undefined) {
  const [config, setConfigCruda] = useGuardado(clave(restauranteId, 'config'), normalizarConfig)
  const [pantalla, setPantalla] = useGuardado(clave(restauranteId, 'pantalla'), normalizarPantalla)
  const [ordenManual, setOrdenManual] = useGuardado(clave(restauranteId, 'orden'), normalizarOrden)
  const [terminados, setTerminados] = useGuardado(clave(restauranteId, 'terminados'), normalizarTerminados)

  const setConfig = useCallback((cambio: Partial<KdsConfig> | ((actual: KdsConfig) => Partial<KdsConfig>)) => {
    setConfigCruda((actual) => normalizarConfig({ ...actual, ...(typeof cambio === 'function' ? cambio(actual) : cambio) }))
  }, [setConfigCruda])

  const restablecer = useCallback(() => {
    setConfigCruda(CONFIG_INICIAL)
    setOrdenManual({})
    setPantalla({ quitados: {}, listoDesde: {} })
  }, [setConfigCruda, setOrdenManual, setPantalla])

  const anotarTerminado = useCallback((t: Omit<Terminado, 'at'>) => {
    setTerminados((lista) => [{ ...t, at: Date.now() }, ...lista.filter((x) => x.clave !== t.clave)]
      .filter((x) => Date.now() - x.at < VENTANA_TERMINADOS_MS)
      .slice(0, 40))
  }, [setTerminados])

  const olvidarTerminado = useCallback((claveTerminado: string) => {
    setTerminados((lista) => lista.filter((x) => x.clave !== claveTerminado))
  }, [setTerminados])

  return {
    config, setConfig, restablecer,
    pantalla, setPantalla,
    ordenManual, setOrdenManual,
    terminados, anotarTerminado, olvidarTerminado,
  }
}
