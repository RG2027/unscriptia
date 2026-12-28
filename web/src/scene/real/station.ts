import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { now, type Layout } from '../../net'
import { glowMat, Parts, seeded, signTexture, solidMat } from '../geo'
import { TICKETS } from '../ticketdata'
import { platforms } from '../heard'
import { METRO, metroLineOf, type Halt } from '../metros'
import { corridors, DECK as HIGH, frameOf, inside, LINE, lines, nextTrains, PLAT as FLOOR, STAIR, stationsNear, type Corridor, type Frame, type Lines, type Ref, type Station } from '../rails'
import { toss } from './arrive'
import { many } from './far'
import { bedMat, floorMat, landMat, stoneMat } from './materials'
import { roofAt } from './tiles'

const STEEL = '#8b959a', TONE: Record<string, string> = { W: '#2d5f8a', C: '#8a3a2c', K: '#8a3a2c', H: '#2c6a55', T: '#28677a', U: '#7d641d' }, YELLOW = '#f0c02c', CREAM = '#efe2c6'
/** The two edges of a platform at one x, or null beyond its end. */
function span(p: [number, number][], x: number): [number, number] | null {
  const z: number[] = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][0] > x !== p[j][0] > x) z.push(p[i][1] + (p[j][1] - p[i][1]) * (x - p[i][0]) / (p[j][0] - p[i][0]))
  return z.length > 1 ? [Math.min(...z), Math.max(...z)] : null
}
/** A yellow name board in the style of the railway, the same on both sides. */
function nameBoard(name: string, note: string, bg = '#f3c51f') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 224; const g = c.getContext('2d')!; const ink = bg === '#f3c51f' ? '#1d1b17' : '#ffffff'; g.fillStyle = bg; g.fillRect(0, 0, 768, 224); g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(10, 10, 748, 204); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
  let s = 108; do { g.font = `800 ${s}px "Figtree Variable", sans-serif`; s -= 4 } while (g.measureText(name).width > 690); g.fillText(name, 384, note ? 92 : 116); if (note) { g.font = '600 34px "Figtree Variable", sans-serif'; g.fillText(note, 384, 180) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
/** Is there a siding right beside this point? */
function sidingAt(x: number, z: number) { for (const p of lines!.sidings) for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], bx = p[i][0] - ax, bz = p[i][1] - az; if (Math.min(ax, p[i][0]) > x + 3 || Math.max(ax, p[i][0]) < x - 3) continue; const k = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(ax + bx * k - x, az + bz * k - z) < 2.2) return true } return false }
const signMat = (map: THREE.Texture, glow = .22) => new THREE.MeshStandardMaterial({ map, roughness: .8, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow })
/** One station, as it stands there: its platforms, roofs, footbridge, stairs, ticket windows, police post and boards. */
export class StationView {
  f: Frame; group = new THREE.Group(); pools: [number, number, number, number][] = []; private dead: (() => void)[] = []; private screens: { track: Ref; plat: number; g: CanvasRenderingContext2D; t: THREE.CanvasTexture; was: string }[] = []; private when = 0
  private work: Generator<void>
  constructor(private l: Layout, public s: Station) { this.f = frameOf(s); this.work = this.build() }
  /** Goes on building for some milliseconds: a big station is thousands of parts, too much for one frame. True when it stands. */
  step(ms: number) { const t = performance.now(); do if (this.work.next().done) return true; while (performance.now() - t < ms); return false }
  private *build(): Generator<void> {
    const { l, s } = this, f_ = this.f, ox = f_.cx, oz = (s.bridge.z[0] + s.bridge.z[1]) / 2, k = new Parts(91, true), r = seeded(Math.abs(Math.round(s.x))), G = this.group, mid_ = f_.out(ox, oz), PLAT = FLOOR + f_.y, DECK = HIGH + f_.y, trackZ = (x: number, t: Ref) => f_.trackZ(x, t), BLUE = TONE[s.corr ?? 'W'] ?? TONE.W, own = (s.corr ?? 'W') !== 'W'; G.position.set(mid_[0], 0, mid_[1]); G.rotation.y = f_.ang // everything below is measured in the frame of the station
    const L = (x: number, y: number, z: number): [number, number, number] => [x - ox, y, z - oz], b = s.bridge, lo = Math.min(...b.z), hi = Math.max(...b.z), hollow = (x: number) => x > b.x - STAIR - 2.4 && x < b.x + 3.4
    const plats = s.plats.map(p => ({ p, x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), mid: p.reduce((a, q) => a + q[1], 0) / p.length })).sort((a, c) => c.mid - a.mid)
    // --- platforms ---
    const floors: THREE.BufferGeometry[] = []; let number = 0
    for (const { p, x0, x1 } of plats) {
      const pos: number[] = [], nor: number[] = [], u: number[] = [], K: number[] = [], tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []); for (const f of tri) { const [A, B, C] = f.map(i => p[i]), up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; for (const q of up ? [A, B, C] : [A, C, B]) { pos.push(...L(q[0], PLAT, q[1])); nor.push(0, 1, 0); u.push(0, 0, 9, 9); K.push(0, 0, 0, 0) } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); floors.push(g)
      for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], w = Math.hypot(B[0] - A[0], B[1] - A[1]), t = Math.atan2(-(B[1] - A[1]), B[0] - A[0]); k.slab(w, f_.y ? 1.7 : PLAT - .02, .12, '#a39a8c', L((A[0] + B[0]) / 2, f_.y ? PLAT - .87 : PLAT / 2 - .03, (A[1] + B[1]) / 2), [0, t, 0]) }
      const mid = (x0 + x1) / 2, at = (x: number) => span(p, x), m0 = at(mid) ?? [0, 0], edges = m0.flatMap((z, i) => f_.tracks.filter(t => Math.abs(trackZ(mid, t) - z) < 3.6 && (i ? trackZ(mid, t) > z - 1 : trackZ(mid, t) < z + 1)).map(t => ({ i, t })))
      yield // The yellow line, the painted edge, and everything that stands in a row.
      const paint = [0, 1].filter(i => edges.some(e => e.i === i) || (own && sidingAt(...f_.out(mid, m0[i] + (i ? 2 : -2)))))
      if (f_.y) for (let x = x0 + 4; x < x1; x += 8) { const a = at(x); if (!a) continue; const z = (a[0] + a[1]) / 2, w = a[1] - a[0]; k.slab(8.1, .3, w - .1, '#a59d90', L(x, PLAT - .9, z)); if (Math.round((x - x0 - 4) / 8) % 2 === 0) { k.slab(.7, .7, w, '#b3aa9c', L(x, PLAT - 1.4, z)); k.slab(.8, PLAT - 1.6, .8, '#b3aa9c', L(x, (PLAT - 1.6) / 2, z)) } } // on a viaduct: beams and pillars
      for (let x = x0 + 3; x < x1 - 4; x += 4) { const a = at(x), c = at(x + 4); if (!a || !c) continue; for (const i of paint) { const e = { i }, s_ = i ? -1 : 1, t = Math.atan2(-(c[e.i] - a[e.i]), 4), S = Math.hypot(c[e.i] - a[e.i], 4) + .02; k.slab(S, .02, .34, YELLOW, L(x + 2, PLAT + .012, (a[e.i] + c[e.i]) / 2 + s_ * 1.02), [0, t, 0]); k.slab(S, .03, .3, '#e8e3d8', L(x + 2, PLAT + .008, (a[e.i] + c[e.i]) / 2 + s_ * .16), [0, t, 0]) } }
      yield; const tone = ['#7f9aa8', '#a3aba8', '#6f8f9b', '#9aa79a'][Math.floor(r() * 4)], y = PLAT + 3.95; let n = 0
      for (let x = x0 + 16; x < x1 - 20; x += 8, n++) {
        if (n % 8 === 7) yield
        const a = at(x), c = at(x + 8); if (!a || !c || hollow(x) || hollow(x + 8) || hollow(x + 4)) continue; const w = Math.min(a[1] - a[0], c[1] - c[0]); if (w < 2.2) continue
        const z = (a[0] + a[1]) / 2, z2 = (c[0] + c[1]) / 2, t = Math.atan2(-(z2 - z), 8), S = Math.hypot(z2 - z, 8), W = (w / 2 + .15) * 8 / S, zm = (z + z2) / 2, out = (d: number): [number, number] => [x + 4 + d * Math.sin(t), zm + d * Math.cos(t)] // a slanted platform needs a longer, narrower roof
        for (const q of w > 6.5 ? [-w * .24, w * .24] : [0]) { k.slab(.2, 4.1, .2, STEEL, L(x, PLAT + 2.05, z + q)); k.slab(.34, .5, .34, '#d8c9a4', L(x, PLAT + .25, z + q)) } k.slab(.12, .16, w + .1, STEEL, L(x, y - .02, z))
        for (const q of [-1, 1]) { const [mx, mz] = out(q * W / 2), [ex, ez] = out(q * W); k.slab(S + .05, .07, W, tone, L(mx, y + .32, mz), [q * -.13, t, 0]); k.slab(S + .05, .16, .06, BLUE, L(ex, y + .5, ez), [0, t, 0]) }
        k.slab(1.5, .06, .16, '#fff1d0', L(x + 4, y - .12, zm), [0, t, 0], 'glow'); if (n % 2) { k.slab(1.3, .02, .15, '#5a5148', L(x + 2.4, y - .5, zm), [0, n, 0]); k.slab(.15, .02, 1.3, '#5a5148', L(x + 2.4, y - .5, zm), [0, n, 0]); k.slab(.04, .5, .04, '#5a5148', L(x + 2.4, y - .25, zm)) } this.pools.push([x + 4, PLAT + .03, zm, 7.5])
      }
      // A snack stall, a water tap and bins.
      for (const f of [.3, .72]) { yield; const x = x0 + (x1 - x0) * f, a = at(x); if (!a || hollow(x) || a[1] - a[0] < 5) continue; const z = (a[0] + a[1]) / 2; k.at(L(x + 4, PLAT, z), 0, () => { // a kiosk of steel and glass that sells to both sides: tea, water, packets
          const C = f < .5 ? '#a8352a' : '#1f5f7d'; k.slab(3, .82, 1.5, '#b4bcbd', [0, .41, 0]); k.slab(3.03, .16, 1.53, C, [0, .3, 0]); k.slab(3, .28, 1.5, '#8fa5a8', [0, .97, 0]); k.slab(3.16, .05, 1.66, '#dfe4e3', [0, 1.13, 0]); k.slab(2.5, 1, .1, '#5a4636', [0, 1.65, 0]); for (const e of [-1, 1]) for (const g of [-1, 1]) k.slab(.06, 1.35, .06, STEEL, [e * 1.47, 1.8, g * .72])
          for (const g of [-1, 1]) { for (let i = 0; i < 7; i++) k.slab(.24, .24, .06, ['#d8a62c', '#b8402f', '#e6dfcc', '#3f7d62', '#c9682c'][(i * 3 + (g > 0 ? 1 : 0)) % 5], [-.96 + i * .32, 1.42 + (i % 2) * .02, g * .1]); for (let i = 0; i < 7; i++) k.slab(.26, .3, .05, ['#3c6f9c', '#d8a62c', '#a63f58', '#e6dfcc'][(i + (g > 0 ? 2 : 0)) % 4], [-.96 + i * .32, 1.85, g * .1]); for (let i = 0; i < 4; i++) k.cyl(.07, .08, .22, ['#c98a3a', '#8a4a2c', '#e2cf9a', '#b8402f'][i], [-1.2 + i * .2, 1.27, g * .6], undefined, 6) }
          k.cyl(.13, .19, .3, '#b9c0c2', [.95, 1.31, .5], undefined, 8); k.cyl(.17, .17, .1, '#3a3c3e', [1.25, 1.2, -.45], undefined, 8); k.slab(3.3, .08, 1.9, '#cfd4d3', [0, 2.86, 0]); for (const g of [-1, 1]) { k.slab(3.3, .4, .06, C, [0, 2.65, g * .93]); k.slab(2.1, .17, .07, CREAM, [-.3, 2.66, g * .935]); k.slab(.06, .4, 1.9, C, [g * 1.63, 2.65, 0]) } k.slab(2.6, .05, .12, '#fff1d0', [0, 2.78, .4], undefined, 'glow') })
        k.slab(.45, .95, 1.6, '#cdd6d4', L(x - 6, PLAT + .47, z)); k.slab(.95, .08, 1.7, '#9aa5a6', L(x - 6, PLAT + .72, z)); k.slab(.3, .5, 1.3, '#b7c2c1', L(x - 6, PLAT + 1.2, z)); for (const q of [-.5, 0, .5]) for (const g of [-1, 1]) k.slab(.2, .05, .05, '#c79a45', L(x - 6 + g * .24, PLAT + 1.02, z + q)); for (const g of [0, 1]) k.cyl(.19, .16, .62, g ? '#2d5f86' : '#2f6f4a', L(x + 6.3 + g * .46, PLAT + .31, z), undefined, 8) }
      yield // Name boards at both ends and in the middle, train indicators and platform numbers.
      const board = (geo: THREE.PlaneGeometry, m: THREE.Material, x: number, y_: number, z: number, turn: number) => { for (const q of [0, Math.PI]) { const o = new THREE.Mesh(geo, m); o.position.set(...L(x + Math.sin(turn + q) * .06, y_, z + Math.cos(turn + q) * .06)); o.rotation.y = turn + q; G.add(o) } }
      if (this.names) for (const f of [.07, .5, .93]) { const x = x0 + (x1 - x0) * f + (hollow(x0 + (x1 - x0) * f) ? 20 : 0), a = at(x); if (!a) continue; const z = (a[0] + a[1]) / 2; board(this.names.geo, this.names.mat, x, PLAT + 2.45, z, 0); for (const q of [-1.5, 1.5]) k.slab(.1, 3, .1, STEEL, L(x + q, PLAT + 1.5, z)); k.slab(3.3, 1.02, .08, '#1d1b17', L(x, PLAT + 2.45, z)) }
      for (const e of edges) {
        yield; number++; platforms.set(e.t.key, number); const c = document.createElement('canvas'); c.width = 512; c.height = 160; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: '#d8d8d8' }), geo = new THREE.PlaneGeometry(2.6, .81); this.dead.push(() => { t.dispose(); mat.dispose(); geo.dispose() }); this.screens.push({ track: e.t, plat: number, g: c.getContext('2d')!, t, was: '' })
        for (const f of [.26, .5, .74]) { let x = x0 + (x1 - x0) * f + 6; if (hollow(x)) x += 22; const a = at(x); if (!a) continue; const z = a[e.i] + (e.i ? -1 : 1) * Math.min(1.75, (a[1] - a[0]) * .3); k.slab(.14, .95, 2.75, '#1b1d20', L(x, PLAT + 3.15, z)); for (const q of [-1, 1]) k.slab(.04, .5, .04, STEEL, L(x, PLAT + 3.8, z + q)); for (const q of [1, -1]) { const o = new THREE.Mesh(geo, mat); o.position.set(...L(x + q * .08, PLAT + 3.15, z)); o.rotation.y = q * Math.PI / 2; G.add(o) } }
      }
    }
    yield // --- the footbridge, from the street in the west to the street in the east ---
    const zs = (lo + hi) / 2, len = hi - lo + 3.2, bx = b.x + .15; k.slab(3, .3, len, '#cdc6b8', L(bx, DECK - .17, zs)); for (const q of [-1.02, 1.12]) k.slab(.3, .02, len - .2, YELLOW, L(bx + q, DECK - .012, zs)); k.slab(.05, .05, len, '#e6e0d2', L(bx + 1.44, DECK + .98, zs)); for (const q of [-1.42, 1.55]) k.slab(.14, .6, len, BLUE, L(bx + q, DECK - .4, zs))
    const gaps = [...b.z, ...b.feet]; for (let z = lo - 1.6; z < hi + 1.6; z += 2) { const open = gaps.some(f => Math.abs(z + 1 - f) < 2.1); k.slab(.06, 1.15, 2, '#a9c0cc', L(bx + 1.5, DECK + .6, z + 1)); if (Math.round((z - lo + 1.6) / 2) % 3 === 1) { const n = Math.round((z - lo) / 2), c = ['#c8432f', '#2d7a5a', '#d8a62c', '#3c6f9c'][Math.abs(n) % 4]; k.slab(.03, .74, 1.5, '#f2ecdc', L(bx + 1.455, DECK + .56, z + 1)); k.slab(.03, .3, 1.38, c, L(bx + 1.45, DECK + .72, z + 1)); k.slab(.03, .07, .9, '#5b5650', L(bx + 1.45, DECK + .42, z + 1.1)); k.slab(.03, .05, .6, '#8a857a', L(bx + 1.45, DECK + .3, z + 1.1)) } if (!open) k.slab(.06, 1.15, 2, '#7fa3b8', L(bx - 1.42, DECK + .6, z + 1)); if (Math.round((z - lo + 1.6) / 2) % 2 === 0) { for (const q of [-1.42, 1.5]) if (q > 0 || !open) k.slab(.1, 2.6, .1, STEEL, L(bx + q, DECK + 1.3, z)) } if (Math.round((z - lo + 1.6) / 2) % 4 === 1) { k.slab(.14, .06, 1.4, '#fff1d0', L(bx, DECK + 2.5, z), undefined, 'glow'); this.pools.push([bx, DECK + .03, z, 5]) } }
    k.slab(2, .07, len + .6, '#8ea3ab', L(bx - .85, DECK + 2.75, zs), [0, 0, .16]); k.slab(2, .07, len + .6, '#8ea3ab', L(bx + 1, DECK + 2.75, zs), [0, 0, -.16])
    for (const f of gaps) {
      yield
      const end = b.z.includes(f), low = end ? 0 : PLAT, N = 26, run = STAIR - 2.2, h = DECK - low; for (let i = 0; i < N; i++) k.slab(run / N + .05, .17, 2.5, i % 2 ? '#b8b0a2' : '#aea697', L(b.x - STAIR + .8 + run * (i + .5) / N, low + h * (i + .5) / N - .08, f)); const tilt = Math.atan2(h, run), S = Math.hypot(h, run)
      for (const q of [-1.3, 1.3]) { k.slab(S, .3, .1, BLUE, L(b.x - STAIR + .8 + run / 2, low + h / 2 - .14, f + q), [0, 0, tilt]); k.slab(S, .06, .06, '#e6e0d2', L(b.x - STAIR + .8 + run / 2, low + h / 2 + .98, f + q), [0, 0, tilt]); for (let i = 0; i <= 8; i++) k.slab(.05, 1, .05, STEEL, L(b.x - STAIR + .8 + run * i / 8, low + h * i / 8 + .48, f + q)) }
      for (const x of [b.x + .15, b.x - STAIR * .48]) { const top = x > b.x ? DECK - .3 : low + h * .52; k.slab(.42, top - low, .42, '#aaa294', L(x, (top + low) / 2, f + (x > b.x ? 0 : 1)), undefined); if (x < b.x) k.slab(.42, top - low, .42, '#aaa294', L(x, (top + low) / 2, f - 1)) }
      if (end) { // the way in from the street: a gate with the name of the station above it
        const x = b.x - STAIR - .5; for (const q of [-1.7, 1.7]) k.slab(.26, 4.1, .26, CREAM, L(x, 2.05, f + q)); k.slab(.3, .24, 3.9, BLUE, L(x, 4.12, f)); k.lamp(L(x - .6, 3.7, f), 7, true); this.pools.push([x - 1.5, .06, f, 8])
        const sign = new THREE.Mesh(this.names.geo, this.names.mat); sign.position.set(...L(x - .17, 3.42, f)); sign.rotation.y = -Math.PI / 2; G.add(sign); k.slab(.12, 1.02, 3.3, '#1d1b17', L(x - .08, 3.42, f))
        const o = f === lo ? -1 : 1, big = new THREE.Mesh(this.names.geo, this.names.mat); big.scale.setScalar(1.5); big.position.set(...L(bx, DECK + 3.7, f + o * 2.02)); big.rotation.y = o > 0 ? 0 : Math.PI; G.add(big); for (const q of [-1.2, 1.2]) k.slab(.1, 1.4, .1, STEEL, L(bx + q, DECK + 3.2, f + o * 1.9)); k.slab(3, 1.15, .06, '#7fa3b8', L(bx, DECK + .6, f + o * 1.6))
      }
    }
    // --- ticket windows and the police post ---
    for (const [x, z, face, kind] of s.booths) { yield; k.at(L(x, 0, z), face, () => {
      if (kind === 'tickets') {
        k.slab(4.4, 3, 1.9, CREAM, [0, 1.5, -.35]); k.slab(4.8, .16, 3.3, BLUE, [0, 3.08, .3]); k.slab(4.42, .5, .06, '#b5432f', [0, .25, .61]); k.slab(4.4, .08, .4, '#8a8f92', [0, 1.06, .74])
        for (const q of [-.95, 0, .95]) { k.slab(.78, .95, .05, '#ffe6b0', [q, 1.62, .62], undefined, 'glow'); for (let i = -2; i < 3; i++) k.slab(.025, .95, .03, STEEL, [q + i * .15, 1.62, .66]); k.box(.3, .42, .2, '#6b86a0', [q, 1.4, .5], undefined, .08); k.ball(.14, '#a2683f', [q, 1.76, .5], undefined, 'solid', 7) }
        k.slab(.62, 1.6, .5, '#c23a2c', [1.86, .8, .84]); k.slab(.44, .4, .04, '#bfe3ff', [1.86, 1.2, 1.1], undefined, 'glow'); for (const q of [-.48, .48]) k.slab(.05, .95, 1.5, STEEL, [q, .5, 1.6]); k.pool([0, .1, 1.8], 7)
      } else {
        k.slab(3.1, 2.7, 2, '#e9e4d6', [0, 1.35, -.3]); k.slab(3.12, .55, 2.02, '#24456e', [0, .28, -.3]); k.slab(3.5, .16, 2.8, '#24456e', [0, 2.78, 0]); k.slab(.85, 1.95, .05, '#4b5f78', [-.85, .98, .71]); k.slab(1.1, .9, .05, '#ffe2ae', [.65, 1.55, .71], undefined, 'glow'); for (let i = 0; i < 7; i++) k.slab(.035, .95, .04, '#3b4144', [.2 + i * .15, 1.55, .75]); k.ball(.13, '#ff5a3c', [-1.1, 2.98, .9], undefined, 'glow', 8); k.ball(.13, '#6fb0ff', [1.1, 2.98, .9], undefined, 'glow', 8); k.pool([0, .1, 1.8], 6)
      }
    }) }
    for (const [x, z, face, kind] of s.booths) { yield; const t = signTexture(kind === 'tickets' ? 'TICKETS' : 'POLICE', kind === 'tickets' ? '#f3c51f' : '#24456e', kind === 'tickets' ? '#1d1b17' : '#ffffff', 512, 96), m = signMat(t, .4), g = new THREE.PlaneGeometry(2.7, .5), o = new THREE.Mesh(g, m), f = kind === 'tickets' ? .72 : .74; o.position.set(...L(x + Math.sin(face) * f, 2.55, z + Math.cos(face) * f)); o.rotation.y = face; G.add(o); this.dead.push(() => { t.dispose(); m.dispose(); g.dispose() }) }
    // --- the booking hall, where the map has a house for it (ticketdata.ts): a roof over the way in, and its name ---
    for (const [at, , X, Z, face_, h, o] of TICKETS) { if (at !== f_.key) continue; yield; const [x, z] = f_.in(X, Z), face = face_ - f_.ang, w = Math.hypot(o[2] - o[0], o[3] - o[1]); k.at(L(x, 0, z), face, () => { k.slab(w + .5, .16, 2.3, BLUE, [0, 2.86, 1.13]); k.slab(w + .52, .34, .08, '#f3c51f', [0, 2.86, 2.28]); k.slab(w + .3, .05, 2, '#ded8ca', [0, 2.76, 1.1]); const n = Math.max(2, Math.round(w / 5)); for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * (w - .4); k.slab(.12, 2.76, .12, STEEL, [a, 1.38, 2.1]) } for (let i = 0; i < Math.round(w / 3.5); i++) k.slab(1.2, .04, .16, '#fff1d0', [((i + .5) / Math.round(w / 3.5) - .5) * w, 2.72, 1.2], undefined, 'glow'); k.pool([0, .1, 2.2], Math.min(14, w * .7)) })
      const b = Math.min(7.2, w * .86), t = signTexture(`${s.name.toUpperCase()} · TICKETS`, '#f3c51f', '#1d1b17', 1024, 128), m = signMat(t, .5), g = new THREE.PlaneGeometry(b, b / 8), q = new THREE.Mesh(g, m), y = h > 4.5 ? 3.62 : 3.44; q.position.set(...L(x + Math.sin(face) * .3, y, z + Math.cos(face) * .3)); q.rotation.y = face; G.add(q); k.at(L(x, 0, z), face, () => k.slab(b + .1, b / 8 + .1, .2, '#1d1b17', [0, y, .17])); this.dead.push(() => { t.dispose(); m.dispose(); g.dispose() }) }
    yield // --- benches where the server says that people sit ---
    for (const [x, z, face] of (l.seats ?? []).filter(q => Math.abs(q[0] - mid_[0]) < 900 && Math.abs(q[1] - mid_[1]) < 900 && stationsNear(q[0], q[1], 900)[0] === f_).map(q => [...f_.in(q[0], q[1]), q[2] - f_.ang])) { const y = s.plats.some(p => inside(p, x, z)) ? PLAT : 0; k.at(L(x, y, z), face, () => { k.slab(1.9, .07, .5, '#8a9aa0', [0, .43, 0]); k.slab(1.9, .5, .06, '#8a9aa0', [0, .75, -.27], [-.14, 0, 0]); for (const q of [-.8, 0, .8]) k.slab(.07, .43, .42, STEEL, [q, .21, 0]) }) }
    yield; const floor = new THREE.Mesh(mergeGeometries(floors)!, floorMat); floor.receiveShadow = true; G.add(floor); this.dead.push(() => floor.geometry.dispose())
    for (const [q, m] of [['solid', solidMat], ['glow', glowMat]] as const) for (const g of k.cellsOf(q, 60)) { if (g) { const o = new THREE.Mesh(g, m); o.castShadow = q === 'solid'; o.receiveShadow = true; G.add(o); this.dead.push(() => g.dispose()) } yield }
    for (const q of k.lamps) this.pools.push([q.p[0] + ox, .08, q.p[2] + oz, q.size])
    for (const q of this.pools) [q[0], q[2]] = f_.out(q[0], q[2])
    G.updateMatrixWorld()
  }
  private _names: { geo: THREE.PlaneGeometry; mat: THREE.Material } | null = null
  private get names() { if (!this._names) { const t = nameBoard(this.s.name.toUpperCase(), (LINE[this.s.corr ?? 'W'] ?? LINE.W).board), mat = signMat(t), geo = new THREE.PlaneGeometry(3.2, .93); this._names = { geo, mat }; this.dead.push(() => { t.dispose(); mat.dispose(); geo.dispose() }) } return this._names }
  /** The indicators show the next two trains and the minutes until they come. */
  update() {
    const t = performance.now(); if (t - this.when < 900) return; this.when = t
    for (const q of this.screens) {
      const list = nextTrains(this.l, this.f.area, q.track, 2), rows = list.map(x => { const s = x.at - now(); return [x.line.name, s < 4 ? 'NOW' : s < 60 ? Math.ceil(s / 5) * 5 + ' s' : Math.floor(s / 60) + ' min'] }), key = rows.flat().join() || 'none'; if (key === q.was) continue; q.was = key
      const g = q.g; g.fillStyle = '#0d0f10'; g.fillRect(0, 0, 512, 160); g.textBaseline = 'middle'; g.fillStyle = '#ffd24a'; g.font = '800 62px "Figtree Variable", sans-serif'; g.textAlign = 'center'; g.fillText(String(q.plat), 44, 84); g.fillStyle = '#33383b'; g.fillRect(84, 14, 3, 132)
      rows.forEach(([a, b], i) => { g.font = `700 ${i ? 32 : 44}px "Figtree Variable", sans-serif`; g.fillStyle = i ? '#e79a35' : '#ff9d2e'; g.textAlign = 'left'; g.fillText(a, 104, 48 + i * 68, 270); g.textAlign = 'right'; g.fillStyle = b === 'NOW' ? '#7dff9a' : g.fillStyle; g.fillText(b, 498, 48 + i * 68) }); if (!rows.length) { g.fillStyle = '#e79a35'; g.font = '600 32px "Figtree Variable", sans-serif'; g.textAlign = 'left'; g.fillText('No trains here', 104, 82) } q.t.needsUpdate = true
    }
  }
  dispose() { toss(...this.dead) }
}

// --- the line itself ---
const LONGEST = 250
/** Stone and two rails along some points: x, z and the height of the deck. */
function ribbon(pts: number[][], ox: number, oz: number) {
  const P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = [], rail = { p: [] as number[], n: [] as number[] }; let d = 0; const Y = (j: number) => pts[j][2] ?? 0
  const side = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] })
  pts.forEach((q, i) => { if (i) d += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); for (const s of [2.6, -2.6]) { P.push(q[0] - ox + side[i][0] * s, .03 + Y(i), q[1] - oz + side[i][1] * s); N.push(0, 1, 0); U.push(s, d); K.push(0, 0, 0, 0) } if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) })
  for (const o of [-.84, .84]) for (let i = 1; i < pts.length; i++) { // two rails: a top and two flanks
    const at = (j: number, s: number) => [pts[j][0] - ox + side[j][0] * (o + s), pts[j][1] - oz + side[j][1] * (o + s)], [a, b, c, e] = [at(i - 1, .045), at(i - 1, -.045), at(i, .045), at(i, -.045)], y = .2
    const quad = (A: number[], B: number[], C: number[], D: number[], y0: number, y1: number, n: number[]) => { const h = Y(i - 1), H = Y(i); rail.p.push(A[0], y0 + h, A[1], B[0], y1 + h, B[1], C[0], y0 + H, C[1], B[0], y1 + h, B[1], D[0], y1 + H, D[1], C[0], y0 + H, C[1]); for (let k = 0; k < 6; k++) rail.n.push(...n) }
    quad(a, b, c, e, y, y, [0, 1, 0]); quad(a, a, c, c, .03, y, [side[i][0], 0, side[i][1]]); quad(b, b, e, e, .03, y, [-side[i][0], 0, -side[i][1]])
  }
  return { P, N, U, K, I, rail }
}
export const railMat = new THREE.MeshStandardMaterial({ color: '#a39a92', roughness: .3, metalness: .72, side: THREE.DoubleSide }), wireMat = new THREE.LineBasicMaterial({ color: '#4a4d52', transparent: true, opacity: .75 })
/** Every siding belongs to the piece of the line next to it. */
let yards: Map<string, [number, number][][]> | null = null, yardsOf: Lines | null = null
function sidings(key: string) {
  if (!yards || yardsOf !== lines) { yards = new Map(); yardsOf = lines; for (const s of lines!.sidings) { let k = '', d = 1e9; for (const c of corridors.values()) { const q = c.near(s[0][0], s[0][1]); if (q.d < d) { d = q.d; k = c.id + Math.floor(q.v / LONGEST) } } const l = yards.get(k); if (l) l.push(s); else yards.set(k, [s]) } } return yards.get(key) ?? []
}
/** Is a post here clear of the tracks of the other lines? */
const clear = (x: number, z: number, own: Corridor) => { for (const c of corridors.values()) { if (c === own) continue; const q = c.near(x, z); if (q.d < 40) for (let t = 0; t < c.n; t++) { const p = c.at(q.v, t); if (Math.hypot(p.x - x, p.z - z) < 2.4) return false } } return true }
const MAST = '#8f979b'
/** A piece of a line: stone, sleepers, rails, masts and wires. */
export class Bed {
  group = new THREE.Group(); x: number; z: number; constructor(public c: Corridor, public n: number, /** Did the houses stand already when it was built? */ public sure = true) {
    const v0 = Math.max(n * LONGEST, c.lo - 150), v1 = Math.min(n * LONGEST + LONGEST, c.hi + 25), O = c.at((v0 + v1) / 2, 1), X = this.x = O.x, Z = this.z = O.z, G = this.group, T = Array.from({ length: c.n }, (_, i) => i), all: number[][][] = []; G.position.set(X, 0, Z)
    const V: number[] = []; for (let v = v0; v < v1 - .1; v += 12.5) V.push(v); if (V.length) V.push(v1)
    const rows = T.map(t => V.map(v => c.at(v, t))); for (const t of T) for (let i = 0, a = -1; i <= V.length; i++) { const on = i < V.length && !c.twin(V[i], t); if (on && a < 0) a = i; if (!on && a >= 0) { const r = rows[t].slice(Math.max(0, a - 1), i + 1); if (r.length > 1) all.push(r.map(p => [p.x, p.z, p.y])); a = -1 } } all.push(...sidings(c.id + n))
    const P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = [], RP: number[] = [], RN: number[] = []
    for (const p of all.reverse()) { const r = ribbon(p, X, Z), o = P.length / 3; for (const [a, b] of [[P, r.P], [N, r.N], [U, r.U], [K, r.K], [RP, r.rail.p], [RN, r.rail.n]]) for (const v of b) a.push(v); for (const i of r.I) I.push(i + o) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); const bed = new THREE.Mesh(g, bedMat); bed.renderOrder = -14; bed.receiveShadow = true; G.add(bed)
    { // the land of the railway on both sides: earth, old ballast and weeds, below the roads and above the paving of the town
      const p: number[] = [], k: number[] = [], x: number[] = []; for (const r of all) for (let i = 0; i < r.length; i++) { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * 7.5, nz = (b[0] - a[0]) / L * 7.5, o = p.length / 3, up = (r[i][2] ?? 0) < .6; p.push(r[i][0] - X + nx, .01, r[i][1] - Z + nz, r[i][0] - X - nx, .01, r[i][1] - Z - nz); k.push(13, 0, 0, 0, 13, 0, 0, 0); if (i && up && (r[i - 1][2] ?? 0) < .6) x.push(o - 2, o, o - 1, o, o + 1, o - 1) }
      if (x.length) { const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); e.setAttribute('aU', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); e.setAttribute('aK', new THREE.Float32BufferAttribute(k, 4)); e.setIndex(x); const m = new THREE.Mesh(e, landMat); m.renderOrder = -11.5; m.receiveShadow = true; G.add(m) }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3)); const rails = new THREE.Mesh(rg, railMat); rails.receiveShadow = true; G.add(rails)
    // Masts on both sides with a beam over all tracks, and the wires that the trains take their power from.
    const k = new Parts(17, true), w: number[] = [], near = stationsNear(X, Z, 700), phase = c.id === 'W' ? 12 : 25
    for (let v = n * LONGEST + phase; v < n * LONGEST + LONGEST; v += 50) {
      if (v < v0 || v > v1) continue; const pts = T.filter(t => !c.twin(v, t)).map(t => c.at(v, t)); if (!pts.length || pts.some(p => roofAt(p.x, p.z) > p.y + 3.4)) continue // on the rails of another line, or under a building
      const m = pts[0], [ax, az] = c.id === 'W' ? [0, 1] : [-m.dz, m.dx], off = pts.map(p => (p.x - m.x) * ax + (p.z - m.z) * az), at = (o: number): [number, number] => [m.x + ax * o, m.z + az * o], turn = Math.atan2(ax, az), y = m.y
      if (near.some(f => { const [a, b] = f.in(m.x, m.z), q = f.s.bridge; return Math.abs(a - q.x + 6) < 13 && b > Math.min(...q.z) - 20 && b < Math.max(...q.z) + 20 })) continue
      const reach = (from: number, s: number) => { for (let i = 0; i < 9; i++) { const o = from + s * (3 + i * 2.6); const p = at(o); if (clear(p[0], p[1], c) && roofAt(p[0], p[1]) < y + 3.4) return o } return null }, a = reach(Math.max(...off), 1), b = reach(Math.min(...off), -1); if (a === null || b === null || a - b > 60) continue
      for (const q of [a, b]) { const [px, pz] = at(q); k.slab(.26, 8, .26, MAST, [px - X, 4 + y, pz - Z], [0, turn, 0]) } const [bx, bz] = at((a + b) / 2); k.slab(.22, .34, a - b, MAST, [bx - X, 7.75 + y, bz - Z], [0, turn, 0]); for (const p of pts) { k.slab(.06, 1.5, .06, MAST, [p.x - X, 6.9 + y, p.z - Z]); k.slab(.12, .2, .12, '#7a3f2c', [p.x - X, 6.25 + y, p.z - Z]) }
    }
    const sag = (v: number) => { const q = ((v - phase) % 50 + 50) % 50; return q > 12 && q < 38 ? 6 : 6.35 }
    for (const t of T) for (let r = rows[t], i = 1; i < r.length; i++) if (!c.twin(V[i], t)) for (const [y0, y1] of [[5.55, 5.55], [sag(V[i - 1]), sag(V[i])]]) w.push(r[i - 1].x - X, y0 + r[i - 1].y, r[i - 1].z - Z, r[i].x - X, y1 + r[i].y, r[i].z - Z)
    // On a bridge: a deck with a parapet on both sides, on piers. The deck is drawn before the stones that lie on it.
    const deck = new Parts(3, true)
    for (let i = 1; i < V.length; i++) {
      const y = (rows[0][i - 1].y + rows[0][i].y) / 2; if (y < .25) continue; const m = c.at((V[i - 1] + V[i]) / 2, 0), n_ = [-m.dz, m.dx], off = (p: { x: number; z: number }) => (p.x - m.x) * n_[0] + (p.z - m.z) * n_[1], turn = Math.atan2(-m.dz, m.dx), at = (o: number): [number, number] => [m.x + n_[0] * o - X, m.z + n_[1] * o - Z]
      // Tracks that lie far apart have a bridge of their own.
      const by = T.map(t => [Math.min(off(rows[t][i - 1]), off(rows[t][i])), Math.max(off(rows[t][i - 1]), off(rows[t][i]))]).sort((a, b) => a[0] - b[0]), decks: number[][] = []; for (const q of by) { const d = decks[decks.length - 1]; if (d && q[0] - d[1] < 7) d[1] = Math.max(d[1], q[1]); else decks.push([...q]) }
      const A = rows[0][i - 1], B = rows[0][i], S = Math.hypot(A.x - B.x, A.z - B.z) + .25, tilt = Math.atan2(B.y - A.y, S); for (const [l, h] of decks) { const lo = l - 2.9, hi = h + 2.9, [mx, mz] = at((hi + lo) / 2)
        deck.slab(S, 1.1, hi - lo, '#a59d90', [mx, y - .68, mz], [0, turn, tilt]); for (const o of [hi, lo]) { const [px, pz] = at(o); k.slab(S, 1.9, .22, '#8c9a9c', [px, y - .25, pz], [0, turn, tilt]) } if (i % 2 && y > 1.6) k.slab(1.6, y - 1, hi - lo - 1.4, '#b3aa9c', [mx, (y - 1) / 2, mz], [0, turn, 0]) }
    }
    // Where the rails end: buffers.
    if (v1 === c.hi + 25) for (const t of T.filter(t => !c.twin(v1, t))) { const p = c.at(v1 - 1, t), turn = Math.atan2(-p.dz, p.dx); k.at([p.x - X, 0, p.z - Z], turn, () => { for (const q of [-.84, .84]) { k.slab(.24, 1.1, .24, '#3a3c42', [0, .6, q]); k.slab(1.7, .16, .16, '#3a3c42', [.7, .55, q], [0, 0, -.6]) } k.slab(.2, .42, 2.3, '#c8322a', [-.08, 1.05, 0]); for (const q of [-.55, .55]) k.slab(.22, .43, .34, '#f1ead8', [-.085, 1.05, q]); k.ball(.09, '#ff4a3c', [-.1, 1.42, 0], undefined, 'glow', 7) }) }
    const floor = deck.merged('solid'); if (floor) { const o = new THREE.Mesh(floor, solidMat); o.renderOrder = -18; o.castShadow = o.receiveShadow = true; G.add(o) }
    for (const [q, mat] of [['solid', solidMat], ['glow', glowMat]] as const) { const s = k.merged(q); if (s) { const o = new THREE.Mesh(s, mat); o.castShadow = q === 'solid'; G.add(o) } } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); G.add(new THREE.LineSegments(wg, wireMat))
  }
  dispose() { toss(...this.group.children.map(o => () => (o as THREE.Mesh).geometry.dispose())) }
}
/** The metro: a track on tall pillars in the middle of the road. */
export function metroLine(p: [number, number, number?][]) {
  const [ox, oz] = p[0], pos: number[] = [], nor: number[] = [], u: number[] = [], K: number[] = [], out = new THREE.Group(); out.position.set(ox, 0, oz)
  const side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] }), quad = (A: number[], B: number[], C: number[], D: number[], n: number[], t: number) => { pos.push(...A, ...B, ...C, ...B, ...D, ...C); for (let i = 0; i < 6; i++) { nor.push(...n); u.push(0, 0); K.push(t, t, t * .97, 255) } }
  for (let i = 1; i < p.length; i++) { const at = (j: number, s: number, y: number) => [p[j][0] - ox + side[j][0] * s, (p[j][2] ?? METRO) + y, p[j][1] - oz + side[j][1] * s], M = 0; quad(at(i - 1, 4.3, M), at(i - 1, -4.3, M), at(i, 4.3, M), at(i, -4.3, M), [0, 1, 0], 150); quad(at(i - 1, 2.4, M - 1.9), at(i - 1, -2.4, M - 1.9), at(i, 2.4, M - 1.9), at(i, -2.4, M - 1.9), [0, -1, 0], 175); for (const s of [1, -1]) { const n = [side[i][0] * s, 0, side[i][1] * s]; quad(at(i - 1, 4.3 * s, M + .95), at(i - 1, 4.3 * s, M - .35), at(i, 4.3 * s, M + .95), at(i, 4.3 * s, M - .35), n, 196); quad(at(i - 1, 4.3 * s, M - .35), at(i - 1, 2.4 * s, M - 1.9), at(i, 4.3 * s, M - .35), at(i, 2.4 * s, M - 1.9), [n[0] * .7, -.7, n[2] * .7], 180); for (const r of [1.35, 2.75]) quad(at(i - 1, (r + .06) * s, M + .16), at(i - 1, (r - .06) * s, M + .16), at(i, (r + .06) * s, M + .16), at(i, (r - .06) * s, M + .16), [0, 1, 0], 90) } }
  // In pieces of some hundred metres: what is out of view, or lies in the haze, costs nothing.
  const PER = 480, spans = new Map<string, number[]>(); for (let i = 1; i < p.length; i++) { const k = Math.floor((p[i][0] + p[i - 1][0]) / 2 / PER) + '_' + Math.floor((p[i][1] + p[i - 1][1]) / 2 / PER), l = spans.get(k); if (l) l.push(i - 1); else spans.set(k, [i - 1]) } const size = pos.length / 3 / Math.max(1, p.length - 1), bits: THREE.Mesh[] = []
  for (const l of spans.values()) { const cut = (a: number[], n: number) => l.flatMap(i => a.slice(i * size * n, (i + 1) * size * n)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cut(pos, 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(cut(nor, 3), 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(cut(u, 2), 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(cut(K, 4)), 4)); const m = new THREE.Mesh(g, stoneMat); m.castShadow = m.receiveShadow = true; g.computeBoundingSphere(); bits.push(m); out.add(m) }
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const total = s[s.length - 1], at = (d: number) => { let i = 1; while (i < s.length - 1 && s[i] < d) i++; const k = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1))); const y = p[i - 1][2] ?? METRO, up = (p[i][2] ?? METRO) - y; return { y: y + up * k, pitch: -Math.atan2(up, s[i] - s[i - 1] || 1), x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, z: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, turn: Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) } }
  const DEEP = 24, k = new Parts(23, true); k.slab(1.9, DEEP, 1.7, '#c9c3b8', [0, METRO - 2.6 - DEEP / 2, 0]); k.slab(5, .8, 1.9, '#c9c3b8', [0, METRO - 2.3, 0]); const base = new Parts(24); base.slab(2, .7, 1.8, YELLOW, [0, .5, 0]); const n = Math.floor(total / 28), post = k.merged('solid')!, foot = base.merged('solid')!, M4 = new THREE.Matrix4(), rects: [number, number][] = []
  for (let i = 0; i < n; i++) { const q = at(i * 28 + 14); rects.push([q.x, q.z]) }
  for (let a = 0; a < n; a += 16) { const c = Math.min(16, n - a); for (const g of [post, foot]) { const pil = new THREE.InstancedMesh(g, many(solidMat), c); for (let i = 0; i < c; i++) { const q = at((a + i) * 28 + 14); pil.setMatrixAt(i, M4.makeRotationY(q.turn).setPosition(q.x - ox, g === post ? q.y - METRO : 0, q.z - oz)) } pil.castShadow = pil.receiveShadow = true; pil.computeBoundingSphere(); bits.push(pil); out.add(pil) } }
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { group: out, total, at, points: p, pillars: rects, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], /** Only what is near the viewer. */ show: (x: number, z: number, reach: number) => { for (const o of bits) { const b = o instanceof THREE.InstancedMesh ? o.boundingSphere! : o.geometry.boundingSphere!; o.visible = Math.hypot(b.center.x + ox - x, b.center.z + oz - z) < reach + b.radius } }, dispose: () => bits.forEach(o => { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() }) }
}
export type Metro = ReturnType<typeof metroLine>
/** Where the name of a metro station stands on its platforms, metres from the middle: between two pillars of the roof, and before them, so that nothing hides it. */
const BOARDS = [-42, -18, 6, 30, 54]
/** A station of the metro over the road: two platforms beside the viaduct, a roof, the hall below them, and stairs to both footpaths. */
export class MetroStop {
  group = new THREE.Group(); pools: [number, number, number, number][] = []; private dead: (() => void)[] = []
  constructor(public h: Halt) {
    const k = new Parts(29, true), G = this.group, L = 132, H = h.y ?? METRO, top = H + 1.14, hall = H - 5.8, { name: title, color } = metroLineOf(h.line), pale = '#d9d6cd', dark = '#5d656b', glass = '#6f8794'; G.position.set(h.x, 0, h.z); G.rotation.y = h.turn
    for (const s of [-1, 1]) {
      k.slab(4.4, .3, L, '#b9b4a8', [s * 5.82, top - .15, 0]); k.slab(.42, .02, L, '#f0c02c', [s * 4.35, top + .012, 0]); k.slab(.06, 1.5, L, glass, [s * 7.98, top + .75, 0]); k.slab(.1, .1, L, color, [s * 7.98, top + 1.54, 0]); k.slab(.3, 1.5, L, pale, [s * 7.98, top - .75, 0]); k.slab(3.6, .1, L, '#a8a498', [s * 6.2, H - .4, 0])
      for (let z = -60; z <= 60; z += 12) { k.slab(.28, 4.4, .28, dark, [s * 7.6, top + 2.2, z]); k.slab(.2, .22, 1, dark, [s * 7.6, top + 3.7, z]); k.slab(5.4, .16, .2, dark, [s * 5.3, top + 4.95, z], [0, 0, -s * .2]); k.slab(.12, .06, 1.6, '#fff1d0', [s * 5.6, top + 4.3, z + 6], undefined, 'glow') }
      k.slab(6.1, .08, L + 3, '#b8c2c6', [s * 5.5, top + 5.08, 0], [0, 0, -s * .2]); k.slab(.12, .5, L + 3, color, [s * 8.5, top + 4.5, 0]); for (const z of BOARDS) { k.slab(.06, 1.17, 3.72, dark, [s * 7.47, top + 2.6, z]); for (const q of [-1.5, 1.5]) k.slab(.08, 3.1, .08, dark, [s * 7.55, top + 1.55, z + q]) } for (const z of [-34, -6, 30]) { k.slab(.5, .07, 1.9, '#8a9aa0', [s * 7.2, top + .45, z]); for (const q of [-.7, .7]) k.slab(.4, .42, .07, dark, [s * 7.2, top + .21, z + q]) }
      // The lifts from the hall to the platform: a glass shaft in a frame of steel, its cabin above, its door to the track.
      for (const e of [-1, 1]) { const z = e * 10, x = s * 7.05, high = top + 2.75; for (const a of [-.78, .78]) for (const b of [-.78, .78]) k.slab(.1, high - hall, .1, dark, [x + a, (high + hall) / 2, z + b]); for (const y of [top - .02, top + 2.35, high]) for (const a of [-.78, .78]) { k.slab(1.66, .1, .1, dark, [x, y, z + a]); k.slab(.1, .1, 1.66, dark, [x + a, y, z]) }
        k.slab(1.66, .1, 1.66, pale, [x, high + .06, z]); for (const a of [-.78, .78]) k.slab(1.5, high - hall - .2, .03, glass, [x, (high + hall) / 2, z + a]); k.slab(.03, high - hall - .2, 1.5, glass, [x + s * .78, (high + hall) / 2, z]); for (const b of [-.4, .4]) k.slab(.05, 2.2, .76, '#b9c0c4', [x - s * .78, top + 1.13, z + b]); k.slab(.06, .3, .9, color, [x - s * .8, top + 2.52, z]); k.slab(.03, .24, .12, '#e8e4da', [x - s * .82, top + 1.15, z + .98]) }
      // The hall under the tracks, and the stairs down to the footpath.
      k.slab(.12, 2.5, 46, glass, [s * 7.6, hall + 1.7, 0]); for (let z = -23; z <= 23; z += 4.6) k.slab(.22, 2.7, .22, pale, [s * 7.64, hall + 1.7, z]); k.slab(.2, .6, 46.4, pale, [s * 7.66, hall + .3, 0]); k.slab(.24, .5, 46.6, color, [s * 7.68, hall + 3.05, 0])
      for (const e of [-1, 1]) { const far = Math.max(9.3, (h.stairs?.[s > 0 ? 0 : 1] ?? 0) + 2.4), x = s * far, z0 = e * 12, run = hall * 2, N = Math.round(hall * 4.6), z1 = z0 + e * run; k.slab(far - 6.3, .25, 4.4, '#aaa294', [s * (far + 7.7) / 2 - s * .1, hall, z0 - e * 2]); if (far > 10) for (const q of [0, -e * 4.3]) { k.slab(far - 9.2, 1.1, .08, pale, [s * (far + 6.4) / 2, hall + .6, z0 + q]); k.slab(far - 7.7, .3, .24, dark, [s * (far + 7.7) / 2, hall - .2, z0 + q]) } for (let i = 0; i < N; i++) k.slab(2.4, .17, run / N + .06, i % 2 ? '#b8b0a2' : '#aea697', [x, hall * (1 - (i + .5) / N), z0 + e * run * (i + .5) / N]); const S = Math.hypot(run, hall), tilt = e * Math.atan2(hall, run); for (const q of [-1.24, 1.24]) { k.slab(.1, .34, S, pale, [x + q, hall / 2 - .12, (z0 + z1) / 2], [tilt, 0, 0]); k.slab(.06, .06, S, '#e6e0d2', [x + q, hall / 2 + .95, (z0 + z1) / 2], [tilt, 0, 0]); for (let i = 0; i <= 6; i++) k.slab(.05, 1, .05, dark, [x + q, hall * (1 - i / 6) + .46, z0 + e * run * i / 6]) } k.slab(2.9, .08, S + .6, '#b8c2c6', [x, hall / 2 + 2.75, (z0 + z1) / 2], [tilt, 0, 0]); for (const q of [-1.3, 1.3]) k.slab(.12, 2.75, .12, dark, [x + q, 1.4, z1]); k.slab(.36, hall - .1, .36, pale, [x + s * .2, hall / 2 - .1, z0 - e * 3]); k.slab(2.9, .5, .1, color, [x, 2.95, z1 + e * .1]); this.pools.push([x, .07, z1 + e * 1.5, 7]) }
      for (const z of [-60, -30, 0, 30, 60]) this.pools.push([s * 6, top + .03, z, 9])
    }
    k.slab(15.4, .3, 46.4, '#b9b4a8', [0, hall - .02, 0]); for (const e of [-1, 1]) k.slab(15.2, 2.8, .14, pale, [0, hall + 1.55, e * 23.1]); for (let z = -56; z <= 56; z += 14) { k.slab(13.6, .7, 1.5, '#c9c3b8', [0, H - 2.2, z]); for (const s of [-1, 1]) k.slab(4.6, .6, 1.3, '#c9c3b8', [s * 5.6, H - 1.6, z], [0, 0, s * .28]) } for (const z of [-20, 0, 20]) k.slab(2.2, hall, 1.8, '#c9c3b8', [0, hall / 2, z])
    const t = nameBoard(h.name.toUpperCase(), title.toUpperCase(), color), mat = signMat(t), geo = new THREE.PlaneGeometry(3.6, 1.05); this.dead.push(() => { t.dispose(); mat.dispose(); geo.dispose() }); const put = (x: number, y: number, z: number, turn: number, big = 1) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(big); G.add(o) }
    for (const s of [-1, 1]) { for (const z of BOARDS) put(s * 7.42, top + 2.6, z, -s * Math.PI / 2); put(s * 7.86, hall + 1.9, 0, s * Math.PI / 2, 1.5); put(0, hall + 1.6, s * 23.2, s > 0 ? 0 : Math.PI, 2) }
    for (const [q, m] of [['solid', solidMat], ['glow', glowMat]] as const) for (const g of k.cells(q, 60)) { const o = new THREE.Mesh(g, m); o.castShadow = q === 'solid'; o.receiveShadow = true; G.add(o); this.dead.push(() => g.dispose()) }
    const c = Math.cos(h.turn), n = Math.sin(h.turn); for (const p of this.pools) [p[0], p[2]] = [h.x + p[0] * c + p[2] * n, h.z - p[0] * n + p[2] * c]
  }
  dispose() { toss(...this.dead) }
}
