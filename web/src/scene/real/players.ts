import { COURTS } from './courtdata'
import type { Court } from './courts'

// Who plays on the courts, swims in the pools and climbs on the playgrounds: in the morning, and from four until the lamps go out. Their number is our own guess. No three.js here.
type One = { x: number; z: number; turn: number; look: number; stroll: number; y?: number; size?: number; id?: number }
const EARLY: Record<string, [number, number]> = { w: [6, 10], e: [5.5, 9], g: [8, 10.5] }, LATE: Record<string, [number, number]> = { w: [16, 20], e: [17, 21], g: [16, 20.3], c: [15.5, 18.7] }
/** Groups of people for scenes.ts: middle, how far one sees them, from which hour to which. */
export function* players() {
  for (const [key, list] of Object.entries(COURTS)) for (const q of list as Court[]) {
    const [k, x0, z0, turn, w, l, up] = q, [i, j] = key.split('_').map(Number), X = i * 500 + 250 + x0, Z = j * 500 + 250 + z0; let a = Math.imul(Math.round(X * 3) ^ Math.round(Z * 5), 2654435761) >>> 0; const r = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296 }
    const c = Math.cos(turn), s = Math.sin(turn), W = w / 2, L = l / 2, at = (u: number, v: number, t: number, stroll = 0, y = up, size = 1): One => ({ x: X + u * c + v * s, z: Z - u * s + v * c, turn: turn + t, look: 0, stroll, y, size }), many = (n: number, stroll: number, m = .8, y = up) => Array.from({ length: n }, () => at((r() - .5) * w * m, (r() - .5) * l * m, r() * 6.28, r() < .75 ? stroll : 0, y))
    if (r() < .3) continue // nobody plays here today
    const face = (v: number) => v > 0 ? Math.PI : 0, two = (us: number[], vs: number[], sway: number) => vs.flatMap(v => us.map(u => at(u + (r() - .5), v + (r() - .5), r() < .5 ? face(v) : Math.PI / 2, r() < .6 ? sway : 0)))
    let who: One[]
    if (k === 't' || k === 'p') who = two(r() < .5 && k === 't' ? [W * .3] : [-W * .5, W * .5], [-L * .8, L * .8], 2.5)
    else if (k === 'b' || k === 'q') who = two([-W * .45, W * .45], [-L * .5, L * .5], 1.4)
    else if (k === 'v') who = two([-W * .6, 0, W * .6], [-L * .65, -L * .25, L * .25, L * .65], 0)
    else if (k === 'k') who = many(l > 20 ? 8 : 5, 3, .62)
    else if (k === 'f' || k === 'h') who = [...many(w > 30 ? 14 : 8, w > 30 ? 9 : 4, .7), at(0, L - .8, Math.PI), at(0, .8 - L, 0)]
    else if (k === 'c') { const R = Math.min(W - 2, 22), h = Math.min(9.4, L * .85); who = [at(.5, h, Math.PI - 1.3), at(.7, -h - 2, 0, 5), at(-.5, -h, 0), at(0, Math.min(L - 1, h + 4), Math.PI)]; if (R > 9) for (let n = 0; n < 6; n++) { const g = n * 1.05 + r() * .5; who.push(at(Math.sin(g) * R, Math.cos(g) * Math.min(L - 2, R), g + Math.PI)) } }
    else if (k === 'w') { const box = !q[7]; who = many(Math.min(6, 1 + Math.round(w * l / 60)), 3, box ? .7 : .4, up - 1.12) }
    else if (k === 'g') { const a = Math.min(w, 24), b = Math.min(l, 24); who = Array.from({ length: Math.max(3, Math.min(9, Math.round(a * b / 45))) }, (_, n) => at((r() - .5) * a * .8, (r() - .5) * b * .8, r() * 6.28, n % 3 ? 2.6 : 0, up, .6 + r() * .16)); who.push(at(a * .45, (r() - .5) * b * .6, -Math.PI / 2), at(-a * .45, (r() - .5) * b * .6, Math.PI / 2)) }
    else who = many(3, 0)
    const kits = [Math.floor(r() * 9), Math.floor(r() * 9)], grown = k === 'g' ? who.length - 2 : 99 // numbers from 10,000 on wear sports clothes in nine colours; on a football pitch there are two teams
    who.forEach((p, n) => { if (n < grown) p.id = 10003 + 1000 * ('fhkv'.includes(k) ? kits[n % 2] : Math.floor(r() * 9)) + Math.floor(r() * 900) })
    const e = EARLY[k] ?? [6, 9.5], o = LATE[k] ?? [16, 21.5]; for (const [from, to] of [e, o]) yield { x: X, z: Z, far: 120, from, to, who }
  }
}
