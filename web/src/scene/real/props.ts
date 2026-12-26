import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glowMat, leafMat, Parts, seeded, solidMat } from '../geo'
import { tiles, type Tile } from './tiles'

// Trees, lamps, tanks and everything else that stands in the streets many times over: a few shapes, thousands of copies.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
/** A crown of a few soft clumps: light enough for a thousand trees. */
function crown(seed: number, detail: number, blobs: [number, number, number, number][], tone: string) {
  const r = seeded(seed), k = new Parts(seed), c = new THREE.Color(tone), out: THREE.BufferGeometry[] = []
  for (const [x, y, z, R] of blobs) {
    const g = new THREE.IcosahedronGeometry(R, detail), p = g.attributes.position, n = g.attributes.normal, o = r() * 9, col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R, b = p.getY(i) / R, d = p.getZ(i) / R, m = 1 + .16 * Math.sin(a * 5 + o) * Math.cos(d * 4 + o) + .1 * Math.sin(b * 7 + o); p.setXYZ(i, x + a * m * R, y + b * m * R * .82, z + d * m * R); const u = a + .5 * Math.sin(b * 11 + o), v = b + .35 + .3 * Math.sin(a * 9), w = d + .5 * Math.sin(a * 10 + o), l = Math.hypot(u, v, w); n.setXYZ(i, u / l, v / l, w / l); const t = .62 + .42 * (b * .5 + .5); col.set([c.r * t, c.g * t, c.b * t], i * 3) }
    g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.push(g)
    if (detail) { // sprays of leaves, so that the edge of a crown is never smooth
      const pos: number[] = [], nor: number[] = [], tint: number[] = [], up = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), n = Math.round(R * (detail > 1 ? 85 : 34)), L = detail > 1 ? .34 : .5
      for (let i = 0; i < n; i++) { const b = 1 - 1.85 * (i + .5) / n, a = i * 2.39996 + r(), q = Math.sqrt(1 - b * b), far = R * (.94 + r() * .24); up.set(Math.cos(a) * q, b, Math.sin(a) * q); const X = x + up.x * far, Y = y + b * far * .84, Z = z + up.z * far; t1.set(r() - .5, r() - .7, r() - .5).normalize(); t2.crossVectors(t1, up).normalize().multiplyScalar(L * .42); t1.addScaledVector(up, .4).normalize().multiplyScalar(L * (.7 + r() * .6)); const A = [X - t1.x, Y - t1.y, Z - t1.z], B = [X + t2.x, Y + t2.y, Z + t2.z], C = [X + t1.x, Y + t1.y, Z + t1.z], D = [X - t2.x, Y - t2.y, Z - t2.z], e = (.72 + .42 * (b * .5 + .5)) * (.8 + r() * .45); pos.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k++) { nor.push(up.x, up.y + .3, up.z); tint.push(c.r * e, c.g * e, c.b * e) } }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); out.push(f)
    }
  }
  void k; return mergeGeometries(out)!
}
const trunk = (h: number, r: number, f?: (k: Parts) => void) => { const k = new Parts(3); k.cyl(r * .6, r, h, '#6b4a33', [0, h / 2, 0], undefined, 6); f?.(k); return k.merged('solid')! }
function palmTop() {
  const k = new Parts(9); for (let i = 0; i < 9; i++) { const a = i * .698 + (i % 2) * .2; for (let j = 0; j < 3; j++) { const R = .55 + j * .85, y = 6.3 + .35 - (j * j) * .33 + (i % 2) * .15; k.add(new THREE.BoxGeometry(.95, .03, .5 - j * .13), '#6f8f42', { p: [Math.cos(a) * R, y, Math.sin(a) * R], r: [0, -a, -.12 - j * .34] }, 'leaf', .1) } } return k.merged('leaf')!
}
function lamp() { const k = new Parts(5); k.cyl(.06, .1, 7.4, '#5b6468', [0, 3.7, 0], undefined, 6); k.slab(.07, .07, 1.7, '#5b6468', [0, 7.35, .75], [-.08, 0, 0]); k.box(.26, .1, .62, '#ffe2ad', [0, 7.36, 1.6], undefined, .03, 'glow'); return k }
function post() { const k = new Parts(6); k.cyl(.06, .08, 3.4, '#3b4144', [0, 1.7, 0], undefined, 6); k.box(.34, .98, .24, '#26292c', [0, 3.4, 0], undefined, .04); k.box(.26, .5, .2, '#26292c', [0, 2.35, 0], undefined, .03); return k }
/** The shelter of a bus stop, open towards the road. */
function shelter() {
  const k = new Parts(7); for (const x of [-1.5, 1.5]) k.box(.09, 2.5, .09, '#b5bcbf', [x, 1.25, -.45], undefined, 0); k.box(3.6, .1, 1.5, '#c23a2c', [0, 2.55, 0], [.06, 0, 0], .03); k.slab(2.9, 1.1, .05, '#d9e0df', [0, 1.55, -.47]); k.slab(1.2, .9, .06, '#e8ae3c', [-.75, 1.58, -.44], undefined, 'glow'); k.box(2.6, .07, .4, '#8a8f92', [0, .47, -.2], undefined, .02); for (const x of [-1, 1]) k.box(.07, .45, .35, '#5b6468', [x, .22, -.2], undefined, 0)
  k.box(.07, 2.8, .07, '#5b6468', [2.1, 1.4, .35], undefined, 0); k.box(.62, .5, .06, '#c23a2c', [2.1, 2.75, .35], undefined, .02); return k
}
function tank(dark: boolean) { const k = new Parts(8); k.box(1.9, .5, 1.9, '#a59c8e', [0, .25, 0], undefined, 0); if (dark) { k.cyl(.68, .72, 1.25, '#26282b', [0, 1.1, 0], undefined, 12); k.cyl(.2, .62, .22, '#2e3034', [0, 1.83, 0], undefined, 12) } else k.box(1.8, 1.35, 1.8, '#b7ac9a', [0, 1.15, 0], undefined, .04); return k }
function room() { const k = new Parts(9); k.box(3, 2.5, 3.6, '#bdb2a0', [0, 1.25, 0], undefined, .03); k.slab(3.3, .14, 3.9, '#a79d8d', [0, 2.55, 0]); k.slab(.05, 1.9, .9, '#5d6b70', [1.51, .95, .5]); return k }

type Model = { parts: [THREE.BufferGeometry, THREE.Material][]; cap: number; reach: number; from?: number; shadow: boolean }
export class Props {
  group = new THREE.Group(); lamps: [number, number, number][] = []; private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private when = 0
  private sets: Record<string, { m: THREE.InstancedMesh[]; cap: number; reach: number; from: number; n: number }> = {}
  constructor(level: string) {
    const low = level === 'low', k = low ? .45 : level === 'medium' ? .8 : 1, near = low ? 70 : 130, tones = ['#7f9a4a', '#6d8c4c', '#8fa050'], models: Record<string, Model> = {}
    const A: [number, number, number, number][] = [[0, 5.1, 0, 2.1], [1.5, 4.3, .5, 1.45], [-1.3, 4.5, .9, 1.5], [.1, 4.2, -1.5, 1.5], [-.5, 6.3, -.2, 1.35]], stem = trunk(4, .24)
    models.treeA = { parts: [[stem, solidMat], [crown(1, low ? 1 : 2, A, tones[0]), leafMat]], cap: 420, reach: near, shadow: true }; models.treeB = { parts: [[stem, solidMat], [crown(2, low ? 1 : 2, [[0, 4.6, 0, 2.5], [1.8, 5.2, -.7, 1.7], [-1.7, 5, .5, 1.8]], tones[1]), leafMat]], cap: 420, reach: near, shadow: true }
    models.far = { parts: [[mergeGeometries([crown(3, 0, [[0, 4.7, 0, 2.6], [1, 5.4, .8, 1.6]], tones[1])])!, leafMat], [trunk(3, .22), solidMat]], cap: low ? 1500 : 5200, reach: 900 * k, from: near, shadow: false }
    const pt = palmTop(); models.palm = { parts: [[trunk(6.4, .2), solidMat], [pt, leafMat]], cap: 500, reach: 420 * k, shadow: true }
    const both = (p: Parts) => (['solid', 'glow'] as const).flatMap(q => { const g = p.merged(q); return g ? [[g, q === 'glow' ? glowMat : solidMat] as [THREE.BufferGeometry, THREE.Material]] : [] })
    models.lamp = { parts: both(lamp()), cap: 700, reach: 380 * k, shadow: true }; models.post = { parts: both(post()), cap: 220, reach: 320 * k, shadow: true }; models.stop = { parts: both(shelter()), cap: 70, reach: 420 * k, shadow: true }
    models.tankA = { parts: both(tank(true)), cap: 1600, reach: 420 * k, shadow: true }; models.tankB = { parts: both(tank(false)), cap: 1200, reach: 420 * k, shadow: true }; models.room = { parts: both(room()), cap: 1200, reach: 650 * k, shadow: true }
    for (const [name, m] of Object.entries(models)) this.sets[name] = { cap: m.cap, reach: m.reach, from: m.from ?? 0, n: 0, m: m.parts.map(([g, mat]) => { const o = new THREE.InstancedMesh(g, mat, m.cap); o.castShadow = m.shadow; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; this.group.add(o); return o }) }
  }
  private put(name: string, d: number, x: number, y: number, z: number, turn: number, s: number, tall = 1) {
    const q = this.sets[name]; if (d > q.reach || d < q.from || q.n >= q.cap) return
    M.compose(P.set(x - this.at.x, y, z - this.at.z), Q.setFromEuler(E.set(0, turn, 0)), S.set(s, s * tall, s)); for (const m of q.m) m.setMatrixAt(q.n, M); q.n++
  }
  /** Gathers what is near again when the viewer has moved on or new tiles have come. */
  update(x: number, z: number, version: number, clean: (x: number, z: number) => boolean) {
    const now = performance.now(); if (Math.hypot(x - this.at.x, z - this.at.z) < 24 && (version === this.seen || now - this.when < 500)) return
    this.at.set(Math.round(x), 0, Math.round(z)); this.seen = version; this.when = now; this.group.position.copy(this.at); this.lamps = []; for (const q of Object.values(this.sets)) q.n = 0
    const list = [...tiles.values()].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const t of list) this.tile(t, x, z, clean)
    for (const q of Object.values(this.sets)) for (const m of q.m) { m.count = q.n; m.instanceMatrix.needsUpdate = true; m.visible = q.n > 0 }
  }
  private tile(t: Tile, x: number, z: number, clean: (x: number, z: number) => boolean) {
    const each = (k: number, f: (X: number, Z: number, v: number, d: number) => void) => { const p = t.points[k]; if (p) for (let i = 0; i < p.length; i += 3) { const X = t.x + p[i], Z = t.z + p[i + 1]; if (clean(X, Z)) f(X, Z, p[i + 2], Math.hypot(X - x, Z - z)) } }
    each(0, (X, Z, v, d) => { const s = .72 + (v % 32) / 50; this.put(v % 2 ? 'treeA' : 'treeB', d, X, 0, Z, v * .3, s, .9 + (v % 7) * .05); this.put('far', d, X, 0, Z, v * .3, s, .9 + (v % 7) * .05) }); each(1, (X, Z, v, d) => this.put('palm', d, X, 0, Z, v * .3, .85 + (v % 20) / 50, .85 + (v % 13) / 30))
    each(2, (X, Z, v, d) => { const f = v / 255 * Math.PI * 2; this.put('lamp', d, X, 0, Z, f, 1); if (d < 300) this.lamps.push([X + Math.sin(f) * 1.6, 7.3, Z + Math.cos(f) * 1.6]) }); each(4, (X, Z, v, d) => this.put('stop', d, X, 0, Z, v / 255 * Math.PI * 2, 1))
    for (const p of t.posts) this.put('post', Math.hypot(p.x - x, p.z - z), p.x, 0, p.z, p.face, 1)
    const d = t.tanks; for (let i = 0; i < d.length; i += 3) this.put(i % 2 ? 'tankA' : 'tankB', Math.hypot(t.x + d[i] - x, t.z + d[i + 2] - z), t.x + d[i], d[i + 1], t.z + d[i + 2], i, 1)
    const r = t.rooms; for (let i = 0; i < r.length; i += 4) this.put('room', Math.hypot(t.x + r[i] - x, t.z + r[i + 2] - z), t.x + r[i], r[i + 1], t.z + r[i + 2], r[i + 3], 1)
  }
  dispose() { for (const q of Object.values(this.sets)) for (const m of q.m) { m.geometry.dispose(); m.dispose() } }
}
