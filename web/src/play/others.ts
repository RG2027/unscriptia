// The other people who play in the city: what the server tells of them, twice a second and only of those near the viewer, and where each of them is at a moment in between. Only numbers and words, so that the tests read it too.
import { whole, type Self } from '../me.ts'

/** What is heard of one: where he is (in a vehicle: where that is), what he does, where, and his place in the vehicle. */
export type Row = [id: string, x: number, z: number, y: number, turn: number, what: string, place: string, sx?: number, sz?: number, st?: number, high?: number]
export type Stall = { id: string; kind: string; name: string; level: number; x: number; z: number; face: number }
type Step = { t: number; x: number; z: number; y: number; turn: number; sx: number; sz: number; st: number }
export type Other = { id: string; who: Self; firm: Stall | null; /** Everything that he runs. */ firms: Stall[]; what: string; /** Since when he does it, in seconds of the page. */ since: number; place: string; /** Of his eyes above the floor of the vehicle, if he sits in it. */ high: number; steps: Step[]; /** When he was heard of last. */ heard: number }
export type Spot = { x: number; z: number; y: number; turn: number; sx: number; sz: number; st: number; speed: number }
export const others = new Map<string, Other>()
/** Everybody is shown this much later than he is: then the next word about him is there already, and he walks on evenly. */
export const LATE = .8
/** Counts who comes, goes, changes his clothes or his place. */
export const list = { n: 0 }
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0, word = (v: unknown, most: number) => typeof v === 'string' ? v.slice(0, most) : ''
function stall(raw: unknown): Stall | null { const f = raw as Stall | null; return f && typeof f === 'object' && typeof f.kind === 'string' && [f.x, f.z, f.face, f.level].every(Number.isFinite) ? { id: word(f.id, 20), kind: f.kind, name: word(f.name, 28), level: f.level, x: f.x, z: f.z, face: f.face } : null }
const runs = (raw: { firm?: unknown; firms?: unknown }) => [raw.firm, ...(Array.isArray(raw.firms) ? raw.firms.slice(0, 8) : [])].map(stall).filter(f => !!f)
/** One word of the server. t: seconds of the page. */
export function hear(m: { w?: Row[]; c?: Record<string, Self & { firm?: unknown; firms?: unknown }>; x?: string[] }, t: number) {
  for (const id of m.x ?? []) if (others.delete(id)) list.n++
  for (const [id, raw] of Object.entries(m.c ?? {})) {
    const who = whole(raw), o = others.get(id); if (!who) continue; list.n++
    if (o) { o.who = JSON.stringify(o.who) === JSON.stringify(who) ? o.who : who; o.firms = runs(raw); o.firm = o.firms[0] ?? null } else { const firms = runs(raw); others.set(id, { id, who, firm: firms[0] ?? null, firms, what: '', since: 0, place: '', high: 0, steps: [], heard: t }) }
  }
  for (const r of m.w ?? []) {
    const o = others.get(r[0]); if (!o) continue; const q: Step = { t, x: num(r[1]), z: num(r[2]), y: num(r[3]), turn: num(r[4]), sx: num(r[7]), sz: num(r[8]), st: num(r[9]) }, place = word(r[6], 70), what = word(r[5], 20), last = o.steps.at(-1)
    if (what !== o.what) { o.what = what; o.since = t } o.high = num(r[10]); o.heard = t
    if (place !== o.place || last && Math.hypot(q.x - last.x, q.z - last.z) > 45) { if (place !== o.place) list.n++; o.place = place; o.steps = [q]; continue } // through a door, or to another part of the city: there is no way in between
    if (last && t - last.t > .9) o.steps.push({ ...last, t: t - .55 }) // he stood still until just now
    o.steps.push(q); if (o.steps.length > 8) o.steps.shift()
  }
}
const turned = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
/** Where he is shown at a moment. */
export function at(o: Other, t: number, out: Spot): Spot | null {
  const S = o.steps, T = t - LATE; if (!S.length) return null; let i = S.length - 1; while (i > 0 && S[i].t > T) i--; const a = S[i], b = S[i + 1]
  if (!b || a.t > T) return Object.assign(out, a, { speed: 0 })
  const k = (T - a.t) / Math.max(.001, b.t - a.t), f = (p: number, q: number) => p + (q - p) * k; out.x = f(a.x, b.x); out.z = f(a.z, b.z); out.y = f(a.y, b.y); out.turn = turned(a.turn, b.turn, k); out.sx = f(a.sx, b.sx); out.sz = f(a.sz, b.sz); out.st = turned(a.st, b.st, k)
  out.speed = (o.place && !o.place.startsWith('r:') ? Math.hypot(b.sx - a.sx, b.sz - a.sz) : Math.hypot(b.x - a.x, b.z - a.z)) / Math.max(.05, b.t - a.t); return out
}
/** A vehicle by its word: which kind, which part of it, and which one. Of those that drive only for one viewer, like a rickshaw, it is the name of the player who hired it, after an @. */
export type Place = { kind: string; part: number; id: string }
export const placeOf = (word: string): Place | null => { const m = /^([a-z]+):(\d+):(.+)$/.exec(word); return m && m[1] !== 'r' ? { kind: m[1], part: +m[2], id: m[3] } : null }
/** Rickshaws, taxis, scooters and buses drive by themselves in each browser; trains, ferries and aircraft go by the clock of the city and are the same for all. */
export const OWN = /^(auto|taxi|scooter|car|bus)$/
/** The words of one who rides: his own rickshaw carries his name, and that of another player keeps the other's. */
export const wordFor = (kind: string, part: number, id: string, me: string) => `${kind}:${OWN.test(kind) ? 0 : part}:${OWN.test(kind) ? id.startsWith('@') ? id : '@' + me : id}`
/** Does this row say something new? Small moves are not worth a word. */
export function differs(a: Row | null, b: Row): boolean { return !a || a[5] !== b[5] || a[6] !== b[6] || Math.hypot(a[1] - b[1], a[2] - b[2]) > .07 || Math.abs(a[3] - b[3]) > .05 || Math.abs(Math.sin((a[4] - b[4]) / 2)) > .04 || Math.hypot((a[7] ?? 0) - (b[7] ?? 0), (a[8] ?? 0) - (b[8] ?? 0)) > .07 || Math.abs(Math.sin(((a[9] ?? 0) - (b[9] ?? 0)) / 2)) > .06 || Math.abs((a[10] ?? 0) - (b[10] ?? 0)) > .05 }

// --- walking along with somebody ---
/** The way that he has gone, for whoever follows: one crumb for each step of a metre. */
export type Trail = { to: string; pts: [number, number][]; x: number; z: number; /** When he came nearer last, and how far it was. */ near: number; when: number }
export function crumb(w: Trail, x: number, z: number) { w.x = x; w.z = z; const p = w.pts.at(-1); if (!p || Math.hypot(p[0] - x, p[1] - z) > 1) { w.pts.push([x, z]); if (w.pts.length > 90) w.pts.shift() } }
/** Which way to go now: ahead and to the left as the keys say it, and whether to run. Null beside him. */
export function led(w: Trail, x: number, z: number, yaw: number): [f: number, l: number, fast: boolean] | null {
  const d = Math.hypot(w.x - x, w.z - z); if (d < 1.9) { w.pts.length = 0; return null }
  for (let i = w.pts.length - 1; i >= 0; i--) if (Math.hypot(w.pts[i][0] - x, w.pts[i][1] - z) < 1) { w.pts.splice(0, i + 1); break } // past this one: on to the next
  const [px, pz] = w.pts[0] ?? [w.x, w.z], a = Math.atan2(px - x, pz - z) - yaw; return [Math.cos(a), Math.sin(a), d > 6]
}
