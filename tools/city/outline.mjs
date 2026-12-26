// Draws the whole city once from its tiles and writes the shape of the water, the woods and the great roads into web/src/light/outline.json, for the flat map seen from far away.
// Run after build.py, when the map has changed: node tools/city/outline.mjs
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'

const web = new URL('../../web/', import.meta.url), v = process.argv[2] ?? fs.readdirSync(new URL('public/city/', web))[0], dir = new URL(`public/city/${v}/`, web)
const CELL = 50, PAD = 64000, X0 = -68000 - PAD, Z0 = -53000 - PAD, NX = (66500 + 2 * PAD) / CELL, NZ = (61500 + 2 * PAD) / CELL
const known = new Uint8Array(NX * NZ), water = new Float32Array(NX * NZ), wood = new Float32Array(NX * NZ), roads = []
/** Adds the part of each cell that the rings cover, from four lines through it. */
function fill(grid, rings, X, Z) {
  let lo = 1e9, hi = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { lo = Math.min(lo, r[i]); hi = Math.max(hi, r[i]) }
  const step = CELL / 4; for (let k = Math.ceil((lo + X - X0) / step - .5); (k + .5) * step + X0 <= hi + X; k++) {
    const x = (k + .5) * step + X0 - X, cut = []; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i] > x !== r[j] > x) cut.push(r[i + 1] + (r[j + 1] - r[i + 1]) * (x - r[i]) / (r[j] - r[i]))
    cut.sort((a, b) => a - b); const row = Math.floor(k / 4) * NZ
    for (let i = 0; i + 1 < cut.length; i += 2) { const a = (cut[i] + Z - Z0) / CELL, b = (cut[i + 1] + Z - Z0) / CELL; for (let c = Math.floor(a); c < b; c++) grid[row + c] += (Math.min(b, c + 1) - Math.max(a, c)) / 4 }
  }
}
for (const f of fs.readdirSync(dir)) {
  const m = f.match(/^(-?\d+)_(-?\d+)\.bin$/); if (!m) continue
  const raw = fs.readFileSync(new URL(f, dir)), b = raw[0] === 31 ? gunzipSync(raw) : raw, X = m[1] * 500 + 250, Z = m[2] * 500 + 250; let o = 16
  const u8 = () => b[o++], u16 = () => (o += 2, b.readUInt16LE(o - 2)), ring = n => Array.from({ length: n * 2 }, () => (o += 2, b.readInt16LE(o - 2) / 20)), nB = b.readUInt16LE(4), nR = b.readUInt16LE(6), nG = b.readUInt16LE(8)
  for (let i = 0; i < 10; i++) known.fill(1, ((X - 250 - X0) / CELL + i) * NZ + (Z - 250 - Z0) / CELL, ((X - 250 - X0) / CELL + i) * NZ + (Z + 250 - Z0) / CELL)
  for (let i = 0; i < nB; i++) { const n = u8(), kh = u8(); o += 2 + n * 4; for (let k = kh >> 4; k > 0; k--) o += 1 + b[o] * 4 }
  for (let i = 0; i < nR; i++) { const c = u8(), fl = u8(); u8(); const n = u8(), r = ring(n); if (fl & 2) o += n; if (c < 2) roads.push([c, r.map((q, k) => q + (k % 2 ? Z : X))]) }
  for (let i = 0; i < nG; i++) { const kind = u8(), rings = Array.from({ length: u8() }, () => ring(u16())); if (kind === 0) fill(water, rings, X, Z); if (kind === 1 || kind === 2 || kind === 3) fill(wood, rings, X, Z) }
}
// Where no tile is, nobody has to know the true coast: the sea runs out softly to the west and the south, the land to the north and the east.
{ const C = 500, n = Math.ceil(NX * CELL / C), m = Math.ceil(NZ * CELL / C), k = C / CELL, v = new Float32Array(n * m), hard = new Uint8Array(n * m)
  for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { const i = a * m + b, mid = (Math.min(NX - 1, a * k + k / 2)) * NZ + Math.min(NZ - 1, b * k + k / 2); if (known[mid]) { let s = 0; for (let x = 0; x < k; x++) for (let z = 0; z < k; z++) s += water[(a * k + x) * NZ + b * k + z]; v[i] = s / k / k; hard[i] = 1 } else if (!a || !b || a === n - 1 || b === m - 1) { hard[i] = 1; v[i] = b > m * .55 && a > n * .2 || a === n - 1 && b > m * .45 ? 1 : 0 } else v[i] = .4 }
  for (let r = 0; r < 1500; r++) for (let a = 1; a < n - 1; a++) for (let b = 1; b < m - 1; b++) { const i = a * m + b; if (!hard[i]) v[i] += 1.9 * ((v[i - 1] + v[i + 1] + v[i - m] + v[i + m]) / 4 - v[i]) }
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) if (!known[x * NZ + z]) { const a = Math.max(0, Math.min(n - 1.001, (x + .5) / k - .5)), b = Math.max(0, Math.min(m - 1.001, (z + .5) / k - .5)), i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j; water[x * NZ + z] = (v[i * m + j] * (1 - p) + v[(i + 1) * m + j] * p) * (1 - q) + (v[i * m + j + 1] * (1 - p) + v[(i + 1) * m + j + 1] * p) * q }
}

/** The line around everything above one half, as closed rings. */
function around(grid) {
  const at = (x, z) => x < 0 || z < 0 || x >= NX || z >= NZ ? 0 : Math.min(1, grid[x * NZ + z]), next = new Map(), put = (a, b) => next.set(a[2], [a, b]), P = (x, z, side) => side ? [x, z + (.5 - at(x, z)) / (at(x, z + 1) - at(x, z)), `${x},${z},1`] : [x + (.5 - at(x, z)) / (at(x + 1, z) - at(x, z)), z, `${x},${z},0`]
  for (let x = -1; x < NX; x++) for (let z = -1; z < NZ; z++) {
    const a = at(x, z) > .5, b = at(x + 1, z) > .5, c = at(x + 1, z + 1) > .5, d = at(x, z + 1) > .5, k = a | b << 1 | c << 2 | d << 3; if (!k || k === 15) continue
    const A = () => P(x, z, 0), B = () => P(x + 1, z, 1), C = () => P(x, z + 1, 0), D = () => P(x, z, 1)
    ;({ 1: () => put(D(), A()), 2: () => put(A(), B()), 3: () => put(D(), B()), 4: () => put(B(), C()), 5: () => { put(D(), A()); put(B(), C()) }, 6: () => put(A(), C()), 7: () => put(D(), C()), 8: () => put(C(), D()), 9: () => put(C(), A()), 10: () => { put(A(), B()); put(C(), D()) }, 11: () => put(C(), B()), 12: () => put(B(), D()), 13: () => put(B(), A()), 14: () => put(A(), D()) })[k]()
  }
  const out = []; while (next.size) { const [first, s] = next.entries().next().value, r = []; let q = s, k = first; while (q) { next.delete(k); r.push([(q[0][0] + .5) * CELL + X0, (q[0][1] + .5) * CELL + Z0]); k = q[1][2]; q = next.get(k) } out.push(r) } return out
}
const size = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s) / 2 }
/** Leaves out the points that move a line by less than `e` metres. */
function thin(p, e) { const keep = new Uint8Array(p.length), todo = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1; while (todo.length) { const [a, b] = todo.pop(), dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], L = Math.hypot(dx, dz); let far = e, k = 0; for (let i = a + 1; i < b; i++) { const d = L ? Math.abs((p[i][0] - p[a][0]) * dz - (p[i][1] - p[a][1]) * dx) / L : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > far) { far = d; k = i } } if (k) { keep[k] = 1; todo.push([a, k], [k, b]) } } return p.filter((_, i) => keep[i]) }
/** Numbers in steps of 10 metres: the first point, then only the way to the next one. */
const pack = p => { let x = 0, z = 0; return p.flatMap(q => { const a = Math.round(q[0] / 10), b = Math.round(q[1] / 10), d = [a - x, b - z]; x = a; z = b; return d }) }
const shapes = (g, min, e) => around(g).filter(r => size(r) > min).map(r => pack(thin([...r, r[0]], e).slice(0, -1)))
// Pieces of a road that meet become one line.
const lines = [0, 1].map(c => {
  const at = new Map(), key = p => Math.round(p[0] / 3) + ',' + Math.round(p[1] / 3), all = roads.filter(q => q[0] === c).map(q => { const p = []; for (let i = 0; i < q[1].length; i += 2) p.push([q[1][i], q[1][i + 1]]); return p }), used = new Set(); all.forEach((p, i) => { for (const e of [p[0], p[p.length - 1]]) at.set(key(e), [...(at.get(key(e)) ?? []), i]) })
  const out = []; all.forEach((p, i) => { if (used.has(i)) return; used.add(i); let run = p; for (let turn = 0; turn < 2; turn++) { for (;;) { const e = run[run.length - 1], j = (at.get(key(e)) ?? []).find(k => !used.has(k)); if (j === undefined) break; used.add(j); const q = all[j]; run = [...run, ...(key(q[0]) === key(e) ? q : [...q].reverse()).slice(1)] } run = [...run].reverse() } out.push(run) })
  // Both sides of a road, and its many small links, are one line from far away.
  const seen = new Set(), long = r => r.reduce((s, q, i) => i ? s + Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) : 0, 0), fresh = []; for (const r of out.sort((a, b) => long(b) - long(a))) { let run = []; const mine = [], end = () => { if (long(run) > 400) fresh.push(run); run = [] }; const pts = [r[0]]; for (let i = 1; i < r.length; i++) { const L = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]), n = Math.ceil(L / 25); for (let k = 1; k <= n; k++) pts.push([r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n]) } for (const q of pts) { const a = Math.floor(q[0] / 40), b = Math.floor(q[1] / 40); let old = false; for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) old ||= seen.has((a + u) + ',' + (b + w)); if (old) end(); else run.push(q); mine.push(a + ',' + b) } end(); for (const k of mine) seen.add(k) }
  return fresh.map(r => pack(thin(r, 22)))
})
const data = { v, water: shapes(water, 60000, 24), wood: shapes(wood, 250000, 40), roads: lines }
fs.mkdirSync(new URL('src/light/', web), { recursive: true }); fs.writeFileSync(new URL('src/light/outline.json', web), JSON.stringify(data))
console.log(Object.entries(data).map(([k, q]) => k + ' ' + (Array.isArray(q) ? q.length : q)).join(', '), fs.statSync(new URL('src/light/outline.json', web)).size)
