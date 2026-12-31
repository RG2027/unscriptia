import { arrive, toss } from './arrive'
import * as THREE from 'three'
import type { Layout } from '../../net'
import { farTree, foliage } from '../foliage'
import { glowMat, leafMat, signTexture, solidMat } from '../geo'
import type { SignAt } from './shapes'
import { T1, T2 } from './airfield'
import { ARENAS } from './arenalist'
import { PUMPS } from './pumps'
import { GROUPS } from './round'

// Famous places of the real city, each at its true position (OpenStreetMap or Overture outline, checked against public coordinates). The builders are in marks.ts; a worker puts them together (forge.ts).
/** lat, lon: the middle. turn: where the front looks, 0 west, PI / 2 south, PI east. radius: how far it reaches. cut: circles [x, z, r] from the middle where the plain houses of the map are left out; without it one circle of `radius`. */
export type Mark = { id: string; name: string; lat: number; lon: number; turn: number; radius: number; cut?: [number, number, number][]; arg?: number; more?: boolean; /** Metres from which it is seen through the haze, over open water. */ seen?: number }
const m = (id: string, name: string, lat: number, lon: number, turn: number, radius: number, cut?: [number, number, number][], arg?: number): Mark => ({ id, name, lat, lon, turn, radius, cut, arg })
/** The runways of the airport and of Juhu as the map draws them, in world metres: x, z, x, z. */
export const RUNWAYS: number[][] = [[-24688, -1014, -25350, -740], [-25250, -1289, -25050, -180], [-23188, -5309, -25187, -3252], [-24121, -5717, -24070, -2253]]
/** No houses, trees or lamps on them: the footprints from satellite pictures have some there. Seen from the middle of the airport. */
const STRIPS = RUNWAYS.slice(2).flatMap(([a, b, c, d]) => { const L = Math.hypot(c - a, d - b), n = Math.ceil(L / 55); return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [a + (c - a) * i / n + 24190.555, b + (d - b) * i / n + 4175.68, 62]) })
/** The track is kept free of trees: circles along its middle line. */
export const TRACK = [-398, -350, -68, 108, -6, 151, 25, 161, 76, 164, 121, 158, 138, 152, 161, 137, 181, 117, 202, 85, 211, 47, 206, 4, 67, -576, 51, -613, 18, -646, -6, -664, -36, -678, -74, -688, -120, -690, -169, -676, -309, -607, -342, -585, -369, -540, -398, -440]
const COURSE = TRACK.flatMap((x, i) => { if (i % 2) return []; const z = TRACK[i + 1], a = TRACK[(i + 2) % TRACK.length], b = TRACK[(i + 3) % TRACK.length], L = Math.hypot(a - x, b - z), n = Math.max(1, Math.round(L / 22)), nx = (b - z) / L * -13, nz = (a - x) / L * 13; return Array.from({ length: n }, (_, j): [number, number, number] => { const X = x + (a - x) * j / n, Z = z + (b - z) * j / n, s = Math.hypot(X + nx + 90, Z + nz + 262) < Math.hypot(X + 90, Z + 262) ? 1 : -1; return [X + nx * s, Z + nz * s, 16] }) })
const n = (...q: Parameters<typeof m>): Mark => ({ ...m(...q), more: true })
/** Circles over the field and along the stands of a stadium. */
function bare(a: typeof ARENAS[number]) { const R = Math.min(a.wide, a.long) / 2, u = Math.sin(a.turn), v = Math.cos(a.turn), off = Math.max(0, (a.long - a.wide) / 2), out: [number, number, number][] = [[0, 0, R]]; if (off > 8) out.push([u * off, v * off, R], [-u * off, -v * off, R]); for (const s of a.stands) for (let i = 0; i < s.a.length; i += 6) { const x = s.a[i], z = s.a[i + 1], X = s.b[i], Z = s.b[i + 1]; out.push([(x + X) / 2, (z + Z) / 2, Math.hypot(X - x, Z - z) / 2 + 2]) } for (let i = 0; i < a.gone.length; i += 2) out.push([a.gone[i], a.gone[i + 1], 7]); return out }
export const MARKS: Mark[] = [
  // --- north ---
  m('pagoda', 'Global Vipassana Pagoda', 19.22819, 72.80596, 0, 150, [[0, 0, 30], [-70, -27, 9], [78, 36, 9], [-47, 88, 7], [-16, 101, 7], [-95, 76, 9]]),
  m('waterpark', 'Water Kingdom', 19.23207, 72.80739, 0, 130, []), m('waterpark_gate', 'Water Kingdom Gate', 19.23304, 72.80499, -.4, 12, []),
  m('gandhi', 'Gandhi Tekdi', 19.22590, 72.87175, 0, 90, [[0, 0, 60]]), m('park_gate', 'Sanjay Gandhi National Park Gate', 19.23151, 72.86419, 0, 16, []), m('kanheri', 'Kanheri Caves', 19.20647, 72.90614, 0, 60, [[0, 0, 40]]),
  m('iskcon', 'ISKCON Temple Juhu', 19.11304, 72.82681, 0, 90, [[0, 0, 30]]), m('jogeshwari', 'Jogeshwari Caves', 19.13889, 72.85727, 0, 46, [[0, 0, 27]]), m('nesco', 'NESCO Goregaon', 19.15205, 72.85620, Math.PI, 14, []),
  m('aarey', 'Aarey Milk Colony Gate', 19.16971, 72.85949, -.14, 14, []), m('filmcity', 'Film City Gate', 19.16350, 72.88456, -.14, 16, []), m('madh', 'Madh Fort', 19.13246, 72.79476, 0, 90, [[0, 0, 40]]), m('versova', 'Versova Beach', 19.13025, 72.81322, 0, 60, []),
  m('vasai', 'Vasai Fort', 19.32900, 72.81446, 0, 560, [[-165, -119, 30], [-102, -57, 24]]), m('arnala', 'Arnala Fort', 19.46577, 72.73247, 0, 140), m('jivdani', 'Jivdani Temple', 19.46635, 72.82749, 0, 470, [[0, 0, 335], [-60, -110, 380]]),
  // --- south ---
  m('gateway', 'Gateway of India', 18.92196, 72.83456, 2.234, 32, [[0, 0, 14]]), m('taj', 'Taj Mahal Palace', 18.92190, 72.83305, 2.723, 90, [[0, 0, 40]]), m('csmt', 'Chhatrapati Shivaji Maharaj Terminus', 18.93986, 72.83540, .097, 70, [[-28, -10, 30], [28, -10, 30], [-37, 22, 20], [37, 22, 20]]), m('bmc', 'Municipal Corporation Building', 18.94068, 72.83422, 0, 60, [[0, -7, 25]]),
  m('rajabai', 'Rajabai Clock Tower', 18.92967, 72.83003, 0, 44, [[0, 0, 8], [-7, -16, 14]]), m('mumbaicentral', 'Mumbai Central Terminus', 18.96958, 72.81940, Math.PI, 60, [[0, 0, 30]]), m('siddhivinayak', 'Siddhivinayak Temple', 19.01688, 72.83040, .607, 24, [[0, 0, 10]]),
  m('hajiali', 'Haji Ali Dargah', 18.98280, 72.80890, 0, 60, [[0, 0, 45]]), m('mahalaxmi', 'Mahalaxmi Temple', 18.97737, 72.80604, .26, 28, [[0, 0, 12]]), m('racecourse', 'Mahalaxmi Racecourse Stand', 18.98146, 72.81912, -1.345, 130, [[0, 0, 60], [29, 72, 14], [28, -52, 30], [-15, -226, 26]]), m('planetarium', 'Nehru Planetarium', 18.99009, 72.81477, 0, 46, [[0, 0, 14]]), m('nehrucentre', 'Nehru Centre', 18.98832, 72.81546, .29, 40, [[0, 0, 16]]),
  m('tallhouse', 'Altamount Road Tower', 18.96809, 72.80959, -1.08, 40, [[0, 0, 16]]), m('worldone', 'World One', 19.00235, 72.82644, 0, 45, [[4, -2, 24]]), m('shivajipark', 'Shivaji Park', 19.02782, 72.83726, 0, 12, []), m('worlifort', 'Worli Fort', 19.02374, 72.81684, 0, 26, [[0, 0, 28]]), m('bandrafort', 'Bandra Fort', 19.04188, 72.81851, 0, 50, [[0, 0, 24]]), m('mountmary', 'Mount Mary Church', 19.04657, 72.82264, -.07, 40, [[0, 0, 14]]),
  m('sealink', 'Bandra-Worli Sea Link', 19.03645, 72.81730, -.2425, 330, []), m('sealink_worli', 'Bandra-Worli Sea Link', 19.02050, 72.81322, -.2425, 140, []),
  // --- more of the city: marks2.ts ---
  n('airfield', 'Airport', 19.0895, 72.8660, 0, 2300, STRIPS), n('terminal_two', 'Airport Terminal 2', 19.09776, 72.87437, 0, 330, [[0, 0, 60], [112, 24, 26], [-297, -7, 60]]), n('terminal_one', 'Airport Terminal 1', 19.09262, 72.85576, 0, 230, [[0, 0, 60], [14, 118, 12], [-19, 66, 16]]),
  n('film_village', 'Film City: The Village', 19.15779, 72.89187, .3, 62, [[0, 0, 60]]), n('film_temple', 'Film City: The Great Temple', 19.15459, 72.89361, 1.2, 40), n('film_town', 'Film City: The Street', 19.15615, 72.89129, .9, 52, [[0, 0, 44]]), n('film_helipad', 'Film City Helipad', 19.15718, 72.88833, 0, 22),
  n('aarey_unit0', 'Aarey Unit 9', 19.16451, 72.86095, 0, 34, []), n('aarey_unit1', 'Aarey Unit 19', 19.13068, 72.87863, 0, 34, []), n('aarey_dairy', 'Aarey Central Dairy', 19.15486, 72.87814, 0, 24, []), n('aarey_lake', 'Chhota Kashmir', 19.161503, 72.872032, .65, 40, []),
  n('crawford', 'Crawford Market', 18.9474, 72.8345, 0, 90, [[4, 30, 9], [8, 4, 5]]), n('dhobighat', 'Dhobi Ghat', 18.98287, 72.82525, 0, 40, [[2, 0, 31]]), n('sassoon', 'Sassoon Dock', 18.9112, 72.82673, 0, 40, []), n('kumbharwada', 'Kumbharwada', 19.04425, 72.8540, 0, 14, []),
  n('shoe', 'Kamala Nehru Park', 18.95502, 72.80488, 0, 12, [[0, 0, 11]]), n('hanging', 'Hanging Gardens', 18.95661, 72.80482, 0, 20, [[0, 0, 19]]), n('chaitya', 'Chaitya Bhoomi', 19.0250, 72.8339, 0, 40, [[0, 0, 24]]), n('museum', 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya', 18.92688, 72.83266, 0, 50, [[0, 0, 22]]), n('townhall', 'Asiatic Society Town Hall', 18.93183, 72.83614, 0, 50, [[0, 0, 14]]), n('flora', 'Flora Fountain', 18.93249, 72.8315, 0, 12, [[0, 0, 12]]), n('bse', 'Stock Exchange', 18.92986, 72.8333, 0, 26, [[0, 0, 14]]), n('nmacc', 'Arts Centre', 19.0640, 72.8670, 0, 200, [[-146, 0, 22]]),
  n('beach0', 'Juhu Beach', 19.0978, 72.82611, 0, 60, [], 14), n('beach1', 'Girgaon Chowpatty', 18.9546, 72.81285, 0, 60, [], 12), n('beach2', 'Aksa Beach', 19.1757, 72.7955, 0, 50, [], 6), n('beach3', 'Versova Beach', 19.1318, 72.8128, 0, 40, [], 5), n('racetrack', 'Mahalaxmi Racecourse', 18.9835, 72.8175, 0, 700, COURSE),
  { ...n('elephanta', 'Elephanta Island', 18.96221, 72.93312, 0, 1000, []), seen: 3400 }, { ...n('mandwa', 'Mandwa Jetty', 18.807952, 72.882411, 0, 360, []), seen: 1500 }, { ...n('battery', 'Middle Ground Coastal Battery', 18.91876, 72.84785, 0, 70, [[0, 0, 100]]), seen: 1800 },
  // The stadiums: arenalist.ts and bowl.ts. No plain house, tree or bench on the field and where the stands are.
  ...ARENAS.map((a, i): Mark => ({ ...n('arena' + i, a.name, 18.88 - (a.x + 1000) / 110690, 72.85 - (a.z + 2494.4) / (111320 * Math.cos(19.28 * Math.PI / 180)), 0, 120, bare(a), i) })),
  // Marine Drive, piece by piece along the sea wall.
  ...[[18.93315, 72.82323, -.3], [18.93645, 72.8239, -.09], [18.93981, 72.82385, .13], [18.94307, 72.82298, .34], [18.94612, 72.8215, .55], [18.94888, 72.81943, .64], [18.9515, 72.81715, .71]].map(([a, b, t], i) => m('marinedrive' + i, 'Marine Drive', a, b, t, 200, [], i)),
]
const LAT0 = 18.88, LON0 = 72.85, MY = 110690, MX = 111320 * Math.cos(19.28 * Math.PI / 180)
/** From degrees to metres in the world: the same rule as in tools/city/regions.py. */
export const spotOf = (lat: number, lon: number): [number, number] => [-1000 - (lat - LAT0) * MY, -2494.4 - (lon - LON0) * MX]
const fuel = PUMPS.map((p, i) => ({ id: 'pump' + i, name: p.name, lat: 0, lon: 0, turn: p.turn, radius: Math.hypot(p.w, p.d) / 2 + 8, cut: p.cut.map(([x, z, r]): [number, number, number] => [x - p.x, z - p.z, r]), arg: i, more: true, x: p.x, z: p.z }))
const drums = GROUPS.map((g, i): Mark & { x: number; z: number } => ({ id: 'round' + i, name: '', lat: 0, lon: 0, turn: 0, radius: g.r + 3, cut: g.all.map(q => [q.x - g.x, q.z - g.z, Math.max(2, q.r * .8)] as [number, number, number]).concat(g.gone.map(q => [q[0] - g.x, q[1] - g.z, .6])), arg: i, more: true, x: g.x, z: g.z, seen: Math.max(...g.all.map(q => q.h > 200 ? 3600 : q.h > 30 && q.kind !== 1 ? 1300 : 0)) }))
const placed: (Mark & { x: number; z: number })[] = [...MARKS.map(q => { const [x, z] = spotOf(q.lat, q.lon); return { ...q, x, z } }), ...fuel, ...drums]
/** The pieces of Marine Drive, from south to north. */
export const DRIVE = placed.filter(q => /^marinedrive/.test(q.id))
/** The map has the footpath there a little too far out: who would walk among the stones in the sea walks on the town side of the wall instead. */
export function ashore(x: number, z: number): [number, number] {
  if (z > -300 && z < 1200 && x > -9200 && x < -6700) for (const q of DRIVE) { const a = x - q.x, b = z - q.z, c = Math.cos(q.turn), s = Math.sin(q.turn), u = a * c - b * s, w = a * s + b * c; if (Math.abs(u) < 190 && w > .8 && w < 16) { const k = -1 - w * .5 - w; return [x + k * s, z + k * c] } }
  return [x, z]
}
/** The middle of the cricket pitches on Azad Maidan and in Shivaji Park: no trees there. */
export const PITCHES = [[-7600, -540], [-17290, -1254]]
/** The circles without plain houses that touch this tile, seen from its middle: x, z, r, x, z, r ... */
export function cuts(tx: number, tz: number) {
  const out: number[] = []; for (const [x, z] of PITCHES) if (Math.abs(x - tx) < 288 && Math.abs(z - tz) < 288) out.push(x - tx, z - tz, 38)
  for (const q of placed) for (const [x, z, r] of q.cut ?? [[0, 0, q.radius]]) { const a = q.x + x - tx, b = q.z + z - tz; if (Math.abs(a) < 250 + r && Math.abs(b) < 250 + r) out.push(a, b, r) } return out
}
/** The landmarks and the pumps in the squares of 1 km around a point: many ask, and there are hundreds. */
const squares = new Map<string, typeof placed>(); for (const q of placed) for (let a = Math.floor((q.x - 640) / 1000); a <= Math.floor((q.x + 640) / 1000); a++) { const R = Math.max(q.radius, ...(q.cut ?? []).map(c => Math.hypot(c[0], c[1]) + c[2])) + 2; for (let b = Math.floor((q.z - R) / 1000); b <= Math.floor((q.z + R) / 1000); b++) { const k = a + '_' + b, l = squares.get(k); if (l) l.push(q); else squares.set(k, [q]) } }
const near = (x: number, z: number) => squares.get(Math.floor(x / 1000) + '_' + Math.floor(z / 1000)) ?? []
/** Does a landmark stand here? Nothing is parked in it. */
export const taken = (x: number, z: number) => near(x, z).some(q => Math.abs(q.x - x) < 640 && (q.cut ?? [[0, 0, q.radius]]).some(([a, b, r]) => Math.hypot(q.x + a - x, q.z + b - z) < r + 2)) || x < -24400 && x > -25370 && z < -2620 && z > -5330 && (holds(T1, x, z) || holds(T2, x, z)) // the two terminals
const holds = (r: number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on }
/** Hills under landmarks, the only ground that is not flat: x, z, height, and how far they reach to each eighth of the compass (from south, by west). */
export const HILLS: { x: number; z: number; h: number; top: number; r: number[] }[] = [{ id: 'jivdani', h: 212, top: 46, r: [335, 300, 390, 440, 460, 450, 440, 400] }, { id: 'gandhi', h: 24, top: 15, r: [70, 72, 66, 70, 78, 84, 80, 74] }].map(q => { const p = placed.find(o => o.id === q.id)!; return { x: p.x, z: p.z, h: q.h, top: q.top, r: q.r } })
/** The coast of Elephanta island, from OpenStreetMap: x, z, x, z in world metres. */
export const ISLE = [-10643, -10946, -10616, -10839, -10638, -10757, -10283, -10460, -10141, -10375, -9875, -10354, -9524, -10801, -9413, -10870, -9303, -11013, -9356, -11050, -9328, -11147, -9205, -11262, -9056, -11304, -9029, -11390, -9069, -11473, -9122, -11442, -9163, -11489, -9269, -11506, -9476, -11609, -9647, -11604, -9927, -11693, -10233, -11927, -10401, -12103, -10492, -12152, -10585, -12141, -10593, -12208, -10649, -12202, -10671, -12080, -10924, -12102, -10980, -12064, -11159, -11775, -11134, -11755, -11146, -11681, -10885, -11403, -10774, -11242, -10740, -11186, -10746, -11116, -10618, -10953]
/** Its two hills: Gharapuri, 173 m on the map, and Cannon hill, whose height the map does not give (our estimate). x, z, height, width. */
const PEAKS = [[-10558, -11633, 158, 400], [-9970, -10770, 95, 330], [-10190, -11330, 34, 300], [-10158, -11100, 19, 62]]
/** How far inside the coast of the island a point lies, negative in the sea. */
export function inland(x: number, z: number) {
  let on = false, d = 1e9; for (let i = 0, j = ISLE.length - 2; i < ISLE.length; j = i, i += 2) { const ax = ISLE[j], az = ISLE[j + 1], dx = ISLE[i] - ax, dz = ISLE[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); if (ISLE[i + 1] > z !== az > z && x < -dx * (z - ISLE[i + 1]) / -dz + ISLE[i]) on = !on } return on ? d : -d
}
function isle(x: number, z: number) {
  const d = inland(x, z); if (d <= 0) return 0; const e = Math.min(1, d / 170), s = e * e * (3 - 2 * e); let y = 14; for (const [a, b, h, w] of PEAKS) y += h * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / w ** 2); return y * s + Math.min(1.6, d * .12) + (Math.sin(x * .021 + 1) * Math.cos(z * .026) * 4 + Math.sin(x * .05 - z * .043) * 1.6) * s
}
export function rise(x: number, z: number) {
  if (x < -9020 && x > -11170 && z < -10340 && z > -12220) return isle(x, z); let y = 0; for (const q of HILLS) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d > 480) continue; const a = ((Math.atan2(dz, dx) / Math.PI * 4) + 8) % 8, i = Math.floor(a), f = a - i, s = f * f * (3 - 2 * f), R = q.r[i % 8] * (1 - s) + q.r[(i + 1) % 8] * s; if (d >= R) continue
    const t = Math.max(0, (d - q.top) / (R - q.top)), k = 1 - t, w = a * Math.PI / 4, rough = (Math.sin(w * 7 + d * .02) * .05 + Math.sin(w * 3 + 1 - d * .009) * .04) * Math.sin(Math.min(1, t) * Math.PI); y = Math.max(y, q.h * Math.max(0, k * k * (1.9 - .9 * k) + rough)) } return y
}
/** The trees on a hill, left here by its builder: x, y, z and size. */
export const woods: [number, number, number, number][] = []
const thin = new WeakMap<THREE.Material, THREE.Material>()
/** The same material, seen from four times as far, and never quite as white as the haze: an island stands above the water. */
function clear<T extends THREE.Material>(m: T): T {
  let o = thin.get(m) as T | undefined; if (o) return o; o = m.clone() as T; const old = m.onBeforeCompile, key = m.customProgramCacheKey(); o.onBeforeCompile = (s, r) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(.8, smoothstep(fogNear, fogFar, vFogDepth * .25)));\n#endif') }; o.customProgramCacheKey = () => key + ' clear'; thin.set(m, o); return o
}
type Up = { g: THREE.Group; dead: (() => void)[] }
type Made = { signs: SignAt[]; woods: typeof woods; parts: Partial<Record<'solid' | 'glow' | 'leaf', THREE.BufferGeometry>> }
/** Who puts a landmark together: forge.ts hands it to a worker. */
export const mason = { make: async (_: { mark: string; seed: number; more: boolean; arg?: number }): Promise<Made | null> => null }
/** Puts up what is near the viewer and takes down what is far. One a frame at most. */
export class Landmarks {
  group = new THREE.Group(); private up = new Map<string, Up>(); private asked = new Set<string>(); private gone = false; private list: typeof placed; private last = 0
  constructor(l: Layout) { const have = new Set(l.city.has.split(' ')); this.list = placed.filter(q => [0, 1, -1].some(a => [0, 1, -1].some(b => have.has(Math.floor((q.x + a * q.radius * .7) / 500) + '_' + Math.floor((q.z + b * q.radius * .7) / 500))))) }
  update(x: number, z: number, reach: number) {
    const t = performance.now(); if (this.come) { this.come(); this.come = null; return } if (t - this.last < 120) return; this.last = t
    const far = (q: typeof placed[number]) => Math.hypot(q.x - x, q.z - z) - Math.max(q.radius, (q.seen ?? 0) - reach); for (const [id, u] of this.up) if (far(this.list.find(q => q.id === id)!) > reach + 180) { this.group.remove(u.g); toss(...u.dead); this.up.delete(id) }
    let best: typeof placed[number] | null = null, d = reach + 60; for (const q of this.list) if (!this.up.has(q.id) && far(q) < d) { best = q; d = far(q) } if (!best) return
    if (this.asked.size) return; const q = best; this.asked.add(q.id) // one after the other, put together by a worker
    void mason.make({ mark: q.id.replace(/\d+$/, ''), seed: [...q.id].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 7), more: !!q.more, arg: q.arg }).then(m => { if (this.gone) return; if (m) this.asked.delete(q.id); else setTimeout(() => this.asked.delete(q.id), 4000); if (m) this.come = () => this.raise(q, m) })
  }
  /** What the worker has finished, for the next frame that has room. */
  private come: (() => void) | null = null
  private raise(q: typeof placed[number], m: Made) {
    const { signs, woods } = m, g = new THREE.Group(), dead: (() => void)[] = []
    if (woods.length) { const geo = farTree('#8fa663'), o = new THREE.InstancedMesh(geo, q.seen ? clear(foliage()) : foliage(), woods.length), M = new THREE.Matrix4(), e = new THREE.Euler(), r = new THREE.Quaternion(), c = new THREE.Vector3(), s = new THREE.Vector3(); woods.forEach(([x, y, z, h], i) => o.setMatrixAt(i, M.compose(c.set(x, y - .35 * h, z), r.setFromEuler(e.set(0, x * 7 + z, 0)), s.set(h, h * .85, h)))); o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); dead.push(() => { geo.dispose(); o.dispose() }) }
    for (const [part, mat] of [['solid', solidMat], ['glow', glowMat], ['leaf', leafMat]] as const) { const geo = m.parts[part]; if (geo) { const o = new THREE.Mesh(geo, q.seen && part === 'solid' ? clear(mat) : mat); o.castShadow = part !== 'glow'; o.receiveShadow = true; g.add(o); dead.push(() => geo.dispose()) } }
    for (const s of signs) { const map = signTexture(s.text, s.bg, s.ink, 512, Math.max(32, Math.round(512 * s.h / s.w))), mt = new THREE.MeshStandardMaterial({ map, roughness: .85, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .28 }), geo = new THREE.PlaneGeometry(s.w, s.h), o = new THREE.Mesh(geo, mt); o.position.set(...s.p); o.rotation.y = s.face; g.add(o); dead.push(() => { map.dispose(); mt.dispose(); geo.dispose() }) }
    g.name = 'mark ' + q.id; g.position.set(q.x, 0, q.z); g.rotation.y = q.turn; g.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false }); this.group.add(g); g.updateMatrixWorld(true); arrive(g); this.up.set(q.id, { g, dead })
  }
  dispose() { this.gone = true; for (const u of this.up.values()) u.dead.forEach(f => f()); this.up.clear(); this.group.clear() }
}
