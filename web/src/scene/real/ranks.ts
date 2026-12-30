import * as THREE from 'three'
import { lined } from '../lined'
import { RANKS, type Rank } from './ranklist'
import { grown, type Stander } from './street'
import { along, roofAt, tiles, type Edge } from './tiles'

// The stands of auto-rickshaws and taxis, at the places that people have put on the map (tools/city/ranks.py). How many wait there, vehicles by day and people in the evening rush, is our own guess. All follows from the clock, so everybody sees the same.
/** Seconds from one that leaves to the next. */
export const TURN = 21
const FOOT = 1.4, GAP = [3.3, 4.4], BODY = [1.3, 1.6], FAR = 95, spot = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
/** How many vehicles and how many people stand in line at an hour of the town. In the rush people wait for rickshaws, at noon and at night rickshaws wait for people. */
export function line(hour: number, sunday: boolean): { cars: number; folk: number; goes: boolean } {
  if (hour < 5) return { cars: 3, folk: 0, goes: false }; if (hour < 7.5) return { cars: 4, folk: 1, goes: true }
  if (hour < 11) return sunday ? { cars: 5, folk: 1, goes: true } : { cars: 2, folk: 7, goes: true }; if (hour < 17.3) return { cars: 6, folk: 2, goes: true }
  if (hour < 21.3) return sunday ? { cars: 4, folk: 3, goes: true } : { cars: 1, folk: 12, goes: true }; return hour < 23.5 ? { cars: 4, folk: 2, goes: true } : { cars: 3, folk: 0, goes: false }
}
type Step = { x: number; z: number; dx: number; dz: number; w: number }
type Stand = { rank: Rank; way: Step[]; at: number; board: THREE.Mesh | null; ok: boolean }
/** The road through a point, a step for every metre, with the kerb of the stand on its left: they drive on the left here. */
export function wayTo(x: number, z: number, reach = 34): { way: Step[]; at: number } | null {
  let best: { e: Edge; d: number; s: number } | null = null, near = reach; for (const q of tiles.values()) if (Math.abs(q.x - x) < 300 && Math.abs(q.z - z) < 300) for (const e of q.edges) { if (e.lift || e.c > 5 || e.w < 1 || e.L < 6) continue; for (let d = 1; d < e.L; d += 2) { along(e, d, spot); const k = Math.hypot(spot.x - x, spot.z - z) + (e.c < 1 ? 12 : e.w < 1.6 ? 5 : 0); if (k < near) { near = k; best = { e, d, s: (x - spot.x) * spot.dz - (z - spot.z) * spot.dx } } } }
  if (!best) return null; const ahead = best.e.one ? true : best.s >= 0, out: Step[] = [], put = (e: Edge, forth: boolean, from: number, to: number, list: Step[]) => { for (let d = from; d <= to; d += 1) { along(e, forth ? d : e.L - d, spot); const s = forth ? 1 : -1; list.push({ x: spot.x, z: spot.z, dx: spot.dx * s, dz: spot.dz * s, w: e.w }) } }
  put(best.e, ahead, 0, best.e.L, out); let at = Math.round(ahead ? best.d : best.e.L - best.d)
  // On over the corners, the straightest way each time, both forward and back.
  for (const end of [true, false]) { let e = best.e, forth = ahead; const used = new Set([e]); while (end ? out.length - at < FAR : at < FAR) { const node = forth === end ? e.b : e.a, tip = end ? out[out.length - 1] : out[0]; let next: Edge | null = null, most = .2, turn = true; for (const q of node.e) { if (used.has(q) || q.lift || q.c > 5 || q.w < 1 || q.L < 3 || q.a === q.b || !tiles.has(q.tile)) continue; const f = end ? q.a === node : q.b === node; if (q.one && !f) continue; along(q, f === end ? .5 : q.L - .5, spot); const k = (spot.dx * tip.dx + spot.dz * tip.dz) * (f ? 1 : -1); if (k > most) { most = k; next = q; turn = f } } if (!next) break; used.add(next); const more: Step[] = []; put(next, turn, 0, next.L, more); if (end) out.push(...more); else { out.unshift(...more); at += more.length } e = next; forth = turn } }
  return { way: out, at }
}
/** Painted letters on a small board on two legs. */
function sign(rank: Rank) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 192; const g = cv.getContext('2d')!; g.fillStyle = rank[3] ? '#16171a' : '#f2b705'; g.fillRect(0, 0, 384, 192); g.strokeStyle = rank[3] ? '#f2b705' : '#16171a'; g.lineWidth = 8; g.strokeRect(9, 9, 366, 174); g.fillStyle = g.strokeStyle; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 66px "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif'; g.fillText(rank[3] ? 'टॅक्सी थांबा' : 'रिक्षा थांबा', 192, 70, 350); g.font = '700 34px Arial, sans-serif'; g.fillText((rank[0].replace(/ (Auto|Rickshaw|Taxi)? ?Stand$/i, '') || (rank[3] ? 'Taxi stand' : 'Auto stand')).toUpperCase(), 192, 140, 350)
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const o = new THREE.Mesh(new THREE.BoxGeometry(1.5, .75, .05), new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .12 })), leg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.5, 6), new THREE.MeshLambertMaterial({ color: '#6b7074' })); leg.position.set(0, -1, .06); o.add(leg); o.castShadow = true; o.name = 'rank'; return o
}
const scrap = (o: THREE.Mesh | null) => { if (!o) return; for (const q of [o, ...o.children] as THREE.Mesh[]) { q.geometry.dispose(); const m = q.material as THREE.MeshLambertMaterial; m.map?.dispose(); m.dispose() } }
export class Ranks {
  group = new THREE.Group(); folk: Stander[] = []; private known = new Map<Rank, Stand>(); private look = -1e9; private place = { x: 1e9, z: 0 }; count = { stands: 0, cars: 0, folk: 0 }
  constructor(private base: THREE.Vector3, private some: number) { this.group.name = 'ranks' }
  update(t: number, hour: number, sunday: boolean, x: number, z: number, put: (taxi: boolean, x: number, z: number, turn: number) => void) {
    if (t > this.look || t < this.look - 9 || Math.hypot(x - this.place.x, z - this.place.z) > 25) { this.look = t + 2; this.place = { x, z }; const now: typeof lined.now = []
      for (const [r, s] of this.known) if (Math.hypot(r[1] - x, r[2] - z) > 260) { if (s.board) { this.group.remove(s.board); scrap(s.board) } this.known.delete(r) }
      for (const r of RANKS) { if (Math.hypot(r[1] - x, r[2] - z) > 200) continue; let s = this.known.get(r); if (!s || !s.ok) { const w = wayTo(r[1], r[2]); if (!s) this.known.set(r, s = { rank: r, way: [], at: 0, board: null, ok: false }); if (w && w.way.length - w.at > 12 && w.at > 20) { s.way = w.way; s.at = w.at; s.ok = true; const q = this.on(s, 2.2, .55); if (roofAt(q[0], q[1]) < .3) { s.board = sign(r); s.board.userData = { x: q[0], z: q[1] }; s.board.rotation.y = q[2] + Math.PI; this.group.add(s.board) } } }
        if (s.ok) for (let i = 0; i < 6; i++) { const q = this.on(s, -i * 3.6, -.3); now.push([q[0], q[1], 3.2]) } }
      const key = (l: typeof lined.now) => l.map(q => q.map(Math.round)).join(); if (key(now) !== key(lined.now)) { lined.now = now; lined.id++ } }
    const C = this.count = { stands: 0, cars: 0, folk: 0 }, folk: Stander[] = []; for (const s of this.known.values()) { if (!s.ok) continue; if (s.board) s.board.position.set(s.board.userData.x - this.base.x, 2.35, s.board.userData.z - this.base.z); C.stands++
      const taxi = s.rank[3], gap = GAP[taxi], q = line(hour, sunday), n = Math.floor(t / TURN), u = q.goes ? t / TURN - n : .9, seed = Math.abs(Math.round(s.rank[1] * 3 + s.rank[2] * 7)), cars = Math.max(1, q.cars + (seed % 3) - 1), inn = (d: number, o: number) => { const [X, Z, a] = this.on(s, d, o); if (roofAt(X, Z) > .3) return; C.cars++; put(!!taxi, X, Z, a) }
      const side = -BODY[taxi] / 2 - .15; if (q.goes) { const k = Math.max(0, u - .16) / .84, d = 4 * k * TURN * k * 1.4; if (u < .16) inn(0, side); else if (d < FAR - 6) inn(d, side - soft(d / 14) * 1.1) } // the first one fills up and drives off
      for (let i = q.goes ? 1 : 0; i < cars; i++) inn(-(i - soft((u - .3) / .22)) * gap, side); if (q.goes) { const k = Math.min(1, u / .8), d = -(cars - soft((u - .3) / .22)) * gap; inn(d - (1 - soft(k)) * 60, side - (1 - soft((k - .7) / .3)) * 1.1) }
      const many = Math.round((q.folk + (q.folk > 5 ? seed % 5 - 2 : 0)) * (.4 + this.some * .6)), step = s.rank[4] ? 3 : 1; for (let i = 0; i < many; i++) { const go = soft((u - (i < step ? 0 : .3 + i * .015)) / (i < step ? .12 : .12)); if (i < step && u > .14) continue; const back = i < step ? 0 : (i - step * go) * .72, [X, Z, a] = this.on(s, -back - .3, i < step ? .5 - go * .9 : .5 + (i % 3) * .07); if (roofAt(X, Z) > .3) continue; C.folk++; const id = (n * step + i) * 7 + seed; folk.push({ x: X, z: Z, turn: a + (i < step ? -1.2 * go : (id % 5 - 2) * .1), id: grown(2 + id % 940), look: 0, size: 1, from: 0, to: 24, beat: i >= step && go > .02 && go < .98 || i < step && go > 0 ? t * 6 : id % 7, walk: go > .02 && go < .98 ? .7 : undefined }) }
      const him = this.on(s, 1.1, .45); if (hour > 7 && hour < 22 && roofAt(him[0], him[1]) < .3) folk.push({ x: him[0], z: him[1], turn: him[2] + 2.4, id: grown(12 + seed % 300 * 5), look: 0, size: 1, from: 0, to: 24, beat: seed % 5 }) } // a driver who calls the way
    this.folk = folk
  }
  /** A place in the line: metres before the first one, metres beyond the kerb (less than nothing: on the road). A wide road has a footpath inside its width. */
  private on(s: Stand, d: number, o: number): [number, number, number] { const i = Math.max(0, Math.min(s.way.length - 1, Math.round(s.at + d))), q = s.way[i], f = s.at + d - i, w = Math.max(1.55, q.w >= 3.5 ? q.w - FOOT : q.w) + o; return [q.x + q.dx * f + q.dz * w, q.z + q.dz * f - q.dx * w, Math.atan2(q.dx, q.dz)] }
  dispose() { for (const s of this.known.values()) scrap(s.board); this.known.clear(); if (lined.now.length) { lined.now = []; lined.id++ } }
}
