// The net of the high voltage lines, read by power.ts and by the tests. No three.js here.
/** Three sizes of masts: for 100, 220 and 400 thousand volts. foot and waist: half the width on the ground and above `low`. rise: the height of an arm at the body. */
export const KINDS = [{ h: 29, foot: 2.3, waist: .75, low: 15.5, rise: 1.3, hang: 1.7, long: 3.1, gap: 3.6, first: 16.2 }, { h: 38, foot: 3.2, waist: 1.05, low: 21, rise: 1.9, hang: 2.7, long: 4.9, gap: 5.1, first: 22 }, { h: 49, foot: 4.4, waist: 1.5, low: 26.5, rise: 2.8, hang: 4, long: 7.4, gap: 7.1, first: 28 }]
/** Where the wires hang: beside the middle, the height of the arm, and how far the insulators reach down. The middle arm is the longest. */
export function arms(kind: number) { const K = KINDS[kind]; return [0, 1, 2].flatMap(i => [-1, 1].map(e => ({ x: e * (K.long * (i === 1 ? 1.2 : 1)), y: K.first + i * K.gap, hang: K.hang }))) }
export type Mast = { x: number; z: number; turn: number; kind: number }
export type Span = { a: Mast; b: Mast; cables: number; /** Each wire: from x, y, z to x, y, z, and how far it hangs through. */ wires(): number[][] }
/** The lowest a wire may hang over the ground. */
export const CLEAR = 7.5
function wires(this: Span): number[][] {
  const { a, b } = this, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, end = (m: Mast) => { const c = Math.cos(m.turn), s = -Math.sin(m.turn), e = c * nx + s * nz < 0 ? -1 : 1; return (o: number) => [m.x + c * o * e, m.z + s * o * e] }, A = end(a), B = end(b), P = arms(a.kind), R = arms(b.kind), out: number[][] = []
  const kind = Math.max(a.kind, b.kind), sag = Math.min(L * L * 8.6e-5, 26), hang = (y0: number, y1: number, k = 1) => Math.max(0, Math.min(sag * k, Math.min(y0, y1) - CLEAR)), pair = kind === 2 ? [-.22, .22] : [0]
  P.forEach((p, i) => { if (this.cables < 6 && i % 2) return; for (const o of pair) { const [x0, z0] = A(p.x + o), [x1, z1] = B(R[i].x + o), y0 = p.y - p.hang, y1 = R[i].y - R[i].hang; out.push([x0, y0, z0, x1, y1, z1, hang(y0, y1)]) } })
  const y0 = KINDS[a.kind].h, y1 = KINDS[b.kind].h; out.push([a.x, y0, a.z, b.x, y1, b.z, hang(y0, y1, .8)]); return out
}
/** The masts and what hangs between them. Lines that share their masts are one line with more wires. */
export function net(lines: string[]) {
  const masts = new Map<string, Mast & { c: number; s: number }>(), spans = new Map<string, Span>()
  for (const l of lines) {
    const [head, rest] = l.split(':'), [kv, cables] = head.split(',').map(Number), kind = kv >= 300 ? 2 : kv && kv < 150 ? 0 : 1; let x = 0, z = 0, last: (Mast & { c: number; s: number }) | null = null, was = ''
    for (const w of rest.split(' ')) {
      const bend = w[0] === '~', [a, b] = (bend ? w.slice(1) : w).split(',').map(q => parseInt(q, 36)); x += a; z += b; if (bend) continue; const key = x + '_' + z; let m = masts.get(key); if (!m) masts.set(key, m = { x, z, turn: 0, kind, c: 0, s: 0 }); m.kind = Math.max(m.kind, kind)
      if (last && last !== m && Math.hypot(last.x - x, last.z - z) < 1300) { const k = was < key ? was + ' ' + key : key + ' ' + was, had = spans.get(k); if (had) had.cables = Math.min(12, had.cables + cables); else { spans.set(k, { a: last, b: m, cables, wires }); const t = 2 * Math.atan2(x - last.x, z - last.z); for (const q of [last, m]) { q.c += Math.cos(t); q.s += Math.sin(t) } } } last = m; was = key
    }
  }
  for (const m of masts.values()) m.turn = Math.atan2(m.s, m.c) / 2; return { masts: [...masts.values()] as Mast[], spans: [...spans.values()] }
}
