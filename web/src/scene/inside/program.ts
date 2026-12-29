// Which rooms a floor has, and how long each of them is. A place says what it wants, the most important first, and what comes again and again after that; here the rooms are shared out along the corridor, so that no two floors and no two neighbours have to be alike.
/** What a room is, how long it wants to be, and at least. A # in the name becomes the number of the room. */
export type Wish = [use: string, len: number, least?: number]
export type Program = { first: Wish[]; then: Wish[] }
/** A piece of wall along the corridor. near: which end lies closer to the door, 0 when the door is in the middle of it. */
export type Stretch = { a: number; b: number; near: -1 | 0 | 1 }
export type Placed = { use: string; a: number; b: number }

/** Shares the wishes out. Every stretch is filled to its end; a room is never shorter than it can be, nor much longer than it wants. */
export function shareOut(p: Program, list: Stretch[], number: (n: number) => string): Placed[][] {
  const S = list.map(s => ({ ...s, L: s.b - s.a, used: 0, rooms: [] as { w: Wish; left: boolean }[] })), open = () => S.filter(s => s.L > 2), least = (w: Wish) => Math.min(w[1], w[2] ?? w[1] * .72)
  /** The stretch where the next room comes closest to the door. */
  const place = (w: Wish, squeeze: boolean) => { const o = open().filter(s => s.L - s.used >= (squeeze ? least(w) : w[1] * .9)).sort((x, y) => (x.near ? x.used : x.used / 2) - (y.near ? y.used : y.used / 2))[0]; if (!o) return false; o.rooms.push({ w, left: o.near === 1 || o.near === 0 && o.rooms.length % 2 === 1 }); o.used += Math.min(w[1], o.L - o.used); return true }
  for (const w of p.first) place(w, true)
  if (p.then.length) for (let i = 0, miss = 0; i < 200 && miss < p.then.length; i++) miss = place(p.then[i % p.then.length], false) ? 0 : miss + 1
  let no = 0; return S.map(s => {
    if (!s.rooms.length) { if (s.L <= 2) return []; const w = [...p.then, ...p.first].sort((x, y) => Math.abs(x[1] - s.L) - Math.abs(y[1] - s.L))[0]; s.rooms.push({ w, left: false }) }
    // What is left over goes to all rooms by their length. A long rest is one more room.
    const row: Wish[] = []; for (const r of s.rooms) if (r.left) row.unshift(r.w); else row.push(r.w); let sum = row.reduce((t, w) => t + w[1], 0); const small = [...p.then].sort((x, y) => x[1] - y[1])[0]
    while (small && s.L / sum > 1.22 && s.L - sum > least(small) * .8) { row.splice(s.near === 1 ? 0 : row.length, 0, small); sum += small[1] }
    let x = s.a; return row.map((w, i) => { const e = i === row.length - 1 ? s.b : x + s.L * w[1] / sum, q = { use: w[0], a: x, b: e }; x = e; return q }) }).map(l => l.map(q => ({ ...q, use: q.use.replace('#', () => number(++no)) })))
}
/** The same wishes in another order after the first, so that floors of one kind differ too. */
export const turned = (p: Program, k: number): Program => { const n = p.then.length ? k % p.then.length : 0; return { first: p.first, then: [...p.then.slice(n), ...p.then.slice(0, n)] } }
/** Takes from a list by luck, but always the same for the same number. */
export const pick = <T,>(l: T[], n: number): T => l[((n % l.length) + l.length) % l.length]
