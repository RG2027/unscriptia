import * as THREE from 'three'
import { into, out, type Pose } from '../aboard'
import { People } from '../real/moving'
import { whoIs, type Spot } from '../ride'
import { adult, hanging, leans, outside } from '../hang'

// The people who ride in the same vehicle: who is at which place, who gets out at a stop and who comes in, on foot through the door. The coach of a train and the bus use it.
/** Somebody at his place, or on the way in or out. */
type Guest = { id: number; from: number; /** 1 comes in, -1 goes out, 0 stays. */ way: 1 | -1 | 0; at: number; x: number; z: number; face: number; steps: number }
/** For those at the open doors of a train: how many hang out (crush), its speed, the room beside it on the left and on the right, and the doors where fewer do. */
export type Outer = { k: number; seed: number; speed: number; room: [left: number, right: number]; few: (door: number) => boolean }
export type Rules = {
  spots: Spot[]; /** How many are drawn at most. */ most: number; seed: number; floor: number
  /** Half the width and half the length, for agents who are inside. */ size: [number, number]
  /** The way from a place through the door and out, on this side: points. */ way: (q: Spot, side: number) => [number, number][]
  /** Do they step down to the street? */ down: boolean
  /** Seconds after the stop: when the first gets up, and how much later the last; when the first comes in, and how much later the last. */ pace: [number, number, number, number]
  /** Who may be at a place: another number for somebody who may not. */ who?: ((q: Spot, id: number) => number) | null
}
export class Riders {
  heads = 0; /** The side where people get in and out: 1 left, -1 right, 0 not known. */ side = 0
  private people: People; private base = new THREE.Vector3(1e9, 0, 0); private first: number[]; private seats: (Guest | null)[]; private going: (Guest & { spot: Spot; side: number })[] = []
  constructor(private r: Rules) { this.seats = r.spots.map(() => null); this.first = r.spots.map((_, i) => i).sort((a, b) => r.spots[a].much - r.spots[b].much); this.people = new People(r.most + 20, this.base) }
  /** They stand on the map, not in the frame of the vehicle. */
  get group() { return this.people.group }
  /** Who is where after stop number `leg`. Those who get off walk to the door, then others come in. */
  change(leg: number, much: number, t: number, fresh: boolean) {
    const { spots, seed, most, pace } = this.r; let n = 0; const mine = spots.map((q, i) => { const id = whoIs(q, i, seed, leg, much); return id < 0 || !this.r.who ? id : this.r.who(q, id) }), side = this.side || 1; for (const i of this.first) if (mine[i] >= 0 && n++ >= most) mine[i] = -1 // a weak machine draws fewer: those who came first
    spots.forEach((q, i) => { const old = this.seats[i], id = mine[i], doorway = Math.abs(q.x) > .7 && Math.abs(q.z - q.door) < .7; if (old?.id === id) return; const wait = doorway ? 0 : pace[0] + (i * .61803 % 1) * pace[1]; if (old && !fresh) this.going.push({ ...old, way: -1, at: t + wait, spot: q, side }); this.seats[i] = id < 0 ? null : { id, from: i, way: fresh ? 0 : 1, at: fresh ? t : t + pace[2] + (i * .7548 % 1) * pace[3] + (doorway ? 3 : 0), x: q.x, z: q.z, face: q.face, steps: i } })
  }
  /** Somebody between his place and the street. k: 0 at his place, 1 outside. */
  private walk(q: Spot, side: number, k: number): [number, number, number, number] {
    const pts = this.r.way(q, side); let L = 0; const s = pts.map((p, i) => L += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), d = Math.max(0, Math.min(1, k)) * L; let i = 1; while (i < pts.length - 1 && s[i] < d) i++; const a = pts[i - 1], b = pts[i], u = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[0] - a[0], b[1] - a[1]), L]
  }
  /** Draws them. shake: 0 when it stands, 1 at full speed. */
  draw(t: number, at: Pose, cam: THREE.Camera, agents: { x: number; z: number }[], shake: number, outer?: Outer) {
    const F = this.r.floor, [wide, long] = this.r.size; if (Math.hypot(at.x - this.base.x, at.z - this.base.z) > 300) { this.base.set(Math.round(at.x / 100) * 100, 0, Math.round(at.z / 100) * 100); this.people.group.position.copy(this.base) } const C = this.people; C.begin(cam); let heads = 0; const eye = into(at, cam.position.x, cam.position.z), here = agents.map(a => into(at, a.x, a.z)).filter(a => Math.abs(a[0]) < wide && Math.abs(a[1]) < long)
    const put = (x: number, z: number, face: number, id: number, phase: number, walk: number, look: number, y = 0) => { if (Math.hypot(x - eye[0], z - eye[1]) < (look === 1 ? .5 : look > 29 ? .4 : .74) || here.some(a => Math.hypot(a[0] - x, a[1] - z) < .42)) return; const [X_, Z_] = out(at, x, z); C.put(X_, at.y + F + y - z * Math.sin(at.pitch), Z_, at.turn + face, id, phase, walk, look); heads++ }
    // Beside the door one goes down to the ground.
    const step = (x: number) => -Math.max(0, Math.min(1, (Math.abs(x) - wide * .7) / (wide * .35))) * (F - .15)
    const deep = (x: number) => this.r.down ? step(x) : 0
    this.r.spots.forEach((q, i) => { const p = this.seats[i]; if (!p) return; const luck = Math.abs(Math.sin(p.id * 1.37 + i)) % 1, a = q.look === 1 || q.look > 13 ? 0 : (luck - .5) * .14, b = q.look === 1 || q.look > 13 ? 0 : (luck * 13 % 1 - .5) * .16
      if (p.way === 1) { if (t < p.at) return; const d = 1 - (t - p.at) * 1.15 / this.walk(q, this.side || 1, 0)[3]; if (d > 0) { const w = this.walk(q, this.side || 1, d); return put(w[0], w[1], w[2] + Math.PI, p.id, t * 6 + i, 1, 0, deep(w[0])) } p.way = 0 }
      if (outer && outer.k > 0 && q.edge !== undefined) { const s = Math.sign(q.x), few = outer.few(q.door); if (outside(outer.seed, q.door, s, q.edge, outer.k, few)) { const lean = leans(outer.speed, outer.room[s > 0 ? 0 : 1], outer.seed, q.door, q.edge), h = hanging(q.door, s, q.edge, lean); return put(h.x, h.z, h.face, adult(p.id), luck * 6, h.look ? lean : 0, h.look) } }
      put(q.x + a, q.z + b, q.face + (q.look === 1 || q.look > 13 ? 0 : (luck - .5) * .9) + shake * .02 * Math.sin(t * 1.9 + i), p.id, luck * 6 + t * .4, 0, q.look === 3 && luck < .35 ? 0 : q.look) })
    this.going = this.going.filter(p => { if (t < p.at) { put(p.x, p.z, p.face, p.id, 0, 0, p.spot.look); return true } const d = (t - p.at) * 1.15 / this.walk(p.spot, p.side, 0)[3]; if (d >= 1) return false; const w = this.walk(p.spot, p.side, d); put(w[0], w[1], w[2], p.id, t * 6 + p.from, 1, 0, deep(w[0])); return true })
    C.end(); this.heads = heads
  }
  dispose() { this.people.dispose() }
}
