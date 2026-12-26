import { get, now, set, world, type Agent } from '../net'

/** One shot of the Director: a person, or a view over a part of the city. */
export type Shot = { n: number; who: string | null; area: string; view: number; since: number }

// Views over an area, seen from its middle: target, then camera.
const SCENES = [[-4, 4, 8, 26, 19, 62], [-2, 3, 14, -38, 7, 37], [6, 7, -8, -34, 27, 52], [20, 4, 6, 52, 9, 33]]
/** The sights of each area come first. */
const SIGHTS: Record<string, number[][]> = {
  fort: [[24, 9, -75, 60, 13, -42], [22, 11, -70, -8, 9, -50], [-52, 1, -78, -28, 11, -56], [-68, 6, 45, -38, 7, 60]],
  colaba: [[10, 8, 37, 22, 7, 72], [6, 8, 6, -22, 12, 66]],
  dadar: [[20, 6, -4, 2, 5, 24], [-70, 16, 100, 14, 8, 38]],
  bandra: [[-60, 9, -78, -42, 7, -44], [50, 16, 100, 4, 7, 36]],
  juhu: [[-10, 3, 44, 22, 5, 58], [-60, 4, -78, -34, 7, -56]],
  borivali: [[20, 7, -5, 34, 6, 25], [-54, 6, -80, -14, 6, -50], [-28, 1, -80, -33, 5.5, -63], [34, 3, 40, -13, 3.4, 49]],
}
/** A real station: the platforms, the line, the street, and the roofs of the suburb. */
const REAL = [[30, 2, 0, 120, 26, 52], [-20, 3, 0, 60, 12, -46], [40, 6, 60, -60, 60, 150], [-60, 4, 0, 90, 88, -130], [70, 3, 4, 128, 9, 14], [60, 4, -60, -70, 46, -150]]
export const scenes = (area: string, real?: boolean) => real ? REAL : [...(SIGHTS[area] ?? []), ...(SIGHTS[area] ?? []).slice(0, 2), ...SCENES]
const here = (a: Agent) => a.act.path ? a.act.path[a.act.path.length - 1][0] : a.act.x
let lately: string[] = [], views: string[] = [], timer = 0
/** What each person was doing when they were last shown. The same thing is not shown twice, except a talk. */
const told = new Map<string, string>()

/** What is worth watching? Talks first, then people who build, travel or work. Nobody asleep, and nobody twice in a row. */
function worth(a: Agent, x: number) {
  const k = a.act.kind, left = a.act.until - now(); if (k === 'sleep' || (left < 6 && k !== 'talk')) return 0
  if (k !== 'talk' && told.get(a.id) === a.act.label) return 0
  const v = k === 'talk' ? 7 : k === 'build' ? 6 : a.act.ride ? 4 : k === 'work' ? 2.6 : k === 'walk' ? 1.5 : 1.2
  return v * v * (Math.abs(here(a) - x) < 100 ? 2 : 1) * (get().me?.agents.includes(a.id) ? 1.6 : 1) * (lately.includes(a.id) || (a.act.with && lately.includes(a.act.with)) ? .06 : 1)
}
function next(first = false) {
  const l = get().layout, old = get().director; if (!l) return
  const x = l.areas.find(a => a.id === (old?.area ?? get().here))?.x ?? 0, n = (old?.n ?? 0) + 1
  const all = [...world.agents.values()].map(a => [a, worth(a, x)] as const), sum = all.reduce((s, q) => s + q[1], 0)
  let who: Agent | null = null
  // Every fifth shot shows the city itself, and more of them do when little is going on.
  if (n % 5 !== 1 && Math.random() * (sum + 1) < sum) { let q = Math.random() * sum; for (const [a, w] of all) { q -= w; if (w && q <= 0) { who = a; break } } }
  const unseen = l.areas.filter(a => !views.includes(a.id)), near = who ? l.areas.reduce((p, q) => (Math.abs(q.x - here(who!)) < Math.abs(p.x - here(who!)) ? q : p)) : first ? l.areas.find(a => a.id === get().here)! : unseen[Math.floor(Math.random() * unseen.length)]
  if (who) told.set(who.id, who.act.label); else views = [near.id, ...views].slice(0, 3)
  if (who) lately = [who.id, ...lately].slice(0, 6)
  set({ director: { n, who: who?.id ?? null, area: near.id, view: Math.floor(Math.random() * scenes(near.id, near.real).length), since: performance.now() }, sel: who?.id ?? null, follow: !!who, dialog: null })
}
/** Once a second: is it time for the next shot? A talk is watched to its end. */
function watch() {
  const d = get().director; if (!d) return stop()
  if (document.hidden) return
  const age = (performance.now() - d.since) / 1000, a = d.who ? world.agents.get(d.who) : null
  if (!d.who ? age > 9 : !a || a.act.kind === 'sleep' || age > (a.act.kind === 'talk' ? 45 : a.act.kind === 'build' ? 26 : 15)) next()
}
export function start() { if (get().director || get().replay) return; clearInterval(timer); next(true); timer = window.setInterval(watch, 1000) }
/** Ends the tour. The person on screen can stay chosen. */
export function stop(keep = false) { clearInterval(timer); if (get().director) set(keep ? { director: null } : { director: null, sel: null, follow: false }) }
export const skip = () => next()
