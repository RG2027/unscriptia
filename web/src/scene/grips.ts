import type { Spot } from './ride'

// Who stands in a train, a metro or a bus holds on to something that is there.

/** Something to hold on to: a strap that hangs down, or a pole. */
export type Grip = { x: number; z: number; pole?: boolean }
/** Those who would hold a strap (look 2) get one: they move so that a hand is at it. Which hand and what they hold says the look: 14 and 15 a strap at the height of the eyes, right and left, 16 and 17 a pole, 18 and 19 a high strap. Who finds nothing near stands free. */
export function holdOn(spots: Spot[], grips: Grip[], high = false, free: (x: number, z: number) => boolean = () => true) {
  const used = grips.map(() => 0); for (const q of spots) { if (q.look !== 2) continue; let best = .62, at: number[] = []
    grips.forEach((g, i) => { if (Math.abs(g.x - q.x) > 1 || Math.abs(g.z - q.z) > 1.2 || used[i] >= (g.pole ? 2 : 1)) return; for (const by of [0, .3, -.3, .7, -.7, 1.1, -1.1]) for (const hand of [-1, 1]) { const f = q.face + by, s = Math.sin(f), c = Math.cos(f), a = hand * REACH.side, b = g.pole ? REACH.pole : high ? REACH.high : REACH.low, x = g.x - a * c - b * s, z = g.z + a * s - b * c, d = Math.hypot(x - q.x, z - q.z) + Math.abs(by) * .12; if (d < best && free(x, z) && spots.every(o => o === q || Math.hypot(o.x - x, o.z - z) > .36)) { best = d; at = [x, z, f, (g.pole ? 16 : high ? 18 : 14) + (hand > 0 ? 1 : 0), i] } } })
    if (at.length) { [q.x, q.z, q.face, q.look] = at; used[at[4]]++ } else q.look = 0 }
}
/** Where the hand is, seen from the feet: to the side, and to the front at a pole, a low and a high strap. */
export const REACH = { side: .16, pole: .36, low: .3, high: .12 }
/** Where the hand of somebody is who holds on, in the vehicle: x, z. The tests ask it. */
export function handOf(q: Spot): [number, number] { const s = Math.sin(q.face), c = Math.cos(q.face), a = (q.look % 2 ? 1 : -1) * REACH.side, b = q.look < 15.5 ? REACH.low : q.look < 17.5 ? REACH.pole : REACH.high; return [q.x + a * c + b * s, q.z - a * s + b * c] }
