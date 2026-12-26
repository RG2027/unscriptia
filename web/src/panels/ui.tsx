import { useEffect, useRef, useState, type ReactNode } from 'react'
import { set, toast } from '../net'

const PATHS: Record<string, string> = {
  close: 'M6 6l12 12M18 6L6 18', sound: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', mute: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4', clip: 'M4 7h11v10H4zM15 11l5-3v8l-5-3', people: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 19c.6-3.400 2.700-5 5.500-5s4.900 1.600 5.500 5M16 11a2.500 2.500 0 100-5M17 14c2 .3 3.300 1.800 3.600 4.500',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.500 20c.8-4 3.600-6 7.500-6s6.700 2 7.500 6', key: 'M8 15a4 4 0 100-8 4 4 0 000 8zM12 11h9M18 11v4M15 11v3', plus: 'M12 5v14M5 12h14', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  down: 'M6 9l6 6 6-6', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', rules: 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h4',
  send: 'M4 12l16-7-5 15-3-6z', flag: 'M6 21V4h11l-2 4 2 4H6', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', target: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01', up: 'M12 19V5M6 11l6-6 6 6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  next: 'M6 5l9 7-9 7zM18 5v14', film: 'M4 8h16v11H4zM4 8l3-4M9 8l3-4M14 8l3-4', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', again: 'M4 12a8 8 0 108-8c-2.500 0-4.500 1-6 2.800M5.500 3v4.200h4.200',
  book: 'M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v13.500', back: 'M19 12H5M11 6l-6 6 6 6', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
}
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>

export function Sheet({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const old = document.activeElement as HTMLElement; (ref.current?.querySelector('input,textarea,button:not(.x)') as HTMLElement)?.focus({ preventScroll: true }); return () => old?.focus?.() }, [])
  return (
    <div className="veil" onPointerDown={e => e.target === e.currentTarget && set({ dialog: null })}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal aria-label={title} ref={ref}><header><h2>{title}</h2><button className="x" aria-label="Close" onClick={() => set({ dialog: null })}><Icon n="close" /></button></header><div className="body">{children}</div></div>
    </div>
  )
}
/** A button that shows work in progress and any error next to it. */
export function Go({ children, run, className = 'main', disabled }: { children: ReactNode; run: () => Promise<unknown>; className?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false), alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  return <button type="button" className={className} disabled={busy || disabled} onClick={async () => { setBusy(true); try { await run() } catch (e) { toast((e as Error).message) } if (alive.current) setBusy(false) }}>{busy ? 'One moment…' : children}</button>
}
export const usd = (n: number) => (n === 0 ? '$0' : n < .01 ? '$' + n.toFixed(4) : '$' + n.toFixed(2))
export const ago = (seconds: number) => (seconds < 60 ? 'just now' : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : seconds < 86400 ? `${Math.floor(seconds / 3600)} h ago` : `${Math.floor(seconds / 86400)} days ago`)
