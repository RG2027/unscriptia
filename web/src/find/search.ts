// The address search: words to places, and a point on the map to words. Plain functions, no page: server/tests/find.mjs runs them in node.
// The index file is written by tools/city/search.py and cleaned by tidy.py; its format stands there.
export type Index = { v: number; kinds: string[]; areas: Area[]; roads: [string, number, number, [number, number][], string?][]; items: [string, number, number, number, number, number, number, string, string, number?][] }
type Area = [name: string, x: number, z: number, pin: string, pins?: [string, string], city?: string, sides?: ([number, number] | 0)[]]
/** rank: 0 to 9, how well known. side: 0 none, 1 East, 2 West. locality: a smaller part of the area. spot: no name of its own, only what is near. */
export type Place = { name: string; kind: string; x: number; z: number; area: string; side: number; locality: string; road: string; pin: string; no: string; city?: string; rank?: number }
export type Pins = Record<string, [east: string, west: string]>

const SAME: Record<string, string> = { rd: 'road', raod: 'road', stn: 'station', stan: 'station', sta: 'station', w: 'west', e: 'east', apt: 'apartment', apts: 'apartment', appt: 'apartment', apartments: 'apartment', bldg: 'building', bldng: 'building', hosp: 'hospital', hsptl: 'hospital', clg: 'college', sch: 'school', chsl: 'chs', mkt: 'market', ngr: 'nagar', ln: 'lane', hwy: 'highway', rly: 'railway', saint: 'st', hosps: 'hospital', me: '', my: '', nearest: '', closest: '', nearby: '', around: '', here: '', all: '', mandal: 'mandal', centre: 'center', rick: 'rickshaw', cplx: 'complex', soc: 'society', opp: '', nr: '', near: '', behind: '', the: '', of: '', and: '', at: '', in: '', to: '', pin: '', pincode: '', ltd: '' }
/** Words that people type for a kind of place. */
const KIND: Record<string, string> = { station: 'station railway train', area: 'area suburb', road: 'road street', building: 'building', flats: 'flats apartment society building', office: 'office', shop: 'shop store', food: 'food restaurant cafe eat', school: 'school college', hospital: 'hospital clinic doctor', temple: 'temple mandir church mosque', park: 'park garden playground', hotel: 'hotel stay', bank: 'bank', atm: 'atm cash machine', fuel: 'petrol pump fuel cng diesel gas', cinema: 'cinema movie theatre film', police: 'police', chemist: 'chemist pharmacy medical medicine', gym: 'gym fitness', mall: 'mall shopping', bus: 'bus stop stand depot', site: 'construction site', other: '' }
const SORTS = new Set(Object.entries(KIND).filter(([k]) => !['station', 'area', 'road', 'building', 'site', 'office'].includes(k)).flatMap(([, v]) => v.split(' ')))
const FIRST: Record<string, number> = { station: .34, area: .32, road: .16, mall: .08, hospital: .07, park: .07, bus: .06, school: .05, temple: .05, hotel: .04, office: .03, bank: .03, food: .02, shop: .02, atm: 0, fuel: .04, cinema: .05, police: .05, chemist: .01, gym: .01, flats: .02, building: 0, site: 0, other: 0 }

/** The words of a name or a question, all written the same way: "S.V. Rd (W)" is sv road west. */
export function words(s: string) {
  const raw = s.normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/&/g, ' ').split(/[^a-z0-9]+/).filter(Boolean), out: string[] = []
  for (let i = 0; i < raw.length; i++) {
    let j = i; while (j < raw.length && /^[a-z]$/.test(raw[j])) j++
    if (j - i > 1) { const end = /^[we]$/.test(raw[j - 1]) && j === raw.length && j - i > 2 ? j - 1 : j; out.push(raw.slice(i, end).join('')); i = end - 1; continue } // initials with dots or spaces
    const w = SAME[raw[i]] === undefined || (raw[i].length === 1 && !i) ? raw[i] : SAME[raw[i]]; if (w) out.push(w)
  }
  if (out.length > 1 && out[out.length - 1] === 'mumbai') out.pop()
  return out
}
/** Spellings that sound alike get the same letters: Vasai and Wasai, Poonam and Punam, Siddhivinayak and Sidhivinayak. */
const fold = (w: string) => w.replace(/w/g, 'v').replace(/ph/g, 'f').replace(/([stdbkgc])h/g, '$1').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ck/g, 'k').replace(/y$/, 'i').replace(/(.)\1+/g, '$1')
/** Wrong, missing, extra or swapped letters between two words, up to `most`. */
function slips(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return 9
  let p: number[] = [], q = Array.from({ length: b.length + 1 }, (_, i) => i), r: number[]
  for (let i = 1; i <= a.length; i++) { r = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p[j - 2] + 1); r.push(v); if (v < low) low = v } if (low > most) return 9; p = q; q = r }
  return q[b.length]
}
const NAME = 1, ALSO = .95, ADDRESS = .5, SORT = .55
export const SIDE = ['', 'East', 'West']
const segment = (x: number, z: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z) }
const CELL = 250
/** Stations that gave no name to the land around them: in addresses it is called Goregaon or Jogeshwari. */
const ONLY_STATION = new Set(['Ram Mandir'])

export class Finder {
  places: Place[] = []; private vocab: string[] = []; private folded: string[] = []; private ids = new Map<string, number>(); private at: number[] = [0]; private tok: number[] = []; private weight: number[] = []; private size: number[] = []; private grid = new Map<string, number[]>(); private own: number; private areaWords = new Set(['east', 'west', 'road'])
  private d: Index; private pins: Pins; private sideOf: (x: number, z: number) => number
  /** sideOf tells on which side of the railway a point lies. stations: names of the stations; their areas have an East and a West. */
  constructor(d: Index, stations: string[], pins: Pins, sideOf: (x: number, z: number) => number, extra: Place[] = []) {
    this.d = d; this.pins = pins; this.sideOf = sideOf; const has = new Set(stations)
    d.areas.forEach(([full, x, z, pin, both, city, sides]) => {
      const [name, up = ''] = full.split(', ') // a smaller part stands before its area: Versova, Andheri
      words(name).forEach(w => this.areaWords.add(w)); if (ONLY_STATION.has(name)) return
      if (up || !(sides ? sides[0] || sides[1] : has.has(name))) return this.put({ name, kind: 'area', x, z, area: up, side: up && sides ? (sides[0] ? 1 : sides[1] ? 2 : 0) : 0, locality: '', road: '', pin, no: '', city })
      const two = [0, 1].map(i => pins[name]?.[i] || both?.[i] || ''); this.put({ name, kind: 'area', x, z, area: '', side: 0, locality: '', road: '', pin: pin || (two[0] === two[1] ? two[0] : ''), no: '', city })
      for (const s of [1, 2]) { const at = sides?.[s - 1]; if (!sides || at) this.put({ name: `${name} ${SIDE[s]}`, kind: 'area', x: at ? at[0] : x, z: at ? at[1] : z + (s === 2 ? 320 : -320), area: '', side: 0, locality: '', road: '', pin: two[s - 1], no: '', city }) }
    })
    for (const [name, a, side, p, also] of d.roads) { const m = p[p.length >> 1] ?? [0, 0]; this.put({ name, kind: 'road', x: m[0], z: m[1], ...this.part(a, side), road: '', pin: '', no: '' }, also) }
    for (const [name, k, x, z, a, side, road, pin, no, rank] of d.items) { const at = this.part(a, side); if (d.kinds[k] === 'area' && (name === at.area || name === at.locality)) continue; this.put({ name, kind: d.kinds[k] ?? 'other', x, z, ...at, road: d.roads[road]?.[0] ?? '', pin, no, rank }) }
    extra.forEach(p => this.put(p)); this.own = this.places.length
    this.places.forEach((p, i) => { if (p.kind === 'area' || p.kind === 'road') return; const k = Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL), l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]) })
  }
  private stationAreas?: Area[]
  /** The suburbs are longer across the railway than along it: the name of the one at a point, and its side. */
  private band(x: number, z: number): [string, number] {
    const l = this.stationAreas ??= this.d.areas.filter(a => !ONLY_STATION.has(a[0]) && (this.pins[a[0]] || this.d.items.some(i => this.d.kinds[i[1]] === 'station' && i[0] === a[0] + ' Station'))); if (!l.length) return ['', 0]
    const far = (a: Area) => Math.hypot(a[1] - x, (a[2] - z) * .6), best = l.reduce((p, q) => far(q) < far(p) ? q : p); return far(best) < 6000 ? [best[0], this.sideOf(x, z)] : ['', 0]
  }
  private part(a: number, side: number) { const [full = '', , , , , city] = this.d.areas[a] ?? [], [name, up = ''] = full.split(', '); return { area: up || name, side, locality: up && name, city } }
  private id(w: string) { let i = this.ids.get(w); if (i === undefined) { this.ids.set(w, i = this.vocab.length); this.vocab.push(w); this.folded.push(fold(w)) } return i }
  private put(p: Place, also = '') {
    const name = words(p.name), put = (l: string[], w: number) => l.forEach(t => { this.tok.push(this.id(t)); this.weight.push(w) }); this.places.push(p); put(name, NAME); if (p.pin) put([p.pin], p.kind === 'area' ? NAME : ADDRESS)
    if ((p.kind === 'area' || p.kind === 'station') && name.length > 1) put([p.kind === 'station' ? name.slice(0, -1).join('') : name.join('')], ALSO) // miraroad
    if (also) put(words(also), ALSO); if (p.kind === 'area' && name.length > 2) put([name.map(w => w[0]).join('')], ALSO) // B K C
    // Roads are known by their initials: S V Road, W E Highway, J V L R.
    if (p.kind === 'road' && name.length > 2) put([...new Set([name.slice(0, -1).map(w => w[0]).join(''), name.map(w => w[0]).join('')])].filter(w => w.length > 1), ALSO)
    put(words([p.no, p.road, p.locality, p.area, SIDE[p.side]].join(' ')), ADDRESS); put(words(KIND[p.kind] ?? ''), SORT); this.at.push(this.tok.length); this.size.push(name.length || 1)
  }
  /** How well each known word fits a typed one, 0 to 1. The last word may be unfinished. */
  private fits(w: string, last: boolean) {
    const out = new Float32Array(this.vocab.length), f = fold(w), n = w.length, digits = /^\d+$/.test(w), most = digits || n < 4 ? 0 : n < 8 ? 1 : 2; let best = 0
    for (let i = 0; i < out.length; i++) {
      const t = this.vocab[i]; let s = 0
      if (t === w) s = 1
      else if (t.startsWith(w)) s = (last || n > 3 ? .74 : .3) + .2 * n / t.length
      else if (!digits && n > 2 && this.folded[i] === f) s = .9
      else if (most && t.length > 3) { const e = slips(w, t, most); if (e <= most) s = .74 - .13 * e - (t[0] !== w[0] ? .1 : 0); else if (n > 3 && this.folded[i].startsWith(f)) s = .62; else if (last && n > 4 && t.length > n && t[0] === w[0]) { const e2 = slips(w, t.slice(0, n), 1); if (e2 <= 1) s = .5 } }
      out[i] = s; if (s > best) best = s
    }
    return { s: out, best }
  }
  /** The ways to read what was typed: as it is, with two words as one (jogesh wari), or one word as two (maladwest). */
  private readings(q: string[]) {
    const bad = q.map((w, i) => this.fits(w, i === q.length - 1).best < .74), out = [q]
    for (let i = 0; i + 1 < q.length; i++) if (bad[i] || bad[i + 1]) out.push([...q.slice(0, i), q[i] + q[i + 1], ...q.slice(i + 2)])
    q.forEach((w, i) => { if (bad[i] && w.length > 5) for (let k = w.length - 2; k > 1; k--) { const a = SAME[w.slice(0, k)] || w.slice(0, k), b = SAME[w.slice(k)] || w.slice(k); if (this.ids.has(a) && (this.ids.has(b) || (b.length > 2 && this.vocab.some(t => t.startsWith(b))))) { out.push([...q.slice(0, i), a, b, ...q.slice(i + 1)]); break } } })
    return out.slice(0, 5)
  }
  /** x and z: where the person looks. Kinds of places (hospital, bank malad west, food near andheri station) are ranked by how near and how well known they are, everything else by its name. */
  search(text: string, x: number, z: number, n = 12): Place[] {
    text = text.slice(0, 120).replace(/\bpolice (station|stn|chowki?)s?\b/i, 'police'); const sorts = (l: string[]) => l.length > 0 && l.every(w => SORTS.has(w)), one = (l: string[]) => l.map(w => !SORTS.has(w) && w.endsWith('s') && SORTS.has(w.slice(0, -1)) ? w.slice(0, -1) : w)
    const by = text.match(/^(.+?)\s+(?:near|nearby|in|at|around|close to|next to)\s+(.+)$/i), kind = by && one(words(by[1])), q = by && kind && sorts(kind) ? kind : one(words(text)).slice(0, 8); if (!q.length) return []
    const plain = q.some(w => SORTS.has(w)) && q.every(w => SORTS.has(w) || this.areaWords.has(w)), where = !plain ? '' : by && q === kind ? words(by[2]).join(' ') : q.filter(w => !SORTS.has(w)).join(' ')
    let wide = 1500, inside: Place | null = null; if (where) { const c = this.search(where, x, z, 1)[0]; if (c) { x = c.x; z = c.z; if (c.kind === 'area') { inside = c; wide = 2500 } else wide = 700 } }
    const what = plain ? q.filter(w => SORTS.has(w)) : q, top = new Map<number, number>(), cache = new Map<string, Float32Array>()
    for (const [r, read] of this.readings(what).entries()) {
      const F = read.map((w, i) => { const k = w + (i === read.length - 1); let f = cache.get(k); if (!f) cache.set(k, f = this.fits(w, i === read.length - 1).s); return f }), spare = read.length > 1 && !plain ? 1 : 0, local = read.map(w => this.areaWords.has(w) && w !== 'road'), sort = read.map(w => SORTS.has(w)), road = read.includes('road'), pin = /^\d{4,6}$/.test(read[0]) && read.length === 1
      for (let p = 0; p < this.own; p++) {
        let sum = 0, named = 0, kinds = 0, miss = 0, whole = false; const a = this.at[p], b = this.at[p + 1]
        for (let j = 0; j < F.length; j++) {
          const f = F[j]; let s = 0, w = 0, of = 0; for (let k = a; k < b; k++) { const v = f[this.tok[k]] * this.weight[k]; if (v > s) { s = v; w = this.weight[k] } if (v && this.weight[k] === SORT) of = v }
          if (plain) { if (of < .4) { miss = 9; break } kinds += s; sum += s; continue }
          if (!s) { if (++miss > spare) break; continue }
          if (w >= ALSO) { named += s; if (w === ALSO && s > .9) whole = true } else if (w === ADDRESS && local[j]) s *= 1.8; if (sort[j] && of > .4) kinds += of; sum += s // the area in the address counts like a name; a mall that is a mall counts more
        }
        if (miss > spare || (!named && !kinds) || (miss && named < .7)) continue
        const P = this.places[p], far = Math.hypot(P.x - x, P.z - z), known = (P.rank ?? 0) * .025
        const score = plain ? sum / F.length * .5 + known * 1.6 * Math.exp(-far / 6000) + (inside && P.area !== inside.area && !inside.name.startsWith(P.area) && P.locality !== inside.name ? -.5 : 0) + (inside && / (East|West)$/.test(inside.name) && !inside.name.endsWith(SIDE[P.side] || '-') ? -.4 : 0) + 2 * Math.exp(-far / wide) + 1.4 * Math.exp(-far / 6000)
          : sum / F.length - miss * .3 - r * .04 + (whole ? 1 : Math.min(1, named / this.size[p])) * .3 + FIRST[P.kind] * (named ? 1 : .2) + known + (kinds && named > .7 ? .08 : 0) + (road && P.kind === 'road' ? .12 : 0) + (pin && P.kind === 'area' && !P.area ? .25 : 0) + (named ? .12 * Math.exp(-far / 2500) : 0)
        if (score > (top.get(p) ?? .3)) top.set(p, score)
      }
    }
    const out: Place[] = []; for (const [i] of [...top].sort((a, b) => b[1] - a[1])) { const p = this.places[i]; if (out.some(o => o.name.toLowerCase() === p.name.toLowerCase() && Math.hypot(o.x - p.x, o.z - p.z) < 120)) continue; out.push(p); if (out.length >= n) break } return out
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
const CITY: Record<string, string> = { 'Mira Road': 'Mira Bhayandar', Bhayandar: 'Mira Bhayandar', Naigaon: 'Vasai Virar', 'Vasai Road': 'Vasai Virar', Nallasopara: 'Vasai Virar', Virar: 'Vasai Virar', Andheri: 'Mumbai', Jogeshwari: 'Mumbai', 'Ram Mandir': 'Mumbai', Goregaon: 'Mumbai', Malad: 'Mumbai', Kandivali: 'Mumbai', Borivali: 'Mumbai', Dahisar: 'Mumbai' }
/** The address without the name: road, locality, area East or West, city and PIN, as far as they are known. */
export function address(p: Place) {
  const area = p.area && `${p.area}${p.side ? ' ' + SIDE[p.side] : ''}`, base = p.area || p.name.replace(/ (East|West|Station)$/, ''), parts = [[p.no, p.road].filter(Boolean).join(' '), p.locality, area, p.city ?? CITY[base] ?? '']
  return parts.filter((q, i) => q && q !== p.name && parts.indexOf(q) === i).join(', ') + (p.pin ? ` ${p.pin}` : '')
}
