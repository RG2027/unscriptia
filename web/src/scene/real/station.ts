import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { now, type Layout } from '../../net'
import { glowMat, Parts, seeded, signTexture, solidMat } from '../geo'
import { platforms } from '../heard'
import { DECK, inside, lines, nextTrains, PLAT, STAIR, trackZ, type Lines } from '../rails'
import { bedMat, floorMat, stoneMat } from './materials'

type Station = Lines['stations'][number]
const STEEL = '#8b959a', GREY = '#c4bdb0', BLUE = '#2d5f8a', YELLOW = '#f0c02c', CREAM = '#efe2c6'
/** The two edges of a platform at one x, or null beyond its end. */
function span(p: [number, number][], x: number): [number, number] | null {
  const z: number[] = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][0] > x !== p[j][0] > x) z.push(p[i][1] + (p[j][1] - p[i][1]) * (x - p[i][0]) / (p[j][0] - p[i][0]))
  return z.length > 1 ? [Math.min(...z), Math.max(...z)] : null
}
/** A yellow name board in the style of the railway, the same on both sides. */
function nameBoard(name: string, note: string) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 224; const g = c.getContext('2d')!; g.fillStyle = '#f3c51f'; g.fillRect(0, 0, 768, 224); g.strokeStyle = '#1d1b17'; g.lineWidth = 8; g.strokeRect(10, 10, 748, 204); g.fillStyle = '#1d1b17'; g.textAlign = 'center'; g.textBaseline = 'middle'
  let s = 108; do { g.font = `800 ${s}px "Figtree Variable", sans-serif`; s -= 4 } while (g.measureText(name).width > 690); g.fillText(name, 384, note ? 92 : 116); if (note) { g.font = '600 34px "Figtree Variable", sans-serif'; g.fillText(note, 384, 180) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
const signMat = (map: THREE.Texture, glow = .22) => new THREE.MeshStandardMaterial({ map, roughness: .8, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow })
/** One station, as it stands there: its platforms, roofs, footbridge, stairs, ticket windows, police post and boards. */
export class StationView {
  group = new THREE.Group(); pools: [number, number, number, number][] = []; private dead: (() => void)[] = []; private screens: { track: number; plat: number; g: CanvasRenderingContext2D; t: THREE.CanvasTexture; was: string }[] = []; private when = 0
  constructor(private l: Layout, public s: Station) {
    const ox = s.x, oz = (s.bridge.z[0] + s.bridge.z[1]) / 2, k = new Parts(91), r = seeded(Math.abs(Math.round(s.x))), G = this.group; G.position.set(ox, 0, oz)
    const L = (x: number, y: number, z: number): [number, number, number] => [x - ox, y, z - oz], b = s.bridge, lo = Math.min(...b.z), hi = Math.max(...b.z), hollow = (x: number) => x > b.x - STAIR - 2.4 && x < b.x + 3.4
    const plats = s.plats.map(p => ({ p, x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), mid: p.reduce((a, q) => a + q[1], 0) / p.length })).sort((a, c) => c.mid - a.mid)
    // --- platforms ---
    const floors: THREE.BufferGeometry[] = []; let number = 0
    for (const { p, x0, x1 } of plats) {
      const pos: number[] = [], nor: number[] = [], u: number[] = [], K: number[] = [], tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []); for (const f of tri) { const [A, B, C] = f.map(i => p[i]), up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; for (const q of up ? [A, B, C] : [A, C, B]) { pos.push(...L(q[0], PLAT, q[1])); nor.push(0, 1, 0); u.push(0, 0, 9, 9); K.push(0, 0, 0, 0) } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); floors.push(g)
      for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], w = Math.hypot(B[0] - A[0], B[1] - A[1]), t = Math.atan2(-(B[1] - A[1]), B[0] - A[0]); k.slab(w, PLAT - .02, .12, '#a39a8c', L((A[0] + B[0]) / 2, PLAT / 2 - .03, (A[1] + B[1]) / 2), [0, t, 0]) }
      const mid = (x0 + x1) / 2, at = (x: number) => span(p, x), m0 = at(mid) ?? [0, 0], edges = m0.flatMap((z, i) => [0, 1, 2, 3].filter(t => Math.abs(trackZ(mid, t) - z) < 3.6 && (i ? trackZ(mid, t) > z - 1 : trackZ(mid, t) < z + 1)).map(t => ({ i, t })))
      // The yellow line, the painted edge, and everything that stands in a row.
      for (let x = x0 + 3; x < x1 - 4; x += 4) { const a = at(x), c = at(x + 4); if (!a || !c) continue; for (const e of edges) { const s_ = e.i ? -1 : 1, t = Math.atan2(-(c[e.i] - a[e.i]), 4); k.slab(4.02, .02, .34, YELLOW, L(x + 2, PLAT + .012, (a[e.i] + c[e.i]) / 2 + s_ * 1.02), [0, t, 0]); k.slab(4.02, .03, .3, '#e8e3d8', L(x + 2, PLAT + .008, (a[e.i] + c[e.i]) / 2 + s_ * .16), [0, t, 0]) } }
      const tone = ['#7f9aa8', '#a3aba8', '#6f8f9b', '#9aa79a'][Math.floor(r() * 4)], y = PLAT + 3.95; let n = 0
      for (let x = x0 + 16; x < x1 - 20; x += 8, n++) {
        const a = at(x), c = at(x + 8); if (!a || !c || hollow(x) || hollow(x + 8) || hollow(x + 4)) continue; const w = Math.min(a[1] - a[0], c[1] - c[0]); if (w < 2.2) continue
        const z = (a[0] + a[1]) / 2, z2 = (c[0] + c[1]) / 2, t = Math.atan2(-(z2 - z), 8), W = w / 2 + .15, zm = (z + z2) / 2
        for (const q of w > 6.5 ? [-w * .24, w * .24] : [0]) { k.slab(.2, 4.1, .2, STEEL, L(x, PLAT + 2.05, z + q)); k.slab(.34, .5, .34, '#d8c9a4', L(x, PLAT + .25, z + q)) } k.slab(.12, .16, w + .1, STEEL, L(x, y - .02, z))
        for (const q of [-1, 1]) { k.slab(8.05, .07, W, tone, L(x + 4, y + .32, zm + q * W / 2), [q * -.13, t, 0]); k.slab(8.05, .16, .06, BLUE, L(x + 4, y + .5, zm + q * W), [0, t, 0]) }
        k.slab(1.5, .06, .16, '#fff1d0', L(x + 4, y - .12, zm), [0, t, 0], 'glow'); if (n % 2) { k.slab(1.3, .02, .15, '#5a5148', L(x + 2.4, y - .5, zm), [0, n, 0]); k.slab(.15, .02, 1.3, '#5a5148', L(x + 2.4, y - .5, zm), [0, n, 0]); k.slab(.04, .5, .04, '#5a5148', L(x + 2.4, y - .25, zm)) } this.pools.push([x + 4, PLAT + .03, zm, 7.5])
      }
      // A snack stall, a water tap and bins.
      for (const f of [.3, .72]) { const x = x0 + (x1 - x0) * f, a = at(x); if (!a || hollow(x) || a[1] - a[0] < 5) continue; const z = (a[0] + a[1]) / 2; k.slab(3, 1.05, 1.5, f < .5 ? '#b5432f' : '#2f7f7a', L(x + 4, PLAT + .52, z)); k.slab(3.3, .12, 1.8, CREAM, L(x + 4, PLAT + 2.5, z)); for (const q of [-1.4, 1.4]) k.slab(.08, 1.5, .08, STEEL, L(x + 4 + q, PLAT + 1.75, z)); k.slab(2.6, .5, .05, '#ffdf9e', L(x + 4, PLAT + 2.2, z), undefined, 'glow'); for (let i = 0; i < 9; i++) k.slab(.2, .26, .2, ['#e8ae3c', '#c8432f', '#2f8f84', '#f3e8d2'][i % 4], L(x + 2.8 + i * .3, PLAT + 1.18, z + (i % 2 ? .4 : -.4))); k.slab(.4, 1.1, 1.6, '#b9c3c4', L(x - 6, PLAT + .55, z)); for (const q of [-.5, 0, .5]) k.slab(.5, .05, .05, '#e0b050', L(x - 6, PLAT + .95, z + q)); k.cyl(.24, .2, .75, '#2f7f4a', L(x + 6.4, PLAT + .38, z), undefined, 8) }
      // Name boards at both ends and in the middle, train indicators and platform numbers.
      const board = (geo: THREE.PlaneGeometry, m: THREE.Material, x: number, y_: number, z: number, turn: number) => { for (const q of [0, Math.PI]) { const o = new THREE.Mesh(geo, m); o.position.set(...L(x + Math.sin(turn + q) * .06, y_, z + Math.cos(turn + q) * .06)); o.rotation.y = turn + q; G.add(o) } }
      if (this.names) for (const f of [.07, .5, .93]) { const x = x0 + (x1 - x0) * f + (hollow(x0 + (x1 - x0) * f) ? 20 : 0), a = at(x); if (!a) continue; const z = (a[0] + a[1]) / 2; board(this.names.geo, this.names.mat, x, PLAT + 2.45, z, 0); for (const q of [-1.5, 1.5]) k.slab(.1, 3, .1, STEEL, L(x + q, PLAT + 1.5, z)); k.slab(3.3, 1.02, .08, '#1d1b17', L(x, PLAT + 2.45, z)) }
      for (const e of edges) {
        number++; platforms.set(s.id + e.t, number); const c = document.createElement('canvas'); c.width = 512; c.height = 160; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: '#d8d8d8' }), geo = new THREE.PlaneGeometry(2.6, .81); this.dead.push(() => { t.dispose(); mat.dispose(); geo.dispose() }); this.screens.push({ track: e.t, plat: number, g: c.getContext('2d')!, t, was: '' })
        for (const f of [.26, .5, .74]) { let x = x0 + (x1 - x0) * f + 6; if (hollow(x)) x += 22; const a = at(x); if (!a) continue; const z = a[e.i] + (e.i ? -1 : 1) * Math.min(1.75, (a[1] - a[0]) * .3); k.slab(.14, .95, 2.75, '#1b1d20', L(x, PLAT + 3.15, z)); for (const q of [-1, 1]) k.slab(.04, .5, .04, STEEL, L(x, PLAT + 3.8, z + q)); for (const q of [1, -1]) { const o = new THREE.Mesh(geo, mat); o.position.set(...L(x + q * .08, PLAT + 3.15, z)); o.rotation.y = q * Math.PI / 2; G.add(o) } }
      }
    }
    // --- the footbridge, from the street in the west to the street in the east ---
    const zs = (lo + hi) / 2, len = hi - lo + 3.2, bx = b.x + .15; k.slab(3, .3, len, '#aaa294', L(bx, DECK - .17, zs)); for (const q of [-1.42, 1.55]) k.slab(.14, .6, len, BLUE, L(bx + q, DECK - .4, zs))
    const gaps = [...b.z, ...b.feet]; for (let z = lo - 1.6; z < hi + 1.6; z += 2) { const open = gaps.some(f => Math.abs(z + 1 - f) < 2.1); k.slab(.06, 1.15, 2, '#7fa3b8', L(bx + 1.5, DECK + .6, z + 1)); if (!open) k.slab(.06, 1.15, 2, '#7fa3b8', L(bx - 1.42, DECK + .6, z + 1)); if (Math.round((z - lo + 1.6) / 2) % 2 === 0) { for (const q of [-1.42, 1.5]) if (q > 0 || !open) k.slab(.1, 2.6, .1, STEEL, L(bx + q, DECK + 1.3, z)) } if (Math.round((z - lo + 1.6) / 2) % 4 === 1) { k.slab(.14, .06, 1.4, '#fff1d0', L(bx, DECK + 2.5, z), undefined, 'glow'); this.pools.push([bx, DECK + .03, z, 5]) } }
    k.slab(2, .07, len + .6, '#8ea3ab', L(bx - .85, DECK + 2.75, zs), [0, 0, .16]); k.slab(2, .07, len + .6, '#8ea3ab', L(bx + 1, DECK + 2.75, zs), [0, 0, -.16])
    for (const f of gaps) {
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
    for (const [x, z, face, kind] of s.booths) k.at(L(x, 0, z), face, () => {
      if (kind === 'tickets') {
        k.slab(4.4, 3, 1.9, CREAM, [0, 1.5, -.35]); k.slab(4.8, .16, 3.3, BLUE, [0, 3.08, .3]); k.slab(4.42, .5, .06, '#b5432f', [0, .25, .61]); k.slab(4.4, .08, .4, '#8a8f92', [0, 1.06, .74])
        for (const q of [-.95, 0, .95]) { k.slab(.78, .95, .05, '#ffe6b0', [q, 1.62, .62], undefined, 'glow'); for (let i = -2; i < 3; i++) k.slab(.025, .95, .03, STEEL, [q + i * .15, 1.62, .66]); k.box(.3, .42, .2, '#6b86a0', [q, 1.4, .5], undefined, .08); k.ball(.14, '#a2683f', [q, 1.76, .5], undefined, 'solid', 7) }
        k.slab(.62, 1.6, .5, '#c23a2c', [1.86, .8, .84]); k.slab(.44, .4, .04, '#bfe3ff', [1.86, 1.2, 1.1], undefined, 'glow'); for (const q of [-.48, .48]) k.slab(.05, .95, 1.5, STEEL, [q, .5, 1.6]); k.pool([0, .1, 1.8], 7)
      } else {
        k.slab(3.1, 2.7, 2, '#e9e4d6', [0, 1.35, -.3]); k.slab(3.12, .55, 2.02, '#24456e', [0, .28, -.3]); k.slab(3.5, .16, 2.8, '#24456e', [0, 2.78, 0]); k.slab(.85, 1.95, .05, '#4b5f78', [-.85, .98, .71]); k.slab(1.1, .9, .05, '#ffe2ae', [.65, 1.55, .71], undefined, 'glow'); for (let i = 0; i < 7; i++) k.slab(.035, .95, .04, '#3b4144', [.2 + i * .15, 1.55, .75]); k.ball(.13, '#ff5a3c', [-1.1, 2.98, .9], undefined, 'glow', 8); k.ball(.13, '#6fb0ff', [1.1, 2.98, .9], undefined, 'glow', 8); k.pool([0, .1, 1.8], 6)
      }
    })
    for (const [x, z, face, kind] of s.booths) { const t = signTexture(kind === 'tickets' ? 'TICKETS' : 'POLICE', kind === 'tickets' ? '#f3c51f' : '#24456e', kind === 'tickets' ? '#1d1b17' : '#ffffff', 512, 96), m = signMat(t, .4), g = new THREE.PlaneGeometry(2.7, .5), o = new THREE.Mesh(g, m), f = kind === 'tickets' ? .72 : .74; o.position.set(...L(x + Math.sin(face) * f, 2.55, z + Math.cos(face) * f)); o.rotation.y = face; G.add(o); this.dead.push(() => { t.dispose(); m.dispose(); g.dispose() }) }
    // --- benches where the server says that people sit ---
    for (const [x, z, face] of (l.seats ?? []).filter(q => Math.abs(q[0] - s.x) < 900 && Math.abs(q[1] - oz) < 900)) { const y = s.plats.some(p => inside(p, x, z)) ? PLAT : 0; k.at(L(x, y, z), face, () => { k.slab(1.9, .07, .5, '#8a9aa0', [0, .43, 0]); k.slab(1.9, .5, .06, '#8a9aa0', [0, .75, -.27], [-.14, 0, 0]); for (const q of [-.8, 0, .8]) k.slab(.07, .43, .42, STEEL, [q, .21, 0]) }) }
    const floor = new THREE.Mesh(mergeGeometries(floors)!, floorMat); floor.receiveShadow = true; G.add(floor); this.dead.push(() => floor.geometry.dispose())
    for (const [q, m] of [['solid', solidMat], ['glow', glowMat]] as const) for (const g of k.cells(q, 60)) { const o = new THREE.Mesh(g, m); o.castShadow = q === 'solid'; o.receiveShadow = true; G.add(o); this.dead.push(() => g.dispose()) }
    for (const q of k.lamps) this.pools.push([q.p[0] + ox, .08, q.p[2] + oz, q.size])
    G.updateMatrixWorld(); void GREY
  }
  private _names: { geo: THREE.PlaneGeometry; mat: THREE.Material } | null = null
  private get names() { if (!this._names) { const t = nameBoard(this.s.name.toUpperCase(), 'WESTERN RAILWAY LINE'), mat = signMat(t), geo = new THREE.PlaneGeometry(3.2, .93); this._names = { geo, mat }; this.dead.push(() => { t.dispose(); mat.dispose(); geo.dispose() }) } return this._names }
  /** The indicators show the next two trains and the minutes until they come. */
  update() {
    const t = performance.now(); if (t - this.when < 900) return; this.when = t
    for (const q of this.screens) {
      const list = nextTrains(this.l, this.s.id, q.track, 2), rows = list.map(x => { const s = x.at - now(); return [x.line.name, s < 4 ? 'NOW' : s < 60 ? Math.ceil(s / 5) * 5 + ' s' : Math.floor(s / 60) + ' min'] }), key = rows.flat().join(); if (key === q.was) continue; q.was = key
      const g = q.g; g.fillStyle = '#0d0f10'; g.fillRect(0, 0, 512, 160); g.textBaseline = 'middle'; g.fillStyle = '#ffd24a'; g.font = '800 62px "Figtree Variable", sans-serif'; g.textAlign = 'center'; g.fillText(String(q.plat), 44, 84); g.fillStyle = '#33383b'; g.fillRect(84, 14, 3, 132)
      rows.forEach(([a, b], i) => { g.font = `700 ${i ? 32 : 44}px "Figtree Variable", sans-serif`; g.fillStyle = i ? '#e79a35' : '#ff9d2e'; g.textAlign = 'left'; g.fillText(a, 104, 48 + i * 68, 270); g.textAlign = 'right'; g.fillStyle = b === 'NOW' ? '#7dff9a' : g.fillStyle; g.fillText(b, 498, 48 + i * 68) }); if (!rows.length) { g.fillStyle = '#e79a35'; g.font = '600 32px "Figtree Variable", sans-serif'; g.textAlign = 'left'; g.fillText('No trains here', 104, 82) } q.t.needsUpdate = true
    }
  }
  dispose() { this.dead.forEach(f => f()) }
}

// --- the line itself ---
const LONGEST = 250
function ribbon(pts: [number, number][], ox: number, oz: number) {
  const P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = [], rail = { p: [] as number[], n: [] as number[] }; let d = 0
  const side = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] })
  pts.forEach((q, i) => { if (i) d += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); for (const s of [2.6, -2.6]) { P.push(q[0] - ox + side[i][0] * s, .03, q[1] - oz + side[i][1] * s); N.push(0, 1, 0); U.push(s, d); K.push(0, 0, 0, 0) } if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) })
  for (const o of [-.84, .84]) for (let i = 1; i < pts.length; i++) { // two rails: a top and two flanks
    const at = (j: number, s: number) => [pts[j][0] - ox + side[j][0] * (o + s), pts[j][1] - oz + side[j][1] * (o + s)], [a, b, c, e] = [at(i - 1, .045), at(i - 1, -.045), at(i, .045), at(i, -.045)], y = .2
    const quad = (A: number[], B: number[], C: number[], D: number[], y0: number, y1: number, n: number[]) => { rail.p.push(A[0], y0, A[1], B[0], y1, B[1], C[0], y0, C[1], B[0], y1, B[1], D[0], y1, D[1], C[0], y0, C[1]); for (let k = 0; k < 6; k++) rail.n.push(...n) }
    quad(a, b, c, e, y, y, [0, 1, 0]); quad(a, a, c, c, .03, y, [side[i][0], 0, side[i][1]]); quad(b, b, e, e, .03, y, [-side[i][0], 0, -side[i][1]])
  }
  return { P, N, U, K, I, rail }
}
export const railMat = new THREE.MeshStandardMaterial({ color: '#8f8780', roughness: .38, metalness: .55, side: THREE.DoubleSide }), wireMat = new THREE.LineBasicMaterial({ color: '#4a4d52', transparent: true, opacity: .75 })
/** A piece of the line: stone, sleepers, rails, masts and wires. */
export class Bed {
  group = new THREE.Group(); constructor(public n: number) {
    const L = lines!, x0 = n * LONGEST, x1 = x0 + LONGEST, X = x0 + LONGEST / 2, Z = trackZ(X, 1), G = this.group; G.position.set(X, 0, Z); const all: [number, number][][] = []
    if (x0 < L.tracks.x0 + 200) for (let t = 0; t < 4; t++) { const p: [number, number][] = []; for (let x = x0; x <= x1 + .1; x += 12.5) p.push([x, trackZ(x, t)]); all.push(p) }
    for (const s of L.sidings) if (s[0][0] >= x0 && s[0][0] < x1) all.push(s)
    const P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = [], RP: number[] = [], RN: number[] = []
    for (const p of all) { const r = ribbon(p, X, Z), o = P.length / 3; for (const [a, b] of [[P, r.P], [N, r.N], [U, r.U], [K, r.K], [RP, r.rail.p], [RN, r.rail.n]]) for (const v of b) a.push(v); for (const i of r.I) I.push(i + o) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); const bed = new THREE.Mesh(g, bedMat); bed.renderOrder = -5; bed.receiveShadow = true; G.add(bed)
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3)); const rails = new THREE.Mesh(rg, railMat); rails.receiveShadow = true; G.add(rails)
    // Masts on both sides with a beam over all tracks, and the wires that the trains take their power from.
    const k = new Parts(17), w: number[] = [], near = L.stations.find(s => Math.abs(s.x - X) < 600)
    for (let x = x0 + 12; x < x1; x += 50) { if (near && Math.abs(x - near.bridge.x + 6) < 13) continue; const z = [0, 1, 2, 3].map(t => trackZ(x, t)), a = Math.max(...z) + 3, b = Math.min(...z) - 3; for (const q of [a, b]) k.slab(.26, 8, .26, '#8f979b', [x - X, 4, q - Z]); k.slab(.22, .34, a - b, '#8f979b', [x - X, 7.75, (a + b) / 2 - Z]); for (const q of z) { k.slab(.06, 1.5, .06, '#8f979b', [x - X, 6.9, q - Z]); k.slab(.12, .2, .12, '#7a3f2c', [x - X, 6.25, q - Z]) } }
    for (let t = 0; t < 4; t++) for (let x = x0; x < x1; x += 12.5) for (const [y0, y1] of [[5.55, 5.55], [6.5 - (((x - x0 - 12) % 50 + 50) % 50 > 12 && ((x - x0 - 12) % 50 + 50) % 50 < 38 ? .5 : .15), 6.5 - (((x - x0 + .5) % 50 + 50) % 50 > 12 && ((x - x0 + .5) % 50 + 50) % 50 < 38 ? .5 : .15)]]) w.push(x - X, y0, trackZ(x, t) - Z, x + 12.5 - X, y1, trackZ(x + 12.5, t) - Z)
    const s = k.merged('solid'); if (s) { const o = new THREE.Mesh(s, solidMat); o.castShadow = true; G.add(o) } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); G.add(new THREE.LineSegments(wg, wireMat))
  }
  dispose() { this.group.children.forEach(o => (o as THREE.Mesh).geometry.dispose()) }
}
/** The metro: a track on tall pillars in the middle of the road. */
export const METRO = 11.5
export function metroLine(p: [number, number][]) {
  const [ox, oz] = p[0], pos: number[] = [], nor: number[] = [], u: number[] = [], K: number[] = [], out = new THREE.Group(); out.position.set(ox, 0, oz)
  const side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] }), quad = (A: number[], B: number[], C: number[], D: number[], n: number[], t: number) => { pos.push(...A, ...B, ...C, ...B, ...D, ...C); for (let i = 0; i < 6; i++) { nor.push(...n); u.push(0, 0); K.push(t, t, t * .97, 255) } }
  for (let i = 1; i < p.length; i++) { const at = (j: number, s: number, y: number) => [p[j][0] - ox + side[j][0] * s, y, p[j][1] - oz + side[j][1] * s], M = METRO; quad(at(i - 1, 4.3, M), at(i - 1, -4.3, M), at(i, 4.3, M), at(i, -4.3, M), [0, 1, 0], 150); quad(at(i - 1, 2.4, M - 1.9), at(i - 1, -2.4, M - 1.9), at(i, 2.4, M - 1.9), at(i, -2.4, M - 1.9), [0, -1, 0], 175); for (const s of [1, -1]) { const n = [side[i][0] * s, 0, side[i][1] * s]; quad(at(i - 1, 4.3 * s, M + .95), at(i - 1, 4.3 * s, M - .35), at(i, 4.3 * s, M + .95), at(i, 4.3 * s, M - .35), n, 196); quad(at(i - 1, 4.3 * s, M - .35), at(i - 1, 2.4 * s, M - 1.9), at(i, 4.3 * s, M - .35), at(i, 2.4 * s, M - 1.9), [n[0] * .7, -.7, n[2] * .7], 180); for (const r of [1.35, 2.75]) quad(at(i - 1, (r + .06) * s, M + .16), at(i - 1, (r - .06) * s, M + .16), at(i, (r + .06) * s, M + .16), at(i, (r - .06) * s, M + .16), [0, 1, 0], 90) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(K), 4)); const m = new THREE.Mesh(g, stoneMat); m.castShadow = m.receiveShadow = true; out.add(m)
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const total = s[s.length - 1], at = (d: number) => { let i = 1; while (i < s.length - 1 && s[i] < d) i++; const k = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1))); return { x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, z: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, turn: Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) } }
  const k = new Parts(23); k.slab(1.9, METRO - 2.6, 1.7, '#c9c3b8', [0, (METRO - 2.6) / 2, 0]); k.slab(5, .8, 1.9, '#c9c3b8', [0, METRO - 2.3, 0]); k.slab(2, .7, 1.8, YELLOW, [0, .5, 0]); const n = Math.floor(total / 28), pil = new THREE.InstancedMesh(k.merged('solid')!, solidMat, Math.max(1, n)), M4 = new THREE.Matrix4(), rects: [number, number][] = []
  for (let i = 0; i < n; i++) { const q = at(i * 28 + 14); pil.setMatrixAt(i, M4.makeRotationY(q.turn).setPosition(q.x - ox, 0, q.z - oz)); rects.push([q.x, q.z]) } pil.count = n; pil.castShadow = pil.receiveShadow = true; pil.frustumCulled = false; out.add(pil)
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { group: out, total, at, pillars: rects, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], dispose: () => { g.dispose(); pil.geometry.dispose(); pil.dispose() } }
}
export type Metro = ReturnType<typeof metroLine>
