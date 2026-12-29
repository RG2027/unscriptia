import type { Layout, Line } from '../../net'
import { startOf } from '../timetable.ts'
import { GROUND, STATION, TRAIN, TWIN } from './busydata.ts'

// How many strangers are about, by place, hour and day of the week. No page here: the tests read this file too.
// What a station is worth comes from the map and the timetable (tools/city/busy.py), the hours are ours: when offices, schools, shops and houses of worship open is common knowledge, not a count.
/** What draws people to a spot. Every faith has its own hours. */
export type What = 'office' | 'works' | 'mall' | 'market' | 'shop' | 'food' | 'cinema' | 'school' | 'college' | 'hospital' | 'park' | 'beach' | 'sight' | 'temple' | 'mosque' | 'church' | 'gurudwara' | 'jain' | 'vihar' | 'agiary' | 'synagogue'
/** much: what it draws at its best hour, 0 to 1. god: the day of the week that is dearest to it, if there is one. */
export type Spot = { x: number; z: number; what: What; much: number; reach: number; day?: number }
/** Each 0 to 1, where 1 is Dadar in the rush hour. office and home: the share of the walkers who come from work, or are out with the family. */
export type Busy = { street: number; platform: number; office: number; home: number }

/** The value of a curve [hour, value, hour, value ...] that goes on over midnight. */
function at(c: number[], h: number) { h = ((h % 24) + 24) % 24; const n = c.length; let a = n - 2, b = 0; while (b < n && c[b] <= h) { a = b; b += 2 } if (b >= n) b = 0; const from = c[a], to = c[b], long = ((to - from) % 24 + 24) % 24 || 24, k = (((h - from) % 24 + 24) % 24) / long; return c[a + 1] + (c[b + 1] - c[a + 1]) * k }
const hump = (h: number, mid: number, wide: number) => { let d = Math.abs(h - mid); d = Math.min(d, 24 - d); return Math.exp(-d * d / (wide * wide)) }, near = (x: number) => Math.max(0, Math.min(1, x)), soft = (k: number) => { k = near(k); return k * k * (3 - 2 * k) }
/** Several reasons to be here: each fills some of the room that the others left. */
const join = (a: number, b: number) => 1 - (1 - near(a)) * (1 - near(b))

/** The day of the week in the town, 0 for Sunday. The town has no calendar: its days are counted, and every seventh, when the city cup is played (feasts.py), is its Sunday. Like there, a day ends at four in the morning. */
export const weekday = (l: Pick<Layout, 'startHour' | 'minute'>, t: number) => (((Math.floor((l.startHour * 60 + t / l.minute - 240) / 1440) + 1) % 7) + 7) % 7

// --- railway ---
/** The lines on which a signal has failed now, by their letters: whoever wanted to travel stands on the platform or hangs in the door (scene/woes.tsx). */
export const jam = { lines: '' }
/** Who is on the way for other reasons than the work of that day. */
const DAY = [0, .05, 1, .012, 1.6, .002, 3.8, .002, 4.6, .05, 6, .2, 7.5, .34, 11, .38, 17, .4, 21, .37, 22.3, .22, 23.5, .07], REST = [0, .06, 1, .015, 1.6, .002, 3.8, .002, 4.6, .04, 7, .14, 9.5, .26, 11.5, .42, 14.5, .4, 17.5, .52, 20.5, .52, 22, .3, 23.5, .1]
/** How strong the way to work is on a day of the week: most offices are shut on Sunday, some on Saturday. */
const WORK = [.14, 1, 1, 1, 1, 1, .62]
/** The way to work and back, 0 to 1. Who lives far out leaves earlier and is home later. */
const going = (h: number, ride: number) => Math.max(hump(h, 9.15 - ride / 75, 1.35), .9 * hump(h, 8.1 - ride / 75, 1)), coming = (h: number) => Math.max(hump(h, 9.5, 1.15), .8 * hump(h, 10.6, .8)), leaving = (h: number) => Math.max(hump(h, 18.6, 1.1), .75 * hump(h, 19.8, 1)), home = (h: number, ride: number) => Math.max(hump(h, 19.1 + ride / 150, 1.35), .5 * hump(h, 21, 1))
/** How much is going on at a station, 0 to 1: people who get in, get out and change. Stations with a bridge between them count together. */
export function flow(id: string, h: number, day: number) {
  let s = 0; const work = WORK[day], base = day ? at(DAY, h) : at(REST, h); for (const a of [id, ...TWIN[id] ?? []]) { const q = STATION[a]; if (!q) continue; const [i, o, c, ride] = q, m = Math.max(hump(h, 9.1, 1.4), .7 * hump(h, 10.5, 1)), e = Math.max(hump(h, 18.9, 1.5), .5 * hump(h, 20.6, 1)); s += Math.max(base * (i + o + c), work * (i * going(h, ride) + o * coming(h) + c * m), work * (i * home(h, ride) + o * leaving(h) + c * e)) } return s / 1000
}
/** The same as a crowd. Ten times as many passengers do not look ten times as full: the small stations have fewer trains and shorter roofs, so those who wait stand closer together. */
const full = (f: number) => near(1.04 * Math.pow(f, .48) * Math.min(1, f / .004))
/** Before somebody comes from the street, the platform waits; so the level of a platform is that of its station. A station that is not in the table counts as a small one. */
export const platform = (id: string, h: number, day: number, line = '') => { const f = full(STATION[id] ? flow(id, h, day) : .05 * at(DAY, h)); return line && jam.lines.includes(line) ? Math.max(.8, f) : f }
/** What a full train of each pair of tracks carries, against the model of tools/city/busy.py. That model only counts trips and puts too many of them on the fast trains of the Central line. In the figures of the railways a train of the Western line carries as many over a day as one of the Central and Harbour lines, about 2,100 (2025-26: 29.5 lakh passengers in 1,414 trains, 38.7 lakh in 1,810). The Trans-Harbour and Uran lines are the emptier ones. */
const LOAD: Record<string, number> = { W0: 1.6, W1: 1.6, W2: 2, W3: 2, C0: 2, C1: 2, H0: 1.6, H1: 1.6, T0: .75, T1: .75, U0: .7, U1: .7 }
/** How full a train is on its way from stop i of its line to the next, 0 to 1. The track back tells the evening. In the morning the crowd goes to the city and in the evening home; so a train to the city fills from station to station, first far out, where people leave earliest, and empties where the offices are. */
export function inTrain(l: Layout, q: Line, i: number, h: number, day: number) {
  const c = q.corr ?? 'W'; if (jam.lines.includes(c)) return .98; const a = TRAIN[c + q.track], b = TRAIN[c + (q.track ^ 1)]; if (!a || !b) return .5; const n = a.length, k = Math.max(0, Math.min(n - 2, (q.a ?? 0) + i)), L = LOAD[c + q.track] ?? 1, m = near(a[k] / 100 * L), e = near(b[Math.max(0, n - 2 - k)] / 100 * L), main = 'WCH'.includes(c), far = main ? k / Math.max(1, n - 2) : .5, inward = q.track % 2 === 1, less = main ? .8 : 1 // against the great stream it is easier to get in
  const work = WORK[day], a0 = inward ? 8.5 + .9 * far : 9.2, b0 = inward ? 18.9 : 18.4 + .9 * far, to = Math.max(hump(h, a0, 1.5), .7 * hump(h, a0 + 1.4, 1)), back = Math.max(hump(h, b0, 1.5), .8 * hump(h, b0 + 1.5, 1.1)), f = Math.max((day ? at(DAY, h) : at(REST, h)) * (m + e) * .5, work * (m * to * (inward ? 1 : less) + e * back * (inward ? less : 1))); return near(.03 + Math.pow(f, .5))
}
/** Which stop a run left last, or stands at, and at which hour of the town that was: who sits in it changes only at stops. */
export function leg(l: Layout, q: Line, k: number, t: number) { const S = q.stops, from = startOf(l, q, k); let i = 0; while (i < S.length - 1 && S[i + 1][2] + 4 <= t - from) i++; const T = from + S[i][3]; return { i, h: (((l.startHour + T / l.minute / 60) % 24) + 24) % 24, day: weekday(l, T) } }

// --- what stands along the streets ---
type Hours = [work: number[], saturday: number, sunday: number | number[]]
const HOURS: Record<Exclude<What, 'mosque' | 'church' | 'gurudwara' | 'jain' | 'vihar' | 'agiary' | 'synagogue' | 'temple'>, Hours> = {
  office: [[0, .01, 7, .02, 8.6, .35, 9.6, 1, 10.8, .9, 11.6, .45, 12.8, .8, 14, .8, 15, .45, 17.3, .55, 18.2, 1, 19.6, .9, 21, .25, 23, .06], .5, .07],
  works: [[0, .06, 5.5, .06, 7, .6, 8.5, .6, 9.5, .25, 13, .45, 14, .25, 16, .35, 18, .55, 20, .25, 22.5, .15, 23.5, .06], .85, .15],
  mall: [[0, .02, 2, 0, 9.5, .02, 11, .22, 13, .4, 15.5, .4, 17.5, .62, 19.5, .74, 21, .6, 22.5, .25], 1.3, [0, .04, 2, 0, 9.5, .02, 11, .35, 13, .7, 15.5, .72, 17.5, .95, 20, 1, 21.3, .8, 22.7, .3]],
  market: [[0, .02, 4, .03, 6, .25, 8, .55, 10.5, .75, 13, .6, 15.5, .55, 17.5, .9, 20, 1, 21.3, .6, 22.5, .15], 1.1, [0, .02, 4, .03, 7, .4, 9.5, .95, 12.5, .95, 15, .55, 18, .85, 20, .85, 21.5, .4, 22.5, .1]],
  shop: [[0, .01, 7, .03, 9.5, .25, 11, .55, 13.5, .5, 16, .5, 18, .9, 20.3, 1, 21.6, .5, 22.8, .1], 1.1, .72],
  food: [[0, .15, 1.5, .02, 6, .05, 8.5, .5, 11, .4, 13.3, .9, 15, .45, 17, .6, 20.8, 1, 22.5, .7], 1.12, 1.1],
  cinema: [[0, .3, 1, .02, 10, .05, 12, .4, 15, .45, 18, .75, 21, .9, 22, .5], 1.3, 1.45],
  school: [[0, 0, 6.4, 0, 7, 1, 7.7, .9, 8.3, .15, 12.2, .15, 12.7, 1, 13.4, .9, 13.9, .15, 16.8, .15, 17.4, .85, 18, .6, 18.7, 0], .5, 0],
  college: [[0, 0, 6.5, 0, 7.5, .7, 9, .6, 11, .8, 13, 1, 15, .6, 17, .8, 18.5, .3, 20, 0], .7, .04],
  hospital: [[0, .12, 6, .15, 9, .7, 11, 1, 13, .7, 17, .9, 19.5, .9, 21, .35], .95, .65],
  park: [[0, .01, 4.8, .02, 6, .85, 7.8, 1, 9.3, .4, 11.5, .12, 15.5, .15, 17.3, .85, 19.3, 1, 20.8, .45, 22, .06], 1.1, [0, .01, 4.8, .02, 6.3, .85, 8.5, 1, 10.5, .55, 12.5, .25, 15.5, .35, 17, 1, 19.5, 1, 21, .6, 22.3, .08]],
  beach: [[0, .06, 2, .01, 4.8, .02, 6.3, .4, 8, .4, 9.5, .1, 15.5, .12, 17, .55, 18.6, .75, 20.5, .6, 22.5, .22], 1.2, [0, .1, 2, .01, 4.8, .02, 6.3, .45, 8.5, .5, 11, .2, 15, .4, 16.8, .95, 18.7, 1, 21, .85, 23, .3]],
  sight: [[0, .02, 6, .05, 9.5, .3, 12, .55, 15, .5, 17.5, .85, 19, .8, 21, .3, 22.5, .06], 1.2, 1.4],
}
/** The hours of prayer. The faithful of every house come at their own times; at the great one of the week the street in front is full. */
const PRAYER: Record<string, (h: number, day: number, own?: number) => number> = {
  // Morning puja, the noon aarti and the evening aarti; fuller on the day of the god of the house.
  temple: (h, day, own) => Math.max(.78 * hump(h, 7.3, 1.2), .45 * hump(h, 12, .5), hump(h, 19.5, .9), h > 6 && h < 21.5 ? .14 : 0) * (day === own ? 1.25 : 1),
  // Five prayers a day, about when the sun of Mumbai asks for them, and the Friday prayer after noon.
  mosque: (h, day) => Math.max(.35 * hump(h, 5.7, .3), day === 5 ? 1.25 * hump(h, 13.4, .65) : .45 * hump(h, 13.3, .4), .45 * hump(h, 17.1, .35), .7 * hump(h, 18.8, .35), .55 * hump(h, 20.4, .4)),
  church: (h, day, own) => Math.max(day === 0 ? 1.15 * hump(h, 8.6, 1.7) : 0, day === 0 || day === 6 ? .75 * hump(h, 18.8, .8) : .4 * hump(h, 18.9, .5), day ? .4 * hump(h, 7.1, .5) : 0, day === own ? Math.max(1.1 * hump(h, 18.5, 1.2), .8 * hump(h, 10, 2)) : 0),
  gurudwara: (h, day) => Math.max(.6 * hump(h, 6.8, 1.2), (day === 0 ? 1.15 : .35) * hump(h, 12.3, 1.3), .75 * hump(h, 19.5, 1)),
  jain: (h, day) => Math.max((day === 0 ? 1.1 : .85) * hump(h, 8, 1.7), .6 * hump(h, 19, .7)),
  vihar: (h, day) => Math.max((day === 0 ? 1.1 : .45) * hump(h, 8.7, 1.5), .65 * hump(h, 18.8, .9)),
  agiary: h => Math.max(.7 * hump(h, 8, 1.6), .6 * hump(h, 18, 1.2)),
  synagogue: (h, day) => Math.max(day === 5 ? 1.1 * hump(h, 18.7, .8) : 0, day === 6 ? 1.1 * hump(h, 9.5, 1.4) : 0, .4 * hump(h, 7.5, .6)),
}
/** What a kind of place draws at an hour, 0 to about 1. */
export function draws(what: What, h: number, day: number, own?: number) { const p = PRAYER[what]; if (p) return p(h, day, own); const [c, sat, sun] = HOURS[what as keyof typeof HOURS]; return day === 0 ? typeof sun === 'number' ? at(c, h) * sun : at(sun, h) : at(c, h) * (day === 6 ? sat : 1) }
const SIZE: Record<What, [much: number, reach: number]> = { office: [.3, 90], works: [.16, 90], mall: [.85, 130], market: [.75, 100], shop: [.075, 45], food: [.07, 45], cinema: [.4, 80], school: [.55, 80], college: [.4, 90], hospital: [.3, 70], park: [.5, 120], beach: [.85, 230], sight: [.5, 110], temple: [.45, 65], mosque: [.45, 65], church: [.45, 65], gurudwara: [.45, 65], jain: [.45, 65], vihar: [.45, 65], agiary: [.2, 50], synagogue: [.45, 65] }
export const spot = (x: number, z: number, what: What, much = 1): Spot => ({ x, z, what, much: Math.min(1, SIZE[what][0] * much), reach: SIZE[what][1] })
/** Names that the map files under worship and that are something else: "mandir" is also the house of a craft, of books, of a school or a stage. */
export const worldly = (n: string) => /sahitya|\bkala (mandir|kendra|niketan|vihar)|natya|rang ?mandir|sangh mandir|sabhagru|vidya|shiksha|shikshan|education|school|college|apartment|\bchs\b|railway station|gate house|marriage|mangal karyalay|\bstores?\b|pooja (samagri|bhandar)/i.test(n) || /\b(nagar|colony|wadi|marg|road)$/i.test(n) && !/mandir|temple|math\b|gur[ud]{1,3}wara|church|chapel|masjid|mosque|dargah|jain|derasar|dev|mata|ganpati|ganesh|hanuman|maruti|sai |shiv|shri|shree|vihar|agiy?ar[iy]/i.test(n)
/** Which house of worship a name means. */
export function faith(n: string): What { return /masjid|mosque|musjid|dargah|darga\b|jamat|jamaat|imamba[rd]a|eidgah|\bpir\b/i.test(n) ? 'mosque' : /church|chapel|cathedral|basilica|\bst\.? |saint|our lady|mount mary|\bcross\b|christ|infant jesus|holy /i.test(n) ? 'church' : /gur[ud]{1,3}wara|gurudw|\bsikh/i.test(n) ? 'gurudwara' : /\bjain|derasar|jinalay|upashray|sh?wetambar|digambar|parsh?wanath|munisuvrat|tirthankar|simandhar/i.test(n) ? 'jain' : /buddh|bauddh|\bvihara?\b|vipassana|pagoda|chaitya/i.test(n) ? 'vihar' : /agiy?ar[iy]|atash|fire temple|dar-?e-?meher/i.test(n) ? 'agiary' : /synagogue/i.test(n) ? 'synagogue' : 'temple' }
/** The day on which people go to this god, or to this church, more than on others. */
const dear = (n: string, w: What) => w === 'temple' ? /ganesh|ganpati|vinayak/i.test(n) ? 2 : /shiv|mahadev|shankar|eshwar|eshvar/i.test(n) ? 1 : /hanuman|maruti|shani/i.test(n) ? 6 : /sai ?baba|datta|swami samarth/i.test(n) ? 4 : /\bmata\b|devi|amba|durga|laxmi|lakshmi/i.test(n) ? 5 : undefined : w === 'church' && /michael|mount mary|perpetual|novena/i.test(n) ? 3 : undefined
/** What a name board stands for: its kind is that of the tiles (docs/MAP.md). Nothing for a house that only has a name. */
export function read(x: number, z: number, kind: number, n: string): Spot | null {
  if (kind === 14 || /beach|chowpatty/i.test(n) && kind > 10) return spot(x, z, 'beach'); if (kind === 11 || kind === 15) return /cemet|kabra|smash|burial|graveyard|club|court/i.test(n) ? null : spot(x, z, 'park')
  if (kind === 6 && !worldly(n)) { const w = faith(n), s = spot(x, z, w), d = dear(n, w); if (d !== undefined) s.day = d; return s }
  if (/hospital|nursing home|maternity/i.test(n)) return spot(x, z, 'hospital', /nursing|maternity/i.test(n) ? .5 : 1); if (/college|institute of|university/i.test(n)) return spot(x, z, 'college'); if (/school|vidyalay|vidya ?mandir|shala\b|convent/i.test(n)) return spot(x, z, 'school')
  if (kind === 3 || kind === 16 || kind === 4) { if (/\bmall\b|market ?city|palladium|galleria|shopping cent/i.test(n)) return spot(x, z, 'mall', /shopping cent/i.test(n) ? .4 : 1); if (/market\b|mandai|bazaa?r\b/i.test(n) && !/super|share|marketing/i.test(n)) return spot(x, z, 'market', kind === 3 ? .7 : 1); if (/cinema|\binox\b|theatre|multiplex/i.test(n)) return spot(x, z, 'cinema'); if (/industrial|estate\b|\bworks\b|mills?\b|\bgala\b/i.test(n)) return spot(x, z, 'works') }
  if (kind === 4 || kind === 16) return spot(x, z, 'office'); if (kind === 3) return spot(x, z, /hotel|restaurant|caf[eé]|food|kitchen|dhaba|lunch|bar\b|snack|pizza|coffee|sweets|bakery|chai|misal|biryani/i.test(n) ? 'food' : /\bbank|office|solutions|consult|\bllp\b|pvt|tech|infotech|associates/i.test(n) ? 'office' : 'shop', /\bbank|pvt|consult|associates/i.test(n) ? .2 : 1)
  return null
}
/** The places of the layout by what their names end in, for each station and those that lie apart. */
const ENDS: Record<string, What> = { mall: 'market', office: 'office', school: 'school', college: 'college', clinic: 'hospital', park: 'park', temple: 'temple', beach: 'beach', juhu: 'beach', promenade: 'beach', carter: 'beach', bandstand: 'beach', market: 'market', phool: 'market', bazaar: 'market', causeway: 'market', gateway: 'sight', cinema: 'cinema', theatre: 'cinema', maidan: 'park', cooperage: 'park', forest: 'park', steps: 'church' }
const known = new WeakMap<object, Spot[]>()
export function places(l: Layout): Spot[] {
  let out = known.get(l.places); if (out) return out; out = []; known.set(l.places, out)
  for (const [id, p] of Object.entries(l.places)) { const w = ENDS[id.slice(id.lastIndexOf('_') + 1)]; if (!w) continue; const own = w === 'temple' ? read(p.x, p.z, 6, p.name) ?? spot(p.x, p.z, 'temple') : w === 'market' ? spot(p.x, p.z, /market|mandai|bazaa?r|galli|causeway/i.test(p.name) ? 'market' : 'mall', /market|mandai|bazaa?r|galli|causeway/i.test(p.name) ? 1 : .6) : w === 'office' && /mall/i.test(p.name) ? spot(p.x, p.z, 'mall') : w === 'office' && /industrial/i.test(p.name) ? spot(p.x, p.z, 'works') : spot(p.x, p.z, w); if (/promenade/i.test(id + p.name)) own.reach = 320; out.push(own) }
  return out
}

// --- the ground itself ---
let grid: Map<number, number>[] | null = null
/** What the houses round a point are, 0 to 1 each and without a step from tile to tile: flats, offices, workshops, lanes of small houses. */
export function ground(x: number, z: number): [number, number, number, number] {
  grid ??= GROUND.map(s => { const m = new Map<number, number>(); for (const r of s.split(' ')) { const [a, b, d] = r.split(':'); for (let i = 0; i < d.length; i++) m.set(+a * 1000 + +b + i, (+d[i] / 9) ** 2) } return m })
  const a = x / 500 - .5, b = z / 500 - .5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return grid.map(m => { const q = (p: number, r: number) => m.get(p * 1000 + r) ?? 0; return (q(i, j) * (1 - v) + q(i, j + 1) * v) * (1 - u) + (q(i + 1, j) * (1 - v) + q(i + 1, j + 1) * v) * u }) as [number, number, number, number]
}
const HOMES = [0, .05, 1.5, .01, 4, .02, 5.5, .25, 7.2, .8, 9, .9, 10.8, .6, 14, .42, 16, .5, 18, .9, 20, 1, 21.7, .65, 23, .22], LANES = [0, .08, 1.5, .01, 4, .03, 5.5, .35, 7, .9, 10, 1, 13.5, .8, 16, .85, 18, 1, 21, 1, 22.5, .6, 23.3, .25]
/** Of the walkers of a road: a motorway has hardly any, and a path only its neighbours. */
export const ROAD = [.22, .9, 1, 1, 1, .95, .85, .5]
/** What draws people within some hundred metres of a point, now: worked out once for all the roads around the viewer. */
export type Near = { h: number; day: number; stations: { x: number; z: number; f: number; rush: number }[]; spots: (Spot & { now: number })[] }
/** more: what the tiles around know besides the places of the layout. */
export function around(l: Layout, x: number, z: number, h: number, day: number, more: Spot[] = [], r = 0): Near {
  const rush = WORK[day] * Math.max(hump(h, 9.4, 1.4), hump(h, 18.9, 1.6)), stations = l.areas.filter(a => Math.hypot(a.x - x, a.platform.z - z) < 640 + r).map(a => ({ x: a.x, z: a.platform.z, f: platform(a.id, h, day), rush })), spots: Near['spots'] = []
  for (const s of places(l)) if (Math.hypot(s.x - x, s.z - z) < s.reach * 1.6 + r) spots.push({ ...s, now: s.much * draws(s.what, h, day, s.day) }); for (const s of more) if (Math.hypot(s.x - x, s.z - z) < s.reach * 1.6 + r && !(s.what !== 'shop' && s.what !== 'food' && spots.some(q => q.what === s.what && Math.hypot(q.x - s.x, q.z - s.z) < 40))) spots.push({ ...s, now: s.much * draws(s.what, h, day, s.day) })
  return { h, day, stations, spots }
}
/** How busy it is at a point of the map. road: the class of the road, as in the tiles. */
export function busy(x: number, z: number, { h, day, stations, spots }: Near, wet = 0, road = 3): Busy {
  const [flats, desks, halls, lanes] = ground(x, z); let work = 0, out = 0, street = 0, stand = 0
  const homes = .36 * Math.sqrt(flats) * at(HOMES, h) * (day ? 1 : 1.05), small = .72 * Math.sqrt(lanes) * at(LANES, h), desk = .62 * Math.sqrt(desks) * draws('office', h, day), hall = .14 * Math.sqrt(halls) * draws('works', h, day); street = join(join(homes, small), join(desk, hall)); work += desk; out += homes + small
  for (const { x: X, z: Z, f, rush } of stations) { const d = Math.hypot(X - x, Z - z); if (d > 630) continue; const k = 1 - soft((d - 70) / 560); street = join(street, .97 * f * k); if (d < 420) stand = Math.max(stand, f); work += f * k * rush; out += f * k * (1 - rush) * .5 }
  for (const s of spots) { const d = Math.hypot(s.x - x, s.z - z); if (d >= s.reach * 1.6) continue; const v = s.now * (1 - soft((d - s.reach * .35) / (s.reach * 1.25))); street = join(street, Math.min(.96, v)); if (s.what === 'office' || s.what === 'college') work += v; else if (s.what !== 'works' && s.what !== 'school') out += v }
  // Reasons add up fast in a city like this: the power keeps the quarters apart.
  const total = work + out + .35; return { street: near(1.04 * Math.pow(street, 1.6) * (ROAD[road] ?? 1) * (1 - wet * .3)), platform: near(stand * (1 - wet * .06)), office: near(work / total), home: near(out / total * (day === 0 || h > 16 ? 1 : .6)) }
}
