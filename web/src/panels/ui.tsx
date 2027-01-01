import { useEffect, useRef, useState, type ReactNode } from 'react'
import { phone, set, toast } from '../net'
import { useDrop } from './slide'

const PATHS: Record<string, string> = {
  cup: 'M8 4h8v6a4 4 0 01-8 0zM8 6H4.500v1a3.500 3.500 0 003.700 3.500M16 6h3.500v1a3.500 3.500 0 01-3.700 3.500M12 14v3.500M8.500 20.500h7M10 17.500h4v3h-4z',
  close: 'M6 6l12 12M18 6L6 18', door: 'M6 21V4h9v17M3 21h18M15 6l4 1.500V21M11.500 12.500h.01', sound: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', mute: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4', clip: 'M4 7h11v10H4zM15 11l5-3v8l-5-3', people: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 19c.6-3.400 2.700-5 5.500-5s4.900 1.600 5.500 5M16 11a2.500 2.500 0 100-5M17 14c2 .3 3.300 1.800 3.600 4.500',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.500 20c.8-4 3.600-6 7.500-6s6.700 2 7.500 6', key: 'M8 15a4 4 0 100-8 4 4 0 000 8zM12 11h9M18 11v4M15 11v3', plus: 'M12 5v14M5 12h14', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  news: 'M4 5h12.500v14H6a2 2 0 01-2-2zM16.500 9H20v8a2 2 0 01-2 2h-1.500M7 8.500h6.500M7 12h6.500M7 15.500h4', down: 'M6 9l6 6 6-6', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', rules: 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h4',
  send: 'M4 12l16-7-5 15-3-6z', flag: 'M6 21V4h11l-2 4 2 4H6', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', target: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01', up: 'M12 19V5M6 11l6-6 6 6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  next: 'M6 5l9 7-9 7zM18 5v14', film: 'M4 8h16v11H4zM4 8l3-4M9 8l3-4M14 8l3-4', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', again: 'M4 12a8 8 0 108-8c-2.500 0-4.500 1-6 2.800M5.500 3v4.200h4.200',
  search: 'M10.5 17a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM15.300 15.300L20.500 20.500', pin: 'M12 21.500c4.500-5 6.500-8.300 6.500-11.500a6.500 6.500 0 10-13 0c0 3.200 2 6.500 6.500 11.500zM12 12.300a2.300 2.300 0 100-4.600 2.300 2.300 0 000 4.600z', way: 'M12 3l9 9-9 9-9-9zM9 14v-3h6M13 8.500l2.500 2.500-2.500 2.500', walk: 'M13 5.500a1.500 1.500 0 100-3 1.500 1.500 0 000 3zM9 21l2.500-6-2-2.500.8-5L13 7l2 3 3 1M10.300 7.500L7 9.500V13M12.500 14.500L15 21', auto: 'M3 16V8.500L6 5h9l5.500 6v5M3 11h17M13 5v6M7 18.500a2 2 0 100-4 2 2 0 000 4zM17 18.500a2 2 0 100-4 2 2 0 000 4zM9 16.500h6',
  plane: 'M20.500 16l-7-4.500V5.500a1.500 1.500 0 00-3 0v6L3.500 16v2l7-2.300v3.800L8.500 21v1.200l3.500-.9 3.500.9V21l-2-1.500v-3.800l7 2.300z',
  taxi: 'M4 16.500v-4l2-1 2-4h8l2 4 2 1v4zM10 7.500v-2h4v2M7.500 18.500a2 2 0 100-4 2 2 0 000 4zM16.500 18.500a2 2 0 100-4 2 2 0 000 4zM6 11.500h12',
  scooter: 'M6 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM18.500 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM15 6h2l1.500 8.500M8.500 17h6.500c0-3 1-4.500 2.500-5M4 13.500c1-2.500 4-3 7-3v6.500',
  stadium: 'M12 8c5 0 9 1.800 9 4s-4 4-9 4-9-1.800-9-4 4-4 9-4zM12 10.500c2.500 0 4.500.700 4.500 1.500s-2 1.500-4.500 1.500-4.500-.700-4.500-1.500 2-1.500 4.500-1.500zM3 12v4.500c0 2.200 4 4 9 4s9-1.800 9-4V12M5.500 8.500V4M18.500 8.500V4M4 4h3M17 4h3',
  ferry: 'M3 14.500h18l-2.600 5.200a2 2 0 01-1.800 1.100H7.400a2 2 0 01-1.800-1.100zM6 9h12v4H6zM7.500 4.500h9V7.500h-9zM12 2v2.500M2.500 22.300c1.600-1.100 3.200-1.100 4.750 0s3.200 1.100 4.750 0 3.200-1.100 4.750 0 3.200 1.100 4.750 0',
  metro: 'M12 2.500c-4 0-7 .7-7 4V16a3 3 0 003 3l-1.800 2.300h2.200L10 19h4l1.600 2.300h2.200L16 19a3 3 0 003-3V6.500c0-3.300-3-4-7-4zM7 7h10v5H7zm1.500 7.500a1.200 1.200 0 110 2.400 1.200 1.200 0 010-2.400zm7 0a1.200 1.200 0 110 2.400 1.200 1.200 0 010-2.400zM9 4.500h6',
  badge: 'M12 3l7 2.500v5.500c0 4.500-3 8-7 10-4-2-7-5.500-7-10V5.500zM12 8l1.200 2.500 2.800.3-2 1.900.5 2.800-2.500-1.400-2.500 1.400.5-2.800-2-1.900 2.800-.3z',
  train: 'M7 3.500h10a2 2 0 012 2V15a2 2 0 01-2 2H7a2 2 0 01-2-2V5.500a2 2 0 012-2zM5 10.500h14M8.500 14h.01M15.500 14h.01M8 17l-2 4M16 17l2 4', swap: 'M8 4v15M4.500 15.500L8 19l3.500-3.500M16 20V5M12.500 8.500L16 5l3.500 3.500', turnl: 'M18 20v-8a3 3 0 00-3-3H5M9 4.500L4.500 9 9 13.500', turnr: 'M6 20v-8a3 3 0 013-3h10M15 4.500L19.500 9 15 13.500', stairs: 'M4 20h4v-4h4v-4h4V8h4', home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5', shop: 'M4 9l1.500-5h13L20 9M4 9a2.700 2.700 0 005.300 0 2.700 2.700 0 005.400 0A2.700 2.700 0 0020 9M5.500 12v8h13v-8M10 20v-4.500h4V20', food: 'M7 3v18M4.500 3v5a2.500 2.500 0 005 0V3M17 21v-7M17 14c-2 0-3-2-3-5s1.300-6 3-6z', school: 'M2.500 9L12 4.500 21.500 9 12 13.500zM6 11v5.500c3.500 2.500 8.500 2.500 12 0V11M21.500 9v6', cross: 'M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z', temple: 'M12 2.500v3M7 12c0-3.500 2-5.500 5-7 3 1.500 5 3.500 5 7M5 12h14v8.500H5zM10 20.500V16h4v4.500', tree: 'M12 21v-6M12 15c-4 0-6.500-2-6.500-5S8 3 12 3s6.500 4 6.500 7-2.500 5-6.500 5z', bank: 'M3.500 9.500L12 4l8.500 5.500zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16', bus: 'M5 5h14v12H5zM5 11h14M8 14h.01M16 14h.01M7 17v2.500M17 17v2.500', bed: 'M3 6v13M3 16h18v3M21 16v-3a3 3 0 00-3-3H9v6M6 12.500a1.500 1.500 0 100-3 1.500 1.500 0 000 3z', crane: 'M6 21V4M3 21h6M6 6h14M6 4l8 2M17 6v6M15.500 12h3v3h-3z', clock: 'M12 20.500a8.500 8.500 0 100-17 8.500 8.500 0 000 17zM12 7.500V12l3 2', copy: 'M8.500 8.500h11v11h-11zM5.500 15.500h-1v-11h11v1', fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  fuel: 'M5 20.500V5a1.500 1.500 0 011.500-1.500h6A1.500 1.500 0 0114 5v15.500M3.500 20.500h12M7.500 7h4v3.500h-4zM14 12h1.500a1.500 1.500 0 011.500 1.500v3a1.500 1.500 0 003 0V9.500L17 6.500', gym: 'M3 10v4M6 7.500v9M18 7.500v9M21 10v4M6 12h12',
  book: 'M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v13.500', back: 'M19 12H5M11 6l-6 6 6 6', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
}
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>

/** Who made Unscriptia: one short line in the corner, never in the way. */
export const Made = () => <a className="signed" href="https://rg27.in" target="_blank" rel="noopener" title="The website of RG27, in a new tab">Made by <b>RG27</b></a>
export function Sheet({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const ref = useDrop(() => set({ dialog: null }))
  useEffect(() => { const old = document.activeElement as HTMLElement; const first = ref.current?.querySelector('input,textarea,button:not(.x)') as HTMLElement | null; (phone && first && !/BUTTON/.test(first.tagName) ? ref.current : first)?.focus({ preventScroll: true }); return () => old?.focus?.() }, [])
  return (
    <div className="veil" onPointerDown={e => e.target === e.currentTarget && set({ dialog: null })}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" tabIndex={-1} aria-modal aria-label={title} ref={ref}><i className="grip" aria-hidden /><header><h2>{title}</h2><button className="x" aria-label="Close" onClick={() => set({ dialog: null })}><Icon n="close" /></button></header><div className="body">{children}</div></div>
    </div>
  )
}
/** A button that shows work in progress and any error next to it. */
export function Go({ children, run, className = 'main', disabled }: { children: ReactNode; run: () => Promise<unknown>; className?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false), alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  return <button type="button" className={className} disabled={busy || disabled} onClick={async () => { setBusy(true); try { await run() } catch (e) { toast((e as Error).message) } if (alive.current) setBusy(false) }}>{busy ? 'One moment…' : children}</button>
}
export { usd } from './logwords'
export const ago = (seconds: number) => (seconds < 60 ? 'just now' : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : seconds < 86400 ? `${Math.floor(seconds / 3600)} h ago` : `${Math.floor(seconds / 86400)} days ago`)
