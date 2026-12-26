import type { Agent } from '../../net'
import { stationFloor } from '../rails'
import type { Stander } from './street'

/** A year of a child is a day in the town. */
const YEAR = 14400
type Child = { name: string; born: number; seed: number }
type Family = { partner?: string | null; kids?: Child[] }
/** Children of the people who live here. By day one or two walk a step behind their father or mother, or stand beside the bench. */
export class Kids {
  list: (Stander & { walk: number })[] = []; private at = new Map<string, { x: number; z: number; turn: number; steps: number; walk: number }>()
  update(agents: Map<string, Agent>, seen: Map<string, { x: number; z: number; turn?: number }>, x: number, z: number, dt: number, t: number, hour: number) {
    this.list = []; const day = hour > 7 && hour < 20.5, out = (a: Agent | undefined) => { if (!a || !day) return null; const p = seen.get(a.id), k = a.act; return p && !k.ride && !k.by && k.kind !== 'sleep' && k.kind !== 'work' && Math.hypot(p.x - x, p.z - z) < 90 ? p : null }, used = new Set<string>()
    for (const a of agents.values()) {
      const f = (a as Agent & { family?: Family }).family; if (!f?.kids?.length) continue; const p = out(a); if (!p) continue
      if (f.partner && f.partner < a.id && out(agents.get(f.partner))) continue // they walk with one of the two
      f.kids.slice(-2).forEach((c, i) => {
        const key = a.id + c.name + c.seed, turn = p.turn ?? 0, s = Math.sin(turn), q = Math.cos(turn), side = i ? -.5 : .5, X = p.x - s * .85 + q * side, Z = p.z - q * .85 - s * side; used.add(key); let m = this.at.get(key); if (!m || Math.hypot(m.x - X, m.z - Z) > 7) this.at.set(key, m = { x: X, z: Z, turn, steps: 0, walk: 0 })
        const dx = X - m.x, dz = Z - m.z, d = Math.hypot(dx, dz), go = d > .12 ? Math.min(d, dt * Math.min(3.2, .5 + d * 2.4)) : 0; if (go) { m.x += dx / d * go; m.z += dz / d * go; m.steps += go } m.walk += ((go > dt * .3 ? 1 : 0) - m.walk) * Math.min(1, dt * 8); const to = go > dt * .3 ? Math.atan2(dx, dz) : turn; m.turn += Math.atan2(Math.sin(to - m.turn), Math.cos(to - m.turn)) * Math.min(1, dt * 6)
        const age = Math.min(17, 3 + Math.max(0, t - c.born) / YEAR), tall = age < 12 ? .92 + (age - 3) * .062 : 1.48 + (age - 12) * .04; this.list.push({ x: m.x, z: m.z, turn: m.turn, id: 9003 + Math.abs(Math.round(c.seed)) % 900, look: 0, size: tall / 1.38, from: 0, to: 24, beat: m.steps * 6.4, walk: m.walk, y: .05 + stationFloor(m.x, m.z) })
      })
    }
    for (const k of this.at.keys()) if (!used.has(k)) this.at.delete(k)
  }
}
