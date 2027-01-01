import { create } from 'zustand'
import { api, areaAt, get, now as clock, phone, set, toast, world } from '../net'
import { rs } from '../rupees'
import { whereIs } from '../where'
import { aboard } from '../scene/aboard'
import { ME, wheel } from '../scene/drive'
import { foot, space } from '../scene/foot'
import { act, bench, hands } from '../scene/play'
import { fare, townHour } from '../scene/road'
import { byDoor, indoors, roomOf, type Room } from '../scene/rooms'
import { born, collapse, DOCTOR, doctor, earn, eat, fed, FINE, hears, LESSON, learn, live, note, owe, plate, SHIFT, sleep, tired, warning, weak, whole, work, type Booked, type Life } from './life'
import { stationFloor } from '../scene/rails'
import { murk, night, wet } from '../scene/weather'
import { more, SAYS, sells, weathers, word, type Sky } from './sky'
import { leaves, month, moves, settles } from './bills'
import { isHome, NAMES, price, sort, whole as things, type Good } from './goods'
import { fee, FIRMS, full, handed, LEVELS, meant, seconds, trade, TRADES, wholeFirm, type Firm, type Parcel } from './firm'
import { boardHere, boards, houseAt, opening, useJobs } from './jobs'
import { company as company_, nearest as person, own, stand, trade as buys, helped, greet, useFolk, wire, type Answer } from './folk'
import { useBank, type Bank } from './purse'
import { enter, mine, news, quit } from './line'
import { DEGREES, enrols, isTalk, paper, result, type Paper } from './school'
import { BRING, brings, drives, hires, ownOffers, takeOwn } from './own'
import type { Guest, Own } from './wheel'
import { hears as hears_, usePhone, type Contact, type Told as Heard } from './phone'
import { hears as contends, useContest, type Told as Contest } from './contest'
import { costs } from './economy'
import { today } from './prices'
import { doctorAt, holds, lessonAt, renown, RIDES } from './fame'
import { grows, insures, trains } from './body'
import { kin, ours } from './family'
import { prices } from './shares'
import { hears as lawful, into, sits, useLaw, type Told as Lawful } from './law'
import { hears as tells, NEAR, open as opens, PERSON, spot as spotOf, useMission, wants, type Told as Quest } from './mission'
import { others } from './others'
import { beside, company, follow, leave as alone } from './together'
import { goal as errand, HELLO, nearest, offers, ticket, type Data, type Here, type Offer, type Post } from './offers'

// The life of the viewer's own character, while he plays it: the clock of hunger and sleep, and what he can do where he stands. The browser plays it on and hands it to the server about once a minute, which keeps it
// for the login. Whatever passes between players, money and the business, is done there, and comes back from there.
type Busy = { what: 'work' | 'learn'; text: string; from: number; until: number; hands: string; done: () => void; x: number; z: number; room: string | null }
type Now = { life: Life; /** Is it his life that is here, or has it still to come from the server? */ on: '' | 'asks' | 'yes'; data: Data | null; offers: Offer[]; busy: Busy | null; /** The screen goes dark, with a line on it. */ dark: string; /** Where he wants to go: an arrow points there. */ goal: { name: string; x: number; z: number; /** One of the people, who walks on while he is looked for. */ who?: string } | null; /** What he carries for somebody. */ parcel: Parcel | null; /** Who sits behind him in his rickshaw. */ guest: Guest | null
  /** Another player who stands beside him, and the one with whom he goes along. */ mate: string; along: string; /** Somebody wants to share a business with him. */ ask: { firm: string; kind: string; who: string } | null }
export const useNow = create<Now>(() => ({ life: born(), on: '', data: null, offers: [], busy: null, dark: '', goal: null, parcel: null, guest: null, mate: '', along: '', ask: null }))
export const N = useNow.getState
const put = useNow.setState
/** Is he in the city as himself? Whoever only looks around has no life to lose. */
export const playing = (s = get()) => s.walk && !!s.self && !!s.me && !s.replay
/** A step that matters: it reaches the server within some seconds. */
let soon = 0
const save = (life: Life) => { put({ life }); soon ||= performance.now() + 4000 }
type Told = { life?: unknown; news?: Booked[]; firms?: unknown[]; /** How often he has worked in the business of somebody else. */ jobs?: Record<string, number>; ask?: Now['ask']; /** Whom of the people he knows, and how well. */ ties?: Record<string, number>; /** His accounts, and a line about them. */ bank?: Bank; say?: string; phone?: Heard; goods?: unknown; mission?: Quest; law?: Lawful; contest?: Contest } & Parameters<typeof prices>[0] & Parameters<typeof renown>[0] & Parameters<typeof kin>[0] & Parameters<typeof costs>[0] & Answer
/** What he owns (goods.ts), as the server last told. */
export const useGoods = create<{ g: Good[] }>(() => ({ g: [] }))
/** Which of his businesses he looked after last. */
let chosen = ''
/** What the server says of his life. Money that it has booked comes in once, however often it is heard of. */
function told_(r: Told) {
  let { life } = N(); if (r.life) { life = { ...whole(r.life) ?? born(), firm: life.firm, firms: life.firms }; toast('The city keeps its own books, and they said something else. You go on from there.') }
  const was = life; if (r.news) life = hears(life, r.news); const firms = r.firms ? r.firms.map(wholeFirm).filter(f => !!f) : life.firms; put({ life: { ...life, firms, firm: meant(firms, foot.x, foot.z, chosen) } }); if (r.jobs) useJobs.setState(s => ({ shifts: { ...s.shifts, ...r.jobs } })); if (life !== was) soon ||= performance.now() + 4000
  if (r.bank) useBank.setState({ b: r.bank }); if (r.goods) useGoods.setState({ g: things(r.goods) }); if (r.phone) hears_(r.phone, (name, x, z) => put({ goal: { name, x, z } }))
  if (r.mission) tells(r.mission); if (r.contest) contends(r.contest); prices(r); renown(r); kin(r); costs(r); if (r.law && lawful(r.law)) set({ dialog: 'court' })
  if (r.ties) useFolk.setState({ ties: r.ties }); if (r.goal) put({ goal: r.goal }); if (r.got?.food) put({ life: fed(N().life, r.got.food) })
  if (r.ask) put({ ask: r.ask }); return life !== was ? life.lines.at(-1)! : null
}
news.me = (r: Told) => { const l = told_(r); if (r.bank && r.say) toast(r.say); else if (l) toast(l.n ? `${l.text} ${l.n > 0 ? '+' : ''}${rs(l.n)}` : l.text) }
news.off = () => put({ on: '' })
let row: Promise<unknown> = Promise.resolve()
const bag = (more = {}) => { const at = foot.on && (!get().aboard || wheel.on) ? [Math.round(foot.x), Math.round(foot.z)] as [number, number] : N().life.at; if (at) set({ last: at }); return { ...more, key: mine.key, life: { ...N().life, firm: undefined, firms: undefined, at } } }
/** Hands his life to the server, with a wish if he has one. One after the other, so that no answer comes twice. False if it did not go, and why is said. */
export function ask(path: 'save' | 'give' | 'firm' | 'folk' | 'bank' | 'phone' | 'goods' | 'mission' | 'law' | 'contest' | 'shares' | 'fame' | 'family' | 'economy', more: object = {}): Promise<Booked | { text: string } | false> {
  const go = async () => {
    if (!mine.key) return false; soon = 0; kept = performance.now()
    try { const r = await api<Told>('/play/' + path, 'POST', bag(more)), line = told_(r); if (path === 'folk') heard = r; return line ?? { text: '' } }
    catch (e) { const why = e as Error & { status?: number }; if (why.status === 409) { quit(); put({ on: '' }); set({ walk: false, dialog: null }); toast(why.message) } else if (path !== 'save') { if (!('quiet' in more)) toast(why.message) } else if (why.status === 401) { quit(); put({ on: '' }) } else soon = performance.now() + 15000; return false }
  }
  const out = row.then(go, go); row = out; return out
}
let heard: Answer = {}
wire.ask = async more => await ask('folk', more) !== false && heard
/** His life comes from the server when he begins to play. */
async function open() {
  put({ on: 'asks' }); await row.catch(() => {})
  try { const r = await api<Told & { key: string; id: string; life: unknown }>('/play/start', 'POST', {}); mine.key = r.key; mine.id = r.id; const l = r.life && Object.keys(r.life).length > 1 ? whole(r.life) : null; put({ life: l ?? { ...born(), got: (r.life as Partial<Life>)?.got ?? 0 }, on: 'yes', busy: null, parcel: null, goal: null, ask: null }); useJobs.setState({ shifts: {} }); told_({ phone: r.phone, mission: r.mission, law: r.law, goods: r.goods ?? [], news: r.news, firms: r.firms ?? [], ties: r.ties ?? {}, bank: r.bank, jobs: r.jobs }); void boards(); told = false; last = kept = performance.now(); enter() }
  catch (e) { toast((e as Error).message); window.setTimeout(() => N().on === 'asks' && put({ on: '' }), 5000) }
}
/** He stops playing: what he has reached is kept. */
export async function leave() { if (N().on !== 'yes') { await row.catch(() => {}); return } alone(); if (wheel.on) { set({ aboard: null }); put({ life: drives(N().life) }) } put({ on: '', offers: [], busy: null, parcel: null, guest: null, goal: null, mate: '', ask: null }); await ask('save'); quit() }
/** The goods, the jobs and the courses: asked for once, when somebody plays. */
let asked = false
export async function load() { if (asked) return; asked = true; try { put({ data: (await import('./errands.json')).default as unknown as Data }) } catch { asked = false } }

const near: { row: Data['places'][number]; name: string }[] = []
/** Where he stands. Rows are looked up within a few steps; a room says for itself what it is. */
/** A home is offered in the street only to whoever could pay it; inside everybody learns what it costs. */
const afford = (n: number, inside: boolean) => inside || N().life.money >= n || (useBank.getState().b?.sav?.n ?? 0) >= n ? n : undefined
/** The police post within some steps, by its name on the map. */
const post = () => { const l = get().layout!.places; let best = '', d = 12; for (const k of posts ??= Object.keys(l).filter(k => k.startsWith('police_') || k.endsWith('_police'))) { const e = Math.hypot(l[k].x - foot.x, l[k].z - foot.z); if (e < d) { d = e; best = k } } return best }
let posts: string[] | null = null
function here(d: Data): Here {
  const l = get().layout!, r = roomOf(get().room), { life } = N(), h = r?.hall, kind = !r ? '' : r.kind === 'mall' ? 'mall' : r.kind === 'home' || h?.what === 'home' ? 'home' : h?.what === 'shop' ? h.trade ?? 'u' : h?.what === 'civic' ? h.civic ?? '' : h?.what ?? '', x = r ? r.x : foot.x, z = r ? r.z : foot.z
  near.length = 0; if (!r || !h) for (const row of d.places) if (Math.abs(row[1] - x) < 15 && Math.abs(row[2] - z) < 15 && l.places[row[0]]) near.push({ row, name: l.places[row[0]].name })
  near.sort((p, q) => Math.hypot(p.row[1] - x, p.row[2] - z) - Math.hypot(q.row[1] - x, q.row[2] - z)); near.length = Math.min(near.length, 3)
  const home: Room | null = kind === 'home' ? r : r ? null : byDoor.home?.(x, z, 9) ?? null, q = life.room, own = !!q && (r ? kind === 'home' : true) && Math.hypot(q.x - (home?.x ?? x), q.z - (home?.z ?? z)) < (home ? 4 : 12), bought = (!r || kind === 'home') && !!isHome(useGoods.getState().g, home?.x ?? x, home?.z ?? z, home ? 4 : 12)
  const job = r || foot.y > .6 ? null : boardHere(), shifts = useJobs.getState().shifts
  return { gate: !r && foot.y < .6 && !!post(), sits: sits() > 0, mine: bought || (!r || kind === 'home') && !!ours(home?.x ?? x, home?.z ?? z), price: home ? afford(price('home', home.x, home.z), !!r) : undefined, ...(job && { job: { id: job.id, kind: job.kind, name: job.name, level: job.level, n: shifts[job.id] ?? 0, open: job.jobs } }), house: houseAt(near.map(q => q.row[0])) ?? undefined, rows: [...near], kind, name: r?.name ?? '', hour: townHour(l, clock()), bench: !r && foot.y < 1.6 && !!bench(), carries: !!N().parcel, firm: life.firm && !r && foot.y < .6 ? Math.hypot(life.firm.x - foot.x, life.firm.z - foot.z) : undefined, mate: others.get(N().mate)?.who.name, ...folk(), counter: kind === 'n' || near.some(q => /_office$/.test(q.row[0])), machine: kind === 'i' || kind === 'n' || near.some(q => /_(station|office)$/.test(q.row[0])), free: life.firms.length < FIRMS && !r && life.money >= 6000 && !taken(...before()) && !space(...before(), foot.yaw + Math.PI, ...STALL), home: home && !own ? home.area || areaAt(l, home.x, home.z).name : '', own }
}
/** Who of the people stands beside him, and whose stall. */
function folk(): Pick<Here, 'folk' | 'stall'> {
  const a = world.agents.get(useFolk.getState().near), t = stand(), f = t ? N().data?.goods.find(g => g[0] === t.item)?.[1] ?? MEALS[t.item] ?? 0 : 0
  return { folk: a && { name: a.name, known: !!useFolk.getState().ties[a.id] || own(a.id), with: a.act.kind === 'along' && a.act.with === mine.id }, stall: t ? { name: t.name, item: t.item, price: t.price, stock: t.stock, food: f } : undefined }
}
/** What the people sell at stalls of their own, as food (layout.FOOD on the server, which has the last word). */
const MEALS: Record<string, number> = { chai: 14, fruit: 26, bhel: 38, 'vada pav': 45 }
/** Half the width and half the depth of a stall, and of a shop. */
const STALL: [number, number] = [1.65, .8], HOUSE: [number, number] = [2.6, 2.1], FULL = 'Another stall stands here already. Go a few steps on.'
/** The spot before his feet, where a stall of his own comes to stand. */
const before = (d = 2.4): [number, number] => [foot.x + Math.sin(foot.yaw) * d, foot.z + Math.cos(foot.yaw) * d]
/** Does a stall of the city, or of somebody who lives here, stand there already? */
const taken = (x: number, z: number, own = '') => N().data?.places.some(r => Math.hypot(r[1] - x, r[2] - z) < 4) || [...world.things.values()].some(t => Math.hypot(t.x - x, t.z - z) < 4) || [...others.values()].some(o => o.firms.some(f => f.id !== own && Math.hypot(f.x - x, f.z - z) < 5)) || useJobs.getState().list.some(f => f.id !== own && Math.hypot(f.x - x, f.z - z) < 5)
/** So that he is seen at it: what his hands do in each trade. */
const HANDS: Record<string, string> = { clerk: 'write', programmer: 'write', writer: 'write', reporter: 'write', teacher: 'write', lawyer: 'write', student: 'write', bookseller: 'write', 'ticket clerk': 'write', gardener: 'water', carpenter: 'hammer', mechanic: 'hammer', worker: 'hammer', sweeper: 'sweep', 'street painter': 'write', washerman: 'knead', 'sweet maker': 'knead' }
const fade = (text: string, then: () => void) => { put({ dark: text }); window.setTimeout(then, 900); window.setTimeout(() => put({ dark: '' }), 3200) }
function start(what: Busy['what'], text: string, seconds: number, hands: string, done: () => void) {
  act('job ' + hands); put({ busy: { what, text, hands, from: performance.now(), until: performance.now() + seconds * 1000, done, x: foot.x, z: foot.z, room: get().room } })
}
/** Does one of the things that are offered. */
export function take(o: Offer) {
  const { life, data } = N(); if (!data || N().busy || N().dark || life.over) return; if (o.no) return toast(o.no)
  if (o.kind === 'eat') { const l = eat(life, o.food![0], -o.n!, o.food![1], o.at ?? ''); if (!l) return toast('Not enough money.'); save(l); act('job eat'); if (foot.act) foot.act.until = performance.now() + 4500 }
  else if (o.kind === 'plate') { save(plate(life, o.at ?? '')); act('job eat'); if (foot.act) foot.act.until = performance.now() + 4500 }
  else if (o.kind === 'work') { const j = o.post as Post, pay = o.n!; start('work', `${j.does[0].toUpperCase()}${j.does.slice(1)}`, SHIFT, HANDS[j.trade] ?? 'serve', () => { const l = work(N().life, j.trade, pay, o.at ?? ''); save(l); toast(`The shift is over: ${rs(pay)}.`) }) }
  else if (o.id === 'gym') start('learn', 'Training', 20, 'hammer', () => { const l = trains(N().life); if (l) { save(l); toast('That was good. You will last longer.') } })
  else if (o.kind === 'doctor') { const l = doctor(life, doctorAt(DOCTOR)); if (l) { save(l); toast('The doctor has given you medicine. You feel better.') } }
  else if (o.kind === 'rent') { const r = get().room ? roomOf(get().room) : byDoor.home?.(foot.x, foot.z, 9), l = r && moves(life, { x: r.x, z: r.z, area: areaAt(get().layout!, r.x, r.z).name, name: r.name }); if (l) { save(l); toast('This is your home now. Rent and power come once a month, and a month is 40 minutes of play.') } }
  else if (o.kind === 'sleep') { const l = sleep(life, o.bed!); if (!l) return toast('Not enough money.'); if (o.bed === 'bench' && foot.act?.what !== 'sit') act('sit'); fade(`Day ${l.day}`, () => { const q = sleep(N().life, o.bed!); if (q) save(q) }) }
  else if (o.kind === 'hire' || o.kind === 'drive' || o.kind === 'fuel' || o.kind === 'guest') takeOwn(o, data, save)
  else if (o.kind === 'mate') set({ dialog: 'mate' })
  else if (o.id === 'gate') { const at = near.find(q => /_police$|^police_/.test(q.row[0])) ?? null, id = at?.row[0] ?? post(); if (id) visitJail(id) }
  else if (o.id === 'jail') set({ dialog: 'jail' })
  else if (o.id === 'meal') { save(fed(life, 45)); act('job eat'); if (foot.act) foot.act.until = performance.now() + 4500 }
  else if (o.id === 'shift') start('work', 'Mending chairs in the workshop', 41, 'hammer', () => { save(tired(N().life, 'worker')); void law({ do: 'work' }) })
  else if (o.kind === 'bank' || o.kind === 'atm') set({ dialog: o.kind })
  else if (o.kind === 'folk') greet(useFolk.getState().near)
  else if (o.kind === 'trade') { const t = stand(); if (t) void buys(t).then(r => { if (!r) return; toast(`${t.item[0].toUpperCase()}${t.item.slice(1)} from ${t.name}: ${rs(t.price)}.`); if (r.got?.food) { act('job eat'); if (foot.act) foot.act.until = performance.now() + 4500 } else act('namaste') }) }
  else if (o.kind === 'help') { const t = stand(), pay = o.n!; if (t) start('work', `Serving customers at ${t.name}`, SHIFT, 'serve', () => { save(work(N().life, 'shop assistant', pay, t.name)); toast(`The shift is over: ${rs(pay)}.`); void helped(t) }) }
  else if (o.kind === 'job') { const b = boardHere(); if (b) start('work', `Serving customers at ${b.name}`, SHIFT, 'serve', () => void ask('firm', { do: 'work', firm: b.id }).then(l => { if (!l) return; save(tired(N().life, 'shop assistant')); if ('n' in l) toast(`The shift is over: ${rs(l.n!)}.`) })) }
  else if (o.id === 'house') set({ dialog: 'houses' })
  else if (o.kind === 'goods') { if (o.id === 'buy') { const r = get().room ? roomOf(get().room) : byDoor.home?.(foot.x, foot.z, 9); flat.at = !r ? null : { x: r.x, z: r.z, name: r.name, area: areaAt(get().layout!, r.x, r.z).name } } set({ dialog: o.id as 'buy' | 'vehicles' | 'wear' }) }
  else if (o.kind === 'talk') exam.talk(o.post!.trade, o.post!.course, o.at ?? '')
  else if (o.id === 'till') void ask('firm', { do: 'empty', firm: life.firm!.id }).then(l => l && 'n' in l && toast(`${rs(l.n!)} from the till.`))
  else if (o.id === 'serve') act('job serve')
  else if (o.id === 'office') set({ dialog: 'firm' })
  else if (o.id === 'open') { opening.on = true; set({ dialog: 'firm' }) }
  else if (o.kind === 'parcel') {
    const r = errand(data, foot.x, foot.z, Math.random()), p = r && get().layout?.places[r[0]]; if (!r || !p) return toast('Nothing to carry just now.'); const far = Math.hypot(r[1] - foot.x, r[2] - foot.z), all = seconds(far), pay = Math.round(fee(far) * more(sky()) / 10) * 10
    put({ parcel: { to: p.name, x: r[1], z: r[2], pay, all, until: life.age + all }, goal: { name: p.name, x: r[1], z: r[2] } }); toast(`To ${p.name}: ${rs(pay)}, and a quarter more if you are there in time.`)
  }
  else if (o.kind === 'learn') set({ dialog: 'learn' })
}
/** His business: opened in the street before him, looked after, shared and sold. Each step is done by the server; what is in the way here is said at once. */
const his = () => N().life.firm!.id
export const firm = {
  /** Looks after another one of his businesses. */
  choose(id: string) { chosen = id; const { life } = N(), f = life.firms.find(q => q.id === id); if (f) put({ life: { ...life, firm: f } }) },
  /** Do others find work here? */
  jobs(on: boolean) { void ask('firm', { do: 'jobs', on, firm: his() }) },
  async open(kind: string, name: string) { const { life } = N(), [x, z] = before(), no = taken(x, z) ? FULL : space(x, z, foot.yaw + Math.PI, ...STALL); if (no) return toast(no); if (life.money < TRADES[kind].cost) return toast(`That costs ${rs(TRADES[kind].cost)}.`); if (await ask('firm', { do: 'open', kind, name, x, z, face: foot.yaw + Math.PI, area: areaAt(get().layout!, x, z).name })) { set({ dialog: null }); toast(`${N().life.firms.at(-1)?.name} is open. Serve your customers, or hire somebody who does.`) } },
  async grow() { const { life } = N(), f = life.firm!, next = LEVELS[f.level + 1]; if (f.level === 1) { const no = Math.hypot(f.x - foot.x, f.z - foot.z) > 25 ? 'Go there first: a shop needs more room than a stall.' : space(f.x, f.z, f.face, ...HOUSE, true); if (no) return toast(no.startsWith('Go') ? no : 'A shop needs more room than there is here. Move the stall to a wider place first.') } if (await ask('firm', { do: 'grow', firm: f.id })) toast(`${f.name} is ${next.is} now.`) },
  hire(n: number) { void ask('firm', { do: 'hire', n, firm: his() }) },
  async move() { const { life } = N(), f = life.firm!, [x, z] = before(f.level > 1 ? 4 : 2.4), no = taken(x, z, f.id) ? FULL : space(x, z, foot.yaw + Math.PI, ...(f.level > 1 ? HOUSE : STALL)); if (no) return toast(no); if (await ask('firm', { do: 'move', firm: f.id, x, z, face: foot.yaw + Math.PI, area: areaAt(get().layout!, x, z).name })) set({ dialog: null }) },
  async sell() { const l = await ask('firm', { do: 'sell', firm: his() }); if (l) { set({ dialog: null }); if ('n' in l && l.n) toast(`${l.text} ${rs(l.n)}.`) } },
  async share(to: string, name: string) { if (await ask('firm', { do: 'ask', to, firm: his() })) { set({ dialog: null }); toast(`${name} has been asked. The answer is theirs.`) } },
  async answer(yes: boolean) { const q = N().ask; put({ ask: null }); if (q && await ask('firm', { do: yes ? 'join' : 'refuse' }) && yes) toast(`You run ${q.firm} together with ${q.who} now.`) },
  async part(who = '') { if (await ask('firm', who ? { do: 'drop', who, firm: his() } : { do: 'leave', firm: his() }) && !who) set({ dialog: null }) },
}
/** Hands money to another player beside him. */
export async function give(to: string, name: string, n: number) { if (await ask('give', { to, n })) { toast(`You gave ${name} ${rs(n)}.`); act('namaste') } }
/** An interview, or the exam for a degree: the paper that lies before him. */
export const useExam = create<{ p: Paper | null }>(() => ({ p: null }))
export const exam = {
  talk(trade: string, course: string, at: string) { useExam.setState({ p: paper('talk ' + trade, course, at) }); set({ dialog: 'exam' }); act('namaste') },
  sit(degree: string) { const l = enrols(N().life, degree); if (!l) return toast(`That costs ${rs(DEGREES[degree].fee)}.`); save(l); useExam.setState({ p: paper('exam ' + degree, '', '') }); set({ dialog: 'exam' }) },
  say(i: number) { const { p } = useExam.getState(); if (!p || p.said.length >= p.list.length) return; const q = { ...p, said: [...p.said, i] }; useExam.setState({ p: q }); if (q.said.length === q.list.length) save(result(N().life, q)) },
  /** Whoever gets up before the end has not passed. */
  close() { const { p } = useExam.getState(); if (p && p.said.length < p.list.length) { save(result(N().life, { ...p, said: p.said.slice(0, 0) })); toast(isTalk(p) ? 'You left before the end. Come again later.' : 'You left before the end of the exam.') } useExam.setState({ p: null }) },
}
export { BRING }
/** The home that he looks at, while its sheet is open. */
export const flat = { at: null as { x: number; z: number; name: string; area: string } | null }
/** Buying, selling, and having a vehicle brought. The server does the first two. */
export const shop = {
  async buy(k: Good['k'], by: 'cash' | 'bank', more: { tone?: number; x?: number; z?: number; at?: string } = {}) {
    const n = price(k, more.x, more.z); if (!await ask('goods', { do: 'buy', k, n, by, ...more })) return false; const q = useGoods.getState().g.at(-1); if (q?.k !== k) return false
    if (sort(k) === 'vehicle') { const l = brings(N().life, q, true); set({ dialog: null }); if (typeof l === 'string') toast(`It is yours. ${l}`); else { save(l); act('namaste'); toast(`The ${NAMES[k]} is yours. It stands at the road, with a full tank.`) } }
    else if (k === 'home') { save(note(N().life, `Bought a home${more.at ? ` in ${more.at}` : ''}.`)); set({ dialog: null }); toast('The keys are yours. It costs no rent, only its upkeep and the power.') } else toast(`${NAMES[k]}: yours. Put it on under "Your character".`)
    return true
  },
  async sell(q: Good) { if (wheel.on && N().life.ride?.mine === q.i) return toast('Get off first.'); if (!await ask('goods', { do: 'sell', i: q.i })) return; const l = N().life, { [q.i]: _, ...tanks } = l.tanks; save({ ...l, tanks, ride: l.ride?.mine === q.i ? null : l.ride }); toast(`Sold for ${rs(q.back)}.`) },
  bring(q: Good) { const l = brings(N().life, q, false); if (typeof l === 'string') return toast(l); save(l); set({ dialog: null }); toast('It stands at the road, a few steps from you.') },
  home(q: Good) { set({ dialog: null }); put({ goal: { name: 'Home', x: q.x!, z: q.z! } }) },
}
/** His home: the bills of a month, the cooler, and giving the room up. */
let paying = false
export const home = {
  /** One of the bills, out of the pocket or the savings account. */
  async pay(i: number, by: 'cash' | 'bank') {
    const b = N().life.bills[i]; if (!b || paying) return; if (by === 'cash') { const l = settles(N().life, i); if (!l) return toast('Not enough money.'); save(l); return }
    paying = true; const ok = await bank({ do: 'bill', k: b.k, n: b.n }); paying = false; if (!ok) return; const at = N().life.bills.findIndex(q => q.k === b.k && q.due === b.due), l = at < 0 ? null : settles(N().life, at, true); if (l) { save(l); toast(`${b.k === 'rent' ? 'The rent' : 'The power bill'} is paid: ${rs(b.n)} from the savings account.`) }
  },
  cooler(on: boolean) { const { life } = N(); if (life.home) save({ ...life, home: { ...life.home, cooler: on } }) },
  /** The bank pays every bill by itself as soon as it comes, as long as there is money in the account. */
  auto(on: boolean) { const { life } = N(); if (life.home) save({ ...life, home: { ...life.home, auto: on } }) },
  leave() { const l = leaves(N().life); if (l) { save(l); toast('You have given the room up.') } else toast(N().life.bills.length ? 'Pay the bills first.' : 'Not enough money for the last power bill.') },
}
/** A step before the law: a hand in a pocket, a call to the police, a shift in the workshop, bail. */
export const law = (what: { do: string; to?: string; on?: boolean; say?: string; by?: string }) => ask('law', what)
/** Teams, races, lane cricket, the list of the richest. quiet: nothing is said when the server does not agree. */
export const contest = (what: { do: string; way?: string; fee?: number; race?: string; to?: string; name?: string; tone?: number; on?: boolean; off?: number; side?: number; quiet?: boolean }) => ask('contest', what)
/** Takes a health insurance, or ends it. */
export function insure() { const l = insures(N().life); if (l) save(l); else toast(N().life.ill || N().life.cold ? 'Not while you are ill.' : 'Not enough money.') }
/** His tax, and help from the city. */
export const economy = (what: { do: 'look' | 'help' }) => ask('economy', what)
/** Who belongs together, the common purse, children and heirs. */
export const family = (what: { do: string; to?: string; n?: number; on?: boolean; kid?: string }) => ask('family', what)
/** To stand for mayor, and to vote. */
export const fame = (what: { do: 'look' | 'stand' | 'back' | 'vote'; perk?: string; to?: string }) => ask('fame', what)
/** At the share market. */
export const deal = (what: { do: 'look' | 'buy' | 'sell'; h?: string; n?: number; p?: number; by?: string }) => ask('shares', what)
/** What he says to the judge, and whether he pays or sits. */
export async function judge(say: string, by: string) { await law({ do: 'plead', say, by }) }
/** Into the jail behind a police post: to see somebody, or because he has to. */
export function visitJail(id: string) { const r = into(id); if (!r) return; if (get().aboard) set({ aboard: null }); set({ room: r.id, sel: null, follow: false, director: null, dialog: null, aboard: null, walk: true }) }
/** Once in half a second: whoever has to sit is inside, and the gate is shut behind him until his time is over. */
let inside_ = false
function gate(s: ReturnType<typeof get>) {
  const j = useLaw.getState().jail, left = sits(); indoors.locked = left > 0 ? 'The gate is shut until your time is over.' : ''
  if (j && left > 0) { inside_ = true; if (s.room !== 'jail:' + j.at && s.dialog !== 'court' && !N().dark) { if (wheel.on) set({ aboard: null }); put({ goal: null, parcel: null, guest: null }); alone(); visitJail(j.at) } }
  else if (inside_) { inside_ = false; useLaw.setState({ jail: null }); toast('Your time is over. The gate is open.') }
}
/** A step of a mission: to look, to take one, to ask a friend along, to be there. */
export const quest = (what: { do: string; kind?: string; to?: string }) => { if (what.do === 'yes' || what.do === 'no') useMission.setState({ ask: null }); return ask('mission', what) }
const seenAt = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** Where one of the people is now. */
export const whereabouts = (id: string) => { const a = world.agents.get(id); return a ? whereIs(a, clock(), seenAt) : null }
/** Once in half a second: is he where the mission wants him? The server looks for itself, and is asked at most once in some seconds. */
let asks = 0
function there(still: boolean) {
  const m = useMission.getState().on, t = performance.now(); if (!m || !still || t < asks || wants(m, company_().length)) return
  const s = opens(m).find(s => { const p = spotOf(s, whereabouts); return Math.hypot(p.x - foot.x, p.z - foot.z) < (s.who ? PERSON : NEAR) }); if (!s) return
  asks = t + 9000; void quest({ do: 'here' }).then(ok => { if (ok) { asks = performance.now() + 1500; if (s.who || foot.act || wheel.on) return; act(m.kind === 'pictures' ? 'job write' : m.kind === 'bells' ? 'namaste' : 'job serve'); const now = foot as { act: { until: number } | null }; if (now.act) now.act.until = performance.now() + 2200 } })
}
/** Once in half a second: bills that come, and those that the bank pays. */
function bills(life: Life): Life {
  const l = month(life, useGoods.getState().g.filter(q => q.k === 'home').length), sav = useBank.getState().b?.sav?.n ?? 0; if (l.bills !== life.bills || l.room !== life.room) { soon ||= performance.now() + 4000; toast(l.lines.at(-1)!.text) }
  if (l.home?.auto && l.bills.length && !paying && l.bills[0].n <= sav) void home.pay(0, 'bank'); return l
}
/** One lesson of a course, where there is a school. */
export function lesson(id: string) {
  const { life, data } = N(), c = data?.courses[id]; if (!c || N().busy) return; if (life.money < lessonAt(c[3])) return toast('Not enough money.'); if (life.rest < 8) return toast('Too tired to learn. Sleep first.'); set({ dialog: null })
  start('learn', `A lesson of ${c[0].toLowerCase()}`, LESSON, 'write', () => { const l = learn(N().life, id, c[0], c[2], lessonAt(c[3])); if (l) { save(l); toast(l.certs.includes(id) ? `Finished: ${c[0]}. Work in that trade pays better now.` : `Lesson ${l.study[id]} of ${c[2]} is done.`) } })
}
export function stopWork() { if (!N().busy) return; put({ busy: null }); foot.act = null; toast('You left before the end. Nobody pays for half of it.') }
/** Hires a scooter, a rickshaw or a car. */
export const rides = (kind: Own, tone: string) => hires(kind, tone, save)
/** An arrow to the nearest place for a need, or home. */
export function guide(want: 'food' | 'work' | 'doctor' | 'school' | 'bank' | 'police' | 'home' | 'firm' | 'ride' | '') {
  const { data, life } = N(), l = get().layout; set({ dialog: null }); if (!want || !l || !data) return put({ goal: null })
  const r = want === 'home' || want === 'firm' || want === 'ride' ? null : nearest(data, foot.x, foot.z, want === 'food' && life.money < 20 ? 'plate' : want), goal = want === 'ride' ? life.ride && { name: 'Your vehicle', x: life.ride.x, z: life.ride.z } : want === 'firm' ? life.firm && { name: life.firm.name, x: life.firm.x, z: life.firm.z } : want === 'home' ? life.room && { name: 'Home', x: life.room.x, z: life.room.z } : r && { name: l.places[r[0]]?.name ?? 'There', x: r[1], z: r[2] }; put({ goal: goal || null })
}
/** A step with the phone: to ask for a number, to pay, to call and to answer. */
export const dial = (what: object) => ask('phone', what)
/** Rings somebody up with one of the ready sentences. */
export async function call(who: Contact, say: string) { usePhone.setState({ out: { id: who.id, name: who.name, say, answer: '' } }); if (!await dial({ do: 'call', to: who.id, say })) usePhone.setState({ out: null }); else window.setTimeout(() => { const o = usePhone.getState().out; if (o?.id === who.id && o.say === say && !o.answer) { usePhone.setState({ out: null }); toast(`${who.name.split(' ')[0]} does not answer.`) } }, 26000) }
/** A step at the bank. Returns what the server says, or false if it did not go. */
export const bank = (what: object) => ask('bank', what)
const spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** An arrow to one of the people, wherever he goes. */
export function find(id: string) { const a = world.agents.get(id); if (!a) return; const { x, z } = whereIs(a, clock(), spot); set({ dialog: null, sel: null, follow: false }); put({ goal: { name: a.name, x, z, who: id } }) }
/** Begins again, with the same looks. */
export async function anew() {
  const go = () => api<Told & { got: number }>('/play/anew', 'POST', { key: mine.key }); try { const r = await (row = row.then(go, go)) as Told & { got: number }; put({ life: { ...born(), got: r.got }, busy: null, goal: null, parcel: null, dark: '' }); useGoods.setState(s => ({ g: s.g.filter(q => sort(q.k) === 'wear') })); toast(HELLO) } catch (e) { toast((e as Error).message) }
}

let last = 0, kept = 0, told = false; const ride = { kind: '', x: 0, z: 0, n: 0, /** In a rickshaw that another player has hired: one fare for both. */ guest: false }
/** Whoever gets off pays: trains, buses and the metro by the distance, rickshaws and taxis by the meter. */
function fares() {
  const s = get(), at = aboard.on ? aboard.at : null, kind = s.aboard && s.aboard.id !== ME ? s.aboard.kind : ''; if (kind) { if (ride.kind !== kind) { ride.kind = kind; ride.n = 0; ride.guest = s.aboard!.id[0] === '@' && kind !== 'bus' } if (at) { if (ride.n++) far += Math.hypot(at.x - ride.x, at.z - ride.z); ride.x = at.x; ride.z = at.z } return }
  if (!ride.kind) return; const k = ride.kind, n = ride.n && aboard.place !== 'with' && !ride.guest ? ticket(k, far, (cab, m) => fare(cab, m, townHour(s.layout!, clock()))) : 0; ride.kind = ''; far = 0; if (!n) return; if (RIDES.includes(k) && holds('rides')) return toast('A free ride: the mayor has promised it.'); const { life } = N()
  const way = k === 'train' ? 'The local' : k === 'metro' ? 'The metro' : k === 'bus' ? 'The bus' : k === 'ferry' ? 'The ferry' : k === 'auto' ? 'The rickshaw' : k === 'taxi' ? 'The taxi' : 'The back seat of a scooter'
  if (life.money >= n) { save(owe(life, n, `${way}.`)); toast(`${way}: ${rs(n)}.`) } else if (k === 'train' || k === 'metro') { save(owe(life, FINE, 'Caught without a ticket.')); toast(`No money for a ticket, and the checker saw it: a fine of ${rs(FINE)}.`) } else { save(owe(life, n, `${way}.`)); toast(`${way}: ${rs(n)}. What you could not pay is owed.`) }
}
let far = 0, said = ''
/** The weather and the hour as they are for him now. */
export const sky = (): Sky => ({ wet: wet.value, fog: murk.value, night: night(), temp: get().air?.temp ?? 27, hour: townHour(get().layout!, clock()) })
/** What the weather makes of a business now. */
export const custom = (q: Pick<Firm, 'kind' | 'level'>) => sells(q.kind, q.level, get().weather, get().air?.much ?? 1, get().air?.temp ?? 27) * today.level
/** Half a second of his life. */
export function beat() {
  const t = performance.now(), dt = Math.min(1.2, (t - last) / 1000); last = t; const s = get(); if (!playing(s) && !company.going && N().on === 'yes') void leave(); if (!playing(s) || document.hidden || !s.layout) { foot.slow = 1; follow(); if (N().offers.length) put({ offers: [] }); return } if (N().on !== 'yes') { if (!N().on) void open(); return }
  load(); const { data, busy, dark } = N(); let { life } = N(); if (life.over) { foot.slow = .35; if (N().offers.length) put({ offers: [] }); return } if (!told) { told = true; Object.assign((window as unknown as { town?: object }).town ?? {}, { life: useNow, phoneStore: usePhone, law: useLaw, contest: useContest, contestDo: contest, visitJail, quest: () => useMission.getState().on }); if (life.age < 1) toast(HELLO) }
  const now_ = sky(), was_ = life.soak, out = !s.room && (s.aboard ? s.aboard.kind === 'scooter' : !stationFloor(foot.x, foot.z))
  if (!dark && s.dialog !== 'self') life = bills(weathers(grows(live(life, dt, foot.speed > 3.2, foot.act?.what === 'sit'), dt, foot.speed > 3.2 && !s.aboard), now_, { out, bare: !!s.aboard || foot.speed > 3.2 }, dt)); foot.slow = weak(life) ? .6 : 1
  if (life.ill > N().life.ill) toast('You have a fever, and tire quickly. A doctor helps, or two nights in a bed.'); if (N().life.cover && !life.cover) toast('The insurance has ended: there was no money for it.')
  if (life.cold && !N().life.cold) toast('You are wet through, and now you have a cold. You tire quickly until you have slept in a bed or seen a doctor.'); else if (life.soak > 60 && was_ <= 60) toast('You are nearly wet through. Walk under your umbrella, or get under a roof.')
  const air = word(now_); if (air !== said) { said = air; if (air) toast(SAYS[air]) }
  const [key, text] = warning(life); if (key === 'end') { const l = collapse(life); save(l); put({ busy: null, goal: null, parcel: null }); if (l.over) { foot.act = null } else { fade('In hospital', () => {}); toast(l.lines[l.lines.length - 1].text) } return }
  if (key !== life.told) { life = { ...life, told: key }; if (text) toast(text) }
  if (busy) { const gone = busy.room !== s.room || !s.room && Math.hypot(foot.x - busy.x, foot.z - busy.z) > 5; if (gone) stopWork(); else if (t >= busy.until) { put({ busy: null, life }); foot.act = null; busy.done(); life = N().life } else if (!foot.act && foot.speed < .05) act('job ' + busy.hands) }
  let { goal } = N(); if (goal?.who) { const a = world.agents.get(goal.who); if (!a || a.act.kind === 'along' && a.act.with === mine.id) put({ goal: goal = null }); else { const q = whereIs(a, clock(), spot); if (Math.hypot(q.x - goal.x, q.z - goal.z) > 2) put({ goal: goal = { ...goal, x: q.x, z: q.z } }) } }
  life = drives(life); ({ goal } = N())
  if (goal && !N().guest && (!s.aboard || wheel.on) && Math.hypot(goal.x - foot.x, goal.z - foot.z) < (wheel.on ? 20 : goal.who ? 6 : 12)) { put({ goal: null }); if (!N().parcel) toast(goal.name === 'Home' ? 'You are home.' : `Here it is: ${goal.name}.`) }
  gate(s); there(!s.aboard || wheel.on && Math.abs(wheel.v) < 1)
  const { parcel } = N(); if (parcel) { const late = life.age > parcel.until; if ((!s.aboard || wheel.on && Math.abs(wheel.v) < 1) && Math.hypot(parcel.x - foot.x, parcel.z - foot.z) < (wheel.on ? 20 : 12)) { const n = handed(parcel, late); life = earn(life, n, `Carried a parcel to ${parcel.to}.`); put({ parcel: null }); toast(late ? `Too late, so only a half: ${rs(n)}.` : `In time: ${rs(n)}.`) } else if (life.age > parcel.until + parcel.all) { put({ parcel: null, goal: null }); toast('The parcel is so late that nobody wants it any more.') } }
  if (life.firms.length) { const h = townHour(s.layout, clock()), firms = life.firms.map(q => { const was = full(q), f = trade(q, dt, h, foot.act?.what === 'job serve' && !N().busy && Math.hypot(q.x - foot.x, q.z - foot.z) < 9, custom(q)); if (!was && full(f)) toast(`The till of ${f.name} is full. Empty it, or nothing more is sold.`); return f }); life = { ...life, firms, firm: meant(firms, foot.x, foot.z, s.dialog === 'firm' ? '' : chosen) }; if (s.dialog === 'firm') life.firm = firms.find(f => f.id === (N().life.firm as Firm | null)?.id) ?? life.firm }
  void boards()
  follow(); useFolk.setState({ near: person() }); const mate = beside(), list = data && !N().busy && !dark ? offers(data, life, { ...here(data), doctor: doctorAt(DOCTOR), ...(s.aboard && { rows: [], kind: 'ride', bench: false, free: false, firm: undefined, home: '', own: false }) }) : []; if (data && !N().busy && !dark) { const own = ownOffers(life, !s.aboard && !s.room && near.some(q => /_station$/.test(q.row[0]))); for (const o of own) list.splice(o.kind === 'hire' ? Math.min(1, list.length) : 0, 0, o) } put({ life, offers: list, mate, along: company.trail?.to ?? '' }); fares(); if (t - kept > 60000 || soon && t > soon) void ask('save')
}
/** The page is closed or laid aside: the last word goes out even so. */
const part = () => { if (mine.key) void fetch('/api/play/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bag()), keepalive: true }).catch(() => {}) }
addEventListener('pagehide', part); document.addEventListener('visibilitychange', () => { if (document.hidden) part() })
export const KEYS = phone ? [] : ['F', 'G', 'H']
hands.key = k => pressed(k)
/** The keys F, G and H do what is offered, and P takes out the phone. True if one of them did. */
function pressed(key: string) { if (key.toUpperCase() === 'P' && !phone && playing() && !get().dialog) { set({ dialog: 'phone' }); return true } const i = KEYS.indexOf(key.toUpperCase()), o = i >= 0 && playing() ? N().offers[i] : undefined; if (!o) return false; if (!get().dialog) take(o); return true }
