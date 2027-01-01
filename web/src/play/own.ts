import { get, set, toast } from '../net'
import { rs } from '../rupees'
import { around, curb, ME, mount, wheel } from '../scene/drive'
import { foot } from '../scene/foot'
import type { Pump } from '../scene/real/pumps'
import { board } from '../scene/RideView'
import { DRIVES, type Good, type Vehicle } from './goods'
import { pay, unfit, type Life } from './life'
import { act } from '../scene/play'
import { more } from './sky'
import { N, sky, useNow } from './now'
import type { Data, Offer } from './offers'
import { CAN, caught, drove, fareFor, fill, fine, hire, make, MAKES, LICENCE, noHire, paid, pump, TONES, type Guest, type Own } from './wheel'

// The vehicle that he has hired, in his life: where it stands, what is in its tank, whom he carries and what the police say. How it drives is in scene/drive.ts.
const put: typeof useNow.setState = (...a: unknown[]) => (useNow.setState as (...a: unknown[]) => void)(...a)
export const small = (q: { kind: Own; tone: string }) => { const n = make(q).name; return fine(q.kind, q.tone) ? n : n.toLowerCase() }
/** The petrol pumps of the map: the middle, the direction, the width and the depth. Loaded when somebody drives. */
let pumps: Pump[] = []
const load = async () => { if (!pumps.length) try { pumps = (await import('../scene/real/pumps')).PUMPS } catch { /* asked for again the next time */ } }
/** Does he stand at a pump? */
const atPump = () => pumps.some(({ x, z, turn, w, d }) => { const a = wheel.x - x, b = wheel.z - z; if (Math.abs(a) > 40 || Math.abs(b) > 40) return false; const s = Math.sin(turn), c = Math.cos(turn); return Math.abs(a * c - b * s) < w / 2 + 7 && Math.abs(a * s + b * c) < d / 2 + 7 })
/** An arrow to the nearest pump. */
export async function pumpNear() { await load(); const far = (q: Pump) => Math.hypot(q.x - foot.x, q.z - foot.z), q = pumps.reduce<Pump | null>((m, q) => m && far(m) < far(q) ? m : q, null); set({ dialog: null }); if (q) put({ goal: { name: 'Petrol pump', x: q.x, z: q.z } }) }
/** What his vehicle has to offer, here and now. */
export function ownOffers(l: Life, station: boolean): Offer[] {
  const r = l.ride, out: Offer[] = []
  if (wheel.on && r) {
    const still = Math.abs(wheel.v) < .8, guest = N().guest, q = make(r), room = q.tank - wheel.fuel
    if (still && atPump()) out.push({ id: 'fuel', kind: 'fuel', icon: 'fuel', text: `Fill up with ${q.what}`, n: -Math.min(l.money, Math.ceil(room * pump(q))), no: room < q.tank * .04 ? 'The tank is full.' : l.money < 10 ? 'Not enough money.' : '' })
    if (wheel.fuel <= 0 && still) out.push({ id: 'can', kind: 'fuel', icon: 'fuel', text: 'Call for a can of fuel', n: -CAN.cost, no: l.money < CAN.cost ? 'Not enough money. Push it to a pump.' : '' })
    if (r.kind === 'auto' && !guest && still && wheel.fuel > 0) out.push({ id: 'guest', kind: 'guest', icon: 'people', text: 'Take a passenger', at: 'Paid by the distance, more for a smooth ride', no: unfit(l) || (wheel.limit ? '' : 'Go to a road first.') })
  } else if (r && !get().aboard && foot.y < 1.3 && Math.hypot(r.x - foot.x, r.z - foot.z) < 5) out.push({ id: 'drive', kind: 'drive', icon: r.kind, text: `Drive the ${small(r)}`, at: `${Math.round(r.fuel / make(r).tank * 100)}% in the tank, ${left(l)}`, no: l.health < 15 ? 'Too ill to drive.' : '' })
  if (!wheel.on && station && (!r || Math.hypot(r.x - foot.x, r.z - foot.z) > 60)) out.push({ id: 'hire', kind: 'hire', icon: 'scooter', text: 'Hire a scooter or a car', at: r ? `Your ${small(r)} would go back` : 'Drive through the city yourself' })
  return out
}
/** How long the hire still lasts, in the hours of the city. */
export const left = (l: Life) => { if (l.ride?.mine !== undefined) return 'yours'; const m = Math.max(0, Math.round(((l.ride?.until ?? 0) - l.age) / 10)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left` }
export function takeOwn(o: Offer, d: Data, keep: (l: Life) => void) {
  const { life } = N(), r = life.ride
  if (o.kind === 'hire') set({ dialog: 'hire' })
  else if (o.kind === 'drive' && r) { void load(); foot.act = null; mount(r); put({ goal: N().goal?.name === mineIs(r) ? null : N().goal }); board({ kind: r.kind, id: ME, part: 0 }, 'wheel') }
  else if (o.kind === 'fuel') { const l = fill(synced(life), o.id === 'can'); if (l) { wheel.fuel = l.ride!.fuel; keep(l); toast(o.id === 'can' ? 'A can of fuel has come. Look for a pump now.' : `${Math.round(l.ride!.fuel / make(l.ride!).tank * 100)}% in the tank.`) } }
  else if (o.kind === 'guest') {
    const far = (q: Data['places'][number]) => Math.hypot(q[1] - wheel.x, q[2] - wheel.z), near = d.places.filter(q => far(q) > 350 && far(q) < 2200), q = near[Math.floor(Math.random() * near.length)], p = q && get().layout?.places[q[0]]; if (!q || !p) return toast('Nobody wants to go anywhere just now.')
    const g: Guest = { to: p.name, x: q[1], z: q[2], pay: Math.round(fareFor(far(q)) * more(sky()) / 10) * 10, mood: 1 }; wheel.guest = true; put({ guest: g, goal: { name: g.to, x: g.x, z: g.z } }); toast(`To ${g.to}, please: ${rs(g.pay)}. Drive gently, and keep the rules.`)
  }
}
const mineIs = (q: { kind: Own; tone: string }) => `Your ${small(q)}`
/** One of his own vehicles is brought to the road beside him. What he had there goes back: a hired one to its station, one of his own to its place. */
export function brings(l: Life, q: Good, fresh: boolean): Life | string {
  if (wheel.on) return 'Get off first.'; const d = DRIVES[q.k as Vehicle]; if (!d) return 'That does not drive.'; if (MAKES[d.kind].licence && !l.certs.includes(LICENCE)) return 'Needs the driving licence: three lessons at a school.'
  const tone = TONES[d.kind][d.from + (q.tone ?? 0)] ?? TONES[d.kind][d.from], of = make({ kind: d.kind, tone }), at = curb(foot.x, foot.z, of.half); if (!at) return 'There is no room for it at the road here. Go a few steps on.'
  const put_ = parked(l), fuel = fresh ? of.tank : put_.tanks[q.i] ?? of.tank * .5, out = fresh ? put_ : owePaid(put_); if (!out) return `Somebody brings it for ${rs(BRING)}, and that is not in your pocket.`
  put({ goal: { name: mineIs({ kind: d.kind, tone }), x: at.x, z: at.z } }); return { ...out, ride: { kind: d.kind, tone, fuel, x: at.x, z: at.z, turn: at.turn, until: 2e9, km: 0, said: l.ride?.said ?? '', mine: q.i } }
}
/** What it costs to have it brought, wherever he is. */
export const BRING = 100
const owePaid = (l: Life) => pay(l, BRING, 'Somebody brought the vehicle.')
/** His vehicle stands at home again, with what is left in its tank. */
export const parked = (l: Life): Life => l.ride?.mine === undefined ? { ...l, ride: null } : { ...l, ride: null, tanks: { ...l.tanks, [l.ride.mine]: Math.round(l.ride.fuel * 100) / 100 } }
const synced = (l: Life): Life => l.ride && wheel.on ? { ...l, ride: { ...l.ride, x: wheel.x, z: wheel.z, turn: wheel.turn, fuel: wheel.fuel, km: l.ride.km + take() / 1000 } } : l
let counted = 0
/** The metres since the last time. */
const take = () => { const n = Math.max(0, wheel.went - counted); counted = wheel.went; return n }
/** Hires one at the station: it stands ready at the side of the road. */
export function hires(kind: Own, tone: string, keep: (l: Life) => void) {
  const { life } = N(), no = noHire(life, kind); if (no) return toast(no); const at = curb(foot.x, foot.z, MAKES[kind].half); if (!at) return toast('There is no room for it at the road here. Go a few steps on.')
  const l = hire(parked(life), kind, tone, at.x, at.z, at.turn); if (!l) return; keep(l); set({ dialog: null }); put({ goal: { name: mineIs({ kind, tone }), x: at.x, z: at.z } }); act('namaste'); toast(`Your ${small({ kind, tone })} stands at the road. ${kind === 'scooter' ? 'The helmet hangs on it. ' : ''}Keep left, and stop at red.`)
}
/** Half a second of driving, for his life. */
export function drives(l: Life): Life {
  const r = l.ride, g = N().guest
  if (!wheel.on) { counted = 0; if (r && l.age > r.until && !get().aboard) { toast(`The hire is over: the ${small(r)} has gone back.`); if (N().goal?.name === mineIs(r)) put({ goal: null }); return { ...l, ride: null } } return l }
  if (!r || get().aboard?.id !== ME) { const out = synced(l); wheel.on = wheel.guest = false; if (g) { put({ guest: null, goal: null }); toast('The passenger walks on and pays nothing.') } counted = 0; around.cars = []; return out }
  l = synced(l)
  for (const rule of wheel.broke.splice(0)) { const [next, text] = caught(l, rule); l = next; if (text) toast(text); if (g) g.mood = Math.max(0, g.mood - .35) }
  if (wheel.hit) { const n = wheel.hit > 4.5 ? Math.round(wheel.hit * 3) * 10 : 0; if (g) g.mood = Math.max(0, g.mood - wheel.hit * .06); wheel.hit = 0; if (n) { const cost = Math.min(n, l.money); l = { ...l, money: l.money - cost, lines: [...l.lines, { day: l.day, text: `A dent in the ${small(r)}.`, n: -cost }].slice(-60) }; toast(`A dent: ${rs(cost)} for the repair.`) } }
  if (g && Math.abs(wheel.v) < .8 && Math.hypot(g.x - wheel.x, g.z - wheel.z) < 24) { const n = paid(g); l = drove(l, g); wheel.guest = false; put({ guest: null, goal: null }); toast(`${g.to}: ${rs(n)}.${g.mood > .95 ? ' A smooth ride, thank you.' : ''}`) }
  const age = l.age; if (age > r.until - 300 && age - .5 <= r.until - 300) toast('The hire ends in half an hour of the city.'); if (age > r.until && age - .5 <= r.until) toast('The hire is over. It goes back when you get off.'); return l
}
