// The metro stands on the road, and the map knows its stations as houses: here such a house makes room. No three.js here: the worker and the tests read this file too.
/** Half the width that the viaduct keeps free, and a station with its platforms. */
export const FREE = 5.1, STOP = 8.7, REACH = 74
/** The metro in one tile, seen from its middle: the pieces of the viaduct as x, z, x, z, and its stations as x, z, turn. */
export type Metro = { way: number[]; stops: number[] }
export function metroIn(ways: [number, number, number?][][], halts: { x: number; z: number; turn: number; way: number; twin?: boolean }[], tx: number, tz: number): Metro {
  const out: Metro = { way: [], stops: [] }, R = 330
  for (const w of ways) for (let i = 1; i < w.length; i++) { const [ax, az] = w[i - 1], [bx, bz] = w[i]; if (Math.min(ax, bx) < tx + R && Math.max(ax, bx) > tx - R && Math.min(az, bz) < tz + R && Math.max(az, bz) > tz - R) out.way.push(ax - tx, az - tz, bx - tx, bz - tz) }
  for (const h of halts) if (h.way >= 0 && !h.twin && Math.abs(h.x - tx) < R + REACH && Math.abs(h.z - tz) < R + REACH) out.stops.push(h.x - tx, h.z - tz, h.turn)
  return out
}
/** The points of an outline, on its long sides too. */
function* around(r: number[]) { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const n = Math.max(1, Math.ceil(Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]) / 3)); for (let k = 0; k < n; k++) yield [r[j] + (r[i] - r[j]) * k / n, r[j + 1] + (r[i + 1] - r[j + 1]) * k / n] } }
/** What becomes of a house beside the metro. True: it is the station itself, or it stands in the middle of the line. Else it moves aside by the few metres that the map is out, and a number says how high it may be where that is not enough. The outline is changed in place. */
export function aside(m: Metro, rings: number[][], cx: number, cz: number, station: boolean): boolean | number {
  const r = rings[0]; let size = 0; for (let i = 0; i < r.length; i += 2) size = Math.max(size, Math.hypot(r[i] - cx, r[i + 1] - cz))
  let ux = 0, uz = 0, most = .05
  for (let i = 0; i < m.stops.length; i += 3) {
    const x = m.stops[i], z = m.stops[i + 1]; if (Math.hypot(cx - x, cz - z) > size + REACH + 9) continue; const s = Math.sin(m.stops[i + 2]), c = Math.cos(m.stops[i + 2]), u = (cx - x) * c - (cz - z) * s, v = (cx - x) * s + (cz - z) * c, side = u < 0 ? -1 : 1
    let deep = 0; for (const [px, pz] of around(r)) { const a = (px - x) * c - (pz - z) * s, b = (px - x) * s + (pz - z) * c; if (Math.abs(b) < REACH) deep = Math.max(deep, STOP - a * side) }
    if (deep > .05 && Math.abs(v) < REACH + 12 && (Math.abs(u) < STOP || Math.abs(u) < (station ? 32 : size > 14 ? 14 : 0))) return true
    if (deep > most) { most = deep; ux = c * side; uz = -s * side }
  }
  for (let i = 0; i < m.way.length; i += 4) {
    const [ax, az, bx, bz] = m.way.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L, u = (cx - ax) * dz - (cz - az) * dx, v = (cx - ax) * dx + (cz - az) * dz; if (Math.abs(u) > size + FREE || v < -size || v > L + size) continue; const side = u < 0 ? -1 : 1
    let deep = 0; for (const [px, pz] of around(r)) { const b = (px - ax) * dx + (pz - az) * dz; if (b > -1 && b < L + 1) deep = Math.max(deep, FREE - ((px - ax) * dz - (pz - az) * dx) * side) }
    if (deep > .05 && Math.abs(u) < 2.5 && v > 0 && v < L && size > 12) return true
    if (deep > most) { most = deep; ux = dz * side; uz = -dx * side }
  }
  if (most <= .05) return false; const go = Math.min(most, 5); for (const q of rings) for (let i = 0; i < q.length; i += 2) { q[i] += ux * go; q[i + 1] += uz * go } return most > 5.3 ? 7.5 : false
}
/** A road beside the metro lies on one deck, never on a second one above it: there the trains run. */
export function lower(m: Metro, r: number[], y: number[], half: number) {
  if (Math.max(...y) <= TOP) return; for (const [x, z] of around(r)) for (let i = 0; i < m.way.length; i += 4) { const [ax, az, bx, bz] = m.way.slice(i, i + 4), dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * k, z - az - dz * k) < half + 6) { y.forEach((v, j) => { y[j] = Math.min(v, TOP) }); return } }
}
export const TOP = 6.9
