import { useEffect, useLayoutEffect, useRef, useState, type AriaAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { small } from '../net'

// Panels on a phone are sheets that come up from below. A finger pulls them up and down: a strip with the name, half the screen, or all of it, and away.
// Whatever stands under the name scrolls as one piece. On wider screens the same panels stand at the side and nothing here moves them.
export type At = 'low' | 'half' | 'full'
const root = document.documentElement, HALF = .56, tallest = () => root.clientHeight || innerHeight
/** How much of the screen the panels cover, in points: from below on a phone, else from the right and from the left. The camera looks past them. */
export const cover = { up: 0, right: 0, left: 0 }
const all = new Map<HTMLElement, { up: number; right: number; left: number }>()
const count = () => { cover.up = cover.right = cover.left = 0; for (const c of all.values()) { cover.up = Math.max(cover.up, c.up); cover.right = Math.max(cover.right, c.right); cover.left = Math.max(cover.left, c.left) } root.style.setProperty('--up', Math.round(cover.up) + 'px') }

/** --kb: how much of the page the keyboard of a phone covers. The field that is being typed in stays in sight. */
const eyes = window.visualViewport, board = () => {
  const k = eyes && eyes.scale < 1.05 ? Math.round(tallest() - eyes.height - eyes.offsetTop) : 0, open = k > 120; root.style.setProperty('--kb', (open ? k : 0) + 'px')
  if (open) setTimeout(() => { const f = document.activeElement; if (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName)) f.scrollIntoView?.({ block: 'nearest' }) }, 60)
}
if (eyes) { eyes.addEventListener('resize', board); eyes.addEventListener('scroll', board) }

type Moves = { /** How high it is now. */ high: () => number; move: (high: number, from: number) => void; drop: (high: number, from: number, speed: number) => void; tap?: () => void; /** Would a pull upwards make it bigger? */ grows: () => boolean }
/** Lets a finger, a pen or a mouse move a sheet by its head, and a finger also by its content when that is at its top. */
export function grab(el: HTMLElement, m: Moves) {
  let s: { y: number; x: number; from: number; on: boolean; id: number; way: 0 | 1 | -1; body: HTMLElement | null; last: [number, number][] } | null = null
  const begin = (x: number, y: number, id: number, body: HTMLElement | null) => { s = { x, y, id, body, from: m.high(), on: false, way: 0, last: [[performance.now(), y]] } }
  const go = (y: number) => { if (!s) return; if (!s.on) { s.on = true; s.y += Math.sign(y - s.y) * Math.min(6, Math.abs(y - s.y)); /* a quick pull may come in one step, and all of it counts */ s.from = m.high(); el.classList.add('held') } s.last.push([performance.now(), y]); if (s.last.length > 6) s.last.shift(); m.move(s.from + s.y - y, s.from) }
  const end = () => { const q = s; s = null; if (!q?.on) return false; el.classList.remove('held'); const [t0, y0] = q.last[0], [t1, y1] = q.last[q.last.length - 1], still = performance.now() - t1 > 90; m.drop(q.from + q.y - y1, q.from, still || t1 <= t0 ? 0 : (y0 - y1) / (t1 - t0)); return true }
  const down = (e: PointerEvent) => { const t = e.target as Element; if (!small() || s || e.button || !t.closest('.grip, header') || t.closest('input, textarea, .body')) return; begin(e.clientX, e.clientY, e.pointerId, null) }
  const move = (e: PointerEvent) => { if (!s || s.body || s.id !== e.pointerId) return; if (!s.on) { if (Math.abs(e.clientY - s.y) < 6) return; el.setPointerCapture?.(e.pointerId) } go(e.clientY) }
  const up = (e: PointerEvent) => {
    if (!s || s.body || s.id !== e.pointerId) return
    if (end()) { const eat = (c: Event) => { c.stopPropagation(); c.preventDefault() }; el.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', eat, true), 60) } // the pull was no press of the button below the finger
    else if (e.type === 'pointerup' && !(e.target as Element).closest('button, a')) m.tap?.()
  }
  const touch = (e: TouchEvent) => { const t = e.target as Element, b = t.closest<HTMLElement>('.body'); if (!small() || s && !s.body) return; if (e.touches.length > 1) { if (s) end(); return } if (b && !t.closest('input[type=range], textarea, .nets')) begin(e.touches[0].clientX, e.touches[0].clientY, e.touches[0].identifier, b) }
  const pull = (e: TouchEvent) => {
    if (!s?.body) return; const p = e.touches[0], dx = p.clientX - s.x, dy = p.clientY - s.y
    if (!s.way) { if (Math.hypot(dx, dy) < 3) return; const b = s.body, fits = b.scrollHeight <= b.clientHeight + 1; s.way = Math.abs(dx) > Math.abs(dy) ? -1 : (dy > 0 ? b.scrollTop <= 0 : fits && m.grows()) ? 1 : -1 } // 1: the sheet moves, -1: its content scrolls by itself
    if (s.way < 0 || !e.cancelable) return; e.preventDefault(); go(p.clientY)
  }
  const lift = () => { if (s?.body) end() }
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['touchstart', touch, { passive: true }], ['touchmove', pull, { passive: false }], ['touchend', lift], ['touchcancel', lift]] as unknown as [string, EventListener, AddEventListenerOptions?][]
  on.forEach(q => el.addEventListener(...q)); return () => on.forEach(q => el.removeEventListener(...q))
}

/** A panel. fit: as high as its content, with nothing to pull it up to. idle: it is there but hidden behind another one. */
export function Slide({ name = '', label, close, fit, idle, open, onKeyDown, children }: { name?: string; label: string; close: () => void; fit?: boolean; idle?: boolean; /** Changes when something is asked for that a strip would hide. */ open?: string; onKeyDown?: (e: KeyboardEvent) => void; children: ReactNode } & AriaAttributes) {
  const ref = useRef<HTMLElement>(null), [at, set] = useState<At>('half'), now = useRef(at); now.current = at
  const shut = useRef(close); shut.current = close
  const low = () => { const el = ref.current!, a = el.querySelector<HTMLElement>('.grip')?.offsetHeight ?? 0, b = el.querySelector<HTMLElement>(':scope > header')?.offsetHeight ?? 0; return a + b + 6 }
  const size = (k: At) => k === 'low' ? low() : k === 'half' ? tallest() * HALF : tallest() - 70
  const tell = (px?: number) => { const el = ref.current; if (!el) return; const w = root.clientWidth || innerWidth, s = small(); all.set(el, idle || !el.offsetWidth ? { up: 0, right: 0, left: 0 } : s ? { up: px ?? (fit ? el.offsetHeight : size(now.current)), right: 0, left: 0 } : name.includes('finder') ? { up: 0, right: 0, left: el.offsetLeft + el.offsetWidth } : { up: 0, right: w - el.offsetLeft, left: 0 }); if (s) el.style.setProperty('--low', low() + 'px'); count() }
  useLayoutEffect(() => { tell() })
  useEffect(() => { const f = () => tell(), o = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (!ref.current?.classList.contains('held')) tell() }); if (ref.current) o?.observe(ref.current); addEventListener('resize', f); const el = ref.current!; return () => { removeEventListener('resize', f); o?.disconnect(); all.delete(el); count() } }, [])
  useEffect(() => { if (open && now.current === 'low') set('half') }, [open])
  useEffect(() => {
    const el = ref.current!
    return grab(el, fit ? {
      high: () => el.offsetHeight, grows: () => false, move: (h, from) => { el.style.transform = `translateY(${Math.max(0, from - h)}px)` },
      drop: (h, from, v) => { el.style.transform = ''; if (from - h > 90 || v < -.5 && from - h > 20) shut.current() },
    } : {
      high: () => el.offsetHeight, grows: () => now.current !== 'full', tap: () => { if (now.current === 'low') set('half') },
      move: h => { const px = Math.max(24, Math.min(size('full') + 14, h)); el.style.height = px + 'px'; tell(px) },
      drop: (h, from, v) => {
        const L = size('low'); if (from < L + 24 && (h < L * .62 || v < -.5 && h < from)) { el.style.height = ''; return shut.current() }
        const aim = h + v * 190, best = (['low', 'half', 'full'] as At[]).sort((a, b) => Math.abs(size(a) - aim) - Math.abs(size(b) - aim))[0]; el.dataset.at = now.current = best; el.style.height = ''; set(best); tell()
      },
    })
  }, [fit])
  const word = fit ? 'Close' : at === 'full' ? 'Make this smaller' : 'Make this bigger'
  return <aside ref={ref} className={'panel' + (name && ' ' + name)} data-at={fit ? 'fit' : at} aria-label={label} onKeyDown={onKeyDown}>
    <button type="button" className="grip" aria-label={word} title={word} onClick={() => fit ? close() : set(at === 'full' ? 'half' : at === 'half' ? 'full' : 'half')}><i /></button>{children}</aside>
}
/** The same for a page in front of everything: pulled down it goes away. */
export function useDrop(close: () => void) {
  const ref = useRef<HTMLDivElement>(null), shut = useRef(close); shut.current = close
  useEffect(() => { const el = ref.current!; return grab(el, { high: () => el.offsetHeight, grows: () => false, move: (h, from) => { el.style.transform = `translateY(${Math.max(0, from - h)}px)` }, drop: (h, from, v) => { el.style.transform = ''; if (from - h > 110 || v < -.5 && from - h > 24) shut.current() } }) }, [])
  return ref
}
