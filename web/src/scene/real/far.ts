import * as THREE from 'three'

// What makes a whole city cheap: things that stand far away get a coarse shape, things out of view are left out, and only what is close to the viewer throws a shadow.

/** The corners of a shape are gathered in cells of this size, and what falls together goes. Colours and normals stay, so from far away it looks the same. */
export function thin(g: THREE.BufferGeometry, cell: number, fine = 2) {
  const at = (g.attributes.rest ?? g.attributes.position) as THREE.BufferAttribute, idx = g.index, n = idx ? idx.count : at.count, cells = new Map<number, number>(), id = new Int32Array(at.count), sum: number[] = [], body = g.attributes.body as THREE.BufferAttribute | undefined, R = body ? 8192 : 131072
  for (let i = 0; i < at.count; i++) {
    let k = ((Math.round(at.getX(i) / cell) + R / 2) * R + Math.round(at.getY(i) / cell) + R / 2) * R + Math.round(at.getZ(i) / cell) + R / 2; if (body) k = k * 1024 + ((body.getX(i) * 5 + body.getY(i) + 2) * 13 + body.getZ(i)) // limbs and clothes that only some wear keep to themselves
    let c = cells.get(k); if (c === undefined) { cells.set(k, c = cells.size); sum.push(0, 0, 0, 0) } id[i] = c; sum[c * 4] += at.getX(i); sum[c * 4 + 1] += at.getY(i); sum[c * 4 + 2] += at.getZ(i); sum[c * 4 + 3]++
  }
  const names = Object.keys(g.attributes).filter(k => k !== 'aPose'), src = names.map(k => g.attributes[k] as THREE.BufferAttribute), out: number[][] = names.map(() => []), made = new Map<string, number>(), index: number[] = [], nor = g.attributes.normal, col = g.attributes.color, seen = new Set<string>()
  const vertex = (i: number) => {
    const c = id[i], key = c + ',' + Math.round(nor.getX(i) * fine) + ',' + Math.round(nor.getY(i) * fine) + ',' + Math.round(nor.getZ(i) * fine) + (col ? ',' + Math.round(col.getX(i) * 12) + ',' + Math.round(col.getY(i) * 12) + ',' + Math.round(col.getZ(i) * 12) : ''), old = made.get(key); if (old !== undefined) return old
    const m = made.size; made.set(key, m); src.forEach((a, k) => { const s = a.itemSize, name = names[k]; if (name === 'position' && !g.attributes.rest || name === 'rest') for (let j = 0; j < 3; j++) out[k].push(sum[c * 4 + j] / sum[c * 4 + 3]); else for (let j = 0; j < s; j++) out[k].push(a.getComponent(i, j)) }); return m
  }
  for (let t = 0; t < n; t += 3) { const [a, b, c] = [0, 1, 2].map(k => idx ? idx.getX(t + k) : t + k), A = id[a], B = id[b], C = id[c]; if (A === B || B === C || A === C) continue; const lo = Math.min(A, B, C), key = A === lo ? A + ',' + B + ',' + C : B === lo ? B + ',' + C + ',' + A : C + ',' + A + ',' + B; if (fine < 9) { if (seen.has(key)) continue; seen.add(key) } index.push(vertex(a), vertex(b), vertex(c)) }
  const o = (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); names.forEach((k, i) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[i], src[i].itemSize))); o.setIndex(index); return o
}
/** The same shape with every corner stored once: less to work out for the graphics chip. */
export const weld = (g: THREE.BufferGeometry) => thin(g, .002, 40)

/** What the camera sees in this frame, in metres of the world. ax, az: where the viewer looks at, the middle of the shadows. fine: how far the fine shapes reach. */
export const view = { x: 0, y: 0, z: 0, ax: 0, az: 0, fine: 1, turn: 0, tilt: 0, p: new Float64Array(20) }
const L = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), F = new THREE.Vector3()
export function look(cam: THREE.Camera, at: THREE.Vector3, level: 'low' | 'medium' | 'high') {
  const c = cam.position, v = view; v.x = c.x; v.y = c.y; v.z = c.z; v.ax = at.x; v.az = at.z; v.fine = { low: .62, medium: 1, high: 1.35 }[level]; F.set(0, 0, -1).applyQuaternion(cam.quaternion); v.turn = Math.atan2(F.x, F.z); v.tilt = F.y
  const e = L.compose(c, cam.quaternion, ONE).invert().premultiply(cam.projectionMatrix).elements
  for (let i = 0; i < 5; i++) { const j = i >> 1, s = i % 2 ? -1 : 1, a = e[3] + s * e[j], b = e[7] + s * e[4 + j], d = e[11] + s * e[8 + j], n = Math.hypot(a, b, d) || 1; v.p[i * 4] = a / n; v.p[i * 4 + 1] = b / n; v.p[i * 4 + 2] = d / n; v.p[i * 4 + 3] = (e[15] + s * e[12 + j]) / n }
}
/** Is any of a ball of radius r in the picture? */
export function sees(x: number, y: number, z: number, r: number) { const p = view.p; for (let i = 0; i < 20; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true }
/** Shadows are drawn this far around the middle of the view: the corner of the sun's window in Sky.tsx. */
export const SHADE = 62
type Part = [THREE.BufferGeometry, THREE.Material]
/** Many copies of one thing. Each frame says where they are; every copy takes the shape that fits its distance, and a coarse one that nobody sees throws the shadows. */
export class Swarm {
  m: THREE.InstancedMesh[] = []; private at: { from: number; m: THREE.InstancedMesh[]; n: number }[]; shade: THREE.InstancedMesh | null = null; /** Place of the last copy among the shadows, or -1. */ dark = -1; private dn = 0
  constructor(levels: { from: number; parts: Part[] }[], public cap: number, shadow: Part | null, live = true) {
    const make = ([g, mat]: Part) => { const o = new THREE.InstancedMesh(g, mat, cap); o.frustumCulled = false; o.receiveShadow = true; o.count = 0; o.visible = false; if (live) o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.push(o); return o }
    this.at = levels.map(l => ({ from: l.from, n: 0, m: l.parts.filter(p => p[0].attributes.position.count).map(make) }))
    if (shadow) { const o = this.shade = make(shadow); o.castShadow = true; o.onBeforeShadow = () => { o.count = this.dn }; o.onBeforeRender = () => { o.count = 0 } }
  }
  begin() { for (const l of this.at) l.n = 0; this.dn = 0 }
  /** x, y, z: the middle of a ball of radius r around it. Gives a number for `mesh`, or -1 if it is out of view. */
  put(M: THREE.Matrix4, x: number, y: number, z: number, r: number, slack = 0) {
    this.dark = -1; if (this.shade && this.dn < this.cap && Math.hypot(x - view.ax, z - view.az) < SHADE + r + slack) { this.dark = this.dn++; this.shade.setMatrixAt(this.dark, M) }
    const d = Math.hypot(x - view.x, y - view.y, z - view.z); if (!sees(x, y, z, r + slack + (slack && d * .16))) return -1
    let i = this.at.length - 1; const q = Math.max(0, d - r * .7) / view.fine; while (i > 0 && q < this.at[i].from) i--; const l = this.at[i]; if (l.n >= this.cap) return -1; for (const o of l.m) o.setMatrixAt(l.n, M); return i * 65536 + l.n++
  }
  shaded() { return this.dn }
  level(code: number) { return this.at[code >> 16].m }
  end() { const up = (o: THREE.InstancedMesh, n: number) => { o.count = n; o.visible = n > 0; if (n) { o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, n * 16); o.instanceMatrix.needsUpdate = true } }; for (const l of this.at) for (const o of l.m) up(o, l.n); if (this.shade) up(this.shade, this.dn) }
  dispose() { for (const o of this.m) { o.geometry.dispose(); o.dispose() } }
}
