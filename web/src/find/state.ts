import { away, grab } from '../files'
import { create } from 'zustand'
import { stop as stopTour } from '../camera/director'
import { aim, flyAbove, flyPlace } from '../camera/Rig'
import { get, now, onlyTaxis, set, toast, type Layout } from '../net'
import { rs } from '../rupees'
import { METRO_EVERY, METRO_REST, metroLineOf, metroRide, piece } from '../scene/metros'
import { fare as meter, townHour } from '../scene/road'
import { corridors, DECK, frameOf, LINE, lines, loadLines, metroHalts, sideOf, STAIR } from '../scene/rails'
import type { Way } from './graph'
import { PINS } from './pins'
import { network, plan, trainFare, type Net, type Ride, type Train } from './rail'
import type { Ask } from './route.worker'
import { address, Finder, type Index, type Place } from './search'
import { far, long, metres, pointAt, steps, type Step } from './words'

// Everything about finding a place and going there, apart from how it looks: the index, the ways, and what is open.
export type Leg = { mode: 'walk' | 'ride' | 'train'; pts: number[]; s: number[]; length: number; time: number; color: string; title: string; sub: string; steps: Step[]; ride?: Ride; stops?: string[]; /** Rupees on the meter. */ fare?: number }
export type Kind = 'train' | 'ride' | 'walk'
export type Plan = { mode: Kind; legs: Leg[]; time: number; length: number; fare: number }
type Find = {
  open: '' | 'search' | 'place' | 'way' | 'go'
  /** Which end of the way is being looked up, or nothing for a place to see. */
  end: '' | 'from' | 'to'; place: Place | null; from: Place | null; to: Place | null; plans: Partial<Record<Kind, Plan | 'busy' | string>>; mode: Kind; ready: boolean; error: string
  /** On the way: metres done, the step, and what is left. */
  paused: boolean; fast: number; step: number; left: number; time: number
}
export const useFind = create<Find>(() => ({ open: '', end: '', place: null, from: null, to: null, plans: {}, mode: 'train', ready: false, error: '', paused: false, fast: 1, step: 0, left: 0, time: 0 }))
export const F = useFind.getState, put = useFind.setState
export const COLORS = { walk: '#2f7fd6', ride: '#1a5fc4' }

let finder: Finder | null = null, asked: Promise<Finder> | null = null, net: Net | null = null
export const theFinder = () => finder
/** Our own shops and stalls: they are not on the map of OpenStreetMap. */
const own = (l: Layout): Place[] => Object.entries(l.places).filter(([id, p]) => (p.style === 'stall' || p.board) && !id.endsWith('_police')).map(([, p]) => ({ name: p.name, kind: p.board ? 'other' : 'food', x: p.x, z: p.z, area: l.areas.find(a => a.id === p.area)?.name ?? '', side: 0, locality: '', road: '', pin: '', no: '' })).concat(ISLAND.map(([name, kind, x, z]) => ({ name, kind, x, z, area: 'Elephanta Island', side: 0, locality: '', road: '', pin: '', no: '' })))
/** The places of the island, which the address book of the mainland does not have. */
const ISLAND: [string, Place['kind'], number, number][] = [['Elephanta Island', 'sight', -10236, -11080], ['Elephanta Caves', 'sight', -10244, -11080], ['Elephanta Caves Jetty', 'other', -11215, -11002], ['Raj Bandar', 'area', -9510, -11280], ['Mora Bandar', 'area', -10840, -12005], ['Shet Bandar', 'area', -10560, -10800]]
/** The search index, fetched when somebody first looks for something. */
export function loadFinder() {
  return asked ??= (async () => {
    const l = get().layout; if (!l) throw new Error('The city is still loading. Try again in a moment.')
    const [r] = await Promise.all([grab(`/city/${l.city.v}/find.json`), loadLines(l)]); if (!r.ok) throw new Error('The address book did not load. Try again.')
    const d = await r.json() as Index
    finder = await Finder.open(d, l.areas.map(a => a.name), PINS, sideOf, own(l)); net = network(l, { stations: lines!.stations, frame: frameOf, corridors, lines: LINE, halts: metroHalts, metro: metroLineOf, ride: metroRide, rest: METRO_REST, every: METRO_EVERY }); put({ ready: true, error: '' }); return finder
  })().catch(e => { asked = null; put({ error: (e as Error).message }); throw e })
}
/** What the camera looks at. */
export const view = () => ({ x: aim.x, z: aim.z })
/** Where one looked before the search moved the camera: the usual start of a way. */
let before: { x: number; z: number } | null = null
export const seeker = () => before ?? view()
export function openSearch(end: Find['end'] = '') {
  if (get().replay) return; stopTour(); if (!F().open) before = view(); set({ sel: null, follow: false, dialog: null, mineOpen: false }); put({ open: 'search', end }); loadFinder().catch(() => {})
}
export function closeFind() { const s = F(); if (s.open === 'search' && s.end) return put({ open: 'way', end: '' }); put({ open: '', end: '', place: null, plans: {}, from: null, to: null }); before = null; link(null) }
/** The address bar holds the place that is open, without a new entry in the history. */
function link(p: Place | null) { if (p) history.replaceState(null, '', hashOf(p)); else if (location.hash.startsWith('#/place/')) history.replaceState(null, '', location.pathname + location.search) }
export const hashOf = (p: Place) => `#/place/${Math.round(p.x * 10) / 10},${Math.round(p.z * 10) / 10},${encodeURIComponent(p.kind === 'spot' ? '' : p.name)}`
export function openPlace(p: Place, fly = true) {
  if (!before) before = view(); set({ sel: null, follow: false, dialog: null }); put({ open: 'place', end: '', place: p, plans: {} }); link(p); keep(p); if (fly) flyPlace(p.x, p.z)
}
export const again = (): Place[] => { try { return (JSON.parse(localStorage.getItem('find') ?? '[]') as Place[]).filter(p => p && typeof p.name === 'string' && Number.isFinite(p.x) && Number.isFinite(p.z)).slice(0, 6) } catch { return [] } }
function keep(p: Place) { if (p.kind === 'spot') return; try { localStorage.setItem('find', JSON.stringify([p, ...again().filter(q => q.name !== p.name || Math.abs(q.x - p.x) > 5)].slice(0, 6))) } catch { /* no room, no matter */ } }
export function choose(p: Place) { const { end, from, to } = F(); if (!end) return openPlace(p); keep(p); directions(end === 'from' ? p : from, end === 'to' ? p : to) }

// --- a link to a place: #/place/x,z,name. The name is only shown when the map knows it there. ---
async function fromLink() {
  const m = location.hash.match(/^#\/place\/(-?[\d.]{1,9}),(-?[\d.]{1,9}),([^,]{0,240})$/); if (!m) return
  const l = get().layout; if (!l) { const un = setInterval(() => { if (get().layout) { clearInterval(un); fromLink() } }, 200); return }
  const x = +m[1], z = +m[2]; let name = ''; try { name = decodeURIComponent(m[3]) } catch { /* a broken link still has its point */ }
  if (!Number.isFinite(x + z) || x > Math.max(300, l.city.x0) || x < l.city.x1 || z < l.city.z0 || z > Math.max(l.city.z1, 100)) return toast('This place is not on the map.')
  if (!before) before = { x, z }; set({ sel: null, follow: false, dialog: null, director: null }); flyPlace(x, z)
  try { const f = await loadFinder(), p = f.places.find(p => p.name === name && Math.hypot(p.x - x, p.z - z) < 8) ?? f.closest(x, z, 3)?.p ?? f.spot(x, z); openPlace({ ...p, x, z }, false) } catch (e) { toast((e as Error).message) }
}
addEventListener('hashchange', fromLink); setTimeout(fromLink)

// --- the ways ---
let worker: Worker | null = null, n = 0; const waiting = new Map<number, (r: { way?: Way | null; error?: string }) => void>()
function street(from: [number, number], to: [number, number], mode: 'walk' | 'ride'): Promise<Way | null> {
  const l = get().layout!; 
  if (!worker) { worker = new Worker(new URL('./route.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id) }; worker.onerror = () => { waiting.forEach(f => f({ error: 'The way could not be found. Try again.' })); waiting.clear(); worker = null } }
  const ask: Ask = { id: ++n, base: `${location.origin}/city/${l.city.v}`, away: away(`/city/${l.city.v}/`), has: l.city.has, from, to, mode, bridges: (lines?.stations ?? []).map(s => { const f = frameOf(s), b = s.bridge, at = (x: number, z: number, y: number): [number, number, number] => [...f.out(x, z), y]; return { p: [...(b.walk ? [at(b.walk[0], b.walk[1], 0)] : []), at(b.x - STAIR, b.z[0], 0), at(b.x, b.z[0], DECK + f.y), at(b.x, b.z[1], DECK + f.y), at(b.x - STAIR, b.z[1], 0)] } }) }
  return new Promise((done, fail) => { waiting.set(ask.id, r => r.error ? fail(new Error(r.error)) : done(r.way ?? null)); worker!.postMessage(ask) })
}
const near = (x: number, z: number) => finder!.closest(x, z, 32, p => !/flats|building|other/.test(p.kind))?.p.name ?? ''
function streetLeg(w: Way, mode: 'walk' | 'ride', to: string): Leg {
  const cab = onlyTaxis(w.pts[0], w.pts[1]) ? 'Taxi' : 'Rickshaw'
  return { mode, pts: w.pts, s: metres(w.pts), length: w.length, time: w.time + (mode === 'ride' ? 60 : 0), ...(mode === 'ride' && { fare: rideFare(w.length, cab) }), color: COLORS[mode], title: `${mode === 'walk' ? 'Walk' : cab} to ${to}`, sub: `${long(w.time + (mode === 'ride' ? 60 : 0))}, ${far(w.length)}${mode === 'ride' ? `, ${rs(rideFare(w.length, cab))}` : ''}`, steps: steps(w, mode === 'ride', (x, z, d) => finder!.roadAt(x, z, 30, d), near) }
}
/** What the meter says at the end: the rates of road.ts. */
const rideFare = (metres: number, cab: string) => meter(cab === 'Taxi' ? 'taxi' : 'auto', metres, townHour(get().layout!, now()))
const seconds = (m: number) => { const d = m * 1.35; return d < 1600 ? d / 1.3 : d / 5.5 + 180 }
const gate = (id: string, x: number, z: number) => net!.stations.get(id)!.gates.reduce((p, q) => Math.hypot(q[0] - x, q[1] - z) < Math.hypot(p[0] - x, p[1] - z) ? q : p)
/** The stations worth trying from a point, with the seconds to get there: the closest ones, two of each line. */
function stops(x: number, z: number) {
  const n: Record<string, number> = {}, all = [...net!.stations.values()].filter(s => s.halt || s.plats[1] || s.plats[0]).map(s => { const g = gate(s.id, x, z); return [s.id, seconds(Math.hypot(g[0] - x, g[1] - z)), s.corr] as [string, number, string] }).sort((a, b) => a[1] - b[1])
  return new Map(all.filter(q => q[1] < all[0][1] + 1500 && (n[q[2]] = (n[q[2]] ?? 0) + 1) < 3).slice(0, 7).map(q => [q[0], q[1]]))
}
/** The stations close to a place, and how long one walks there: about, by the straight line. */
export function nearestStation(p: Place) { if (!net) return null; const s = [...stops(p.x, p.z)][0]; if (!s) return null; const g = gate(s[0], p.x, p.z), d = Math.hypot(g[0] - p.x, g[1] - p.z) * 1.35; return { name: net.stations.get(s[0])!.name, walk: d / 1.3, far: d } }
/** The points along the rails between two stops. */
function along(t: Train, a: number, b: number) {
  const S = (i: number) => net!.stations.get(t.stops[i][0])!, A = S(a), B = S(b), pts: number[] = [], c = corridors.get(t.row)
  if (A.halt && B.halt) for (let i = a; i < b; i++) { const p = S(i).halt!, q = S(i + 1).halt!, way = p.way >= 0 && p.way === q.way, n = Math.max(1, Math.round(Math.hypot(p.x - q.x, p.z - q.z) / 25)), list = way ? piece(lines!.metro[p.way], p.at, q.at) : Array.from({ length: n + 1 }, (_, k) => [p.x + (q.x - p.x) * k / n, p.z + (q.z - p.z) * k / n]); list.forEach(([x, z], k) => { if (k || i === a) pts.push(x, z, way ? 12.6 : 1.15) }) }
  else { const step = (B.v < A.v ? -1 : 1) * 25, end = Math.floor(Math.abs(B.v - A.v) / 25); for (let k = 0; k <= end + 1; k++) { const v = k > end ? B.v : A.v + step * k, p = c!.at(v, t.track); pts.push(p.x, p.z, 1.15 + p.y) } }
  return pts
}
function trainLeg(r: Ride, i: number, all: Ride[]): Leg {
  const t = r.train, row = net!.rows[t.row], A = net!.stations.get(t.stops[r.a][0])!, B = net!.stations.get(t.stops[r.b][0])!, between = t.stops.slice(r.a, r.b + 1), sec = t.stops[r.b][1] - t.stops[r.a][2], count = r.b - r.a, pts = along(t, r.a, r.b), metro = !!A.halt
  const s = metres(pts)
  const was = i ? net!.stations.get(all[i - 1].train.stops[all[i - 1].b][0])!.name : '', plat = A.plats[t.track], off = B.plats[t.track], on = plat ? `, platform ${plat}` : '', the = metro ? row.name.replace(/^M/, 'm') : 'the ' + row.name, title = metro ? `Metro towards ${t.to}` : `${t.kind ? t.kind + ' train' : 'Train'} towards ${t.to}`, sub = `${A.name}${on}. ${count} ${count === 1 ? 'stop' : 'stops'}, ${long(sec)}`
  const change = !i ? '' : was !== A.name ? `Get off at ${was} and walk to ${A.name} on ${the}${on}` : all[i - 1].train.row !== t.row ? `Change at ${A.name} to ${the}${on}` : `Change at ${A.name} to the ${t.kind ? t.kind.toLowerCase() + ' ' : ''}train to ${t.to}${on}`
  return { mode: 'train', pts, s, length: s[s.length - 1], time: r.wait + r.walk + sec, color: row.color, title, sub: `${row.name}. ${sub}`, ride: r, stops: between.map(q => net!.stations.get(q[0])!.name), steps: [
    { icon: 'wait', text: change || `Wait for the ${metro ? 'metro' : 'train'}${plat ? ` on platform ${plat}` : ''}`, sub: `every ${Math.round(t.every / 60)} min${r.walk > 100 ? `, ${long(r.walk)} on foot` : ''}`, at: 0, length: 0 }, { icon: 'train', text: `${title}, ${count} ${count === 1 ? 'stop' : 'stops'} to ${B.name}`, sub: `${row.name}, ${long(sec)}`, at: 1, length: s[s.length - 1] }, { icon: 'end', text: `Get off at ${B.name}${off ? `, platform ${off}` : ''}`, sub: '', at: Math.max(2, s[s.length - 1] - 160), length: 160 }] }
}
async function byTrain(a: Place, b: Place): Promise<Plan | string> {
  const trip = plan(net!, stops(a.x, a.z), stops(b.x, b.z)); if (!trip) return 'No train goes there.'
  const g = gate(trip.from, a.x, a.z), h = gate(trip.to, b.x, b.z), name = (id: string) => net!.stations.get(id)!.name + ' Station', way = async (p: [number, number], q: [number, number], to: string) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 25) return null; const m = d * 1.35 < 1600 ? 'walk' as const : 'ride' as const, w = await street(p, q, m) ?? await street(p, q, m === 'walk' ? 'ride' : 'walk'); if (!w) throw new Error(`No street leads to ${to}.`); return streetLeg(w, m, to) }
  const is = (p: Place, id: string) => p.kind === 'station' && p.name === name(id) // from a station, or to one: the train is at the door
  const [first, last] = await Promise.all([is(a, trip.from) ? null : way([a.x, a.z], g, name(trip.from)), is(b, trip.to) ? null : way(h, [b.x, b.z], b.name)]), legs = [first, ...trip.rides.map(trainLeg), last].filter(q => !!q)
  return { mode: 'train', legs, time: legs.reduce((s, q) => s + q.time, 120), length: legs.reduce((s, q) => s + q.length, 0), fare: trainFare(net!, trip) + legs.reduce((s, q) => s + (q.fare ?? 0), 0) }
}
async function byStreet(a: Place, b: Place, mode: 'walk' | 'ride'): Promise<Plan | string> {
  const line = Math.hypot(a.x - b.x, a.z - b.z); if (line > (mode === 'walk' ? 8000 : 25000)) return mode === 'walk' ? 'Too far to walk.' : 'Too far for a ride. Take the train.';
  const w = await street([a.x, a.z], [b.x, b.z], mode); if (!w) return mode === 'walk' ? 'No footpath leads there.' : 'No road leads there.'; const leg = streetLeg(w, mode, b.name); return { mode, legs: [leg], time: leg.time, length: leg.length, fare: leg.fare ?? 0 }
}
let turn = 0
export async function directions(from: Place | null, to: Place | null) {
  const me = ++turn; put({ open: 'way', end: '', from, to, plans: {}, error: '' }); link(null)
  try {
    const f = await loadFinder(); if (me !== turn) return
    if (!from && to) { const v = seeker(); if (Math.hypot(v.x - to.x, v.z - to.z) > 60) { const s = f.spot(v.x, v.z); from = { ...s, name: 'My view', road: s.road, no: '', kind: 'spot' }; put({ from }) } }
    if (!from || !to) return; const A = from, B = to
    if (Math.hypot(A.x - B.x, A.z - B.z) < 15) return put({ error: 'You are there already.' })
    put({ plans: { train: 'busy', ride: 'busy', walk: 'busy' } }); 
    const one = async (k: Kind, w: Promise<Plan | string>) => { let p: Plan | string; try { p = await w } catch (e) { p = (e as Error).message } if (me === turn) put(s => ({ plans: { ...s.plans, [k]: p } })) }
    await Promise.all([one('train', byTrain(A, B)), one('ride', byStreet(A, B, 'ride')), one('walk', byStreet(A, B, 'walk'))]); if (me !== turn) return
    // The quickest way is shown first, but nobody takes a train or a rickshaw for a few minutes on foot.
    const all = Object.values(F().plans).filter((p): p is Plan => typeof p === 'object').map(p => [p.time + (p.mode === 'walk' ? 0 : 240), p] as const).sort((a, b) => a[0] - b[0]); if (all[0]) put({ mode: all[0][1].mode }); if (F().open === 'way') { const g = all[0]?.[1].legs.find(q => q.length > 60) ?? all[0]?.[1].legs[0]; if (g) { const q = pointAt(g.pts, g.s, 260); flyAbove(A.x, A.z, q[0], q[1]) } }
  } catch (e) { if (me === turn) put({ error: (e as Error).message }) }
}
export const current = (s = F()) => { const p = s.plans[s.mode]; return p && typeof p === 'object' ? p : null }
export const swap = () => { const { from, to } = F(); directions(to, from) }
/** Pressing a house in the city: its name if it has one, otherwise what is near. */
export async function ask(x: number, z: number, own: (p: Place) => boolean) { try { const f = await loadFinder(), p = f.closest(x, z, 140, own)?.p ?? f.spot(x, z); openPlace(p.kind === 'spot' ? { ...p, x, z } : p, false) } catch (e) { toast((e as Error).message) } }
export const copy = async (text: string, done: string) => { try { await navigator.clipboard.writeText(text); toast(done) } catch { toast(text) } }
export const full = (p: Place) => [p.name, address(p)].filter(Boolean).join(', ')
/** Is somebody using the search or on the way? Then the Director stays away. */
export const busy = () => !!F().open
