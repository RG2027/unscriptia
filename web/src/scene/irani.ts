// The old Irani cafes of Mumbai that still stand: marble tables, bentwood chairs, big mirrors, biscuits in glass jars, chai with bun maska from the early morning on. Places are those of the map. Hours as newspapers and guides give them, where `known`; the others keep the usual ones. How each room looks inside is our own drawing of what they have in common. Small, and without three.js: the tests read this file too.
export type Cafe = { name: RegExp; x: number; z: number; face: number; from: number; to: number; /** On Sundays, or null when it rests. */ sun: [number, number] | null; known: boolean; /** Only for lunch, or a bakery where most people stand. */ sort: 'cafe' | 'lunch' | 'bakery'; /** Closed for good. */ gone?: true }
const C = (name: RegExp, x: number, z: number, face: number, from = 7.5, to = 21, sun: Cafe['sun'] = [from, to], known = false, sort: Cafe['sort'] = 'cafe'): Cafe => ({ name, x, z, face, from, to, sun, known, sort })
export const CAFES: Cafe[] = [
  C(/^Kyani/, -8079.6, -265.6, .46, 7, 19, [7, 16], true), C(/^Yazdani/, -6891.4, -769, -.13, 7, 19, [7, 11], true, 'bakery'), C(/^Britannia (and|&) Co/, -7036.9, -1476.5, -.23, 11.5, 16, null, true, 'lunch'), C(/^Britannia (and|&) Co/, -7030.2, -1475, -.23, 11.5, 16, null, true, 'lunch'),
  C(/^Cafe Military/, -6637.4, -601.8, .11, 10.5, 21.5, null, true), C(/^Koolar/, -17154.7, -3024.1, 2.96, 8.5, 23, [8.5, 23], true), C(/^Koolar/, -17168.1, -3026.6, 2.96, 8.5, 23, [8.5, 23], true), C(/^Cafe Colony/, -16347.3, -2157.7, .94, 7.5, 20, [7.5, 20], true), C(/^Cafe Colony/, -16350.3, -2153.6, .94, 7.5, 20, [7.5, 20], true),
  C(/^Sassanian/, -7942, -66.7, -2.81), C(/^Cafe Excelsior/, -7381.4, -780.1, -1.87), C(/^Ideal Corner/, -7074.8, -815, -1.83, 11.5, 16.5, null, false, 'lunch'), C(/^Jimmy Boy/, -6635.9, -916.1, -1.72, 9, 22), C(/^Caf. Universal/, -7182.1, -1180.6, 1.35, 9, 23), C(/^Cafe De La Paix/, -9436.9, 980.3, 2.71), C(/^Light of Bharat/, -16965.1, -1197.4, -1.96),
  // The mawa cakes beside Grant Road station were sold for the last time on the last day of 2025.
  ...([[-10131.2, 1065.3, -.5], [-10068.3, 292.2, -.3]] as const).map(([x, z, f]): Cafe => ({ ...C(/^B\.? ?Merwan/, x, z, f, 0, 0, null, true, 'bakery'), gone: true })),
]
/** The cafe that a room of this name at this place is. */
export function cafe(name: string, x: number, z: number): Cafe | null { return CAFES.find(c => Math.abs(c.x - x) < 7 && Math.abs(c.z - z) < 7 && c.name.test(name)) ?? null }
/** From when to when on this day; null where the shutter stays down. */
export const hoursAt = (c: Cafe, day: number): [number, number] | null => c.gone ? null : day === 0 ? c.sun : [c.from, c.to]
/** How full it is, 0 to 1: the first hours of the morning, lunch, and tea in the late afternoon. */
export function busy(c: Cafe, h: number, day: number) {
  const H = hoursAt(c, day); if (!H || h < H[0] || h > H[1]) return 0; const up = (a: number, w: number) => Math.exp(-(((h - a) / w) ** 2)), edge = Math.min(1, (h - H[0]) / .5 + .3, (H[1] - h) / .6 + .1)
  return edge * Math.min(1, c.sort === 'lunch' ? .3 + .8 * up(13.3, 1.1) : .24 + .78 * up(8.6, 1.5) + .42 * up(13.2, .9) + .5 * up(17.2, 1.2)) * (day === 0 ? 1.08 : 1)
}
/** Who stands before the door with a glass of chai, or waits for a table: metres along the wall and away from it, which way they look, and their number. */
export function door(c: Cafe, h: number, day: number, t: number) {
  const n = Math.round(busy(c, h, day) * 7), out: { x: number; z: number; turn: number; id: number }[] = [], s = Math.sin(c.face), k = Math.cos(c.face), r = (i: number) => { const v = Math.sin(i * 12.9898 + c.x) * 43758.5453; return v - Math.floor(v) }
  for (let i = 0; i < n; i++) { const j = i + Math.floor(t / 90 + i * .39) * 17, side = i % 2 ? 1 : -1, a = side * (1.7 + Math.floor(i / 2) * .95 + r(j) * .25), b = .75 + (i >> 1) % 2 * .62 + r(j + 3) * .2; out.push({ x: c.x + a * k + b * s, z: c.z - a * s + b * k, turn: c.face + (i % 4 < 2 ? side * -.6 : side * 1.9) + (r(j + 5) - .5) * .5, id: 300 + Math.floor(r(j + 7) * 960) * 5 + 2 + i % 3 }) }
  return out
}
