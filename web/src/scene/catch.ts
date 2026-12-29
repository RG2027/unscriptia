// The fish of Mumbai comes ashore before the sun does. Trawlers at Sassoon Dock, small boats on the sand of the fishing villages. All pure, in the hours of the city's clock; it is drawn in real/harbour.ts.

/** x, z: the middle of the quay or of the water's edge, from the map. turn: the way inland. half: metres to both sides. */
export type Site = { id: string; kind: 'dock' | 'beach'; x: number; z: number; turn: number; half: number }
export const SITES: Site[] = [{ id: 'Sassoon Dock', kind: 'dock', x: -4471.4, z: -103.8, turn: -.949, half: 38 }, { id: 'Versova Koliwada', kind: 'beach', x: -29744.4, z: 2381.5, turn: -2.076, half: 30 }, { id: 'Worli Koliwada', kind: 'beach', x: -16577.2, z: 1089.3, turn: -2.937, half: 26 }]
const luck = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }, near = (v: number) => Math.max(0, Math.min(1, v)), soft = (v: number) => { v = near(v); return v * v * (3 - 2 * v) }
/** No boat goes out while the fish spawns and the sea is rough: the ban of the monsoon, June and July. */
export const season = (d: Date) => { const m = new Date(d.getTime() + 19800000).getUTCMonth(); return m !== 5 && m !== 6 }
/** Fish dries in the sun only while it does not rain for months. */
export const drying = (d: Date) => { const m = new Date(d.getTime() + 19800000).getUTCMonth(); return m < 5 || m > 8 }

// --- the dock ---
/** Six trawlers in two waves at three berths: metres along the quay, the hour they lie there, and the hour they leave. */
export const BERTH = [-24, 0, 24]
export const BOATS = [0, 1, 2, 3, 4, 5].map(i => ({ a: BERTH[i % 3], from: i < 3 ? 3.95 + i * .22 : 6.75 + (i - 3) * .24, to: i < 3 ? 6.1 + i * .2 : 9 + (i - 3) * .25 }))
/** The way in and out, in hours of the city: two minutes at the wheel. */
export const SAIL = .24
export type Pose = { a: number; b: number; turn: number }
const curve = (p: [number, number][], k: number): Pose => { const [A, B, C] = p, u = 1 - k, a = u * u * A[0] + 2 * u * k * B[0] + k * k * C[0], b = u * u * A[1] + 2 * u * k * B[1] + k * k * C[1], da = 2 * u * (B[0] - A[0]) + 2 * k * (C[0] - B[0]), db = 2 * u * (B[1] - A[1]) + 2 * k * (C[1] - B[1]); return { a, b, turn: Math.atan2(da, db) } }
/** Where trawler i is at this hour: along the quay, and inland (the sea is below zero). turn: 0 looks inland, a quarter turn along the quay. Null: out at sea. */
export function trawler(i: number, h: number): Pose | null {
  const q = BOATS[i], B = -2.7; if (h < q.from - SAIL || h > q.to + SAIL) return null; if (h < q.from) { const k = (h - q.from + SAIL) / SAIL; return curve([[q.a - 95 + i % 3 * 8, -150], [q.a - 58, B], [q.a, B]], 1 - (1 - k) ** 1.6) } if (h > q.to) { const k = (h - q.to) / SAIL; return curve([[q.a, B], [q.a + 46, B], [q.a + 88, -150]], k ** 1.6) } return { a: q.a, b: B, turn: Math.PI / 2 }
}
/** How much of its catch is ashore, 0 to 1. */
export const ashore = (i: number, h: number) => near((h - BOATS[i].from - .05) / 1.35)
/** Baskets that stand on the quay before the boat: they come off it, and go after they have been sold. */
export const heap = (i: number, h: number) => Math.round(16 * Math.max(0, ashore(i, h) - near((h - BOATS[i].from - .65) / 1.25)))
/** The auction before berth i: 0 to 1, how many stand round it. */
export function auction(i: number, h: number): number { let most = 0; for (const n of [i, i + 3]) { const a = BOATS[n].from + .3; most = Math.max(most, Math.min(soft((h - a) / .12), soft((a + 1.05 - h) / .2))) } return most }
export const TOSS = 2.3
/** A basket on its way from the deck to the quay: how far, 0 to 1, or -1 while the hands are empty. half: which of the two pairs. */
export const toss = (t: number, half: 0 | 1) => { const s = (((t + half * 1.15) % TOSS) + TOSS) % TOSS / TOSS; return s < .36 ? s / .36 : -1 }
/** Back and forth between two places: 0 at the boats, 1 at the lorries. Whoever arrives stands a while. */
export function ferry(t: number, far: number, v: number, rest: number, off: number): { u: number; back: boolean; walks: boolean } { const way = far / v, all = 2 * (way + rest), s = (((t + off * all) % all) + all) % all; return s < rest ? { u: 0, back: false, walks: false } : s < rest + way ? { u: (s - rest) / way, back: false, walks: true } : s < 2 * rest + way ? { u: 1, back: true, walks: false } : { u: 1 - (s - 2 * rest - way) / way, back: true, walks: true } }
/** How many are at work on the quay, 0 to 1: from half past three, most at five, and little after ten. */
export const work = (h: number) => near(Math.min((h - 3.4) / .7, (10.4 - h) / 1.6))
/** The women who sort, clean and peel sit there longest. */
export const sorting = (h: number) => near(Math.min((h - 4) / .7, (11.2 - h) / 1))
/** Nets are mended by day. */
export const mending = (h: number) => near(Math.min((h - 8.4) / .5, (17.6 - h) / .7))

// --- the sand ---
export const HULLS = 5
/** The small boats of a village: they come in one after another at first light, lie on the sand by day, and go out long before the next. Along the edge, inland, and the way they look. */
export function hull(i: number, h: number, half: number): Pose | null { const a = (i - 2) * half * .4 + luck(i + 3) * 2, from = 5.3 + i * .27, rest: Pose = { a, b: 1.6 + luck(i) * 1.4, turn: (luck(i + 9) - .5) * .3 }; h = ((h % 24) + 24) % 24; const out = 2.2 + i * .13; if (h > out + SAIL && h < from - SAIL) return null; if (h >= from - SAIL && h < from) { const k = soft((h - from + SAIL) / SAIL), away = 130 * (1 - k); return { a: a + (luck(i + 5) - .5) * away * .5, b: rest.b - away, turn: Math.atan2(-(luck(i + 5) - .5) * .5, 1) * (1 - k) + rest.turn * k } } if (h >= out && h <= out + SAIL) { const k = ((h - out) / SAIL) ** 1.6, away = 130 * k; return { a: a + (luck(i + 5) - .5) * away * .5, b: rest.b - away, turn: k < .02 ? rest.turn : rest.turn + Math.PI * soft(k * 7) } } return rest }
/** The hour since when boat i lies there, for those who carry its baskets. */
export const landed = (i: number, h: number) => { const s = h - (5.3 + i * .27); return s < 0 ? 0 : Math.max(0, Math.min(1, s / .08, (1 - s) / .2)) }
/** The women who buy and sell on the sand. */
export const market = (h: number) => near(Math.min((h - 5.2) / .5, (9.6 - h) / 1.2))
export { luck }
