// The address search: words to places, and a point on the map to words. Plain functions, no page: server/tests/find.mjs runs them in node.
// The index file is written by tools/city/search.py and cleaned by tidy.py; its format stands there. Other names of a thing stand at the end, with " / " between them.
export type Index = { v: number; kinds: string[]; areas: Area[]; roads: [string, number, number, [number, number][], string?][]; items: [string, number, number, number, number, number, number, string, string, number?, string?][] }
type Area = [name: string, x: number, z: number, pin: string, pins?: [string, string], city?: string, sides?: ([number, number] | 0)[], also?: string]
/** rank: 0 to 9, how well known. side: 0 none, 1 East, 2 West. locality: a smaller part of the area. spot: no name of its own, only what is near. also: what else people call it. */
export type Place = { also?: string; name: string; kind: string; x: number; z: number; area: string; side: number; locality: string; road: string; pin: string; no: string; city?: string; rank?: number }
export type Pins = Record<string, [east: string, west: string]>

const SAME: Record<string, string> = { rd: 'road', raod: 'road', stn: 'station', stan: 'station', sta: 'station', w: 'west', e: 'east', apt: 'apartment', apts: 'apartment', appt: 'apartment', apartments: 'apartment', bldg: 'building', bldng: 'building', hosp: 'hospital', hsptl: 'hospital', clg: 'college', sch: 'school', chsl: 'chs', mkt: 'market', ngr: 'nagar', ln: 'lane', hwy: 'highway', rly: 'railway', saint: 'st', hosps: 'hospital', me: '', my: '', nearest: '', closest: '', nearby: '', around: '', here: '', all: '', mandal: 'mandal', centre: 'center', rick: 'rickshaw', cplx: 'complex', soc: 'society', socy: 'society', hsg: 'housing', coop: 'cooperative', sri: 'shri', shree: 'shri', rod: 'road', steshan: 'station', haspital: 'hospital', aspatal: 'hospital', rugnalay: 'hospital', bajar: 'bazaar', polis: 'police', chauki: 'chowki', theater: 'theatre', gardens: 'garden', residences: 'residency', residence: 'residency', towers: 'tower', height: 'heights', stores: 'store', bazar: 'bazaar', chk: 'chowk', indl: 'industrial', est: 'estate', intl: 'international', govt: 'government', mbbs: '', opp: '', nr: '', near: '', behind: '', the: '', of: '', and: '', at: '', in: '', to: '', pin: '', pincode: '', ltd: '' }
/** Words that people type for a kind of place. */
const KIND: Record<string, string> = { station: 'station railway train', area: 'area suburb', road: 'road street', building: 'building', flats: 'flats apartment society building', office: 'office', shop: 'shop store', food: 'food restaurant cafe eat', school: 'school college', hospital: 'hospital clinic doctor', temple: 'temple mandir church mosque', park: 'park garden playground ground', hotel: 'hotel stay', bank: 'bank', atm: 'atm cash machine', fuel: 'petrol pump fuel cng diesel gas', cinema: 'cinema movie theatre film', police: 'police', chemist: 'chemist pharmacy medical medicine', gym: 'gym fitness', mall: 'mall shopping', market: 'market bazaar', bus: 'bus stop stand depot', site: 'construction site', fire: 'fire', post: 'post', hall: 'hall banquet auditorium', sight: 'sight', salon: 'salon parlour spa', garage: 'garage', metro: 'metro', festival: 'festival', other: '' }
const SORTS = new Set(Object.entries(KIND).filter(([k]) => !['station', 'area', 'road', 'building', 'site', 'office', 'fire', 'post', 'sight', 'festival'].includes(k)).flatMap(([, v]) => v.split(' ')))
const FIRST: Record<string, number> = { station: .2, area: .17, road: .06, mall: .07, market: .05, hospital: .06, park: .05, sight: .07, bus: .03, metro: .05, school: .04, temple: .05, hotel: .03, office: .02, bank: .02, food: .015, shop: .01, fuel: .03, cinema: .04, police: .05, fire: .04, post: .04, hall: .03, flats: .025, building: .02, festival: -.02 }
/** Words that mean the same in names: whoever types one also finds the others, a little later. */
const LIKE = ['temple mandir devalay devasthan', 'mosque masjid musjid', 'society chs cooperative housing', 'apartment building tower heights residency', 'school vidyalaya vidyalay vidyamandir', 'garden udyan bagicha park', 'ground maidan', 'hospital nursing clinic', 'market mandai bazaar bazar', 'gurudwara gurdwara', 'lake talao talav', 'fort killa', 'road marg path', 'hall sabhagruha banquet', 'statue putala smarak', 'chowk circle junction naka', 'gaon village gaothan', 'pool pul bridge', 'center kendra', 'cinema theatre talkies', 'medical chemist pharmacy'].map(l => l.split(' '))
/** Words that say little: a name that has only these left over is still the name that was typed. */
const LIGHT = new Set('shree shri sri shriman maa mata temple mandir masjid church hospital school society chs cooperative housing apartment building tower road marg station east west ltd limited private pvt complex center city new old hotel restaurant store shop general english high junior college dr doctor smt late multispeciality superspeciality branch mumbai navi thane co op premises'.split(' '))
const VOWELS: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ru', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', 'ॉ': 'o', 'ॅ': 'e' }, FULL: Record<string, string> = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ru', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' }
const LETTERS = Object.fromEntries('क k ख kh ग g घ gh ङ n च ch छ chh ज j झ jh ञ n ट t ठ th ड d ढ dh ण n त t थ th द d ध dh न n प p फ ph ब b भ bh म m य y र r ल l व v श sh ष sh स s ह h ळ l'.split(' ').map((c, i, l) => i % 2 ? ['', ''] : [c, l[i + 1]]))
/** Hindi and Marathi letters into Latin ones, the same way as in tools/city/worship.py: जरी मरी is jari mari. */
export const latin = (s: string) => s.normalize('NFC').replace(/[\u0900-\u097f]+/g, w => { let o = ''; for (let i = 0; i < w.length; i++) { const c = w[i], next = w[i + 1] ?? ''; if (LETTERS[c]) o += LETTERS[c] + ((next in VOWELS && !'ंँः'.includes(next)) || next === '्' || next === '़' || (i === w.length - 1 && w.length > 1) ? '' : 'a'); else o += FULL[c] ?? VOWELS[c] ?? (c >= '०' && c <= '९' ? String(c.charCodeAt(0) - 0x966) : '') } return o })
/** The words of a name or a question, all written the same way: "S.V. Rd (W)" is sv road west. */
export function words(s: string) {
  if (/[^\x20-\x7e]/.test(s)) s = (/[\u0900-\u097f]/.test(s) ? latin(s) : s).normalize('NFKD').replace(/[\u0300-\u036f’]/g, '')
  const raw = s.replace(/['`]/g, '').toLowerCase().replace(/&/g, ' ').split(/[^a-z0-9]+/).filter(Boolean), out: string[] = []
  for (let i = 0; i < raw.length; i++) {
    let j = i; while (j < raw.length && /^[a-z]$/.test(raw[j])) j++
    if (j - i > 1) { const end = /^[we]$/.test(raw[j - 1]) && j === raw.length && j - i > 2 ? j - 1 : j; out.push(raw.slice(i, end).join('')); i = end - 1; continue } // initials with dots or spaces
    const w = SAME[raw[i]] === undefined || (raw[i].length === 1 && !i) ? raw[i] : SAME[raw[i]]; if (w) out.push(w)
  }
  if (out.length > 1 && out[out.length - 1] === 'mumbai') out.pop()
  return out
}
/** Spellings that sound alike get the same letters: Vasai and Wasai, Poonam and Punam, Siddhivinayak and Sidhivinayak. */
const fold = (w: string) => w.length < 4 ? w : w.replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f').replace(/([stdbkgcj])h/g, '$1').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ck/g, 'k').replace(/y$/, 'i').replace(/(.)\1+/g, '$1')
/** Wrong, missing, extra or swapped letters between two words, up to `most`. */
function slips(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return 9
  let p: number[] = [], q = Array.from({ length: b.length + 1 }, (_, i) => i), r: number[]
  for (let i = 1; i <= a.length; i++) { r = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p[j - 2] + 1); r.push(v); if (v < low) low = v } if (low > most) return 9; p = q; q = r }
  return q[b.length]
}
export const SIDE = ['', 'East', 'West']
const segment = (x: number, z: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z) }
const CELL = 250
/** Stations that gave no name to the land around them: in addresses it is called Goregaon or Jogeshwari. */
const ONLY_STATION = new Set(['Ram Mandir'])
/** Which letters a word has, one bit for each: words with too many different letters need no closer look. */
const mask = (w: string) => { let m = 0; for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c } return m }
const bits = (n: number) => { n -= n >> 1 & 0x55555555; n = (n & 0x33333333) + (n >> 2 & 0x33333333); return (n + (n >> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24 }
type Fit = { ids: number[]; s: number[]; best: number; of: Map<number, number> }
type Span = { from: number; to: number; at: Place[] }

export class Finder {
  places: Place[] = []; private vocab: string[] = []; private folded: string[] = []; private masks: number[] = []; private ids = new Map<string, number>(); private sound = new Map<string, number[]>()
  /** Every name of a place is an entry of its own: the place, and where its words begin in `tok`. */
  private who: number[] = []; private from: number[] = [0]; private tok: number[] = []; private alias: number[] = []; private start = new Int32Array(0); private list = new Int32Array(0); private heavy = new Float32Array(0); private grid = new Map<string, number[]>(); private sorts = new Map<string, number[]>()
  /** Parts of the city by the sound of their whole name: safed pool, safedpool and Safed Pul are one. */
  private parts = new Map<string, Place[]>(); private near = new Map<string, Fit>(); /** Words in the names of areas and stations: one letter only finds these. */ private towns = new Set<number>()
  private d: Index; private pins: Pins; private sideOf: (x: number, z: number) => number
  /** sideOf tells on which side of the railway a point lies. stations: names of the stations; their areas have an East and a West. */
  constructor(d: Index, stations: string[], pins: Pins, sideOf: (x: number, z: number) => number, extra: Place[] = [], later = false) {
    this.d = d; this.pins = pins; this.sideOf = sideOf; this.work = this.fill(d, stations, extra); if (!later) while (!this.work.next().done);
  }
  private work: Generator<void>
  /** The same as `new Finder`, a little at a time, so that the picture goes on moving meanwhile. */
  static async open(...q: [Index, string[], Pins, (x: number, z: number) => number, Place[]?]) { const f = new Finder(q[0], q[1], q[2], q[3], q[4] ?? [], true); for (let t = performance.now(); !f.work.next().done;) if (performance.now() - t > 9) { await new Promise(r => setTimeout(r)); t = performance.now() } return f }
  private *fill(d: Index, stations: string[], extra: Place[]): Generator<void> {
    const pins = this.pins, has = new Set(stations), parts: ReturnType<Finder['part']>[] = []; let n = 0
    d.areas.forEach(([full, x, z, pin, both, city, sides, also]) => {
      const [name, up = ''] = full.split(', ') // a smaller part stands before its area: Versova, Andheri
      if (ONLY_STATION.has(name)) return; const p = { kind: 'area', area: '', side: 0, locality: '', road: '', no: '', city, also }
      if (up || !(sides ? sides[0] || sides[1] : has.has(name))) return this.put({ ...p, name, x, z, area: up, side: up && sides ? (sides[0] ? 1 : sides[1] ? 2 : 0) : 0, pin })
      const two = [0, 1].map(i => pins[name]?.[i] || both?.[i] || ''); this.put({ ...p, name, x, z, pin: pin || (two[0] === two[1] ? two[0] : '') })
      for (const s of [1, 2]) { const at = sides?.[s - 1]; if (!sides || at) this.put({ ...p, name: `${name} ${SIDE[s]}`, x: at ? at[0] : x, z: at ? at[1] : z + (s === 2 ? 320 : -320), pin: two[s - 1] }) }
    })
    for (const [name, a, side, p, also] of d.roads) { if (!(++n % 400)) yield; const m = p[p.length >> 1] ?? [0, 0]; this.put({ name, kind: 'road', x: m[0], z: m[1], ...this.part(a, side), road: '', pin: '', no: '', also }) }
    for (const [name, k, x, z, a, side, road, pin, no, rank, also] of d.items) { if (!(++n % 400)) yield; const at = parts[a * 3 + side] ??= this.part(a, side); if (d.kinds[k] === 'area' && (name === at.area || name === at.locality)) continue; this.put({ name, kind: d.kinds[k] ?? 'other', x, z, area: at.area, side, locality: at.locality, city: at.city, road: d.roads[road]?.[0] ?? '', pin, no, rank, also }) }
    extra.forEach(p => this.put(p)); yield
    for (const [i, p] of this.places.entries()) { if (!(++n % 4000)) yield; const l = this.sorts.get(p.kind); if (l) l.push(i); else this.sorts.set(p.kind, [i]); if (p.kind === 'area' || p.kind === 'road') continue; const k = Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL), g = this.grid.get(k); if (g) g.push(i); else this.grid.set(k, [i]) }
    yield // For every word the names that hold it, one list behind the other.
    const V = this.vocab.length, m = new Int32Array(V + 1); for (const t of this.tok) m[t + 1]++; for (let i = 0; i < V; i++) m[i + 1] += m[i]; this.start = m.slice(); this.list = new Int32Array(this.tok.length); for (let e = 0; e < this.who.length; e++) for (let k = this.from[e]; k < this.from[e + 1]; k++) this.list[m[this.tok[k]]++] = e
    const all = Math.log(this.who.length + 2); this.heavy = Float32Array.from(this.vocab, (w, i) => (LIGHT.has(w) ? .45 : 1) * Math.max(.12, 1 - Math.log(1 + this.start[i + 1] - this.start[i]) / all)); this.d = { ...d, items: [] } // the list is not needed twice
  }
  private stationAreas?: Area[]
  /** The suburbs are longer across the railway than along it: the name of the one at a point, and its side. */
  private band(x: number, z: number): [string, number] {
    const has = new Set((this.sorts.get('station') ?? []).map(i => this.places[i].name)), l = this.stationAreas ??= this.d.areas.filter(a => !ONLY_STATION.has(a[0]) && (this.pins[a[0]] || has.has(a[0] + ' Station'))); if (!l.length) return ['', 0]
    const far = (a: Area) => Math.hypot(a[1] - x, (a[2] - z) * .6), best = l.reduce((p, q) => far(q) < far(p) ? q : p); return far(best) < 6000 ? [best[0], this.sideOf(x, z)] : ['', 0]
  }
  private part(a: number, side: number) { const [full = '', , , , , city] = this.d.areas[a] ?? [], [name, up = ''] = full.split(', '); return { area: up || name, side, locality: up && name, city } }
  private id(w: string) { let i = this.ids.get(w); if (i === undefined) { this.ids.set(w, i = this.vocab.length); const f = fold(w), l = this.sound.get(f); this.vocab.push(w); this.folded.push(f); this.masks.push(mask(f)); if (l) l.push(i); else this.sound.set(f, [i]) } return i }
  private entry(l: string[], also: number) { if (!l.length) return; for (const w of l) this.tok.push(this.id(w)); this.from.push(this.tok.length); this.who.push(this.places.length - 1); this.alias.push(also) }
  private put(p: Place) {
    const name = words(p.name), main = p.kind === 'station' ? name.filter(w => w !== 'station') : name; this.places.push(p); this.entry(name, 0); if (p.kind === 'station' || p.kind === 'area' && p.rank === undefined) for (const w of name) this.towns.add(this.id(w))
    if (p.kind === 'area') { const all = [name, ...(p.also ?? '').split(' / ').filter(Boolean).map(words)]; for (const l of all) { const k = fold(l.filter(w => w !== 'east' && w !== 'west').join('')), q = this.parts.get(k); if (k.length > 2) { if (q) q.push(p); else this.parts.set(k, [p]) } } }
    if (p.also) for (const v of p.also.split(' / ')) this.entry(words(v), 1)
    if (p.kind === 'station') this.entry(main, 1); if (p.pin && p.kind === 'area' && p.rank === undefined) this.entry([p.pin], 1)
    if (p.kind === 'area' && name.length > 2) this.entry([name.map(w => w[0]).join('')], 1) // B K C
    // Roads are known by their initials: S V Road, W E Highway, J V L R.
    if (p.kind === 'road' && name.length > 2) { const a = name.slice(0, -1).map(w => w[0]).join(''); if (a.length > 1) this.entry([a, name[name.length - 1]], 1); this.entry([name.map(w => w[0]).join('')], 1) }
  }
  /** The known words that a typed one may stand for, and how well each fits, 0 to 1. The last word may be unfinished. */
  private fits(w: string, last: boolean): Fit {
    const key = w + (last ? '*' : ''), old = this.near.get(key); if (old) return old
    const of = new Map<number, number>(), add = (i: number, s: number) => { if (s > (of.get(i) ?? 0)) of.set(i, s) }, f = fold(w), n = w.length, digits = /^\d+$/.test(w), most = digits || n < 4 ? 0 : n < 8 ? 1 : 2, m = mask(f), i0 = this.ids.get(w)
    if (i0 !== undefined) add(i0, 1); if (!digits && n > 2) for (const i of this.sound.get(f) ?? []) add(i, .95)
    for (const l of LIKE) if (l.includes(w)) for (const v of l) { const i = this.ids.get(v); if (i !== undefined) add(i, .84) }
    const V = this.vocab, count = (i: number) => this.start[i + 1] - this.start[i]; let own = 0; of.forEach((_, i) => { own += count(i) }) // a slip of the pen that some names on the map share is still a slip
    for (let i = 0; i < V.length; i++) {
      const t = V[i], g = this.folded[i]; if (n < 2 && !this.towns.has(i)) continue; if (t.length > n && t.startsWith(w)) { add(i, (last ? .72 : n > 3 ? .5 : .25) + .2 * n / t.length); continue } if (digits) continue
      if (n > 3 && g.length > f.length && g.startsWith(f)) { add(i, last ? .6 : .4); continue }
      if (!most || t.length < 4 || Math.abs(g.length - f.length) > most || bits(m ^ this.masks[i]) > most * 2) continue
      const e = slips(f, g, most); if (e <= most && e) add(i, (own && count(i) < 8 * own ? .5 : .84) - .12 * e - (g[0] !== f[0] ? .08 : 0) - (n < 6 ? .06 : 0))
    }
    let best = 0; const ids: number[] = [], s: number[] = []; of.forEach((v, i) => { ids.push(i); s.push(v); if (v > best) best = v }); const out = { ids, s, best, of }; if (this.near.size > 60) this.near.clear(); this.near.set(key, out); return out
  }
  /** The ways to read what was typed: as it is, two words as one (jogesh wari), one word as two (maladwest, jarimari). */
  private readings(q: string[]) {
    const out = [q], known = (w: string) => this.ids.has(w) || w.length > 2 && this.sound.has(fold(w)), many = (w: string) => Math.max(...(this.sound.get(fold(w)) ?? []).map(i => this.start[i + 1] - this.start[i]), 0)
    for (let i = 0; i + 1 < q.length; i++) if (q[i].length > 1 && q[i + 1].length > 1 && known(q[i] + q[i + 1])) out.push([...q.slice(0, i), q[i] + q[i + 1], ...q.slice(i + 2)])
    q.forEach((w, i) => { if (w.length < 6 || !/^[a-z]+$/.test(w)) return; let best: [number, string, string] | null = null; for (let k = 3; k <= w.length - 3; k++) { const a = SAME[w.slice(0, k)] || w.slice(0, k), b = SAME[w.slice(k)] || w.slice(k); if (!known(a) || !known(b)) continue; const v = Math.min(many(a), many(b)); if (!best || v > best[0]) best = [v, a, b] } if (best && (best[0] > 1 || !known(w))) out.push([...q.slice(0, i), best[1], best[2], ...q.slice(i + 1)]) })
    return out.slice(0, 5)
  }
  /** Parts of the city that the words name: from the longest piece down. An East or West behind it belongs to it. */
  private spans(q: string[]): Span[] {
    const out: Span[] = []; for (let n = Math.min(4, q.length); n > 0; n--) for (let i = 0; i + n <= q.length; i++) { if (out.some(o => i < o.to && i + n > o.from)) continue; const at = this.parts.get(fold(q.slice(i, i + n).join(''))); if (!at) continue; const side = q[i + n], s = side === 'east' || side === 'west', l = s ? at.filter(p => p.name.toLowerCase().endsWith(' ' + side)) : at; out.push({ from: i, to: i + n + (s ? 1 : 0), at: l.length ? l : at }) }
    return out
  }
  /** Did the last search find what was typed, or only something like it? */
  exact = true
  /** x and z: where the person looks. Kinds of places (hospital, bank malad west, food near andheri station) are ranked by how near and how well known they are, everything else by its name. */
  search(text: string, x: number, z: number, n = 12): Place[] {
    text = text.slice(0, 120).replace(/\bpolice (station|stn|chowki?)s?\b/i, 'police').replace(/\bmarket ?city\b/i, 'marketcity'); if (/[\u0900-\u097f]/.test(text)) text = latin(text); this.exact = true
    const one = (l: string[]) => l.map(w => !SORTS.has(w) && w.endsWith('s') && SORTS.has(w.slice(0, -1)) ? w.slice(0, -1) : w), sorts = (l: string[]) => l.length > 0 && l.every(w => SORTS.has(w))
    const by = text.match(/^(.+?)\s+(?:near|nearby|in|at|around|close to|next to)\s+(.+)$/i), kind = by && one(words(by[1])), near = !!by && !!kind && sorts(kind), q = one(words(text)).slice(0, 8); if (!q.length) return []
    const rest = near ? words(by![2]) : q.filter(w => !SORTS.has(w)), what = near ? kind! : q.filter(w => SORTS.has(w)), whole = this.spans(rest).find(s => !s.from && s.to === rest.length)
    if (what.length && (near || !rest.length || whole)) {
      let wide = 1500, inside: Place | null = null; if (rest.length) { const c = this.byName(rest, x, z, 1)[0]; if (c) { x = c.p.x; z = c.p.z; if (c.p.kind === 'area') { inside = c.p; wide = 2500 } else wide = 700 } }
      const home = (p: Place) => !!inside && Math.hypot(p.x - inside.x, p.z - inside.z) < 700 // the temple that a neighbourhood is called after comes before others of that name
      const list = this.byKind(what, x, z, wide, inside, n), named = rest.length && !near ? this.byName(q, x, z, 8).filter(h => h.cover > .93 && h.full > (home(h.p) ? .7 : .9) && h.p.kind !== 'area').sort((a, b) => +home(b.p) - +home(a.p)).slice(0, 3) : []; if (list.length || named.length) return [...named.map(h => h.p), ...list.filter(p => !named.some(h => h.p === p))].slice(0, n)
    }
    const l = this.byName(q, x, z, n); this.exact = !!l.length && l[0].cover > .8; if (!this.exact) { const s = this.spans(q)[0]; if (s) { const p = closest(s.at, x, z); if (!l.some(h => h.p === p)) return [...l.slice(0, n - 1).map(h => h.p), p] } } return l.map(h => h.p)
  }
  /** Places of a kind, the near and well-known ones first. */
  private byKind(what: string[], x: number, z: number, wide: number, inside: Place | null, n: number) {
    const top: [number, number][] = [], name = inside?.name.replace(/ (East|West)$/, ''), side = / (East|West)$/.exec(inside?.name ?? '')?.[1]
    for (const [k, l] of this.sorts) { const own = KIND[k]?.split(' ') ?? []; if (!what.every(w => own.includes(w))) continue; for (const i of l) { const P = this.places[i], far = Math.hypot(P.x - x, P.z - z); if (far > 22000) continue; top.push([(P.rank ?? 0) * .04 * Math.exp(-far / 6000) + (inside && P.area !== name && P.locality !== name && P.area !== inside.area ? -.5 : 0) + (side && !P.name.endsWith(side) && SIDE[P.side] !== side ? -1.5 : 0) + 2 * Math.exp(-far / wide) + 1.4 * Math.exp(-far / 6000), i]) } }
    return this.pick(top.sort((a, b) => b[0] - a[0]).map(q => this.places[q[1]]), n)
  }
  private pick(l: Place[], n: number) { const out: Place[] = []; for (const p of l) { if (out.some(o => o.name.toLowerCase() === p.name.toLowerCase() && Math.hypot(o.x - p.x, o.z - p.z) < 120)) continue; out.push(p); if (out.length >= n) break } return out }
  /** Places by their name, with the part of the city as a help. cover: how much of what was typed is there, full: how much of the name was typed. */
  private byName(q: string[], x: number, z: number, n: number) {
    const top = new Map<number, { score: number; cover: number; full: number }>(), N = this.who.length, sum = new Float32Array(N), one = new Float32Array(N), mark = new Int8Array(N)
    for (const [r, read] of this.readings(q).entries()) {
      const F = read.map((w, i) => this.fits(w, i === read.length - 1)), spans = this.spans(read), H = read.map((w, i) => { const f = F[i]; let h = 0, m = 0; f.ids.forEach((t, k) => { if (f.s[k] > m + .001) { m = f.s[k]; h = this.heavy[t] } }); return w.length < 2 ? .2 : m < .4 ? 1 : h * (LIGHT.has(w) ? .8 : 1) }), all = H.reduce((a, b) => a + b, 0), heard: number[] = []
      sum.fill(0); mark.fill(0)
      F.forEach((f, j) => { const seen: number[] = []; f.ids.forEach((t, k) => { const s = f.s[k] * H[j]; if (s <= .02) return; for (let a = this.start[t]; a < this.start[t + 1]; a++) { const e = this.list[a]; if (!one[e]) seen.push(e); if (s > one[e]) one[e] = s } }); for (const e of seen) { if (!mark[e]) { mark[e] = 1; heard.push(e) } sum[e] += one[e]; one[e] = 0 } })
      // Which entries deserve a closer look: those that hold the most of what was typed.
      let least = 0; const asked = read.filter(w => SORTS.has(w)), left = read.filter(w => !SORTS.has(w)), home = asked.length && left.length ? (this.parts.get(fold(left.join(''))) ?? []).filter(p => p.kind === 'area') : []; for (const e of heard) if (sum[e] > least) least = sum[e]; const cutAt = Math.min(least * .5, all * .55)
      const go = heard.filter(e => sum[e] >= cutAt); if (go.length > 1200) { go.sort((a, b) => sum[b] - sum[a] || Math.abs(this.places[this.who[a]].x - x) - Math.abs(this.places[this.who[b]].x - x)); const edge = sum[go[1199]]; let m = 1200; while (m < go.length && m < 3000 && sum[go[m]] === edge) m++; go.length = m }
      const got = new Float32Array(read.length)
      for (const e of go) {
        const i = this.who[e], P = this.places[i], far = Math.hypot(P.x - x, P.z - z), own = KIND[P.kind] ?? ''; let name = 0, whole = 0; const lead = (F[0].of.get(this.tok[this.from[e]]) ?? 0) > .8 ? .07 : 0, is = P.kind === 'area' && spans.length === 1 && spans[0].to - spans[0].from === read.length && spans[0].at.includes(P) ? .4 : 0; got.fill(0)
        for (let k = this.from[e]; k < this.from[e + 1]; k++) { const t = this.tok[k]; let b = 0; for (let j = 0; j < F.length; j++) { const s = F[j].of.get(t) ?? 0; if (s > got[j]) got[j] = s; if (s > b) b = s } name += this.heavy[t]; whole += this.heavy[t] * (b > .45 ? b : 0) }
        for (const s of spans) { let d = 9e9; for (const p of s.at) d = Math.min(d, Math.hypot(p.x - P.x, p.z - P.z)); const v = (d < 1600 ? .88 : Math.max(0, .88 - (d - 1600) / 2600)) * (P.kind === 'area' && !s.at.includes(P) ? .5 : 1); for (let j = s.from; j < s.to; j++) if (v > got[j]) got[j] = v }
        let cover = 0; const area = (P.area + ' ' + P.locality + ' ' + SIDE[P.side]).toLowerCase(), road = P.road.toLowerCase()
        for (let j = 0; j < read.length; j++) { const w = read[j]; if (got[j] < .8) { if (area.includes(w) && w.length > 3) got[j] = Math.max(got[j], .88); else if (P.pin === w) got[j] = .9; else if (own && own.split(' ').includes(w)) got[j] = Math.max(got[j], .86); else if (road && w.length > 3 && road.includes(w)) got[j] = Math.max(got[j], .6) } cover += got[j] * H[j] }
        cover /= all || 1; const wrong = asked.length && own && !asked.some(w => own.split(' ').includes(w)) && !asked.some(w => got[read.indexOf(w)] > .8) ? .2 : 0, full = name ? whole / name : 0; if (cover < .5 || full < .12) continue
        const root = home.length && cover > .8 && !wrong && own && asked.some(w => own.split(' ').includes(w)) && home.some(h => Math.hypot(h.x - P.x, h.z - P.z) < 700) ? .7 : 0
        const score = root + cover * 1.5 + full * .5 + lead + is - wrong - r * .02 - this.alias[e] * .03 + (FIRST[P.kind] ?? 0) * (.3 + .7 * full) + (P.rank ?? 0) * .035 * full + (cover > .97 && full > .97 ? .26 : 0) + (P.kind === 'station' && read.length > 1 && read.includes('station') ? .3 : 0) + .15 * Math.exp(-far / 2500) + .12 * Math.exp(-far / 14000)
        const old = top.get(i); if (!old || score > old.score) top.set(i, { score, cover, full })
      }
    }
    const l = [...top].sort((a, b) => b[1].score - a[1].score).slice(0, n * 4 + 8), best = l[0]?.[1].cover ?? 0, keep = this.pick(l.filter(q => q[1].cover > best - .4).map(q => this.places[q[0]]), n), at = new Map(l.map(q => [this.places[q[0]], q[1]])); return keep.map(p => ({ p, ...at.get(p)! }))
  }
  /** The named place closest to a point, among those that pass a test. */
  closest(x: number, z: number, reach: number, ok: (p: Place) => boolean = () => true) {
    let best: Place | null = null, d = reach; const R = Math.ceil(reach / CELL), a = Math.floor(x / CELL), b = Math.floor(z / CELL)
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const k of this.grid.get(a + i + ',' + (b + j)) ?? []) { const p = this.places[k], e = Math.hypot(p.x - x, p.z - z); if (e < d && ok(p)) { d = e; best = p } }
    return best ? { p: best as Place, d } : null
  }
  /** The named road at a point. A road that is known by one point only counts close to it. dir: only roads that run that way. */
  roadAt(x: number, z: number, reach = 45, dir?: [number, number]) {
    let best = '', d = reach; for (const [name, , , p] of this.d.roads) for (let i = 0; i < Math.max(1, p.length - 1); i++) { const b = p[i + 1] ?? p[i]; if (Math.min(Math.abs(p[i][0] - x), Math.abs(b[0] - x)) > 1500) continue; const e = segment(x, z, p[i], b); if (e >= d) continue; if (dir && b !== p[i]) { const dx = b[0] - p[i][0], dz = b[1] - p[i][1]; if (Math.abs(dx * dir[0] + dz * dir[1]) < .86 * Math.hypot(dx, dz)) continue } d = e; best = name } return best
  }
  /** What to call a point that has no name of its own. Never a made-up number: only what is near it. */
  spot(x: number, z: number): Place {
    const road = this.roadAt(x, z), n = this.closest(x, z, 260), near = n?.p ?? this.closest(x, z, 900, p => !!p.area)?.p, [band, s] = near ? ['', 0] : this.band(x, z), area = near?.area || band, side = near ? near.side : s, locality = near?.locality ?? ''
    return { name: n ? `Near ${n.p.name}` : road ? `On ${road}` : locality || (area ? `${area}${side ? ' ' + SIDE[side] : ''}` : 'A place in Mumbai'), kind: 'spot', x, z, area, side, locality, road, pin: n && n.d < 60 ? n.p.pin : '', no: '', city: near?.city }
  }
}
const closest = (l: Place[], x: number, z: number) => l.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)
const CITY: Record<string, string> = { 'Mira Road': 'Mira Bhayandar', Bhayandar: 'Mira Bhayandar', Naigaon: 'Vasai Virar', 'Vasai Road': 'Vasai Virar', Nallasopara: 'Vasai Virar', Virar: 'Vasai Virar', Andheri: 'Mumbai', Jogeshwari: 'Mumbai', 'Ram Mandir': 'Mumbai', Goregaon: 'Mumbai', Malad: 'Mumbai', Kandivali: 'Mumbai', Borivali: 'Mumbai', Dahisar: 'Mumbai' }
/** The address without the name: road, locality, area East or West, city and PIN, as far as they are known. */
export function address(p: Place) {
  const area = p.area && `${p.area}${p.side ? ' ' + SIDE[p.side] : ''}`, base = p.area || p.name.replace(/ (East|West|Station)$/, ''), parts = [[p.no, p.road].filter(Boolean).join(' '), p.locality, area, p.city ?? CITY[base] ?? '']
  return parts.filter((q, i) => q && q !== p.name && parts.indexOf(q) === i).join(', ') + (p.pin ? ` ${p.pin}` : '')
}
