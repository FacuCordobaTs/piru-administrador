import type { SonidoNuevo } from './kdsLib'

/**
 * Avisos de la pantalla de cocina, sintetizados con Web Audio: no hay archivos que descargar y
 * suenan igual en la app de escritorio. El navegador sólo deja sonar después de un toque en la
 * página, así que `sonidoBloqueado()` dice cuándo hay que pedir ese toque.
 */
let ctx: AudioContext | null = null

function contexto(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  return ctx
}

export function sonidoBloqueado(): boolean {
  const c = contexto()
  return !c || c.state !== 'running'
}

/** Llamar desde un toque del usuario. */
export async function desbloquearSonido(): Promise<boolean> {
  const c = contexto()
  if (!c) return false
  try {
    await c.resume()
  } catch {
    return false
  }
  return c.state === 'running'
}

function nota(c: AudioContext, frecuencia: number, inicio: number, duracion: number, volumen: number, tipo: OscillatorType = 'sine') {
  const osc = c.createOscillator()
  const gan = c.createGain()
  osc.type = tipo
  osc.frequency.setValueAtTime(frecuencia, inicio)
  // Ataque corto y caída exponencial: suena a campanita, no a pitido.
  gan.gain.setValueAtTime(0.0001, inicio)
  gan.gain.exponentialRampToValueAtTime(Math.max(0.0002, volumen), inicio + 0.015)
  gan.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion)
  osc.connect(gan).connect(c.destination)
  osc.start(inicio)
  osc.stop(inicio + duracion + 0.05)
}

export function sonar(tipo: SonidoNuevo, volumen: number) {
  const c = contexto()
  if (!c || c.state !== 'running' || volumen <= 0) return
  const t = c.currentTime + 0.02
  const v = Math.min(1, volumen) * 0.35
  if (tipo === 'campana') {
    nota(c, 1318.5, t, 0.9, v)          // Mi6
    nota(c, 2637, t, 0.5, v * 0.25)     // armónico
    nota(c, 987.8, t + 0.16, 1.1, v)    // Si5
  } else if (tipo === 'doble') {
    for (const d of [0, 0.32]) {
      nota(c, 880, t + d, 0.22, v, 'triangle')
      nota(c, 1174.7, t + d + 0.1, 0.25, v, 'triangle')
    }
  } else {
    nota(c, 659.3, t, 0.7, v * 0.8)
    nota(c, 880, t + 0.12, 0.9, v * 0.6)
  }
}
