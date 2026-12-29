import { get, world } from '../../net'

// What the server says about events and festivals. Small, so that the page knows it before the scenes (events.ts) are loaded.
export type Meeting = { id: string; text?: string; name?: string; kind?: string; at: number; until: number; x: number; z: number; guests?: string[] }
export type Fest = { id: string; name?: string; from: number; until: number; /** On the last day of Ganeshotsav: the farewell. On Lakshmi Pujan: the great evening of Diwali. */ stage?: string } | null
/** The server's lists, which old servers do not send. */
export const told = () => world as unknown as { meetings?: Map<string, Meeting>; festival?: Fest }
export const festival = (t: number) => { const f = told().festival; return f && t > f.from - 300 && t < f.until ? f.id : '' }
/** A day off for the city. Ganeshotsav lasts eleven days, and people work on most of them. */
export const dayOff = (t: number) => festival(t) !== '' && told().festival?.stage !== 'days'
/** What the lanes set up by themselves on Ganeshotsav and Diwali: a small pandal, or lamps and rangoli, on the open grounds that the map knows. Which grounds, and how it looks, is our own guess: no map has them. On the day of the farewell they stand empty. */
export function lanes(t: number, x: number, z: number, r: number): Meeting[] {
  const f = told().festival, l = get().layout as unknown as { city?: { grounds?: number[][] } } | null; if (!f || !(f.id === 'ganpati' && f.stage !== 'visarjan' || f.id === 'diwali') || t <= f.from - 300 || t >= f.until) return []
  const now = [...told().meetings?.values() ?? []]; return (l?.city?.grounds ?? []).filter(g => Math.abs(g[0] - x) < r && Math.abs(g[1] - z) < r && Math.hypot(g[0] - x, g[1] - z) < r && Math.abs(Math.round(g[0] * 3 + g[1] * 7)) % 10 < 8 && !now.some(m => Math.hypot(m.x - g[0], m.z - g[1]) < 90)).map(g => ({ id: `lane${Math.round(g[0])}_${Math.round(g[1])}`, name: '', kind: 'festival', at: f.from, until: f.until, x: g[0], z: g[1] }))
}
