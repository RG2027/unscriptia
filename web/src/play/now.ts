import { create } from 'zustand'
import { areaAt, get, now as clock, phone, set, toast, world } from '../net'
import { rs } from '../rupees'
import { aboard } from '../scene/aboard'
import { foot, space } from '../scene/foot'
import { act, bench, hands } from '../scene/play'
import { fare, townHour } from '../scene/road'
import { byDoor, roomOf, type Room } from '../scene/rooms'
import { born, collapse, doctor, earn, eat, FINE, keep, LESSON, learn, live, note, owe, plate, recall, SHIFT, sleep, warning, weak, work, type Life } from './life'
import { begin, empty, fee, full, grow, handed, hire, LEVELS, payday, seconds, sell, trade, TRADES, type Parcel } from './firm'
import { goal as errand, HELLO, nearest, offers, ticket, type Data, type Here, type Offer, type Post } from './offers'

// The life of the viewer's own character, while he plays it: what this browser keeps, the clock of hunger and sleep, and what he can do where he stands. The server hears nothing of it.
type Busy = { what: 'work' | 'learn'; text: string; from: number; until: number; hands: string; done: () => void; x: number; z: number; room: string | null }
type Now = { life: Life; data: Data | null; offers: Offer[]; busy: Busy | null; /** The screen goes dark, with a line on it. */ dark: string; /** Where he wants to go: an arrow points there. */ goal: { name: string; x: number; z: number } | null; /** What he carries for somebody. */ parcel: Parcel | null }
export const useNow = create<Now>(() => ({ life: recall(), data: null, offers: [], busy: null, dark: '', goal: null, parcel: null }))
export const N = useNow.getState
const put = useNow.setState
/** Is he in the city as himself? Whoever only looks around has no life to lose. */
export const playing = (s = get()) => s.walk && !!s.self && !s.replay
const save = (life: Life) => { put({ life }); keep(life) }
/** The goods, the jobs and the courses: asked for once, when somebody plays. */
let asked = false
export async function load() { if (asked) return; asked = true; try { put({ data: (await import('./errands.json')).default as unknown as Data }) } catch { asked = false } }

const near: { row: Data['places'][number]; name: string }[] = []
/** Where he stands. Rows are looked up within a few steps; a room says for itself what it is. */
function here(d: Data): Here {
  const l = get().layout!, r = roomOf(get().room), { life } = N(), h = r?.hall, kind = !r ? '' : r.kind === 'mall' ? 'mall' : r.kind === 'home' || h?.what === 'home' ? 'home' : h?.what === 'shop' ? h.trade ?? 'u' : h?.what === 'civic' ? h.civic ?? '' : h?.what ?? '', x = r ? r.x : foot.x, z = r ? r.z : foot.z
  near.length = 0; if (!r || !h) for (const row of d.places) if (Math.abs(row[1] - x) < 15 && Math.abs(row[2] - z) < 15 && l.places[row[0]]) near.push({ row, name: l.places[row[0]].name })
  near.sort((p, q) => Math.hypot(p.row[1] - x, p.row[2] - z) - Math.hypot(q.row[1] - x, q.row[2] - z)); near.length = Math.min(near.length, 3)
  const home: Room | null = kind === 'home' ? r : r ? null : byDoor.home?.(x, z, 9) ?? null, q = life.room, own = !!q && (r ? kind === 'home' : true) && Math.hypot(q.x - (home?.x ?? x), q.z - (home?.z ?? z)) < (home ? 4 : 12)
  return { rows: [...near], kind, name: r?.name ?? '', hour: townHour(l, clock()), bench: !r && foot.y < 1.6 && !!bench(), carries: !!N().parcel, firm: life.firm && !r && foot.y < .6 ? Math.hypot(life.firm.x - foot.x, life.firm.z - foot.z) : undefined, free: !life.firm && !r && life.money >= 6000 && !taken(...before()) && !space(...before(), foot.yaw + Math.PI, ...STALL), home: home && !own ? home.area || areaAt(l, home.x, home.z).name : '', own }
}
/** Half the width and half the depth of a stall, and of a shop. */
const STALL: [number, number] = [1.65, .8], HOUSE: [number, number] = [2.6, 2.1], FULL = 'Another stall stands here already. Go a few steps on.'
/** The spot before his feet, where a stall of his own comes to stand. */
const before = (d = 2.4): [number, number] => [foot.x + Math.sin(foot.yaw) * d, foot.z + Math.cos(foot.yaw) * d]
/** Does a stall of the city, or of somebody who lives here, stand there already? */
const taken = (x: number, z: number) => N().data?.places.some(r => Math.hypot(r[1] - x, r[2] - z) < 4) || [...world.things.values()].some(t => Math.hypot(t.x - x, t.z - z) < 4)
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
  else if (o.kind === 'doctor') { const l = doctor(life); if (l) { save(l); toast('The doctor has given you medicine. You feel better.') } }
  else if (o.kind === 'rent') { const r = get().room ? roomOf(get().room) : byDoor.home?.(foot.x, foot.z, 9); if (r) { save(note({ ...life, room: { x: r.x, z: r.z, area: o.at!, name: r.name } }, `Took a room in ${o.at}.`)); toast('This is your home now. The rent is paid each time you sleep here.') } }
  else if (o.kind === 'sleep') { const l = sleep(life, o.bed!); if (!l) return toast('Not enough money.'); if (o.bed === 'bench' && foot.act?.what !== 'sit') act('sit'); fade(`Day ${l.day}`, () => save(payday(l))) }
  else if (o.id === 'till') { save(empty(life)); toast(`${rs(o.n!)} from the till.`) }
  else if (o.id === 'serve') act('job serve')
  else if (o.id === 'office') set({ dialog: 'firm' })
  else if (o.kind === 'parcel') {
    const r = errand(data, foot.x, foot.z, Math.random()), p = r && get().layout?.places[r[0]]; if (!r || !p) return toast('Nothing to carry just now.'); const far = Math.hypot(r[1] - foot.x, r[2] - foot.z), all = seconds(far), pay = fee(far)
    put({ parcel: { to: p.name, x: r[1], z: r[2], pay, all, until: life.age + all }, goal: { name: p.name, x: r[1], z: r[2] } }); toast(`To ${p.name}: ${rs(pay)}, and a quarter more if you are there in time.`)
  }
  else if (o.kind === 'learn') set({ dialog: 'learn' })
}
/** His business: opened in the street before him, looked after, and sold. Says what is in the way, or nothing. */
export const firm = {
  open(kind: string, name: string) { const { life } = N(), [x, z] = before(), no = taken(x, z) ? FULL : space(x, z, foot.yaw + Math.PI, ...STALL); if (no) return toast(no); const l = begin(life, kind, name, x, z, foot.yaw + Math.PI, areaAt(get().layout!, x, z).name); if (!l) return toast(`That costs ${rs(TRADES[kind].cost)}.`); save(l); set({ dialog: null }); toast(`${l.firm!.name} is open. Serve your customers, or hire somebody who does.`) },
  grow() { const { life } = N(), f = life.firm!, next = LEVELS[f.level + 1]; if (f.level === 1) { const no = space(f.x, f.z, f.face, ...HOUSE, true); if (no) return toast('A shop needs more room than there is here. Move the stall to a wider place first.') } const l = grow(life); if (!l) return toast(next ? `That costs ${rs(next.cost)}.` : ''); save(l); toast(`${f.name} is ${next.is} now.`) },
  hire(n: number) { save(hire(N().life, n)) },
  move() { const { life } = N(), f = life.firm!, [x, z] = before(f.level > 1 ? 4 : 2.4), no = taken(x, z) ? FULL : space(x, z, foot.yaw + Math.PI, ...(f.level > 1 ? HOUSE : STALL)); if (no) return toast(no); save({ ...life, firm: { ...f, x, z, face: foot.yaw + Math.PI, area: areaAt(get().layout!, x, z).name } }); set({ dialog: null }) },
  sell() { save(sell(N().life)); set({ dialog: null }) },
}
/** One lesson of a course, where there is a school. */
export function lesson(id: string) {
  const { life, data } = N(), c = data?.courses[id]; if (!c || N().busy) return; if (life.money < c[3]) return toast('Not enough money.'); if (life.rest < 8) return toast('Too tired to learn. Sleep first.'); set({ dialog: null })
  start('learn', `A lesson of ${c[0].toLowerCase()}`, LESSON, 'write', () => { const l = learn(N().life, id, c[0], c[2], c[3]); if (l) { save(l); toast(l.certs.includes(id) ? `Finished: ${c[0]}. Work in that trade pays better now.` : `Lesson ${l.study[id]} of ${c[2]} is done.`) } })
}
export function stopWork() { if (!N().busy) return; put({ busy: null }); foot.act = null; toast('You left before the end. Nobody pays for half of it.') }
/** An arrow to the nearest place for a need, or home. */
export function guide(want: 'food' | 'work' | 'doctor' | 'school' | 'home' | 'firm' | '') {
  const { data, life } = N(), l = get().layout; set({ dialog: null }); if (!want || !l || !data) return put({ goal: null })
  const r = want === 'home' || want === 'firm' ? null : nearest(data, foot.x, foot.z, want === 'food' && life.money < 20 ? 'plate' : want), goal = want === 'firm' ? life.firm && { name: life.firm.name, x: life.firm.x, z: life.firm.z } : want === 'home' ? life.room && { name: 'Home', x: life.room.x, z: life.room.z } : r && { name: l.places[r[0]]?.name ?? 'There', x: r[1], z: r[2] }; put({ goal: goal || null })
}
/** Begins again, with the same looks. */
export function anew() { save(born()); put({ busy: null, goal: null, parcel: null, dark: '' }); toast(HELLO) }

let last = 0, kept = 0, told = false; const ride = { kind: '', x: 0, z: 0, n: 0 }
/** Whoever gets off pays: trains, buses and the metro by the distance, rickshaws and taxis by the meter. */
function fares() {
  const s = get(), at = aboard.on ? aboard.at : null, kind = s.aboard?.kind ?? ''; if (kind) { if (ride.kind !== kind) { ride.kind = kind; ride.n = 0 } if (at) { if (ride.n++) far += Math.hypot(at.x - ride.x, at.z - ride.z); ride.x = at.x; ride.z = at.z } return }
  if (!ride.kind) return; const k = ride.kind, n = ride.n && aboard.place !== 'with' ? ticket(k, far, (cab, m) => fare(cab, m, townHour(s.layout!, clock()))) : 0; ride.kind = ''; far = 0; if (!n) return; const { life } = N()
  const way = k === 'train' ? 'The local' : k === 'metro' ? 'The metro' : k === 'bus' ? 'The bus' : k === 'ferry' ? 'The ferry' : k === 'auto' ? 'The rickshaw' : k === 'taxi' ? 'The taxi' : 'The back seat of a scooter'
  if (life.money >= n) { save(owe(life, n, `${way}.`)); toast(`${way}: ${rs(n)}.`) } else if (k === 'train' || k === 'metro') { save(owe(life, FINE, 'Caught without a ticket.')); toast(`No money for a ticket, and the checker saw it: a fine of ${rs(FINE)}.`) } else { save(owe(life, n, `${way}.`)); toast(`${way}: ${rs(n)}. What you could not pay is owed.`) }
}
let far = 0
/** Half a second of his life. */
export function beat() {
  const t = performance.now(), dt = Math.min(1.2, (t - last) / 1000); last = t; const s = get(); if (!playing(s) || document.hidden || !s.layout) { foot.slow = 1; if (N().offers.length) put({ offers: [] }); return }
  load(); const { data, busy, dark } = N(); let { life } = N(); if (life.over) { foot.slow = .35; if (N().offers.length) put({ offers: [] }); return } if (!told) { told = true; Object.assign((window as unknown as { town?: object }).town ?? {}, { life: useNow }); if (life.age < 1) toast(HELLO) }
  if (!dark && s.dialog !== 'self') life = live(life, dt, foot.speed > 3.2, foot.act?.what === 'sit'); foot.slow = weak(life) ? .6 : 1
  const [key, text] = warning(life); if (key === 'end') { const l = collapse(life); save(l); put({ busy: null, goal: null, parcel: null }); if (l.over) { foot.act = null } else { fade('In hospital', () => {}); toast(l.lines[l.lines.length - 1].text) } return }
  if (key !== life.told) { life = { ...life, told: key }; if (text) toast(text) }
  if (busy) { const gone = busy.room !== s.room || !s.room && Math.hypot(foot.x - busy.x, foot.z - busy.z) > 5; if (gone) stopWork(); else if (t >= busy.until) { put({ busy: null, life }); foot.act = null; busy.done(); life = N().life } else if (!foot.act && foot.speed < .05) act('job ' + busy.hands) }
  const { goal } = N(); if (goal && !s.aboard && Math.hypot(goal.x - foot.x, goal.z - foot.z) < 12) { put({ goal: null }); if (!N().parcel) toast(goal.name === 'Home' ? 'You are home.' : `Here it is: ${goal.name}.`) }
  const { parcel } = N(); if (parcel) { const late = life.age > parcel.until; if (!s.aboard && Math.hypot(parcel.x - foot.x, parcel.z - foot.z) < 12) { const n = handed(parcel, late); life = earn(life, n, `Carried a parcel to ${parcel.to}.`); put({ parcel: null }); toast(late ? `Too late, so only a half: ${rs(n)}.` : `In time: ${rs(n)}.`) } else if (life.age > parcel.until + parcel.all) { put({ parcel: null, goal: null }); toast('The parcel is so late that nobody wants it any more.') } }
  if (life.firm) { const was = full(life.firm), serves = foot.act?.what === 'job serve' && !N().busy && Math.hypot(life.firm.x - foot.x, life.firm.z - foot.z) < 9, f = trade(life.firm, dt, townHour(s.layout, clock()), serves); if (f !== life.firm) life = { ...life, firm: f }; if (!was && full(f)) toast(`The till of ${f.name} is full. Empty it, or nothing more is sold.`) }
  const list = data && !s.aboard && !N().busy && !dark ? offers(data, life, here(data)) : []; put({ life, offers: list }); fares(); if (t - kept > 5000) { kept = t; keep(life) }
}
addEventListener('pagehide', () => { if (told) keep(N().life) })
export const KEYS = phone ? [] : ['F', 'G', 'H']
hands.key = k => pressed(k)
/** The keys F, G and H do what is offered. True if one of them did. */
function pressed(key: string) { const i = KEYS.indexOf(key.toUpperCase()), o = i >= 0 && playing() && !get().aboard ? N().offers[i] : undefined; if (!o) return false; if (!get().dialog) take(o); return true }
