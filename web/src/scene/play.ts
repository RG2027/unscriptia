import { get } from '../net'
import { foot } from './foot'
import { seen } from './People'
import type { Pose } from './character'

// What the characters that people play can do besides walking.
export type Deed = { id: string; name: string; /** The key on a keyboard. */ key: string; icon: string; /** Seconds, or 0: until he walks on. */ for: number }
export const DEEDS: Deed[] = [
  { id: 'wave', name: 'Wave', key: '1', icon: 'wave', for: 4 }, { id: 'namaste', name: 'Namaste', key: '2', icon: 'namaste', for: 4 }, { id: 'dance', name: 'Dance', key: '3', icon: 'dance', for: 0 },
  { id: 'cheer', name: 'Cheer', key: '4', icon: 'cheer', for: 3.5 }, { id: 'sit', name: 'Sit down', key: '5', icon: 'sit', for: 0 }, { id: 'phone', name: 'Phone', key: '6', icon: 'phone', for: 0 },
]
/** How far behind him the camera begins, how near and how far it goes. Nearer than that one looks with his eyes. */
export const BEHIND = 3.9, NEAREST = 1.3, FARTHEST = 9
/** Seen from behind, or with his own eyes. The choice is kept. */
export const view = (behind: boolean) => { foot.back = behind ? BEHIND : 0; try { localStorage.setItem('eyes', behind ? '' : '1') } catch { /* then only for now */ } }
export const ready = () => { let eyes = false; try { eyes = localStorage.getItem('eyes') === '1' } catch { /* as above */ } foot.back = get().self && !eyes ? BEHIND : 0 }
/** The wheel or two fingers: nearer and further away. */
export const zoom = (k: number) => { if (!get().self) return; const d = (foot.back || NEAREST * .9) * k; if (d < NEAREST) { if (foot.back) view(false); return } if (!foot.back) view(true); foot.back = Math.min(FARTHEST, d) }
/** The nearest free bench within reach: x, z, direction. */
export function bench(reach = 3) { let best: [number, number, number] | null = null, d = reach; for (const s of get().layout?.seats ?? []) { const q = Math.hypot(s[0] - foot.x, s[1] - foot.z); if (q < d && ![...seen.values()].some(p => Math.hypot(p.x - s[0], p.z - s[1]) < .5)) { d = q; best = s } } return best }
/** Where he sits: on a bench, or on the ground. */
export const seat = { on: false, x: 0, z: 0, high: 0 }
/** Starts one of his deeds. The same one again ends it. */
export function act(id: string) {
  if (id.startsWith('job ')) { foot.act = { what: id, until: Infinity }; return } // what his hands do at work, at a meal and in a lesson
  const d = DEEDS.find(q => q.id === id); if (!d || foot.up) return; if (foot.act?.what === id) { foot.act = null; return }
  if (id === 'sit') { const b = foot.y < .6 && !get().room ? bench() : null; seat.on = !!b; if (b) { seat.x = b[0]; seat.z = b[1]; foot.turn = b[2] } }
  foot.act = { what: id, until: d.for ? performance.now() + d.for * 1000 : Infinity }
}
/** The keys that do what is offered where he stands (play/now.ts). */
export const hands = { key: null as ((key: string) => boolean) | null }
type Way = { walked: number; speed: number; up: number; rain: boolean; bend: number; t: number; dt: number; phase: number }
/** A body for one frame, in the words of character.ts. a: what he does where he stands. bench: he sits on one. */
export function pose(w: Way, does = foot.act?.what, bench = seat.on): Pose {
  const a = w.speed > .05 ? null : does, base: Pose = { kind: w.speed > .05 ? 'walk' : 'look', speaking: false, mood: 'calm', walked: w.walked, speed: w.speed, t: w.t, dt: w.dt, phase: w.phase, bend: w.bend, rain: w.rain }
  if (w.up > .04) return { ...base, kind: 'rest', anim: 'leap', rain: false }
  if (a === 'wave' || a === 'cheer' || a === 'dance') return { ...base, kind: 'rest', anim: a, mood: 'happy', rain: false }
  if (a?.startsWith('job ')) return { ...base, kind: 'rest', anim: a.slice(4), rain: false }
  if (a === 'namaste') return { ...base, kind: 'rest', label: 'with folded hands', rain: false }
  if (a === 'phone') return { ...base, kind: 'rest', label: 'on the phone' }
  if (a === 'sit') return bench ? { ...base, kind: 'rest', pose: 'sit' } : { ...base, kind: 'rest', anim: 'ground', rain: false }
  return base
}
/** A runner takes longer steps: so many metres count as one of a walker, or his legs would whirl. */
export const step = (speed: number) => 1 + .8 * Math.min(1, Math.max(0, (speed - 2.6) / 1.8))
