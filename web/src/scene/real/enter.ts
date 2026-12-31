import { shopsOf } from '../doors'
import { openNow } from '../hours'
import { within, type Room } from '../rooms'
import { doorAt } from '../worship'
import { along, CELL, type Edge, type Tile } from './tiles'

// The doors along a street, for those who walk there: somebody turns aside, goes in and is gone, and somebody else comes out. Worked out in the browser from the houses that are here anyway, one tile at a time; the server knows nothing about it.
/** A door: where it is, which way its front looks, and the point of the road from which one goes to it. */
export type Way = { x: number; z: number; nx: number; nz: number; e: Edge; s: number; /** 1: on the side of (dz, -dx) of the road. */ side: 1 | -1; /** From the middle of the road to the spot before the door. */ off: number; what: 'home' | 'office' | 'works' | 'room'; room?: Room }
/** Over whose counter one is served from the street, or where only some may go in. */
const COUNTER = 'uml', FRONT = .85, IN = .5, at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, known = new WeakMap<Tile, { rooms: Room[] | null; list: Way[] }>()
/** The doors of a tile that somebody on foot reaches from the kerb without walking through a house or over a stranger's land. */
export function waysOf(t: Tile, walk: (e: Edge) => boolean): Way[] {
  const rooms = shopsOf(t, false), old = known.get(t); if (old && old.rooms === rooms) return old.list
  const list: Way[] = [], roads = t.edges.filter(walk).map(e => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < e.p.length; i += 2) { a = Math.min(a, e.p[i]); c = Math.max(c, e.p[i]); b = Math.min(b, e.p[i + 1]); d = Math.max(d, e.p[i + 1]) } return { e, a, b, c, d } })
  const free = (x: number, z: number) => !(t.grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? []).some(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && within(h.r as unknown as number[], x, z))
  const add = (x: number, z: number, face: number, what: Way['what'], room?: Room) => {
    const nx = Math.sin(face), nz = Math.cos(face), fx = x + nx * FRONT, fz = z + nz * FRONT; let best: Way | null = null, far = 12
    for (const { e, a, b, c, d } of roads) { if (fx < a - far || fx > c + far || fz < b - far || fz > d + far) continue
      for (let i = 2; i < e.p.length; i += 2) { const px = e.p[i - 2], pz = e.p[i - 1], dx = e.p[i] - px, dz = e.p[i + 1] - pz, L = Math.hypot(dx, dz); if (L < .5) continue; const k = ((fx - px) * dx + (fz - pz) * dz) / L; if (k < 0 || k > L) continue; const s = e.s[i / 2 - 1] + k, off = ((fx - px) * dz - (fz - pz) * dx) / L, D = Math.abs(off); if (D >= far || D < e.w * .5 || s < 1.5 || s > e.L - 1.5) continue
        const side = off > 0 ? 1 : -1, ox = -dz / L * side, oz = dx / L * side /* from the door to the road */; if (ox * nx + oz * nz < .5 && D - e.w > .8) continue; far = D; best = { x: x + t.x, z: z + t.z, nx, nz, e, s, side, off: D, what, room } } }
    if (!best) return; const way = best as Way; along(way.e, way.s, at); const kx = at.x - t.x, kz = at.z - t.z, o = Math.max(0, way.off - Math.min(way.e.w, way.off)); for (let d = 0; d <= o; d += .5) { const k = d / Math.max(.01, way.off); if (!free(fx + (kx - fx) * k, fz + (kz - fz) * k)) return } list.push(way)
  }
  for (const h of t.houses) { if (h.sort > 4 || !h.wall || h.core) continue; const d = doorAt(h); if (d) add(d.x, d.z, d.face, h.sort === 3 ? 'office' : h.sort === 4 ? 'works' : 'home') }
  for (const r of rooms ?? []) { const H = r.hall!; if (H.hid || H.what === 'agiary' || H.what === 'home' || H.what === 'shop' && COUNTER.includes(H.trade ?? 'u')) continue; add(r.x - t.x, r.z - t.z, r.face, 'room', r) }
  known.set(t, { rooms, list }); return list
}
/** Is the work for this tile done, so that asking costs nothing? */
export const ready = (t: Tile) => { const k = known.get(t); return !!k && k.rooms === shopsOf(t, false) }
const up = (h: number, a: number, w: number) => Math.exp(-(((h - a) / w) ** 2))
/** How gladly people go in at a door now, and how gladly they come out, 0 to 1: homes empty in the morning and fill in the evening, offices the other way round, shops go by their hours. */
export function flow(w: Way, hour: number, day: number): [number, number] {
  const late = hour < 5 || hour > 23.5 ? .08 : hour < 6.5 || hour > 22.5 ? .4 : 1
  if (w.what === 'home') return [Math.min(1, .14 + .8 * up(hour, 19.6, 1.8) + .35 * up(hour, 13.4, 1.2)) * late, Math.min(1, .14 + (day ? .8 : .4) * up(hour, 8.7, 1.5) + .35 * up(hour, 17.3, 1.4)) * late]
  if (w.what === 'office' || w.what === 'works') { const k = hour < 7 || hour > 21.5 ? .02 : day === 0 ? .04 : day === 6 && w.what === 'office' ? .5 : 1, a = w.what === 'works' ? 8.4 : 9.7; return [k * Math.min(1, .1 + up(hour, a, .8) + .55 * up(hour, 14, .5)), k * Math.min(1, .1 + up(hour, a + 9, 1) + .55 * up(hour, 13.2, .5))] }
  const o = openNow(w.room!, hour, day); return o.open ? [o.left < .4 ? 0 : .75, .75] : [0, 0]
}
/** The way from the kerb to the door and through it: `u` metres along it. Null once one is behind the door. */
export function step(w: Way, u: number, kerb: number, out: { x: number; z: number; dx: number; dz: number }): boolean {
  along(w.e, w.s, at); const kx = at.x + at.dz * w.side * kerb, kz = at.z - at.dx * w.side * kerb, fx = w.x + w.nx * FRONT, fz = w.z + w.nz * FRONT, L = Math.hypot(fx - kx, fz - kz)
  if (u < L) { const k = u / L; out.x = kx + (fx - kx) * k; out.z = kz + (fz - kz) * k; out.dx = (fx - kx) / L; out.dz = (fz - kz) / L; return true } const d = Math.min(u - L, FRONT + IN); out.x = fx - w.nx * d; out.z = fz - w.nz * d; out.dx = -w.nx; out.dz = -w.nz; return u - L < FRONT + IN
}
/** How long that way is. */
export function long(w: Way, kerb: number) { along(w.e, w.s, at); return Math.hypot(w.x + w.nx * FRONT - at.x - at.dz * w.side * kerb, w.z + w.nz * FRONT - at.z + at.dx * w.side * kerb) + FRONT + IN }
