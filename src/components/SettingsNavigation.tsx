import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import { SettingsNavigationContext, resetSettingsScroll, useSettingsNavigation } from './settings-navigation-context'

/** One visible level, keeping its parents mounted for drafts and autosave. */
export function SettingsNavigation({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [pages, setPages] = useState<string[]>([])
  const register = useCallback((id: string) => {
    setPages(current => [...current, id])
    return () => setPages(current => current.filter(page => page !== id))
  }, [])
  const value = useMemo(() => ({ host, active: pages.at(-1), register }), [host, pages, register])

  return <SettingsNavigationContext.Provider value={value}>
    <div hidden={pages.length > 0}>{children}</div>
    <div ref={setHost} />
  </SettingsNavigationContext.Provider>
}

/** Render in the section's viewport, never in a modal or a fixed overlay. */
export function SettingsDetail({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const navigation = useSettingsNavigation()
  const id = useId()
  const ref = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const register = navigation?.register
  const active = navigation?.active === id

  useLayoutEffect(() => {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return register?.(id)
  }, [id, register])

  useLayoutEffect(() => {
    if (!active || !ref.current) return
    resetSettingsScroll(ref.current)
    ref.current.focus({ preventScroll: true })
  }, [active])

  useLayoutEffect(() => () => {
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
    })
  }, [])

  const page = <section
    ref={ref}
    tabIndex={-1}
    hidden={navigation ? !active : false}
    data-settings-detail=""
    className="min-w-0 outline-none"
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.stopPropagation()
        onBack()
      }
    }}
  >
    <BotonVolver onClick={onBack} aria-label="Volver a la pantalla anterior">Volver</BotonVolver>
    {children}
  </section>

  return navigation ? navigation.host && createPortal(page, navigation.host) : page
}

/** «‹ Volver» como el de la barra de iOS: texto en el color de la marca, sin caja. */
export function BotonVolver({ children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button
    type="button"
    {...props}
    className={`mb-4 -ml-1.5 inline-flex min-h-11 items-center gap-0.5 rounded-md pr-2 text-[15px] font-normal text-brand outline-none transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:ring-brand/40 ${className}`}
  >
    <ChevronLeft className="size-[22px]" strokeWidth={2.2} />{children}
  </button>
}
