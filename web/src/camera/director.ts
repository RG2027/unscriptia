import { roomAt } from '../scene/rooms'
import { get, now, set, spotOf, world, type Agent, type Layout } from '../net'

/** One shot of the Director: a person, or a view over a part of the city. */
export type Shot = { n: number; who: string | null; area: string; view: number; since: number }

/** Views over an area, seen from its station: target, then camera. The platforms, the line, the street, and the roofs. */
const VIEWS = [[30, 2, 0, 120, 26, 52], [-20, 3, 0, 60, 12, -46], [40, 6, 60, -60, 60, 150], [-60, 4, 0, 90, 88, -130], [70, 3, 4, 128, 9, 14], [60, 4, -60, -70, 46, -150]]
/** The famous sights near a station come first: where they stand on the map, target, then camera. */
export const SIGHTS: Record<string, [name: string, x: number, z: number, view: number[]][]> = {
  churchgate: [['Marine Drive', -7100, 230, [-160, 6, 10, 150, 26, 80]], ['Gateway of India', -5644, -872, [0, 12, 0, 66, 9, -40]], ['Elephanta Caves', -10238, -11080, [2, 72, 0, -42, 82, 20]], ['Elephanta Pier', -10760, -11047, [0, 3, 0, -70, 16, 26]], ['Oval Maidan', -6488, -278, [0, 8, -60, 60, 16, 20]]],
  charniroad: [['Girgaon Chowpatty', -9300, 1500, [0, 3, 0, 22, 7, 26]]], matungaroad: [['Shivaji Park', -17290, -1254, [0, 2, 0, 28, 12, -24]]],
  bandra2: [['Bandstand', -19650, 590, [0, 2, 30, 58, 12, 46]], ['Mount Mary Church', -19437, 378, [0, 11, 0, -40, 18, 44]]], vileparle: [['Juhu Beach', -25010, 20, [-4, 3, 0, 26, 7, 4]]], khar: [['Carter Road', -21780, 360, [0, 2, 36, 56, 12, 52]]], borivali2: [['National Park Gate', -39908, -3985, [0, 5, 0, 30, 14, 44]]],
}
/** The views of an area: [x, z, target and camera from there, and how far that view is turned]. */
export function scenes(l: Layout, id: string): [number, number, number[], number][] { const a = l.areas.find(q => q.id === id) ?? l.areas[0], own = (SIGHTS[id] ?? []).map(q => [q[1], q[2], q[3], 0] as [number, number, number[], number]); return [...own, ...own, ...VIEWS.map(v => [a.x, a.platform.z, v, a.ang ?? 0] as [number, number, number[], number])] }
const far = (a: Agent, b: { x: number; platform: { z: number } }) => { const [x, z] = spotOf(a); return Math.hypot(x - b.x, z - b.platform.z) }
let lately: string[] = [], views: string[] = [], timer = 0
/** What each person was doing when they were last shown. The same thing is not shown twice, except a talk. */
const told = new Map<string, string>()

/** What is worth watching? Talks first, then people who build, travel or work. Nobody asleep, and nobody twice in a row. */
function worth(a: Agent, by: Layout['areas'][number]) {
  const k = a.act.kind, left = a.act.until - now(); if (k === 'sleep' || roomAt(...spotOf(a), a.act.floor) || (left < 6 && k !== 'talk')) return 0
  if (k !== 'talk' && told.get(a.id) === a.act.label) return 0
  const v = k === 'talk' ? 7 : k === 'build' ? 6 : a.act.ride ? 4 : k === 'work' ? 2.6 : k === 'walk' ? 1.5 : 1.2
  return v * v * (far(a, by) < 900 ? 2 : 1) * (get().me?.agents.includes(a.id) ? 1.6 : 1) * (lately.includes(a.id) || (a.act.with && lately.includes(a.act.with)) ? .06 : 1)
}
function next(first = false) {
  const l = get().layout, old = get().director; if (!l) return
  const by = l.areas.find(a => a.id === (old?.area ?? get().here)) ?? l.areas[0], n = (old?.n ?? 0) + 1
  const all = [...world.agents.values()].map(a => [a, worth(a, by)] as const), sum = all.reduce((s, q) => s + q[1], 0)
  let who: Agent | null = null
  // Every fifth shot shows the city itself, and more of them do when little is going on.
  if (n % 5 !== 1 && Math.random() * (sum + 1) < sum) { let q = Math.random() * sum; for (const [a, w] of all) { q -= w; if (w && q <= 0) { who = a; break } } }
  const unseen = l.areas.filter(a => !views.includes(a.id)), near = who ? l.areas.reduce((p, q) => (far(who!, q) < far(who!, p) ? q : p)) : first ? by : unseen[Math.floor(Math.random() * unseen.length)]
  if (who) told.set(who.id, who.act.label); else views = [near.id, ...views].slice(0, 3)
  if (who) lately = [who.id, ...lately].slice(0, 6)
  set({ director: { n, who: who?.id ?? null, area: near.id, view: Math.floor(Math.random() * scenes(l, near.id).length), since: performance.now() }, sel: who?.id ?? null, follow: !!who, dialog: null })
}
/** Once a second: is it time for the next shot? A talk is watched to its end. */
function watch() {
  const d = get().director; if (!d) return stop()
  if (document.hidden) return
  const age = (performance.now() - d.since) / 1000, a = d.who ? world.agents.get(d.who) : null
  if (!d.who ? age > 9 : !a || a.act.kind === 'sleep' || roomAt(...spotOf(a), a.act.floor) || age > (a.act.kind === 'talk' ? 45 : a.act.kind === 'build' ? 26 : 15)) next()
}
export function start() { if (get().director || get().replay) return; clearInterval(timer); next(true); timer = window.setInterval(watch, 1000) }
/** Ends the tour. The person on screen can stay chosen. */
export function stop(keep = false) { clearInterval(timer); if (get().director) set(keep ? { director: null } : { director: null, sel: null, follow: false }) }
export const skip = () => next()
