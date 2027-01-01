import { useEffect, useState } from 'react'
import { get, now, phone, set, useStore, world } from '../net'
import { foot } from '../scene/foot'
import { rs } from '../rupees'
import { crowd, full, LEVELS, MATES, rate, share, TRADES, value, WAGE, wages } from '../play/firm'
import { others } from '../play/others'
import { leave as alone } from '../play/together'
import { townHour } from '../scene/road'
import { bye, company, greet, hearts, LEVEL, own, useFolk } from '../play/folk'
import { anew, beat, find, firm, guide, KEYS, lesson, playing, stopWork, take, useNow } from '../play/now'
import { walk } from './Walk'
import { AtBank } from './Bank'
import { Vehicle } from './Drive'
import { Icon, Sheet } from './ui'

const BARS = [['food', 'food', 'Food'], ['rest', 'bed', 'Rest'], ['health', 'heart', 'Health']] as const
const far = (m: number) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`
/** The arrow to where he wants to go, turned as he looks. */
function Goal() {
  const goal = useNow(s => s.goal), [at, setAt] = useState([0, 0]); useEffect(() => { if (!goal) return; const look = () => { const x = goal.x - foot.x, z = goal.z - foot.z; setAt([Math.round(Math.hypot(x, z)), Math.round((foot.yaw - Math.atan2(x, z)) * 180 / Math.PI)]) }; look(); const i = setInterval(look, 150); return () => clearInterval(i) }, [goal])
  return goal && <div className="goal"><i style={{ transform: `rotate(${at[1]}deg)` }}><Icon n="up" s={18} /></i><span><b>{goal.name}</b><small>{far(at[0])}</small></span><button aria-label="Forget this way" onClick={() => guide('')}><Icon n="close" s={16} /></button></div>
}
/** A parcel: where it goes, and the time that is left. */
function Carried() {
  const p = useNow(s => s.parcel), age = useNow(s => s.life.age); if (!p) return null; const left = Math.round(p.until - age)
  return <div className={'offer busy' + (left < 0 ? ' late' : '')} role="status"><Icon n="swap" s={18} /><span><b>{rs(p.pay)} for the parcel</b><small>{left >= 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left for the tip` : 'Late: only a half is paid now'}</small></span></div>
}
function Busy() {
  const busy = useNow(s => s.busy), [done, setDone] = useState(0); useEffect(() => { if (!busy) return; const i = setInterval(() => setDone(Math.min(1, (performance.now() - busy.from) / (busy.until - busy.from))), 250); return () => { clearInterval(i); setDone(0) } }, [busy])
  return busy && <div className="offer busy" role="status"><Icon n={busy.what === 'work' ? 'work' : 'school'} s={18} /><span><b>{busy.text}</b><i className="fill"><i style={{ width: `${done * 100}%` }} /></i></span><button onClick={stopWork}>Stop</button></div>
}
/** With whom he goes along. */
function Along() { const id = useNow(s => s.along), o = others.get(id); return id ? <div className="goal"><i><Icon n="people" s={18} /></i><span><b>With {o?.who.name ?? 'your friend'}</b><small>{o ? 'You follow by yourself' : 'Looking for them'}</small></span><button aria-label="Go your own way" title="Go your own way" onClick={() => { alone(); useNow.setState({ along: '' }) }}><Icon n="close" s={16} /></button></div> : null }
/** People of the city who go along with him. */
function Friends() { useNow(s => s.life); return <>{company().map(a => <div className="goal" key={a.id}><i><Icon n="people" s={18} /></i><button className="name" onClick={() => greet(a.id)}><b>{a.name}</b><small>Goes along with you</small></button><button aria-label={`Part from ${a.name}`} title="Go your own way" onClick={() => void bye(a.id)}><Icon n="close" s={16} /></button></div>)}</> }
/** Somebody offers to share a business. */
function Asked() {
  const ask = useNow(s => s.ask); useEffect(() => { if (!ask) return; const i = setTimeout(() => useNow.setState({ ask: null }), 85000); return () => clearTimeout(i) }, [ask])
  return ask && <div className="asked" role="alertdialog" aria-label={`${ask.who} wants to run ${ask.firm} with you`}><p><b>{ask.who}</b> wants to run <b>{ask.firm}</b> together with you. The takings are shared, and it costs you nothing.</p><div className="row"><button className="main" onClick={() => void firm.answer(true)}>Join</button><button className="soft" onClick={() => void firm.answer(false)}>No, thank you</button></div></div>
}
/** The purse, hunger, rest and health of whoever plays, and what he can do where he stands. */
export function LifeBar() {
  const on = useStore(s => playing(s)), { life, offers, busy, dark } = useNow()
  useEffect(() => { const i = setInterval(beat, on ? 500 : 1500); beat(); return () => clearInterval(i) }, [on])
  if (!on) return null
  return <><div className="life">
    <button className="lifebar" aria-label={`${rs(life.money)}, food ${Math.round(life.food)}, rest ${Math.round(life.rest)}, health ${Math.round(life.health)} of 100. Open your life`} title="Your life" onClick={() => set({ dialog: 'life' })}>
      <span><b>{rs(life.money)}</b><small>Day {life.day}</small></span>{BARS.map(([k, icon]) => <span key={k} className={'gauge ' + k + (life[k] < 25 ? ' low' : '')}><Icon n={icon} s={15} /><i className="fill"><i style={{ width: `${life[k]}%` }} /></i></span>)}</button>
    <Asked /><Along /><Friends /><Goal /><Carried /><Busy />
    {!busy && offers.slice(0, 3).map((o, i) => <button key={o.id} className={'offer' + (o.no ? ' not' : '')} onClick={() => take(o)}>{KEYS[i] ? <kbd>{KEYS[i]}</kbd> : <Icon n={o.icon} s={18} />}<span><b>{o.text}</b>{o.no ? <small>{o.no}</small> : o.n ? <small>{o.n > 0 ? '+' : ''}{rs(o.n)}{o.at && ` · ${o.at}`}</small> : o.at && <small>{o.at}</small>}</span></button>)}
  </div>
  <div className={'nightfall' + (dark ? ' on' : '')} aria-live="polite"><p>{dark}</p></div>
  {life.over && <div className="veil"><div className="sheet over" role="dialog" aria-modal aria-label="This life is over"><div className="body"><h2>This life is over</h2><p>{life.over}</p><dl><div><dt>Days</dt><dd>{life.day}</dd></div><div><dt>Earned</dt><dd>{rs(life.earned)}</dd></div><div><dt>Shifts</dt><dd>{life.shifts}</dd></div></dl><p>The city goes on, and so can you: with the same looks, and {rs(4000)} in the pocket.</p><div className="row"><button className="main" autoFocus onClick={() => void anew()}>Begin a new life</button><button className="soft" onClick={() => walk(false)}>Look around from above</button></div></div></div></div>}</>
}
const WANTS = [['food', 'food', 'Food'], ['work', 'work', 'Work'], ['doctor', 'cross', 'Doctor'], ['school', 'school', 'School']] as const
/** All about his life: what he has, where he lives, what he can, and what happened. */
export function LifeSheet() {
  const self = useStore(s => s.self), on = useStore(s => playing(s)), { life: l, data } = useNow(), trades = Object.entries(l.trades).sort((p, q) => q[1] - p[1])
  return <Sheet title={self?.name ? `The life of ${self.name}` : 'Your life'}><dl className="sums"><div><dt>In the pocket</dt><dd>{rs(l.money)}</dd></div>{l.debt > 0 && <div><dt>Owed</dt><dd className="due">{rs(l.debt)}</dd></div>}<div><dt>Earned so far</dt><dd>{rs(l.earned)}</dd></div><div><dt>Day</dt><dd>{l.day}</dd></div></dl>
    <div className="gauges">{BARS.map(([k, icon, name]) => <span key={k} className={'gauge ' + k + (l[k] < 25 ? ' low' : '')}><Icon n={icon} s={17} /><small>{name}</small><i className="fill"><i style={{ width: `${l[k]}%` }} /></i><small>{Math.round(l[k])}</small></span>)}</div>
    <p className="hint">Time passes only while you play. Eat, sleep and earn: whoever has an empty stomach or no sleep gets weak, then ill, and can die.</p>
    {on && data && <><h3>Show me the way to the nearest</h3><div className="row wants">{WANTS.map(([w, icon, name]) => <button key={w} className="soft" onClick={() => guide(w)}><Icon n={icon} s={17} /> {name}</button>)}{l.room && <button className="soft" onClick={() => guide('home')}><Icon n="home" s={17} /> My home</button>}</div></>}
    <AtBank on={on} />
    {on && <Known />}
    <h3>Home</h3><p>{l.room ? `A rented room${l.room.area ? ` in ${l.room.area}` : ''}, ${rs(400)} for each night you sleep there.` : `None yet. Walk to the door of a house with homes and rent a room: ${rs(400)} a night. A bench costs nothing, and the back pays for it.`}</p>
    <Vehicle on={on} />
    <h3>Business</h3>{l.firm ? <p><b>{l.firm.name}</b>, {LEVELS[l.firm.level].is}{l.firm.area && ` in ${l.firm.area}`}. {full(l.firm) ? 'The till is full.' : `${rs(l.firm.till)} in the till.`}</p> : <p>None yet. With {rs(6000)} you can open a stall of your own, and it can grow into a company.</p>}{on && <div className="row"><button className="soft" onClick={() => set({ dialog: 'firm' })}><Icon n="shop" s={17} /> {l.firm ? 'Look after it' : 'Open a business'}</button>{l.firm && <button className="soft" onClick={() => guide('firm')}><Icon n="way" s={17} /> Show the way</button>}</div>}
    <h3>Work</h3>{trades.length ? <ul className="plain">{trades.slice(0, 6).map(([t, n]) => <li key={t}><b>{t[0].toUpperCase() + t.slice(1)}</b> {n} {n === 1 ? 'shift' : 'shifts'}{n < 40 && `, a better wage after ${n < 15 ? 15 : 40}`}</li>)}</ul> : <p>No shift so far. Stalls, shops, offices, stations and hospitals all need hands: stand there, and the work is offered.</p>}
    {(l.certs.length > 0 || Object.keys(l.study).length > 0) && data && <><h3>Learned</h3><ul className="plain">{Object.entries(l.study).filter(([k]) => data.courses[k]).map(([k, n]) => <li key={k}><b>{data.courses[k][0]}</b> {l.certs.includes(k) ? 'finished' : `${n} of ${data.courses[k][2]} lessons`}</li>)}</ul></>}
    <h3>What happened</h3><ol className="plain lines">{[...l.lines].reverse().slice(0, 30).map((q, i) => <li key={l.lines.length - i}><small>Day {q.day}</small><span>{q.text}</span>{q.n ? <b className={q.n > 0 ? 'plus' : ''}>{q.n > 0 ? '+' : ''}{rs(q.n)}</b> : null}</li>)}</ol>
    <button className="bad" onClick={() => { if (confirm('Begin a new life? Money, the accounts at the bank, home, trades and courses of this one are gone.')) { set({ dialog: null }); void anew() } }}>Begin a new life</button></Sheet>
}
/** Whom of the people he knows, the best friends first, and his own agents. */
function Known() {
  const ties = useFolk(s => s.ties), me = useStore(s => s.me), ids = [...new Set([...(me?.agents ?? []), ...Object.keys(ties)])].map(id => world.agents.get(id)).filter(a => !!a).sort((a, b) => Number(own(b.id)) - Number(own(a.id)) || (ties[b.id] ?? 0) - (ties[a.id] ?? 0))
  return <><h3>People you know</h3>{ids.length ? <ul className="list mates">{ids.slice(0, 20).map(a => <li key={a.id}><button onClick={() => find(a.id)}><Icon n="people" /><span><b>{a.name}</b><small>{own(a.id) ? 'Yours' : LEVEL(ties[a.id] ?? 0)} · {a.act.label} · Show the way</small></span></button><Hearts n={ties[a.id] ?? 0} /></li>)}</ul> : <p>Nobody yet. Everybody in the street can be talked to: stand beside somebody, and the button appears.</p>}</>
}
export const Hearts = ({ n }: { n: number }) => <span className="hearts" role="img" aria-label={`${hearts(n)} of 5 hearts`}>{[1, 2, 3, 4, 5].map(k => <svg key={k} width="13" height="12" viewBox="0 0 13 12" className={k <= hearts(n) ? 'on' : ''}><path d="M6.500 11.500 1.300 6.300A3.200 3.200 0 0 1 6.500 2.400a3.200 3.200 0 0 1 5.200 3.900Z" /></svg>)}</span>
/** A business of his own: what to sell and under which name, and later the people, the till and the next step. */
export function FirmSheet() {
  const { life: l } = useNow(), self = useStore(s => s.self), [kind, setKind] = useState('chai'), [name, setName] = useState(''), f = l.firm, hour = townHour(get().layout!, now()); const first = (self?.name ?? '').split(' ')[0]
  if (!f) { const t = TRADES[kind], usual = first ? `${first}'s ${t.name.toLowerCase()}` : t.name
    return <Sheet title="A business of your own"><p>It stands in the street, right before you, and everybody sees it. It earns while you play: when you serve there yourself, or when you pay somebody who does. Later you can share it with friends.</p><ul className="list trades">{Object.entries(TRADES).map(([k, q]) => <li key={k}><button aria-pressed={k === kind} onClick={() => setKind(k)}><i style={{ background: q.color }} /><span><b>{q.name}</b><small>{rs(q.cost)} · best from {q.best.map(([a, b]) => `${a}:00 to ${b}:00`).join(' and ')}</small></span></button></li>)}</ul>
      <label>Its name<input value={name} maxLength={28} placeholder={usual.slice(0, 28)} onChange={e => setName(e.target.value)} /></label><div className="row"><button className="main" disabled={l.money < t.cost} onClick={() => void firm.open(kind, name || usual)}>Open it here for {rs(t.cost)}</button>{l.money < t.cost && <p className="hint">You have {rs(l.money)}.</p>}</div></Sheet> }
  const L = LEVELS[f.level], next = LEVELS[f.level + 1], t = TRADES[f.kind], near = Math.hypot(f.x - foot.x, f.z - foot.z) < 9, c = crowd(f.kind, hour)
  return <Sheet title={f.name}><dl className="sums"><div><dt>In the till</dt><dd>{rs(f.till)}</dd></div><div><dt>Taken so far</dt><dd>{rs(f.took)}</dd></div><div><dt>It is</dt><dd className="is">{L.is}</dd></div></dl><div className="gauges"><span className="gauge till"><Icon n="rupee" s={17} /><small>Till</small><i className="fill"><i style={{ width: `${f.till / L.till * 100}%` }} /></i><small>{Math.round(f.till / L.till * 100)}%</small></span></div>
    <p className="hint">{c === 0 ? 'It is night, and nobody buys.' : c > 1 ? `People want ${t.sells} now.` : 'A quiet hour.'} The till holds {rs(L.till)}: come by and empty it, or nothing more is sold.</p>
    <h3>People who work for you</h3><div className="row staff"><button className="soft" aria-label="One less" disabled={!f.staff} onClick={() => firm.hire(-1)}>-</button><b>{f.staff} of {L.staff}</b><button className="soft" aria-label="One more" disabled={f.staff >= L.staff} onClick={() => firm.hire(1)}>+</button>{L.staff > 4 && f.staff < L.staff && <button className="soft" onClick={() => firm.hire(L.staff)}>All of them</button>}</div><p className="hint">{rs(WAGE)} a minute for each while it is open, off what comes in. {f.staff ? c ? `Now it brings about ${rs(Math.max(0, rate(f, hour, false) - wages(f, hour)))} a minute, and more while you serve there.` : 'It opens again at six.' : `Without anybody it earns only while ${f.mates.length > 1 ? 'one of you serves' : 'you serve'} there.`}</p>
    <h3>Who runs it</h3><ul className="plain">{f.mates.map((m, i) => <li key={m.id}><b>{m.name}</b> {i ? '' : 'opened it, '}put in {rs(m.put)}{m.on ? '' : ', not in the city now'}{f.boss && i > 0 && <button className="soft small" onClick={() => { if (confirm(`Go on without ${m.name}? They get back a half of what they put in.`)) void firm.part(m.id) }}>Part ways</button>}</li>)}</ul><p className="hint">{f.mates.length > 1 ? `The takings go to all ${f.mates.length} in equal shares, whoever empties the till. If it is sold, each gets back according to what they put in.` : f.boss && f.mates.length < MATES ? 'Up to four friends can run it together. Stand beside one of them, press their name, and ask.' : ''}</p>
    {next && <><h3>The next step</h3><p>Make it {next.is}: about {Math.round(next.rate / L.rate * 10) / 10} times the business, with {next.staff} people.</p><button className="main" disabled={l.money < next.cost} onClick={() => void firm.grow()}>Grow for {rs(next.cost)}</button>{f.mates.length > 1 && <p className="hint">You pay it, and it counts as yours when the business is sold.</p>}</>}
    <h3>More</h3><div className="row">{!near && f.boss && <button className="soft" onClick={() => void firm.move()}>Move it here</button>}{!near && <button className="soft" onClick={() => guide('firm')}><Icon n="way" s={17} /> Show the way</button>}{f.boss ? <button className="soft" onClick={() => { if (confirm(f.mates.length > 1 ? `Sell ${f.name} for ${rs(value(f))}? About ${rs(share(f, f.mates[0].id))} of it is yours.` : `Sell ${f.name} for ${rs(value(f))}?`)) void firm.sell() }}>Sell it for {rs(value(f))}</button> : <button className="soft" onClick={() => { if (confirm(`Leave ${f.name}? You get back a half of what you put in.`)) void firm.part() }}>Leave the business</button>}</div></Sheet>
}
/** At a school or a college: the courses, and what each is good for. */
export function Courses() {
  const { life: l, data, offers } = useNow(); if (!data) return null; const here = offers.some(o => o.kind === 'learn')
  return <Sheet title="Courses"><p>A course has some lessons of half a minute each. With it the same work pays more, and some work is only for those who have learned it.</p><ul className="list">{Object.entries(data.courses).map(([id, [name, , lessons, price]]) => { const jobs = data.jobs.filter(j => j[1] === id), has = l.certs.includes(id), n = l.study[id] ?? 0; return jobs.length ? <li key={id}><button disabled={has || !here || l.money < price} onClick={() => lesson(id)}><Icon n={has ? 'badge' : 'school'} /><span><b>{name}</b><small>{has ? 'Finished' : `${rs(price)} a lesson · ${n ? `${n} of ` : ''}${lessons} lessons`} · for {jobs.slice(0, 3).map(j => j[0]).join(', ')}{jobs.length > 3 ? ' and more' : ''}</small></span></button></li> : null })}</ul>{!here && <p className="hint">Go to a school to take a lesson{phone ? '' : ': "Your life" shows the way'}.</p>}</Sheet>
}
