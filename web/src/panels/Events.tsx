import { useCallback, useEffect, useRef, useState } from 'react'
import { api, areaAt, get, now, phone, select, set, small, toast, useStore, world, type Agent, type Line, type Meeting, type Woe } from '../net'
import { runs } from '../scene/cricket'
import { fixture, score as board } from '../scene/match'
import { ARENAS, type Arena } from '../scene/real/arenalist'
import { late, lateBy } from '../scene/timetable'
import { LINE } from '../scene/tracks'
import { clock } from './Log'
import { Slide } from './slide'
import { Go, Icon } from './ui'
import { rs } from '../rupees'

const KIND: Record<string, string> = { gathering: 'Gathering', cricket: 'Gully cricket', tournament: 'Tournament', party: 'Party', wedding: 'Wedding', festival: 'Festival', fair: 'Fair', match: 'Match', stadium: 'Match in the stadium', exercise: 'Morning exercise', games: 'Carrom and chess', talk: 'Talk', music: 'Music', stories: 'Stories' }
/** Where somebody can take part, or only watch. */
const SPORT = ['cricket', 'tournament', 'match']
const FILTERS = [['all', 'All'], ['now', 'Now'], ['sport', 'Sport'], ['fest', 'Festival'], ['party', 'Party'], ['near', 'Near me']] as const
type Filter = typeof FILTERS[number][0]
const NEAR = 3000
const fits = (m: Meeting, f: Filter, at: [number, number], t: number) => f === 'all' || (f === 'now' ? t >= m.at : f === 'sport' ? SPORT.includes(m.kind) || m.kind === 'stadium' : f === 'fest' ? ['festival', 'fair', 'wedding'].includes(m.kind) : f === 'party' ? ['party', 'music'].includes(m.kind) : Math.hypot(m.x - at[0], m.z - at[1]) < NEAR)
/** Real time in short words: a day of the city is only four hours long. */
export const wait = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }
const title = (m: Meeting) => m.name || m.text
/** Who is at an event now, and who is on the way there, seen from what everybody does. */
export function folk(m: Meeting) {
  const here: Agent[] = [], way: Agent[] = [], n = title(m); for (const a of world.agents.values()) {
    if (a.act.kind === 'walk' || a.act.kind === 'ride') { if (a.act.label.includes('going to ' + n) || a.act.next?.includes('join ' + n)) way.push(a) } else if (m.guests.includes(a.id) || a.act.label === 'waiting for ' + n) { if (Math.hypot(a.act.x - m.x, a.act.z - m.z) < (m.kind === 'stadium' ? 300 : 15)) here.push(a) }
  } return { here, way }
}
/** The score of a match, worked out from the same balls that the 3D city shows. */
/** The stadium in which an event takes place, and what its board says. */
const arena = (m: Meeting) => m.kind === 'stadium' ? ARENAS.find(a => a.name === m.where) : undefined
export const score = (m: Meeting, t: number) => { const a = arena(m), l = get().layout; if (a && l) { const g = t < m.at ? null : fixture(l, ARENAS.indexOf(a), Math.min(t, m.until - 41)), s = g && board(g, t); return s && s.big !== 'v' ? `${s.big}, ${s.small}` : '' } if (!SPORT.includes(m.kind) || t < m.at + 10) return ''; const [n, out, balls] = runs(Math.floor(m.at / 10), Math.floor(Math.min(t, m.until) / 10)); return `${n} for ${out} after ${Math.floor(balls / 6)}.${balls % 6} overs` }
const known = (t: number) => [...world.meetings.values()].filter(m => m.until > t).sort((a, b) => a.at - b.at)
export const openEvents = (on: boolean) => { localStorage.setItem('events', on ? '1' : ''); set(on ? { eventsOpen: true, dialog: null } : { eventsOpen: false }) }

/** One line above the news: what is on in the city today. */
export function WhatsOn() {
  useStore(s => s.events); const open = useStore(s => s.eventsOpen), t = now(), n = known(t).length, f = world.festival && t < world.festival.until ? world.festival : null
  const woes = [...world.troubles.values()].filter(w => t < w.until), said = woes.map(w => <li key={w.id} className="woe">{WOE[w.kind](w.name)}, until about {clock(w.until)}</li>)
  const slow = [...new Set(late.list.map(q => q.corr))].filter(c => LINE[c]).map(c => [c, Math.round(lateBy({ corr: c } as Line, t) / (get().layout?.minute ?? 10))] as const).filter(q => q[1] >= 2); if (slow.length) said.push(<li key="late" className="woe">Trains late in the rain: {slow.map(([c, m]) => `${LINE[c].name.replace(/ line$/i, '')} ${m} min`).join(', ')}</li>)
  return <>{said}{(n || f) && !open ? <li className="on"><button onClick={() => openEvents(true)}><Icon n="flag" s={15} /> {f ? `${f.name} today` : 'What is on'}{n ? `, ${n} ${n === 1 ? 'event' : 'events'}` : ''}</button></li> : null}</>
}
const WOE: Record<Woe['kind'], (n: string) => string> = { flood: n => `Water in the streets at ${n}`, local: n => `Packed trains on the ${n}`, power: n => `Power cut in ${n}`, taps: n => `No water in the taps in ${n}`, fire: n => `A small fire at ${n}` }
type Sent = { who: string; event: string | null; name: string; state: string; why: string; play: boolean; t: number }
type Mine = { can: Record<string, Record<string, [string, string]>>; sent: Sent[] }

/** The list at the side: everything that is on, soon or later today, where one can go, and send the own people to. */
export function Events({ go, at, seat }: { /** Only where there is a 3D city to sit in. */ seat?: (a: Arena) => void; go: (x: number, z: number) => void; at: () => [number, number] }) {
  const open = useStore(s => s.eventsOpen), sel = useStore(s => s.sel), l = useStore(s => s.layout), live = useStore(s => s.status === 'live'); useStore(s => s.events)
  const [, tick] = useState(0), tab = useRef<HTMLButtonElement>(null), used = useRef(false); useEffect(() => { const i = setInterval(() => tick(n => n + 1), open ? 2000 : 15000); return () => clearInterval(i) }, [open])
  if (!l || !live) return null
  const t = now(), list = known(t), on = list.filter(m => t >= m.at).length, shut = () => { openEvents(false); used.current = true; setTimeout(() => tab.current?.focus({ preventScroll: true })) }
  if (!open) return <button ref={tab} className={'evtab' + (sel ? ' away' : '')} aria-expanded={false} title={on ? `${on} on now, ${list.length} in all` : `${list.length} events today`} onClick={() => { used.current = true; openEvents(true) }}><Icon n="flag" s={18} />Events<b>{list.length}</b>{on > 0 && <i>{on} now</i>}</button>
  return <List {...{ go, at, seat, list, on, t, shut }} away={!!sel} focus={used.current} />
}
function List({ seat, go, at, list, on, t, shut, away, focus }: { seat?: (a: Arena) => void; go: (x: number, z: number) => void; at: () => [number, number]; list: Meeting[]; on: number; t: number; shut: () => void; away: boolean; focus: boolean }) {
  const me = useStore(s => s.me), l = useStore(s => s.layout)!, [filter, setFilter] = useState<Filter>('all'), [who, setWho] = useState(''), [mine, setMine] = useState<Mine | null>(null), head = useRef<HTMLHeadingElement>(null), people = me?.agents.length ?? 0
  const load = useCallback(() => api<Mine>('/events/mine' + (who ? '?event=' + who : '')).then(setMine).catch(() => {}), [who])
  useEffect(() => { if (focus) head.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (!people) { setMine(null); return } load(); const i = setInterval(() => { if (!document.hidden) load() }, 10000); return () => clearInterval(i) }, [people, me?.name, load])
  const eye = at(), far = (m: Meeting) => Math.hypot(m.x - eye[0], m.z - eye[1]), shown = list.filter(m => fits(m, filter, eye, t)); if (filter === 'near') shown.sort((a, b) => Number(t < a.at) - Number(t < b.at) || far(a) - far(b))
  const parts = [['On now', shown.filter(m => t >= m.at)], ['Soon', shown.filter(m => t < m.at && m.at - t < 1800)], ['Later', shown.filter(m => m.at - t >= 1800)]] as const, fest = world.festival && t < world.festival.until ? world.festival : null
  const street = filter === 'all' || filter === 'now' ? [...world.agents.values()].filter(a => a.act.kind === 'work' && /^(singing|sing |painting a wall|practising)/.test(a.act.label)).slice(0, 4) : [], done = (mine?.sent ?? []).filter(s => s.state !== 'open').slice(0, 3)
  return <Slide name={'evs' + (away ? ' beside' : '')} label="Events in the city" close={shut} idle={away && small()} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); shut() } }}>
    <header><div className="who"><h2 ref={head} tabIndex={-1}>Events</h2><p>{on ? `${on} on now` : 'Nothing on right now'}{list.length > on ? `, ${list.length - on} later` : ''}{fest ? `. Today is ${fest.name}` : ''}</p></div><button className="icon" aria-label="Close the list of events" onClick={shut}><Icon n="close" /></button></header>
    <div className="body all">
      <div className="chips tight" role="group" aria-label="Show only">{FILTERS.map(([k, n]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}</button>)}</div>
      <div className="tabbed">
      {!people && <p className="hint bring">{me ? 'Bring someone to Mumbai, then you can send them to any of these.' : 'Sign in and bring someone to Mumbai, then you can send them to any of these.'} <button className="name" onClick={() => set({ dialog: me ? 'add' : 'signin' })}>{me ? 'Bring someone' : 'Sign in'}</button></p>}
      {done.length > 0 && <ul className="came" aria-label="What your people did">{done.map(s => <li key={s.who + s.t} className={s.state}><b>{world.agents.get(s.who)?.name.split(' ')[0]}</b>, {s.name}: {s.why || (s.state === 'done' ? 'was there.' : 'did not get there.')}</li>)}</ul>}
      {!shown.length && <p className="hint">{list.length ? filter === 'near' ? 'Nothing within 3 km of where you look. Try All.' : 'Nothing of this kind today. Try All.' : 'Nothing is planned right now. The next morning in the city brings new events.'}</p>}
      {parts.map(([n, part]) => part.length > 0 && <section key={n} aria-label={n}><h3>{n}</h3><ul>{part.map(m => <Row key={m.id} {...{ seat, m, t, go, mine, load }} area={areaAt(l, m.x, m.z).name} open={who === m.id} toggle={() => setWho(who === m.id ? '' : m.id)} people={me?.agents ?? []} />)}</ul></section>)}
      {street.length > 0 && <section aria-label="On the street"><h3>On the street</h3><ul>{street.map(a => <li key={a.id} className="busk"><div className="t"><b>{a.name.split(' ')[0]} is {a.act.label.replace(/^sing /, 'singing ')}</b></div><span>{l.places[a.act.place ?? '']?.name ?? areaAt(l, a.act.x, a.act.z).name}, {areaAt(l, a.act.x, a.act.z).name}</span><p className="do"><button className="soft" onClick={() => select(a.id)}><Icon n="pin" s={16} /> Go there</button></p></li>)}</ul></section>}
      <p className="hint">Minutes are your own time. A day of the city lasts {Math.round(l.minute * 1440 / 360) / 10} hours, and clock times are those of the city. People who live here go by themselves when they are near, free and able to pay.</p>
      </div>
    </div>
  </Slide>
}
function Row({ seat, m, t, area, go, open, toggle, people, mine, load }: { seat?: (a: Arena) => void; m: Meeting; t: number; area: string; go: (x: number, z: number) => void; open: boolean; toggle: () => void; people: string[]; mine: Mine | null; load: () => Promise<unknown> }) {
  const on = t >= m.at, { here, way } = folk(m), host = m.by ? world.agents.get(m.by) : null, sport = SPORT.includes(m.kind), runs_ = score(m, t), where = m.where && !m.where.includes(area) ? `${m.where}, ${area}` : m.where ?? area, can = mine?.can[m.id], busy = people.filter(id => ['way', 'there'].includes(can?.[id]?.[0] ?? '') || mine?.sent.some(s => s.who === id && s.event === m.id && s.state === 'open'))
  const send = (id: string, play: boolean) => async () => { const r = await api<{ how: string; why: string }>(`/agents/${id}/send`, 'POST', { event: m.id, play }), n = world.agents.get(id)?.name.split(' ')[0]; toast(r.how === 'no' ? `${n} cannot go. ${r.why}.` : r.how === 'way' ? `${n} is on the way.` : `${n} will go. ${r.why}.`); await load() }
  const doing = (id: string) => { const a = world.agents.get(id), c = can?.[id]; return !a || !c ? '' : c[0] === 'there' ? `There: ${a.act.label}` : c[0] === 'way' ? 'On the way' : on ? 'Setting off' : 'Will set off in time' }
  return <li className={on ? 'on' : ''}>
    <div className="t"><b>{title(m)}</b><em className={on ? 'now' : ''}>{on ? `${wait(m.until - t)} left` : `in ${wait(m.at - t)}`}</em></div>
    <span>{KIND[m.kind] ?? 'Event'}, {clock(m.at)} to {clock(m.until)}</span><span>{where}</span>
    {runs_ && <span className="score">Score {runs_}</span>}
    <span>{m.kind === 'tournament' ? `Playing costs ${rs(m.price)}, watching is free. Prize: the entry money and up to ${rs(2400)}` : m.price ? `Entry ${rs(m.price)}` : 'Free'}{on || here.length || way.length ? `. ${here.length} here${way.length ? `, ${way.length} on the way` : ''}` : ''}</span>
    {busy.map(id => <span key={id} className="mineat"><b>{world.agents.get(id)?.name.split(' ')[0]}</b> {doing(id)}</span>)}
    <p className="do"><button className="soft" aria-label={`Go there: ${title(m)}`} onClick={() => { if (phone) openEvents(false); const a = arena(m); if (a) go(a.x, a.z); else go(m.x, m.z) }}><Icon n="pin" s={16} /> Go there</button>{seat && arena(m) && <button className="soft" aria-label={`Take a seat: ${title(m)}`} onClick={() => { if (phone) openEvents(false); seat(arena(m)!) }}><Icon n="stadium" s={16} /> Take a seat</button>}<button className="soft" aria-expanded={open} aria-label={`${people.length ? 'Send somebody' : 'More'}: ${title(m)}`} onClick={toggle}>{people.length ? 'Send…' : 'More'}<Icon n={open ? 'up' : 'down'} s={16} /></button></p>
    {open && <div className="more"><p>{m.text && m.text !== title(m) ? m.text + '. ' : ''}{host && <>Held by <button className="name" onClick={() => select(host.id)}>{host.name}</button>. </>}{here.length > 0 && <>Here: {here.slice(0, 5).map(a => a.name.split(' ')[0]).join(', ')}{here.length > 5 ? ` and ${here.length - 5} more` : ''}.</>}</p>
      {!people.length && <p>Only people whom you brought to Mumbai can be sent by you.</p>}
      {people.map(id => { const a = world.agents.get(id), c = can?.[id], first = a?.name.split(' ')[0]; if (!a) return null; const no = !c || c[0] === 'no', there = c?.[0] === 'there', plays = m.players?.includes(id); return <div key={id} className={'one' + (c?.[0] === 'no' ? ' no' : '')}><p><b>{first}</b><small id={`${m.id}${id}`}>{c ? c[1] : 'Asking…'}</small></p>
        <span><Go className={sport ? 'soft' : 'main'} disabled={no || there || c?.[0] === 'way'} run={send(id, false)}>{sport ? 'Watch' : `Send ${first}`}</Go>{sport && <Go disabled={no || plays && there} run={send(id, true)}>Take part</Go>}</span></div> })}
    </div>}
  </li>
}
