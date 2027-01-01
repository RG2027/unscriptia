import { create } from 'zustand'
import { toast, world } from '../net'
import { rs } from '../rupees'
import { chime } from '../sound'

// Missions: small stories with places to go to, alone, with friends or with somebody of the city. The server makes them, looks itself whether somebody is there, and pays (server/unscriptia/api/missions.py). Here they are shown, and the server is asked only when he stands at a place.
export type Offered = { kind: string; title: string; who: string; text: string; stops: string[]; /** Metres in all. */ far: number; pay: number; secs: number; /** How many it takes. */ crew: number; agent: boolean }
export type Stop = { k: string; name: string; x: number; z: number; /** One of the people, who walks about. */ who?: string; /** Who of the players has been there. */ got: string | null }
export type Mission = { id: string; kind: string; title: string; text: string; /** One after the other, and not as one likes. */ order: boolean; /** Seconds in which the last two must be done, or 0. */ once: number; need: number; agent: boolean; stops: Stop[]; crew: { id: string; name: string }[]; left: number; pay: number }
export type End = { title: string; n: number; late: boolean; /** What one is called from now on. */ name?: string }
export type Told = { n?: number; name?: string; next?: number; left?: number; on?: Mission; offers?: Offered[]; end?: End; ask?: { id: string; name: string; title: string }; say?: string; got?: string }
type State = { n: number; name: string; next: number; left: number; on: (Mission & { until: number }) | null; offers: Offered[] | null; end: End | null; ask: Told['ask'] | null }
export const useMission = create<State>(() => ({ n: 0, name: '', next: 0, left: 0, on: null, offers: null, end: null, ask: null }))
/** As near as the server wants him, and a little nearer: to a place, and to somebody. */
export const NEAR = 24, PERSON = 10
const clock = () => performance.now() / 1000
/** What the server says of it. */
export function hears(t: Told) {
  const { n, name, next, left } = t, was = useMission.getState(); if (n !== undefined) useMission.setState({ n, name, next, left, on: t.on ? { ...t.on, until: clock() + t.on.left } : null, ...(t.on && { offers: null }) })
  if (t.offers) useMission.setState({ offers: t.offers }); if (t.ask) useMission.setState({ ask: t.ask }); if (t.say) toast(t.say)
  else if (t.got) { const q = t.on, done = q ? q.stops.filter(s => s.got).length : 0; toast(q ? `${t.got}: ${q.stops.length - done} to go.` : t.got) }
  if (t.end) { chime('paid'); const end = t.end; useMission.setState({ end }); window.setTimeout(() => useMission.getState().end === end && useMission.setState({ end: null }), 12000) }
  return was
}
/** Where a stop is now: whoever walks about is where the city sees him. */
export function spot(s: Stop, where: (id: string) => { x: number; z: number } | null) { return s.who && world.agents.has(s.who) ? where(s.who) ?? s : s }
/** The stops that can be done now. Where all meet again at the end, that comes last. */
export function open(m: Mission): Stop[] { const left = m.stops.filter(s => !s.got); return m.order ? left.slice(0, 1) : left.length > 1 ? left.filter(s => s.k !== 'home') : left }
/** The one to which the arrow points: of those that are open the nearest. */
export function toward(m: Mission, x: number, z: number, where: (id: string) => { x: number; z: number } | null) {
  let best: { s: Stop; x: number; z: number; d: number } | null = null; for (const s of open(m)) { const p = spot(s, where), d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { s, x: p.x, z: p.z, d } } return best
}
export const time = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')} h` : `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
export const far = (m: number) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`
/** What is still in the way of it, in one sentence. */
export const wants = (m: Mission, along: number) => m.crew.length < m.need ? 'Takes two of you: stand beside a friend, press their name and ask them.' : m.agent && !along ? 'Your guest has to come along: ask one of your friends of the city.' : ''
export const paid = (e: End) => `${rs(e.n)}${e.late ? ', a half, because it was late' : ''}`
