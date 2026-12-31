import type { Layout } from '../net'
import { weekday } from './real/busy'
import type { Room } from './rooms'
import { TRADE } from './units'
import { cafe, hoursAt } from './irani'
// When a place is open, for whoever wants to go in: the trades keep the hours that their people keep too (units.ts, and `is_open` in the server's layout.py). Hospitals, police, fire stations, hotels, cash machines and homes never close.
type Hours = [from: number, to: number, /** Days on which it stays closed; 0 is Sunday. */ off?: string]
const FAITH: Record<string, Hours> = { temple: [5, 22.5], jain: [5, 21.5], vihar: [6, 21], church: [6, 21], mosque: [4.5, 23], gurudwara: [3, 23], synagogue: [8, 19], agiary: [6, 21] }
const CITY: Record<string, Hours> = { court: [9.5, 18, '06'], post: [9, 17.5, '0'], ward: [9.5, 18.2, '0'], library: [8, 21], cinema: [10, 24.6], stage: [10, 23.2], feast: [7, 24], museum: [10, 18.2, '1'], market: [5, 22], centre: [10, 22], works: [8, 20, '0'], club: [5.6, 22.4] }
const REST: Record<string, Hours> = { school: [6.5, 18.5, '0'], college: [7, 20, '0'], office: [8, 21, '0'] }
export function hoursOf(r: Room): Hours | null {
  const H = r.hall; if (!H) return r.kind === 'mall' ? [11, 22] : null
  if (H.what === 'shop') { const k = H.trade ?? 'u', t = TRADE[k] ?? TRADE.u; return 'iz'.includes(k) ? null : [t[3], t[4], 'na'.includes(k) ? '0' : ''] }
  if (H.known === 'z') return [7.5, 19.5]
  if (H.civic === 'works' && r.id.startsWith('shed')) return H.known === 't' ? null : H.known === 's' ? [6, 23] : [8, 21] // looms run day and night, and goods come early and late
  return (H.civic ? CITY[H.civic] : FAITH[H.what] ?? REST[H.what]) ?? null
}
const clock = (h: number) => { const m = Math.round(h * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const soon = (n: number, day: number, from: number) => `opens ${n === 0 ? '' : n === 1 ? 'tomorrow ' : `on ${DAYS[(day + n) % 7]} `}at ${clock(from)}`
/** Is it open, and if not, when does it open again? `left`: hours until it closes. */
export function openNow(r: Room, hour: number, day: number): { open: boolean; left: number; says: string } {
  const C = r.hall?.what === 'shop' ? cafe(r.name, r.x, r.z) : null; if (C) { if (C.gone) return { open: false, left: 0, says: 'closed for good' }; const own = hoursAt(C, day); if (own && hour >= own[0] && hour < own[1]) return { open: true, left: own[1] - hour, says: '' }; let n = own && hour < own[0] ? 0 : 1; while (!hoursAt(C, (day + n) % 7)) n++; return { open: false, left: 0, says: soon(n, day, hoursAt(C, (day + n) % 7)![0]) } }
  const H = hoursOf(r); if (!H) return { open: true, left: 24, says: '' }
  const [from, to, off = ''] = H, before = (day + 6) % 7; if (to > 24 && hour < to - 24 && !off.includes(String(before))) return { open: true, left: to - 24 - hour, says: '' }
  if (hour >= from && hour < to && !off.includes(String(day))) return { open: true, left: to - hour, says: '' }
  let n = hour < from && !off.includes(String(day)) ? 0 : 1; while (n && off.includes(String((day + n) % 7))) n++
  return { open: false, left: 0, says: soon(n, day, from) }
}
export const isOpen = (r: Room, l: Layout, t: number) => openNow(r, (l.startHour + t / l.minute / 60) % 24, weekday(l, t))
