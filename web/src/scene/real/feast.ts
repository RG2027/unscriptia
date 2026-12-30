import { get, world } from '../../net'

// What the server says about events and festivals. Small, so that the page knows it before the scenes (events.ts) are loaded.
export type Meeting = { id: string; text?: string; name?: string; kind?: string; at: number; until: number; x: number; z: number; guests?: string[] }
export type Fest = { id: string; name?: string; from: number; until: number; /** On the last day of Ganeshotsav: the farewell. On Lakshmi Pujan: the great evening of Diwali. */ stage?: string } | null
/** The server's lists, which old servers do not send. */
export const told = () => world as unknown as { meetings?: Map<string, Meeting>; festival?: Fest }
export const festival = (t: number) => { const f = told().festival; return f && t > f.from - 300 && t < f.until ? f.id : '' }
/** A day off for the city. Ganeshotsav lasts eleven days, and people work on most of them. */
export const dayOff = (t: number) => { const f = festival(t), s = told().festival?.stage; return f !== '' && s !== 'days' && f !== 'navratri' && s !== 'dahan' && s !== 'eve' }
/** The date in Mumbai as month * 100 + day, for what hangs in the streets by the calendar of the real city and not only on a feast of the town. */
export const today = (ms = Date.now()) => { const d = new Date(ms + 19800000); return { y: d.getUTCFullYear(), md: (d.getUTCMonth() + 1) * 100 + d.getUTCDate() } }
/** The nights of Ramzan, the first evening and the last, by the moon: 2027 as in the calendars for India, where it can move by a day. Later years: add a line. */
const RAMZAN: Record<number, [number, number]> = { 2027: [208, 309] }
/** Lamps for Christmas hang in Bandra from the middle of December to the first of January; the promenade of the Reclamation is lit from Christmas Eve on. */
export const xmasLights = (q: { md: number }) => q.md >= 1215 || q.md === 101
export const wonder = (q: { md: number }) => q.md >= 1224 || q.md === 101
export const ramzan = (q: { y: number; md: number }) => { const r = RAMZAN[q.y]; return !!r && q.md >= r[0] && q.md <= r[1] }
/** Until when the loudspeakers may play on a night of Navratri: ten, and midnight on the last three. The town's own single day of it counts as a late one. */
export const garbaTill = (stage?: string) => !stage || +stage.slice(1) >= 7 ? 24 : 22
/** The colour that people wear on each night, 0 to 8: it goes by the day of the week of the first one (2027: a Thursday), as the papers print it. */
export const garbaTone = (stage: string | undefined, from: number) => stage ? Math.max(0, Math.min(8, +stage.slice(1) - 1)) : Math.abs(Math.floor(from / 1440)) % 9
/** Large grounds where the garba of the city is held: name, x, z. */
export const GARBA: [string, number, number][] = [['Kora Kendra Ground', -38626, -2583], ['Pramod Mahajan Sports Complex', -38316, -1036]]
/** What the lanes set up by themselves on Ganeshotsav, Diwali, Holi and Navratri: a small pandal, lamps and rangoli, colours, or a garba, on the open grounds that the map knows. Which grounds, and how it looks, is our own guess: no map has them. On the day of the farewell they stand empty. */
export function lanes(t: number, x: number, z: number, r: number): Meeting[] {
  const f = told().festival, l = get().layout as unknown as { city?: { grounds?: number[][] } } | null; if (!f || !(f.id === 'ganpati' && f.stage !== 'visarjan' || f.id === 'diwali' || f.id === 'holi' || f.id === 'navratri') || t <= f.from - 300 || t >= f.until) return []
  const now = [...told().meetings?.values() ?? []], few = f.id === 'holi' || f.id === 'navratri' ? 5 : 8; if (f.id === 'navratri') for (const [name, a, b] of GARBA) if (Math.hypot(a - x, b - z) < r + 30) now.push({ id: 'garba' + a, name, kind: 'festival', at: f.from, until: f.until, x: a, z: b }); const big = now.filter(m => m.id.startsWith('garba')); return [...big, ...(l?.city?.grounds ?? []).filter(g => Math.abs(g[0] - x) < r && Math.abs(g[1] - z) < r && Math.hypot(g[0] - x, g[1] - z) < r && Math.abs(Math.round(g[0] * 3 + g[1] * 7)) % 10 < few && !now.some(m => Math.hypot(m.x - g[0], m.z - g[1]) < 90)).map(g => ({ id: `lane${Math.round(g[0])}_${Math.round(g[1])}`, name: '', kind: 'festival', at: f.from, until: f.until, x: g[0], z: g[1] }))]
}
/** Where fires, stalls, cribs and rows of prayer stand now (real/revels.ts): x, z and the room they need. Nothing is parked or sold there. id: changes with the list. */
export const revel = { now: [] as [number, number, number][], id: 0 }
