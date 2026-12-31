import type { Room } from './rooms'
import { deskFloors } from './tall'
import type { Craft } from './works'
import { centreOf } from './venues'
import { doorAt, hallRoom, homeOf, wing, type Lived } from './worship'
import { faith } from './real/busy'
import type { Faith } from './inside/hall'

// Houses of the map without a name that tells what they are for: sheds. The map says only that goods are made or kept there. What it is follows from its size and from the factories around it that the map does know; the rooms are our own design. Small, and without three.js: the tests read this file too.
type Board = { x: number; y?: number; z: number; face: number; kind: number; name: string }
const size = (r: ArrayLike<number>) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a / 2) }
/** Trades that are found all over the city, for a place where no factory is known. */
const COMMON = 'mmfpogtekwrb'
/** What is done in a shed: the larger ones keep goods, in the smaller ones something is made, mostly what the neighbours make too. `near`: the letters of the known factories around. */
export function craftOf(h: { r: ArrayLike<number>; seed: number; x0: number; z0: number }, near: string): Craft {
  const a = size(h.r), luck = (k: number) => { const v = (h.seed * .6180339 + a * .7548777 + h.x0 * .1370003 + k * .3819660) % 1; return v < 0 ? v + 1 : v }
  if (luck(1) < (a > 900 ? .75 : a > 350 ? .5 : .28)) return 's'; const from = near && luck(2) < .65 ? near : COMMON; return from[Math.floor(luck(3) * from.length)] as Craft
}
/** The name on the wall, where it is the name of the house itself. */
const HOUSE = /\b(estate|udyog|complex|compound|gala|godown|warehous\w*|logistics?|park|industr\w+|building|bldg|bhavan|bhawan|works|mills?|house|centre|center|plaza|chambers?|depot|cold storage|shed|yard|factory|unit|terminal|cargo|freight|transport|container)\b/i, NO = /bank|atm\b|restaurant|\bbar\b|cafe|hotel|clinic|hospital|school|college|salon|gym\b|temple|mandir|masjid|parking|bus stop|\broad\b|\bgate\b|station|petrol|society|\bchs\b/i
export function shedOf(h: Lived, boards: Board[], near: string, X: number, Z: number): Room | null {
  const d = doorAt(h); if (!d || h.h < 2.2) return null; const own = boards.find(b => HOUSE.test(b.name) && !NO.test(b.name)), c = own && /warehous|godown|logist|storage|cargo|freight|transport|container|depot/i.test(own.name) ? 's' : craftOf(h, near)
  const o = hallRoom(own?.name ?? (c === 's' ? 'Warehouse' : 'Workshop') /* what it is called in reality the map does not know */, 'civic', Array.from(h.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), h.h, d.x + X, d.z + Z, d.face), q = o.hall!; q.civic = 'works'; q.known = c; q.seed = h.seed; o.id = o.base = 'shed' + o.id; o.tall = q.tall = own && h.h >= 9 ? Math.min(4, deskFloors(h.h)) : 1 /* an estate has workshops on every floor */; return o
}

/** What the name on a house says, where the rules for schools, hospitals, hotels and halls did not take it: too small, a second name, an unusual word. The first that fits counts. */
const SAYS: [string, RegExp][] = [
  ['home', /apartments?\b|\bchs\b|\bchsl?\b|co-?op|society|niwas|nivas|residen(ce|cy|tial)|\bvillas?\b|sadan\b|\bkunj\b|heights|enclave|chawl|quarters|\bhomes\b|colony|\bwing\b/i],
  ['worship', /mandir|temple|masjid|mosque|dargah|church|chapel|gurudwara|gurdwara|derasar|\bjain\b|vihar\b|ashram|devasthan|\bmath\b/i],
  ['hospital', /hospitals?\b|nursing|maternity|polyclinic|clinic|multi ?special|super ?special|medical cent|health ?care|health cent|surgi|diagnost|\bicu\b|blood bank|dispensary/i],
  ['college', /college|polytechnic|universit|institute|\biti\b|campus|faculty|training cent/i], ['school', /school|vidya|convent|montessori|kinder|nursery|play ?group|\bkids\b|academy|classes|balwadi|anganwadi|\bshala\b|education|tutorial|learning/i],
  ['hotel', /hotel|\binn\b|\blodg|guest|resort|\bsuites?\b|hostel|dormitor|dharamshala|\boyo\b|treebo|club & spa/i],
  ['cinema', /cinema|cineplex|multiplex|\binox\b|\bpvr\b|miraj|movie/i], ['stage', /auditorium|theat(re|er)|natya|sabha ?gr|opera/i], ['museum', /museum|gallery|sangraha/i], ['library', /library|granth/i], ['police', /police/i], ['post', /post office/i], ['ward', /municipal|panchayat|parishad|mahanagar|ward office|tahsil|\bbmc\b/i],
  ['centre', /\bmall\b|shopping|plaza|arcade|\bmart\b|baza+r|super ?market|store\b|galleria/i], ['market', /market|mandai/i], ['feast', /\bhall\b|banquet|samaj|mandal|karyalay|community|\bclub\b|gymkhana|association|sangh\b/i],
  ['works', /industr|udyog|\bworks\b|\bmills?\b|factory|godown|\bgala\b|warehous|logist/i],
]
const LEAST: Record<string, number> = { hospital: 90, school: 60, college: 90, hotel: 80, cinema: 170, stage: 110, museum: 70, library: 40, police: 30, post: 30, ward: 40, centre: 150, market: 90, feast: 75, worship: 9 }, CIVIC = /^(cinema|stage|museum|library|police|post|ward|centre|market|feast)$/
/** Everything else that stands on the map and has no room yet: public houses and houses round a courtyard, offices whose board names something else, places of worship and malls without a name. */
export function restOf(h: Lived, boards: Board[], near: string, X: number, Z: number): Room | null {
  const door = doorAt(h); if (!door || h.h < 2) return null; const sort = h.core?.sort ?? h.sort, a = size(h.r), wide = Math.max(h.x1 - h.x0, h.z1 - h.z0); let what = sort === 6 ? a > 900 ? 'centre' : 'worship' : sort < 3 && !boards.length ? 'home' : 'office', by: Board | undefined
  if (boards.length) for (const [k, r] of SAYS) { const b = boards.find(b => r.test(b.name)); if (b && a >= (LEAST[k] ?? 0)) { what = k; by = b; break } }
  if (what === 'worship' && sort !== 6 && a > 700 || what !== 'home' && what !== 'works' && what !== 'office' && wide > 170) what = 'office'
  if (what === 'works') return shedOf(h, boards, near, X, Z); if (what === 'home') return homeOf({ ...h, sort: Math.min(sort, 2) }, X, Z)
  const name = by?.name ?? (what === 'office' ? boards.find(b => HOUSE.test(b.name))?.name ?? (sort === 5 ? 'Public building' : 'Office building') : what === 'worship' ? 'Place of worship' : what === 'centre' ? 'Shopping centre' : ''), ring = Array.from(h.core ? wing(h, door) : h.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100)
  const o = hallRoom(name, CIVIC.test(what) ? 'civic' : what === 'worship' ? faith(name) as Faith : what as 'office', ring, h.h, door.x + X, door.z + Z, door.face), q = o.hall!; q.seed = h.seed; o.id = o.base = 'rest' + o.id
  if (CIVIC.test(what)) { q.civic = what as typeof q.civic; o.tall = q.tall = what === 'centre' ? Math.min(centreOf(name) === 'mall' ? 4 : 2, deskFloors(h.h)) : what === 'ward' || what === 'police' ? Math.min(3, deskFloors(h.h)) : 1 } return o
}
/** A building that is not finished: one walks in where the masons do, and up as far as the slabs carry. */
export function siteOf(h: Lived, X: number, Z: number): Room | null {
  const d = doorAt(h); if (!d) return null; const o = hallRoom('Building site', 'civic', Array.from(h.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), h.h, d.x + X, d.z + Z, d.face), q = o.hall!; q.civic = 'works'; q.known = 'z'; q.seed = h.seed; o.id = o.base = 'site' + o.id; o.tall = q.tall = Math.max(1, Math.min(4, Math.round(h.h / 3.2) - 1)); return o
}
