import { filesFrom, grab } from './files'
import { spoken } from './lingo'
import type { Shot } from './camera/director'
import type { Seat } from './scene/aboard'
import { create } from 'zustand'
import { taken } from './ahead'
import { clock, part } from './arrive'
import { whole, type Self } from './me'
import { late, unpack, type Row } from './scene/timetable'

export type Act = {
  kind: string; path?: [number, number][]; speed?: number; t0: number; until: number; label: string; place?: string
  x: number; z: number; face: number; pose?: string; anim?: string | null; with?: string | null
  /** On a train: the line, which run of it, and the place in the train. None of the three on the metro and on stairs. */
  ride?: { line: string; k: number; off: number; /** On metro line 1: its way, the second of the day when the train began, the car and the door; `a` is the mark on the platform. */ metro?: [number, number, number, number]; a?: [number, number]; /** On stairs: points with their heights. */ steps?: [number, number, number][]; /** On a ferry: its way, which boat of the day, the seat; `a` is where they stood on the landing stage. */ ferry?: [string, number, number]; /** In the line before Siddhivinayak: the ticket, counted from the opening of the day. */ queue?: number }; /** The height of a platform above the street. */ up?: number
  /** What comes after this, in plain words. */
  next?: string[]
  /** Stops at red lights on the way: [metres from the start, seconds]. */
  waits?: [number, number][]
  /** The road that his bus comes along to the stop. */
  lead?: [number, number][]
  /** Upstairs in a building, or -1 below it. Without it: on the ground. */
  floor?: number
  /** Not on foot: in a rickshaw or an ambulance. */
  by?: 'auto' | /** A taxi in the suburbs, where rickshaws go too. */ 'cab' | 'bus' | 'bike' | 'car' | 'ambulance'
}
export type Look = Record<string, any>
export type Agent = {
  id: string; name: string; sentence: string; title?: string; look: Look; gait: Record<string, number>; house: Record<string, any>; home: number
  job: string; dream: string; backstory: string; traits: string[]; mood: string; /** What made them feel so. */ why?: string; act: Act; resident: boolean; ai: boolean | 'practice'; skills: string[]; born: number; homeless?: boolean; stopped?: boolean
  certs?: string[]; flat?: object | null; family?: Family
  say?: { text: string; at: number; ai: boolean; to?: string }
}
/** born and age: a child is three when it comes and a year older every day of the city. */
export type Family = { partner: string | null; kids: { name: string; born: number; seed: number }[] } | null
/** Something that is on in the city. All times in seconds of the city's clock. */
export type Meeting = { id: string; text: string; name: string; kind: string; at: number; until: number; place: string; /** The name of the ground. */ where?: string; x: number; z: number; by: string | null; price: number; guests: string[]; /** Of a match: those who play. The others watch. */ players?: string[] }
/** t: the second of the city's clock at which this was sent. ac: id, call sign, type, latitude, longitude, height in m, metres a second, track in degrees, climb in m/s, seconds since the aircraft was heard. */
export type Planes = { t: number; ac: [string, string, string, number, number, number, number, number, number, number][] }
export type Festival = { id: string; name: string; from: number; until: number } | null
export type Thing = {
  id: string; kind: string; name: string; owner: string | null; maker: string; text: string; color: string; x: number; z: number; face: number
  item: string; price: number; stock: number; members: string[]; area?: string; level?: number
}
export type Site = { x: number; z: number; face: number; door: [number, number]; area: string }
/** corr: the railway it runs on, W Western, C Central, H Harbour and so on (LINE in scene/tracks.ts). */
export type Line = { id: string; name: string; corr?: string; /** Of a branch: see timetable.ts. */ whose?: string; ahead?: number; way: 1 | -1; track: number; off: number; stops: [string, number, number, number, number, number][]
  /** From the server: its track in `rows`, the first and the last stop there, and its starts in a town day. The rest is filled in by scene/timetable.ts. */
  row?: number; a?: number; b?: number; runs?: number[]
  /** The runs that go on as trains of another line at the end of this one, or came as such to its first stop; and whether all of them did (the branch to Badlapur). */ on?: number[]; joined?: number }
export type Area = { id: string; name: string; x: number; corr?: string; ang?: number; platform: { x: number; z: number; name: string } }
export type Layout = {
  places: Record<string, { name: string; x: number; z: number; w: number; d: number; face: number; style: string; area: string; /** A restaurant, cafe or shop in a street: its letter in scene/units.ts. Who is there is inside. */ trade?: string; board?: [number, number, number]; cart?: [number, number, number]; /** What can be entered: how far it reaches, its walls and its doors. A shop in it names it in `inside`. */ r?: number; outline?: number[]; doors?: [number, number, number, number][]; inside?: string; /** Which floor of a mall this is or lies on, and where its moving stairs begin: x, z, direction. */ floor?: number; lifts?: [number, number, number][] }>
  homes: Site[]; plots: Site[]; nooks: Site[]
  areas: Area[]; seats: [number, number, number][]; rules: [string, string][]
  trains: { period: number; lines: Line[]; rows?: Row[]; changes?: [string, string, number][] }
  /** The real map: its version, and which tiles there are. */
  /** Where the heavy files lie in the bucket of the owner, if there is one (files.ts). */ files?: Record<string, string>
  city: { v: string; tile: number; x0: number; x1: number; z0: number; z1: number; has: string; /** The version of the rooms that one can go into. */ inside?: string; /** Open grounds for events: x, z, free metres round it. */ grounds?: [number, number, number][] }
  minute: number; startHour: number; local: boolean
}
/** Where somebody is, or is going to if they are on the way. */
export const spotOf = (a: Agent): [number, number] => a.act.path?.[a.act.path.length - 1] ?? [a.act.x, a.act.z]
/** Auto-rickshaws may not drive in the old city, south of Mahim and Sion: there are only taxis. */
export const onlyTaxis = (x: number, z: number) => x > -19300 && z > -7500
/** The area whose station is the closest one to a point. */
export const areaAt = (l: Layout, x: number, z: number) => l.areas.reduce((p, q) => (Math.hypot(q.x - x, q.platform.z - z) < Math.hypot(p.x - x, p.platform.z - z) ? q : p))
export type Me = { name: string; admin: boolean; limits: Limits; used: Used; agents: string[]; room: number }
export type Limits = { max_calls: number; max_tokens: number; max_usd: number }
export type Used = { calls: number; tokens: number; usd: number }
export type News = { t: number; text: string; agent?: string }

type Ev = { t: number; type: string; agent?: string; data: any }
export type Tape = { start: number; end: number; before?: boolean; at: number; who: string; base: Ev[]; events: Ev[] }
/** The server keeps other floors on the same plane, a thousand kilometres to the north for each, and the ninth for the one below the ground (layout.py). Here they come back over the house, with their number. */
const STOREY = 1e6
export function settle(act: Act): Act { const n = Math.round(-act.x / STOREY); if (!n) return act; const up = (x: number) => Math.round((x + n * STOREY) * 100) / 100; return { ...act, x: up(act.x), floor: n === 9 ? -1 : n, ...(act.path ? { path: act.path.map(p => [up(p[0]), p[1]] as [number, number]) } : {}) } }
/** The live world. It changes many times a second, so React only watches the counters in the store. */
/** Something that has gone wrong in a part of the city (trouble.py). */
export type Woe = { id: string; kind: 'flood' | 'local' | 'power' | 'taps' | 'fire'; area: string; /** The railway line, for packed trains. */ line?: string; name: string; x: number; z: number; at: number; until: number; text: string }
export const world = { agents: new Map<string, Agent>(), things: new Map<string, Thing>(), meetings: new Map<string, Meeting>(), festival: null as Festival, troubles: new Map<string, Woe>(), offset: 0, paused: false, pausedAt: 0, /** Real aircraft over the city, as the server heard of them last. */ planes: null as Planes | null }

export type Air = { much: number; temp: number; wind: number } | null
type Store = {
  /** True once the first streets stand, so that nobody sees the city half built. */
  ready: boolean; status: 'loading' | 'live' | 'lost' | 'full'; layout: Layout | null; people: number; built: number; events: number; news: News[]; weather: string; /** The real weather of Mumbai now, when the server knows it: strength 0 to 1, degrees, metres per second. */ air: Air; viewers: number; paused: boolean
  /** The area the camera looks at. */
  here: string
  /** Counts the cuts of the camera to another part of the city. */
  cuts: number
  /** Ids of the areas that are loaded, separated by spaces. */
  near: string; story: string | null; sel: string | null; follow: boolean; me: Me | null; mine: number; dialog: null | 'signin' | 'add' | 'keys' | 'people' | 'settings' | 'rules' | 'about' | 'line' | 'inside' | 'board' | 'paper' | 'self' | 'life' | 'learn' | 'firm' | 'mate' | 'folk' | 'card' | 'bank' | 'atm' | 'hire' | 'exam' | 'houses' | 'phone' | 'mission' | 'court' | 'jail' | 'contest' | 'cricket' | 'shares' | 'mayor' | 'family' | 'prices' | 'buy' | 'vehicles' | 'wear' | 'players'; /** The morning paper: its day and its largest headline. */ paper: { day: number; head: string } | null; mineOpen: boolean; tab: string; /** The list of events is open at the side. */ eventsOpen: boolean
  /** The home or the mall that the camera looks into, else null: then the city is drawn. */ room: string | null
  /** The vehicle that the viewer rides in, seen from inside. */ aboard: Seat | null
  /** The viewer goes through the city on his own feet (scene/foot.ts). */ walk: boolean
  /** The viewer's own character, if he has made one (me.ts). It belongs to his login, and the server keeps it. */ self: Self | null
  /** What he wanted when he was asked to sign in: to play. */ then: '' | 'play'
  /** Where he was when he stopped playing. */ last: [number, number] | null
  /** How many people play in the city now. */ players: number
  /** A moment of the past that is being watched instead of the live city. */
  replay: Tape | null; still: boolean
  /** The camera that finds by itself what is worth watching. */
  director: Shot | null
  /** What the viewer has chosen. */ quality: 'auto' | Rank; /** The three ways the city is built. */ level: 'low' | 'medium' | 'high'; /** -1: low with much left out (ultra low), 1: high with more of everything (max high). */ trim: -1 | 0 | 1; toast: string; sound: boolean; recording: boolean
  /** The picture is slow even at its lightest: the flat map is offered. */
  slow: boolean
}
/** The five qualities, from the lightest on. Max is never picked by the page itself. */
export const RANKS = ['ultra', 'low', 'medium', 'high', 'max'] as const
export type Rank = typeof RANKS[number]
export const RANK_NAMES: Record<Rank, string> = { ultra: 'Ultra Low', low: 'Low', medium: 'Medium', high: 'High', max: 'Max High' }
export const split = (r: Rank): Pick<Store, 'level' | 'trim'> => r === 'ultra' ? { level: 'low', trim: -1 } : r === 'max' ? { level: 'high', trim: 1 } : { level: r, trim: 0 }
export const rankOf = (s: Pick<Store, 'level' | 'trim'>): Rank => s.trim < 0 ? 'ultra' : s.trim > 0 ? 'max' : s.level
/** The quality that is drawn now. */
export const rank = () => rankOf(get())
/** What a browser has kept from an earlier visit. A word that is not known counts as no choice. */
export const kept = (v: string | null): Store['quality'] => RANKS.find(r => r === v) ?? 'auto'
const saved = kept(localStorage.getItem('quality'))
/** A narrow screen: panels come from below. A phone that lies on its side has them at the side, like wide screens. The same words stand in styles.css. */
const slim = matchMedia('(max-width: 760px) and (min-height: 521px), (max-width: 479px)')
export const small = () => slim.matches
export const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches
/** The name of the graphics chip, if the browser tells it. */
export const chip = (() => { const g = document.createElement('canvas').getContext('webgl'), x = g?.getExtension('WEBGL_debug_renderer_info'), name = g && x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; g?.getExtension('WEBGL_lose_context')?.loseContext(); return name })()
/** Where automatic quality begins. Only a chip that is known to be strong starts high. The small chip inside a processor starts at medium, and whatever is weak, old or not told (Brave gives a false name) starts low. From there the picture finds its own level within seconds (scene/Pace.tsx). */
export function begins(name: string, small: boolean, cores = 8, memory = 8): 'low' | 'medium' | 'high' {
  if (small || cores < 4 || memory < 4 || /SwiftShader|llvmpipe|Basic Render|Mali|Adreno|PowerVR|[^U]HD Graphics|GMA|GeForce (GT |MX|[6-9]\d0|GTX [4-9]\d\d)/i.test(name)) return 'low'
  if (/RTX|GTX 1[0-9]\d\d|Radeon (RX|Pro)|Arc\(?.*[AB]\d{3}|Apple M\d/i.test(name)) return 'high'
  return /Intel.*(UHD|Iris|Arc|Graphics)|Radeon|Apple GPU/i.test(name) ? 'medium' : 'low'
}
const start = () => begins(chip, phone, navigator.hardwareConcurrency, (navigator as { deviceMemory?: number }).deviceMemory)
export const useStore = create<Store>(() => ({
  ready: false, status: 'loading', layout: null, people: 0, built: 0, events: 0, news: [], paper: null, weather: 'clear', air: null, viewers: 0, paused: false, near: '', here: 'churchgate', cuts: 0, mineOpen: false, tab: '', eventsOpen: !phone && localStorage.getItem('events') === '1', story: null, sel: null, follow: false, me: null, mine: 0, dialog: null, replay: null, still: false, director: null, room: null, aboard: null, walk: false, self: null, then: '', last: null, players: 0,
  quality: saved, ...split(saved === 'auto' ? start() : saved), toast: '', sound: false, recording: false, slow: false,
}))
export const set = useStore.setState
export const get = useStore.getState

export const now = () => (world.paused ? world.pausedAt : performance.now() / 1000 + world.offset)
export const townMinutes = () => { const l = get().layout; return l ? l.startHour * 60 + now() / l.minute : 480 }
export const hour = () => (townMinutes() / 60) % 24
/** The name of a day of the city. Its first day was a Monday. The shops, offices and courts go by the same week, only that for them a day ends at four in the morning (scene/real/busy.ts, server day()). */
export const dayName = (day: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][(day % 7 + 7) % 7]
/** Day and time as the page shows them. */
export function clockText(minutes: number) { const m = Math.floor(minutes), day = Math.floor(m / 1440) + 1, two = (n: number) => String(n).padStart(2, '0'); return { day, name: dayName(day), time: `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}` } }

let toastTimer = 0
export function toast(text: string) {
  set({ toast: text }); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => set({ toast: '' }), 4500)
}

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await ((path === '/layout' && taken()) || fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }))
  } catch { throw new Error('No connection to the city. Try again.') }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 401 && get().me) set({ me: null, self: null })
    throw Object.assign(new Error(data.detail || 'Something went wrong.'), { status: r.status })
  }
  return data
}
/** What the server says about a login: the account, and the character that belongs to it. */
export const signed = (r: { user: Me | null; self?: unknown; at?: [number, number] | null }) => set({ me: r.user, self: whole(r.self), last: r.at ?? null })
export async function loadMe() { signed(await api('/me')) }

function sync(t: number) {
  const target = t - performance.now() / 1000, diff = target - world.offset
  world.offset = Math.abs(diff) > 2 ? target : world.offset + diff * .08
}
function apply(e: Ev) {
  const a = e.agent ? world.agents.get(e.agent) : undefined, d = e.data
  switch (e.type) {
    case 'agent_added': world.agents.set(e.agent!, { ...d.agent, act: settle(d.agent.act) }); set(s => ({ people: s.people + 1 })); break
    case 'agent_removed': world.agents.delete(e.agent!); set(s => ({ people: s.people + 1, sel: s.sel === e.agent ? null : s.sel })); break
    case 'walk': if (a) { const p = d.path[d.path.length - 1]; a.act = settle({ ...d, kind: 'walk', t0: e.t, x: p[0], z: p[1], face: 0 }) } break
    case 'act': if (a) a.act = settle({ ...d, t0: e.t }); break
    case 'say': if (a) a.say = { text: spoken(d.text), at: e.t, ai: d.ai, to: d.to }; break
    case 'mood': if (a) { a.mood = d.mood; a.why = d.why ?? '' } break
    case 'job': if (a) { a.job = d.job; a.title = '' } break
    case 'screen': if (a) { a.title = d.title; if (d.title !== d.was) set(s => ({ people: s.people + 1 })) } break
    case 'rank': if (a) { a.title = d.title; set(s => ({ people: s.people + 1 })) } break
    case 'became': if (a) a.traits = d.traits; break
    case 'room': if (a) { a.homeless = d.homeless; set(s => ({ people: s.people + 1 })) } break
    case 'stopped': if (a) { a.stopped = d.stopped; set(s => ({ people: s.people + 1 })) } break
    case 'ai': if (a) { a.ai = d.ai; set(s => ({ people: s.people + 1 })) } break
    case 'skill_learned': if (a && !a.skills.includes(d.id)) a.skills.push(d.id); break
    case 'thing_added': world.things.set(d.thing.id, d.thing); set(s => ({ built: s.built + 1 })); break
    case 'thing_changed': { const x = world.things.get(d.id); if (x) { world.things.set(d.id, { ...x, ...d.set }); set(s => ({ built: s.built + 1 })) } break }
    case 'thing_removed': world.things.delete(d.id); set(s => ({ built: s.built + 1 })); break
    case 'item': for (const [k, n] of [[d.from, -1], [d.to, 1]] as const) { const x = world.things.get(k); if (x) x.stock += n * (d.qty ?? 1) } break
    case 'meeting': world.meetings.set(d.id, { ...d, by: e.agent ?? null, guests: [], players: [] }); set(s => ({ events: s.events + 1 })); break
    case 'guest': { const m = world.meetings.get(d.id); if (m && e.agent) { if (!m.guests.includes(e.agent)) m.guests.push(e.agent); if (d.play && !m.players?.includes(e.agent)) m.players = [...(m.players ?? []), e.agent] } set(s => ({ events: s.events + 1 })); break }
    case 'meeting_over': world.meetings.delete(d.id); set(s => ({ events: s.events + 1 })); break
    case 'trouble': world.troubles.set(d.trouble.id, d.trouble); set(s => ({ events: s.events + 1 })); break
    case 'trouble_over': world.troubles.delete(d.id); set(s => ({ events: s.events + 1 })); break
    case 'late': late.set([...late.list.filter(q => q.id !== d.late.id), ...(d.late.gone ? [] : [d.late])]); set(s => ({ events: s.events + 1 })); break
    case 'festival': world.festival = d.id ? d : null; set(s => ({ events: s.events + 1 })); break
    case 'family': if (a) { a.family = d.family; set(s => ({ people: s.people + 1 })) } break
    case 'home': if (a) { a.home = d.home; set(s => ({ people: s.people + 1 })) } break
    case 'flat': if (a) { a.flat = d.flat; a.home = d.home ?? a.home; set(s => ({ people: s.people + 1 })) } break
    case 'cert': if (a && !a.certs?.includes(d.id)) a.certs = [...(a.certs ?? []), d.id]; break
    case 'news': set(s => ({ news: [...s.news, { t: e.t, text: d.text, agent: e.agent }].slice(-20) })); break
    case 'edition': if (d.paper) set({ paper: d.paper }); break
    case 'weather': set({ weather: d.weather, air: d.temp === undefined ? null : d }); break
    case 'paused': world.pausedAt = e.t; world.paused = d.paused; if (!d.paused) world.offset = e.t - performance.now() / 1000; set({ paused: d.paused }); break
  }
}

let socket: WebSocket | null = null, wait = 800
/** For those who play (play/line.ts): what the server sends them, and a word to it. Nothing is said while there is no connection. */
export const player = { hears: null as ((x: any) => void) | null }
export const say = (x: unknown) => { if (socket?.readyState !== 1) return false; socket.send(JSON.stringify(x)); return true }
export function connect() {
  socket?.close()
  const ws = (socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`))
  const ping = setInterval(() => ws.readyState === 1 && ws.send('.'), 25000)
  ws.onmessage = m => {
    const x = JSON.parse(m.data)
    if (x.w || x.me || x.off || x.hello || x.near !== undefined) player.hears?.(x)
    if (get().replay) { if (x.v) set({ viewers: x.v }); if (x.hello) set({ status: 'live' }); return }
    if (x.hello) {
      wait = 800
      const h = x.hello
      world.agents = new Map((Object.entries(h.agents) as [string, Agent][]).map(([k, a]) => [k, { ...a, act: settle(a.act) }])); world.things = new Map(Object.entries(h.things)); world.meetings = new Map(Object.entries(h.meetings ?? {})); world.festival = h.festival ?? null; world.troubles = new Map(Object.entries(h.troubles ?? {})); late.set(Object.values(h.late ?? {}))
      world.offset = h.t - performance.now() / 1000; world.paused = h.paused; world.pausedAt = h.t
      set(s => ({ status: 'live', people: s.people + 1, built: s.built + 1, events: s.events + 1, news: h.news, paper: h.paper ?? null, weather: h.weather, air: h.air ?? null, paused: h.paused, viewers: x.viewers, players: x.players ?? 0, sel: s.sel && world.agents.has(s.sel) ? s.sel : null }))
      if (moment) watch(...moment)
      part('live'); const l = get().layout; if (l) clock(townMinutes(), l.minute)
    }
    if (x.v) set({ viewers: x.v, players: x.p ?? 0 })
    if (x.now && !world.paused) sync(x.now)
    if (x.e) x.e.forEach(apply)
    if (x.planes) world.planes = x.planes
    if (x.mine) { if (x.mine.includes(get().sel)) set(s => ({ mine: s.mine + 1 })) }
  }
  ws.onclose = e => {
    clearInterval(ping)
    if (socket !== ws) return
    set({ status: e.code === 4008 ? 'full' : 'lost' })
    setTimeout(() => socket === ws && connect(), wait = Math.min(wait * 1.7, 15000))
  }
}
export async function begin() {
  try { const [layout] = await Promise.all([api<Layout>('/layout'), loadMe()]); filesFrom(layout.files); grab(`/city/${layout.city.v}/lines.json`).catch(() => {}) /* on its way while the scene is made */; set({ layout: unpack(layout) }); connect() }
  catch { set({ status: 'lost' }); setTimeout(begin, 3000) }
}

// --- watching the past again ---
// The server sends one small window of its event log. While it plays, live news waits; leaving asks for the live city again.
let next = 0, moment: [string, number] | null = null
/** Puts everyone where they were at a moment of the tape. */
export function seek(t: number) {
  const r = get().replay; if (!r) return
  for (const e of r.events) if (e.type === 'thing_added') world.things.delete(e.data.thing.id)
  const were = new Set(r.base.map(e => e.agent)); for (const [id, a] of world.agents) { a.say = undefined; if (!were.has(id) && !r.events.some(e => e.agent === id && e.t <= t)) a.act = { kind: 'sleep', t0: 0, until: 0, label: '', x: a.act.x, z: a.act.z, floor: a.act.floor, face: 0 } }
  r.base.forEach(apply); next = 0; while (next < r.events.length && r.events[next].t <= t) apply(r.events[next++])
  world.pausedAt = t; world.offset = t - performance.now() / 1000; world.paused = get().still; set(s => ({ built: s.built + 1 }))
}
export function hold(still: boolean) {
  const r = get().replay; if (!r) return
  if (!still && now() >= r.end - .05) { set({ still }); return seek(r.start) }
  if (still) world.pausedAt = now(); else world.offset = world.pausedAt - performance.now() / 1000
  world.paused = still; set({ still })
}
setInterval(() => {
  const r = get().replay; if (!r || world.paused) return
  while (next < r.events.length && r.events[next].t <= now()) apply(r.events[next++])
  if (now() >= r.end) { hold(true); world.pausedAt = r.end }
}, 80)
async function watch(who: string, t: number) {
  moment = null
  try {
    const r = await api<Omit<Tape, 'at' | 'who'>>(`/replay?t=${t}`), known = world.agents.has(who)
    if (location.hash !== `#/moment/${who}/${t}`) return
    if (r.before) { const said = r.events.find(e => e.type === 'say' && e.agent === who); toast(`That was before the city moved to the real map, so it cannot be shown any more.${said ? ` The words are still known: “${said.data.text}”` : ''}`); location.hash = ''; return }
    set({ replay: { ...r, at: t, who: known ? who : '' }, still: false, sel: known ? who : null, follow: known, dialog: null, director: null }); seek(Math.max(r.start, t - 12))
  } catch (e) { toast((e as Error).message); location.hash = '' }
}
/** Opens a moment. It has its own link, so it can be shared. */
export const rewind = (who: string | undefined, t: number) => { location.hash = `#/moment/${who ?? '-'}/${Math.round(t * 10) / 10}` }
export const live = () => { location.hash = '' }
const route = () => {
  set({ story: location.hash.match(/^#\/life\/([a-z0-9]+)$/)?.[1] ?? null })
  const m = location.hash.match(/^#\/moment\/([a-z0-9-]+)\/([0-9.]+)$/); moment = m ? [m[1], +m[2]] : null
  if (moment) { if (get().status === 'live') watch(...moment) } else if (get().replay) { set({ replay: null, still: false, follow: false }); connect() }
}
addEventListener('hashchange', route); route()
/** Whoever plays a character of his own keeps playing while he looks at somebody. */
export const select = (id: string | null) => set(s => ({ sel: id, follow: !!id && !(s.walk && s.self), dialog: null, director: null, tab: '', mineOpen: s.mineOpen && !(phone && id) }))
