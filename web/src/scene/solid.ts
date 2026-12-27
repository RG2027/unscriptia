import * as THREE from 'three'

// What somebody on foot can bump into and stand on: the shapes of the city as they are drawn, looked up by squares of two metres. The squares of a shape are made when somebody first comes near it, a few milliseconds a frame.
const CELL = 2, KEY = 16384, HIGH = 26
type Squares = { p: Float32Array; at: Map<number, number[]>; /** Which contents of the shape these are. */ v: number }
const made = new WeakMap<THREE.BufferGeometry, Squares | null>(), work: { g: THREE.BufferGeometry; q: Squares; i: number; n: number }[] = []
const square = (x: number, z: number) => (Math.floor(x / CELL) + KEY / 2) * KEY + Math.floor(z / CELL) + KEY / 2
/** Sorts a little more. True when nothing is left to do. */
export function sort(ms = 2) {
  const end = performance.now() + ms; let much = 0
  for (let w = work[0]; w; w = work[0]) {
    const { g, q, n } = w, P = g.attributes.position, I = g.index, kept = lasts(g); if (q.v !== version(g)) { work.shift(); made.delete(g); continue }
    while (w.i < n) {
      const i = w.i++, k = i * 9; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
      for (let j = 0; j < 3; j++) { const v = I ? I.getX(i * 3 + j) : i * 3 + j, x = P.getX(v), y = P.getY(v), z = P.getZ(v); q.p[k + j * 3] = x; q.p[k + j * 3 + 1] = y; q.p[k + j * 3 + 2] = z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
      if (y0 < HIGH && y1 > .07 && (kept || Math.hypot(x0, z0) < NEAR) && (x1 - x0) * (z1 - z0) < 6e4) for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const c = (a + KEY / 2) * KEY + b + KEY / 2, l = q.at.get(c); if (l) l.push(k); else q.at.set(c, [k]); much++ }
      if ((much += 4) > 500) { much = 0; if (performance.now() > end) return false }
    }
    made.set(g, q); work.shift()
  } return true
}
/** What stands along the kerb is one shape that is filled again after every twenty metres (real/street.ts): only the middle of it matters, and it is sorted anew each time. */
const NEAR = 40, lasts = (g: THREE.BufferGeometry) => g.drawRange.count === Infinity, version = (g: THREE.BufferGeometry) => g.index?.version ?? 0
function squares(g: THREE.BufferGeometry) {
  const old = made.get(g); if (old === null || old && old.v === version(g)) return old; made.set(g, null); const n = Math.floor(Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) / 3); work.push({ g, q: { p: new Float32Array(n * 9), at: new Map(), v: version(g) }, i: 0, n }); return null
}

/** One shape at its place: turned round the upright axis and made larger or smaller, nothing else. */
type Body = { q: Squares; x: number; y: number; z: number; c: number; s: number; k: number; h: number }
const M = new THREE.Matrix4(), S = new THREE.Vector3()
function body(g: THREE.BufferGeometry, e: ArrayLike<number>): Body | null {
  const k = Math.hypot(e[0], e[2]); if (Math.abs(e[1]) > .02 * k || Math.abs(e[4]) + Math.abs(e[6]) > .04 * e[5] || k < 1e-4 || e[5] < 1e-4) return null
  const q = squares(g); return q && { q, x: e[12], y: e[13], z: e[14], c: e[0] / k, s: e[8] / Math.hypot(e[8], e[10]), k, h: e[5] }
}
/** All that stands within a few metres. For the graphics chip the city lies somewhere else (bend.ts): `home` is what it hangs on, and the bodies come back at their places on the map. `skip`: shapes one can walk through, such as leaves. */
export function around(home: THREE.Object3D, roots: THREE.Object3D[], X: number, y: number, Z: number, skip: (o: THREE.Mesh) => boolean, r = 3): Body[] {
  const ox = home.matrixWorld.elements[12], oz = home.matrixWorld.elements[14], x = X + ox, z = Z + oz, out: Body[] = [], see = (o: THREE.Object3D) => {
    if (!o.visible) return; const m = o as THREE.Mesh
    if (m.isMesh && m.geometry.attributes.position && !skip(m)) {
      const g = m.geometry, b = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!), many = o as THREE.InstancedMesh, near = (e: number[]) => { S.copy(b.center).applyMatrix4(M); const R = b.radius * Math.max(Math.hypot(e[0], e[2]), e[5]) + r; return Math.abs(S.x - x) < R && Math.abs(S.z - z) < R && Math.abs(S.y - y) < R + 2 }
      if (many.isInstancedMesh) { const a = many.instanceMatrix.array, w = o.matrixWorld.elements; for (let i = 0; i < many.count; i++) { if (Math.abs(a[i * 16 + 12] + w[12] - x) > b.radius * 4 + 60 || Math.abs(a[i * 16 + 14] + w[14] - z) > b.radius * 4 + 60) continue; M.fromArray(a, i * 16).premultiply(o.matrixWorld); if (near(M.elements)) { const q = body(g, M.elements); if (q) out.push(q) } } }
      else { M.copy(o.matrixWorld); if (near(M.elements)) { const q = body(g, M.elements); if (q) out.push(q) } }
    }
    for (const c of o.children) see(c)
  }
  for (const o of roots) see(o); for (const b of out) { b.x -= ox; b.z -= oz } return out
}
/** The highest floor below `top` at a point, or -1. */
export function floorOf(list: Body[], x: number, z: number, top: number) {
  let best = -1; for (const b of list) {
    const dx = (x - b.x) / b.k, dz = (z - b.z) / b.k, X = dx * b.c - dz * b.s, Z = dx * b.s + dz * b.c, p = b.q.p
    for (const i of b.q.at.get(square(X, Z)) ?? []) {
      const ax = p[i], az = p[i + 2], ux = p[i + 3] - ax, uz = p[i + 5] - az, vx = p[i + 6] - ax, vz = p[i + 8] - az, D = ux * vz - uz * vx; if (Math.abs(D) < 1e-5) continue
      const k = ((X - ax) * vz - (Z - az) * vx) / D, l = ((Z - az) * ux - (X - ax) * uz) / D; if (k < -.001 || l < -.001 || k + l > 1.001) continue
      const uy = p[i + 4] - p[i + 1], vy = p[i + 7] - p[i + 1], nx = uy * vz - uz * vy, nz = ux * vy - uy * vx; if (Math.abs(D) < .7 * Math.hypot(nx, D, nz)) continue
      const h = b.y + (p[i + 1] + uy * k + vy * l) * b.h; if (h <= top && h > best) best = h
    }
  } return best
}
const X_ = new Float64Array(12), Z_ = new Float64Array(12), Y_ = new Float64Array(12)
/** Moves a round body out of whatever stands between the heights `lo` and `hi`. at: x and z, changed in place. */
export function push(list: Body[], at: [number, number], r: number, lo: number, hi: number) {
  let hit = false; for (const b of list) {
    const dx = (at[0] - b.x) / b.k, dz = (at[1] - b.z) / b.k; let X = dx * b.c - dz * b.s, Z = dx * b.s + dz * b.c; const p = b.q.p, R = r / b.k, y0 = (lo - b.y) / b.h, y1 = (hi - b.y) / b.h; let own = false
    const i0 = Math.floor((X - R) / CELL), i1 = Math.floor((X + R) / CELL), j0 = Math.floor((Z - R) / CELL), j1 = Math.floor((Z + R) / CELL); for (let a = i0; a <= i1; a++) for (let c = j0; c <= j1; c++) for (const i of b.q.at.get((a + KEY / 2) * KEY + c + KEY / 2) ?? []) {
      const l = Math.min(p[i + 1], p[i + 4], p[i + 7]), h = Math.max(p[i + 1], p[i + 4], p[i + 7]); if (h < y0 || l > y1) continue
      let n = 3; for (let j = 0; j < 3; j++) { X_[j] = p[i + j * 3]; Y_[j] = p[i + j * 3 + 1]; Z_[j] = p[i + j * 3 + 2] } // the part of the triangle between the two heights
      for (const [lim, up] of [[y0, 1], [y1, -1]]) { const xs = X_.slice(0, n), ys = Y_.slice(0, n), zs = Z_.slice(0, n), m = n; n = 0; for (let j = 0; j < m; j++) { const e = (j + 1) % m, A = (ys[j] - lim) * up >= 0, B = (ys[e] - lim) * up >= 0; if (A) { X_[n] = xs[j]; Y_[n] = ys[j]; Z_[n++] = zs[j] } if (A !== B) { const k = (lim - ys[j]) / (ys[e] - ys[j]); X_[n] = xs[j] + (xs[e] - xs[j]) * k; Y_[n] = lim; Z_[n++] = zs[j] + (zs[e] - zs[j]) * k } } if (!n) break }
      let d = R, qx = 0, qz = 0; for (let j = 0; j < n; j++) { const e = (j + 1) % n, ex = X_[e] - X_[j], ez = Z_[e] - Z_[j], k = Math.max(0, Math.min(1, ((X - X_[j]) * ex + (Z - Z_[j]) * ez) / (ex * ex + ez * ez || 1))), x = X - X_[j] - ex * k, z = Z - Z_[j] - ez * k, q = Math.hypot(x, z); if (q < d) { d = q; qx = x; qz = z } }
      if (d < R && d > 1e-4) { X += qx / d * (R - d); Z += qz / d * (R - d); own = hit = true }
    }
    if (own) { at[0] = b.x + (X * b.c + Z * b.s) * b.k; at[1] = b.z + (Z * b.c - X * b.s) * b.k }
  } return hit
}
