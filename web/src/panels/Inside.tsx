import { VENUES } from '../scene/venues'
import { useEffect, useState } from 'react'
import { aim, flight, lens } from '../camera/Rig'
import { useFind } from '../find/state'
import { get, now, set, toast, useStore, world } from '../net'
import { aboard, sit, type News, type Seat } from '../scene/aboard'
import { ME } from '../scene/drive'
import { join, liftBeside } from '../play/together'
import { DriveBar } from './Drive'
import { festival } from '../scene/real/feast'
import { draws, inTrain, leg, weekday } from '../scene/real/busy'
import { choices, fullness, news, seatIn, waiting } from '../scene/ride'
import { air, TOP } from '../scene/air'
import { metroLineOf } from '../scene/metros'
import { boatOf, ferryBeside, ferryChoices, ferrySeat, inFerry } from '../scene/ferry'
import { hourOf, inTube, tube, tubeBeside, tubeChoices, tubeSeat } from '../scene/tube'
import { busBeside, clock, busesNear, carBeside, hail, inBus, NAMES, type Small } from '../scene/road'
import { board, seatWith } from '../scene/RideView'
import { custom, TRADE } from '../scene/units'
import { byDoor, floorsOf, indoors, open, ordinal, roomAt, roomNear, roomOf, rooms, type Room } from '../scene/rooms'
import { whereIs } from '../where'
import { foot } from '../scene/foot'
import { fixture, full, score } from '../scene/match'
import { stadiumNear } from '../scene/stadium'
import { ARENAS, type Arena } from '../scene/real/arenalist'
import { isOpen } from '../scene/hours'
import { Icon, Sheet } from './ui'

/** Goes into a place. The camera follows as soon as its rooms are there. */
let refused = { id: '', at: 0 }
export function enter(r: Room) {
  if (r.hall?.what === 'agiary') return toast('Only Zoroastrians go into a fire temple. Everybody else sees it from the street.')
  const l = get().layout, o = l && isOpen(r, l, now()); if (o && !o.open) { /* who leans on a closed door is told once */ if (refused.id !== r.id || Date.now() - refused.at > 9000) { refused = { id: r.id, at: Date.now() }; toast(`${r.name} is closed now. It ${o.says}.`) } return }
  if (r.hall) open(r); const here = foot.on && r.doors.some(d => Math.hypot(d[0] - foot.x, d[1] - foot.z) < 40); if (here) indoors.shot = { id: r.id, eye: true }; else foot.on = false; flight.to = null; useFind.setState({ open: '' }); set({ room: r.id, sel: null, follow: false, director: null, dialog: null, aboard: null, walk: here })
}
/** A closed place says so in every list, and when it opens. */
const shutAt = (r: Room) => { const o = isOpen(r, get().layout!, now()); return o.open ? '' : `closed, ${o.says}` }
let warned = ''
/** Closing time: whoever looks around alone is told ten minutes before, and then goes out like everybody else. Who is with somebody of the city stays with them. */
function closing() {
  const s = get(), l = s.layout, r = roomOf(s.room); if (!r || !l || s.sel || s.follow || s.director) return; const o = isOpen(r, l, now()); if (o.open && o.left > 1 / 6) { warned = ''; return }
  if (o.open) { if (warned !== r.base) { warned = r.base; toast(`${r.name} closes in ten minutes.`) } } else { warned = ''; toast(`Closing time. ${r.name} ${o.says}.`); set({ room: null }) }
}
/** Gets into a vehicle, alone or with the one who is followed. */
function getIn(seat: Seat, who = false, place = 'door') { flight.to = null; useFind.setState({ open: '' }); aboard.along = who; board(seat, who ? 'with' : place, who) }
/** Goes into a stadium and sits down. */
export function visit(a: Arena) { getIn({ kind: 'stadium', id: a.id, part: 0 }) }
const spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
const guests = (r: Room) => [...world.agents.values()].filter(a => { if (a.act.ride) return false; whereIs(a, now(), spot); return roomAt(spot.x, spot.z, a.act.floor)?.id === r.id })
const FLOOR: Record<number, string> = { [-1]: 'Parking', 0: 'Ground floor', 1: 'First floor', 2: 'Second floor', 3: 'Third floor' }
const ICONS = { home: 'home', mall: 'shop', hall: 'temple' } as const, ICON = { train: 'train', bus: 'bus', auto: 'auto', taxi: 'taxi', scooter: 'scooter', car: 'car', plane: 'plane', metro: 'metro', ferry: 'ferry', stadium: 'stadium' } as const
type Near = { name: string; seat: Seat; who: boolean } | null
/** At a place that one can go into, or beside a train that stands: the way in. Inside: where one is, how one looks, and the way out. */
export function Doorway() {
  const room = useStore(s => s.room), sel = useStore(s => s.sel), seat = useStore(s => s.aboard), [near, setNear] = useState<Room | null>(null), /** Why its door is shut, looked at again and again: the clock goes on while one stands there. */ [shut, setShut] = useState(''), [home, setHome] = useState<Room | null>(null), [ride, setRide] = useState<Near>(null), [open, setOpen] = useState(false), [eye, setEye] = useState(false), [told, setTold] = useState<News | null>(null), [place, setPlace] = useState(''), [arena, setArena] = useState<Arena | null>(null), [mate, setMate] = useState('')
  useEffect(() => {
    const i = setInterval(() => {
      const goes = foot.on ? foot.door : null; foot.door = null; if (goes && !get().room) enter(goes); const into = foot.on ? foot.train : null; foot.train = null; if (into && !get().room && !get().aboard) { const [line, k] = into.id.split(' '); getIn(seatIn(line, Number(k), into.coach), false, into.side > 0 ? 'door' : 'other') } closing(); const near_ = foot.on ? 7 : 1e9 // on foot only what is within some steps
      const close = lens.far < 170 && flight.to === null, l = get().layout, s = get(); const at = close ? roomNear(aim.x, aim.z, Math.min(38, near_)) : null, own = close && lens.far < 130 && !s.room && !s.aboard ? byDoor.home?.(aim.x, aim.z, Math.min(24, near_ * .5)) ?? null : null; setNear(at); setShut(at ? shutAt(at) : ''); setHome(own && !(at && at.kind !== 'home' && Math.hypot(at.x - own.x, at.z - own.z) < 3) ? own : null); setOpen(!!indoors.on); setEye(indoors.eye)
      setArena(!s.aboard && !s.room && !s.sel && flight.to === null && lens.far < 420 ? stadiumNear(aim.x, aim.z) : null); setTold(aboard.on?.news(aboard.t) ?? null); { const A = s.sel && !s.room && !s.follow && !s.aboard ? world.agents.get(s.sel) : null; setMate(A && A.act.kind !== 'walk' && A.act.place && l?.places[A.act.place]?.trade ? A.name.split(' ')[0] : '') } setPlace(aboard.place); if (s.aboard || s.room || !l) return setRide(null)
      const his = s.follow ? seatWith(s.sel) : null, a = his && world.agents.get(s.sel!); if (his && a) return setRide(q => q?.who && q.seat.id === his.id ? q : { name: a.name.split(' ')[0], seat: his, who: true })
      const w = close && !s.sel ? (foot.on && s.self ? liftBeside(foot.x, foot.z) : null) ?? waiting(l, now(), aim.x, aim.z) ?? tubeBeside(aim.x, aim.z, now()) ?? ferryBeside(l, aim.x, aim.z, now()) ?? busBeside(aim.x, aim.z) ?? carBeside(aim.x, aim.z) : null; setRide(q => w ? q?.seat.id === w.seat.id && q.seat.part === w.seat.part ? q : { ...w, who: false } : null)
    }, 300); return () => clearInterval(i)
  }, [])
  const r = roomOf(room), side = sel ? ' beside' : ''
  if (seat?.id === ME) return <DriveBar />
  if (seat) { const R = aboard.on, i = R ? R.places.findIndex(p => p.id === place) : -1, next = R && R.places[(i + 1) % R.places.length]
    return <div className={'doorbar' + side} role="status">
      <span className="what"><Icon n={ICON[seat.kind]} s={18} />{told ? <span><b>{told.title}</b><small aria-live="off">{told.text}</small></span> : <small>Getting in…</small>}</span>
      {R && next && <button className="soft" onClick={() => { const part = R.partFor(next.id); if (part === seat.part) sit(R, next.id); else board({ ...seat, part }, next.id, true) }}>{next.name}</button>}
      <button className="main" onClick={() => { aboard.along = false; set({ aboard: null, follow: false }) }}><Icon n="back" s={17} /> {seat.kind === 'stadium' ? 'Leave' : 'Get off'}</button></div> }
  const floors = r ? floorsOf(r) : []
  if (r) return <div className={'doorbar' + side} role="status">
    {floors.length > 1 && <span className="floors" role="group" aria-label="Floors">{floors.map(q => { const n = q.level ?? q.floor, name = FLOOR[n] ?? `${ordinal(n)[0].toUpperCase()}${ordinal(n).slice(1)} floor`; return <button key={q.id} aria-pressed={q.id === r.id} aria-label={name} title={name} onClick={() => set({ room: q.id, sel: null, follow: false })}>{n < 0 ? 'P' : n || 'G'}</button> })}</span>}
    <span className="what"><Icon n={r.hall?.what === 'home' ? 'home' : r.hall?.what === 'shop' ? SIGN.includes(r.hall.trade!) ? 'food' : 'shop' : r.hall?.what === 'hospital' ? 'cross' : r.hall?.what === 'office' ? 'home' : r.hall?.what === 'hotel' ? 'bed' : r.hall?.what === 'civic' ? VENUES.includes(r.hall.civic ?? '') ? 'film' : 'badge' : r.hall && !(r.hall.what in FAITH) ? 'school' : ICONS[r.kind]} s={18} /><b>{r.name}</b>{!open && <small>Opening the door…</small>}</span>
    {open && !sel && <button className="soft" onClick={() => { indoors.shot = { id: r.id, eye: !eye } }}>{eye ? 'See from above' : 'Stand inside'}</button>}
    {indoors.locked ? <button className="soft" onClick={() => toast(indoors.locked)}><Icon n="shield" s={17} /> The gate is shut</button> : <button className="main" onClick={() => set({ room: null, follow: false })}><Icon n="back" s={17} /> Go outside</button>}</div>
  if (ride) return <div className={'doorbar' + side}><button className="main" onClick={() => ride.seat.id[0] === '@' ? join(ride.seat) : getIn(ride.seat, ride.who)}><Icon n={ICON[ride.seat.kind]} s={18} /> {ride.who ? `Ride along with ${ride.name}` : `Get in: ${ride.name}`}</button></div>
  if (arena) return <div className="doorbar"><button className="main" onClick={() => visit(arena)}><Icon n="stadium" s={18} /> Take a seat: {arena.name}</button></div>
  if (mate) return <div className={'doorbar' + side}><button className="main" onClick={() => set({ follow: true })}><Icon n="door" s={18} /> Go in to {mate}</button></div>
  return (near || home) && !sel ? <div className="doorbar">{near && (shut ? <span className="what shut"><Icon n="door" s={18} /><b>{near.name}</b><small>{shut}</small></span> : <button className="main" onClick={() => enter(near)}><Icon n="door" s={18} /> Look inside: {near.name}</button>)}{home && <button className={near ? 'soft' : 'main'} onClick={() => enter(home)}><Icon n={home.hall?.what === 'home' ? 'home' : 'door'} s={18} /> {home.hall?.what !== 'home' ? `${shutAt(home) ? 'Closed' : 'Look inside'}: ${home.name}${shutAt(home) && `, ${isOpen(home, get().layout!, now()).says}`}` : (home.tall ?? 1) > 1 ? 'See the homes in this house' : 'Step into this home'}</button>}</div> : null
}
/** The ways into the house that somebody pressed or looked up: what is behind its boards, and the homes or offices of the house itself. */
export function WayIn({ x, z }: { x: number; z: number }) {
  const [ways, setWays] = useState<Room[]>([]), [all, setAll] = useState(false), l = useStore(s => s.layout)
  useEffect(() => { setAll(false); const look = () => { const near = roomNear(x, z, 12), here = byDoor.all?.(x, z, 6) ?? [], own = here.at(-1), beside = near && !here.some(q => q.id === near.id) && !(own && own.kind !== 'home' && Math.hypot(near.x - own.x, near.z - own.z) < 3) && (!here.length || near.kind !== 'hall') ? [near] : []; setWays(w => { const n = [...beside, ...here]; return n.length === w.length && n.every((q, i) => q.id === w[i].id) ? w : n }) }; look(); const i = setInterval(look, 700) /* its part of the city may still be on the way */; return () => clearInterval(i) }, [x, z])
  const few = all || ways.length < 6 ? ways : [...ways.slice(0, 3), ways[ways.length - 1]]
  return <>{few.map(r => { const o = l ? isOpen(r, l, now()) : { open: true, says: '' }, homes = r.hall?.what === 'home', name = homes ? (r.tall ?? 1) > 1 ? 'See the homes in this house' : 'Step into this home' : `Look inside: ${r.name}`; return o.open ? <button key={r.id} className={r === ways[0] ? 'main' : 'soft'} onClick={() => enter(r)}><Icon n={homes ? 'home' : 'door'} s={18} /> {name}</button> : <p key={r.id} className="hint shutnow"><Icon n="door" s={16} /> {r.name} is closed now. It {o.says}.</p> })}{few.length < ways.length && <button className="soft" onClick={() => setAll(true)}><Icon n="door" s={18} /> All {ways.length} places in this house</button>}</>
}
/** The local trains that one can get into now, wherever they are. */
function Trains() {
  const l = get().layout!, t = now(), list = choices(l, t); if (!list.length) return <p className="hint">The railway is still being laid out. Look again in a moment.</p>
  return <ul className="list doors">{list.map(({ line, k }) => { const n = news(l, line, k, t), g = leg(l, line, k, t), with_ = [...world.agents.values()].filter(a => a.act.ride?.line === line.id && a.act.ride.k === k).map(a => a.name), S = line.stops
    return <li key={line.id + k}><button onClick={() => getIn(seatIn(line.id, k, 4))}><Icon n="train" /><span><b>{line.name}</b><small>{n.stands ? 'at' : 'near'} {n.name} · {S.length} stops · {fullness(.12 + .88 * inTrain(l, line, g.i, g.h, festival(t) ? 0 : g.day))}{with_.length > 0 && ` · ${with_.slice(0, 2).join(', ')}${with_.length > 2 ? ` and ${with_.length - 2} more` : ''} on it`}</small></span></button></li> })}</ul>
}
/** The metro trains that are on their way now, one for each line and way. */
function Metros() {
  const l = get().layout!, t = now(), list = tubeChoices(t); if (!list.length) return <p className="hint">{tube.plans.length ? 'The metro sleeps now. The first trains leave at half past five.' : 'The metro is still being laid out. Look again in a moment.'}</p>
  return <ul className="list doors">{list.map(q => <li key={q.id}><button onClick={() => getIn(tubeSeat(q.id, 1))}><Icon n="metro" /><span><b>{metroLineOf(q.line).name} to {q.to}</b><small>{q.stands ? 'at' : 'near'} {q.stop} · {q.names.length} stops · {fullness(inTube(q.line, hourOf(l, t), weekday(l, t)))}</small></span></button></li>)}</ul>
}
/** The ferries, and the boat that leaves next. */
function Ferries() {
  const l = get().layout!, t = now(); return <ul className="list doors">{ferryChoices(l, t).map(({ r, boat, shut, to, here }) => boat && boatOf(l, boat.id, t) ? <li key={boat.id}><button onClick={() => getIn(ferrySeat(boat))}><Icon n="ferry" /><span><b>{r.name}, to {to}</b><small>{boat.stands ? `at ${here}, leaves in ${clock(boat.left)}` : `on the water, ${clock(boat.left)} to go`} · {fullness(inFerry(r, hourOf(l, t), weekday(l, t)))}</small></span></button></li> : <li key={r.id}><p className="hint">{r.name}: {shut ? 'no boats on Mondays, when the island is closed.' : `no boat now. They leave from ${Math.floor(r.hours[0])}${r.hours[0] % 1 ? ':30' : ':00'} to ${r.hours[1]}:00.`}</p></li>)}</ul>
}
const FAITH: Record<string, string> = { temple: 'temple', mosque: 'mosque', church: 'church', gurudwara: 'gurudwara', jain: 'Jain temple', vihar: 'Buddhist vihar', synagogue: 'synagogue', agiary: 'fire temple, only for Zoroastrians' }
const CROWD = (k: number) => k > .75 ? 'full now' : k > .4 ? 'many people now' : k > .12 ? 'a few people now' : 'quiet now'
/** Houses of worship around the place one looks at, each faith in turn among the nearest, so that none hides the others. */
function Worship() {
  const l = get().layout!, t = now(), plain = (n: string) => n.toLowerCase().replace(/[^a-z]/g, ''), all = (byDoor.list?.(aim.x, aim.z) ?? []).filter(q => q.r.hall!.what in FAITH).filter((q, i, L) => L.findIndex(o => plain(o.r.name) === plain(q.r.name) && Math.abs(o.d - q.d) < 150) === i) /* some stand on the map twice */; if (!all.length) return <p className="hint">None is near this spot. Fly to another part of the city, and look again.</p>
  const first = new Set(Object.keys(FAITH).flatMap(f => all.find(q => q.r.hall!.what === f) ?? [])), list = [...first, ...all.filter(q => !first.has(q)).slice(0, Math.max(0, 12 - first.size))].sort((a, b) => a.d - b.d)
  return <ul className="list doors">{list.map(({ r, d }) => <li key={r.id}><button onClick={() => enter(r)}><Icon n="temple" /><span><b>{r.name}</b><small>{FAITH[r.hall!.what]} · {d < 950 ? `${Math.max(50, Math.round(d / 50) * 50)} m` : `${(d / 1000).toFixed(1)} km`} away{r.hall!.what === 'agiary' ? '' : ` · ${shutAt(r) || CROWD(draws(r.hall!.what as 'temple', hourOf(l, t), weekday(l, t), r.day))}`}</small></span></button></li>)}</ul>
}
const CIVIC = { police: 'police', court: 'court', post: 'post office', fire: 'fire station', ward: 'public office', library: 'library', cinema: 'cinema', stage: 'theatre', feast: 'hall for weddings and meetings', museum: 'museum or gallery', market: 'market', centre: 'shopping centre', works: 'factory', club: 'gym or sports club', airport: 'airport', jail: 'jail of this city' }
/** The nearest schools and colleges, hospitals, hotels, or houses of the city itself. */
function Learning({ kinds, icon, out }: { kinds: string[]; icon: 'school' | 'cross' | 'bed' | 'badge' | 'film'; /** Only where the city goes out, or only the rest. */ out?: boolean }) {
  const all = (byDoor.list?.(aim.x, aim.z) ?? []).filter(q => kinds.includes(q.r.hall!.what) && (out === undefined || VENUES.includes(q.r.hall!.civic ?? '') === out)).filter((q, _, L) => !out || L.filter(o => o.r.hall!.civic === q.r.hall!.civic).indexOf(q) < 3 /* the nearest of each kind, so that halls do not hide the rest */).slice(0, out ? 12 : 8); if (!all.length) return <p className="hint">None is near this spot. Fly to another part of the city, and look again.</p>
  return <ul className="list doors">{all.map(({ r, d }) => <li key={r.id}><button onClick={() => enter(r)}><Icon n={icon} /><span><b>{r.name}</b><small>{r.hall!.civic ? CIVIC[r.hall!.civic] : r.hall!.what} · {d < 950 ? `${Math.max(50, Math.round(d / 50) * 50)} m` : `${(d / 1000).toFixed(1)} km`} away · {shutAt(r) || (r.tall === 1 ? 'one floor' : `${r.tall} floors`)}</small></span></button></li>)}</ul>
}
const TOLD: Record<string, string> = { m: 'medicine shop', o: 'spectacle shop', h: 'shoe shop', f: 'clothes shop', g: 'grocery shop', e: 'phones and electronics', u: 'general store', i: 'ATM' }, SIGN = 'rqcbkz'
/** The shops, restaurants, banks and clinics around: the nearest of each kind first, so that all kinds are to be seen. */
function Shops() {
  const l = get().layout!, t = now(), h = hourOf(l, t), day = weekday(l, t), all = (byDoor.list?.(aim.x, aim.z) ?? []).filter(q => q.r.hall!.what === 'shop' && q.d < 420); if (!all.length) return <p className="hint">None is near this spot. Fly down to a street with name boards, and look again.</p>
  const first = new Set([...'rqcbkzfhjewgumosdlxvynita'].flatMap(k => all.find(q => q.r.hall!.trade === k) ?? [])), list = [...first, ...all.filter(q => !first.has(q)).slice(0, Math.max(0, 16 - first.size))].sort((a, b) => a.d - b.d)
  const there = (r: Room) => [...world.agents.values()].filter(a => a.act.kind !== 'walk' && a.act.place && l.places[a.act.place]?.trade && Math.hypot(l.places[a.act.place].x - r.x, l.places[a.act.place].z - r.z) < 1.5).map(a => a.name)
  return <><ul className="list doors">{list.map(({ r, d }) => { const k = r.hall!.trade!, who = there(r), much = custom({ trade: k, name: r.name, x: r.x, z: r.z }, h, day); return <li key={r.id}><button onClick={() => enter(r)}><Icon n={SIGN.includes(k) ? 'food' : 'shop'} /><span><b>{r.name}</b><small>{TOLD[k] ?? TRADE[k][0]} · {Math.max(5, Math.round(d / 5) * 5)} m away · {who.length ? `${who.slice(0, 2).join(', ')}${who.length > 2 ? ` and ${who.length - 2} more` : ''} inside now` : shutAt(r) || CROWD(much)}</small></span></button></li> })}</ul>{all.length > list.length && <p className="hint">{all.length - list.length} more stand around here. Fly closer to a name board, and the way in shows below.</p>}</>
}
/** The stadiums: where a match is on comes first, then the one that begins next. */
function Stadiums() {
  const l = get().layout!, t = now(), list = ARENAS.map((a, i) => ({ a, m: fixture(l, i, t) })).sort((p, q) => (p.m?.at ?? 1e12) - (q.m?.at ?? 1e12)), wait = (s: number) => { const h = s / l.minute / 60; return h < 1 ? `in ${Math.max(1, Math.round(h * 60))} town minutes` : `in ${Math.round(h)} town hour${Math.round(h) === 1 ? '' : 's'}` }
  return <ul className="list doors">{list.map(({ a, m }) => { const s = m && score(m, t), on = m && t >= m.at && t < m.until; return <li key={a.id}><button onClick={() => visit(a)}><Icon n="stadium" /><span><b>{a.name}</b><small>{!m || !s ? 'no match soon' : on ? `now: ${m.home.name} v ${m.away.name}, ${s.big} · ${CROWD(full(m, t, l))}` : t < m.at ? `${m.home.name} v ${m.away.name}, ${wait(m.at - t)}` : `just over: ${s.small}`}</small></span></button></li> })}</ul>
}
/** What one can hire at this spot. */
function Hire() {
  const list = (['auto', 'taxi', 'scooter'] as Small[]).flatMap(kind => { const q = hail(kind, aim.x, aim.z); return q ? [{ kind, ...q }] : [] }); if (!list.length) return <p className="hint">Nothing drives here just now. Fly down to a street, and look again.</p>
  return <ul className="list doors">{list.map(({ kind, o, d }) => <li key={kind}><button onClick={() => getIn({ kind, id: o.id, part: 0 })}><Icon n={ICON[kind]} /><span><b>{NAMES[kind]}</b><small>{Math.round(d / 10) * 10 || 5} m away · {kind === 'scooter' ? 'sit behind the rider, or in front' : 'the meter runs as you ride'}</small></span></button></li>)}</ul>
}
/** The aircraft that land or leave now, over the whole city. */
function Planes() {
  const list = air.list(now()).filter(o => o.y < TOP && (o.go === 'out' ? o.y < TOP * .6 : o.left > 12)).sort((a, b) => a.left - b.left); if (!list.length) return <p className="hint">No plane is close to the runway just now. Look again in a moment.</p>
  return <ul className="list doors">{list.map(o => <li key={o.id}><button onClick={() => getIn({ kind: 'plane', id: o.id, part: 0 })}><Icon n="plane" /><span><b>{o.name}</b><small>{o.go === 'in' ? `lands in Mumbai in ${clock(o.left)}` : o.y > 1 ? 'has just taken off, over the sea' : 'takes off now'} · window seat, or the cockpit</small></span></button></li>)}</ul>
}
/** The buses that drive near the viewer now. */
function Buses() {
  const l = get().layout!, t = now(), list = busesNear(aim.x, aim.z), h = (l.startHour + t / l.minute / 60) % 24, much = fullness(inBus(h, weekday(l, t)))
  if (!list.length) return <p className="hint">No bus drives here just now. Fly to a main road, and look again.</p>
  return <ul className="list doors">{list.map(o => <li key={o.id}><button onClick={() => getIn({ kind: 'bus', id: o.id, part: 0 })}><Icon n="bus" /><span><b>{o.ref}{o.to && ` to ${o.to}`}</b><small>{o.next ? `${o.rest > 0 ? 'at' : 'next stop'} ${o.next} · ` : ''}{much}</small></span></button></li>)}</ul>
}
/** Every place that one can go into, and who is there now. */
export function Places() {
  useStore(s => s.people); const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(n => n + 1), 3000); return () => clearInterval(i) }, [])
  const l = get().layout!, all = rooms(), malls = all.filter(r => r.kind === 'mall' && !r.floor).map(r => ({ r, d: Math.hypot(r.cx - aim.x, r.cz - aim.z) })).sort((a, b) => a.d - b.d), where = (r: Room) => r.town ?? l.areas.find(a => a.id === r.area)?.name ?? ''
  const row = (r: Room, more: string[]) => { const g = floorsOf(r).flatMap(guests); return <li key={r.id}><button onClick={() => enter(r)}><Icon n={ICONS[r.kind]} /><span><b>{r.name}</b><small>{[where(r), ...more, g.length ? `${g.slice(0, 2).map(a => a.name).join(', ')}${g.length > 2 ? ` and ${g.length - 2} more` : ''} inside now` : ''].filter(Boolean).join(' · ')}</small></span></button></li> }
  return <Sheet title="Places you can step into"><h3>Malls, the nearest first</h3><ul className="list doors">{malls.map(({ r, d }) => row(r, [d < 950 ? `${Math.max(50, Math.round(d / 50) * 50)} m away` : `${(d / 1000).toFixed(d < 9500 ? 1 : 0)} km away`, `${floorsOf(r).filter(q => q.floor >= 0).length} floors${floorsOf(r).some(q => q.floor < 0) ? ' and parking' : ''}`, ...(shutAt(r) ? [shutAt(r)] : [])]))}</ul>
    {byDoor.list && <><h3>Shops and restaurants near here</h3><Shops /><h3>Houses of worship near here</h3><Worship /><h3>Schools and colleges near here</h3><Learning kinds={['school', 'college']} icon="school" /><h3>Hospitals near here</h3><Learning kinds={['hospital']} icon="cross" /><h3>Hotels near here</h3><Learning kinds={['hotel']} icon="bed" /><h3>Police, courts, post offices, fire stations, libraries</h3><Learning kinds={['civic']} icon="badge" out={false} /><h3>Cinemas, theatres, halls, museums, markets</h3><Learning kinds={['civic']} icon="film" out /></>}<h3>Stadiums</h3><Stadiums /><h3>Local trains</h3><Trains /><h3>Metro</h3><Metros /><h3>Ferries</h3><Ferries /><h3>Buses near you</h3><Buses /><h3>Rickshaw, taxi, scooter</h3><Hire /><h3>Planes at the airport</h3><Planes /><h3>Homes</h3><ul className="list doors">{all.filter(r => r.kind === 'home').map(r => row(r, []))}</ul>
    <p className="hint">More doors open with every update. The insides are our own design, with invented shops; the buildings, tracks and stations lie where they lie in Mumbai. A mall can be shut or half empty in reality: the map does not say so. Every faith has its rooms in the way of its own houses; how a certain one looks inside is not known to us. Names and places of shops come from the free map; what each sells is told from its name, and its hours are our guess.</p></Sheet>
}
