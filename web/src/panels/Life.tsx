import { useEffect, useState } from 'react'
import { phone, set, useStore, world } from '../net'
import { foot } from '../scene/foot'
import { rs } from '../rupees'
import { full, LEVELS, share } from '../play/firm'
import { told } from '../play/sky'
import { standing, trades } from '../play/houses'
import { useBank } from '../play/purse'
import { worth } from '../play/goods'
import { mine } from '../play/line'
import { others } from '../play/others'
import { leave as alone } from '../play/together'
import { bye, company, greet, hearts, LEVEL, own, useFolk } from '../play/folk'
import { anew, beat, exam, insure, find, firm, guide, KEYS, lesson, playing, sky, stopWork, take, useGoods, useNow } from '../play/now'
import { walk } from './Walk'
import { DEGREES, EXAM, EXTRA, missing, UNIVERSITY, waits } from '../play/school'
import { AtBank } from './Bank'
import { AtHome, Due } from './Home'
import { Certificate } from './Exam'
import { held, useShares } from '../play/shares'
import { lessonAt } from '../play/fame'
import { AskedHome } from './Family'
import { COVER, sheet as bodily } from '../play/body'
import { ContestBar } from './Contest'
import { Calm, LawBar } from './Law'
import { OnMission } from './Mission'
import { Ringing } from './Phone'
import { Owned } from './Shop'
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
    <div className="lifetop"><button className="lifebar" aria-label={`${rs(life.money)}, food ${Math.round(life.food)}, rest ${Math.round(life.rest)}, health ${Math.round(life.health)} of 100. Open your life`} title="Your life" onClick={() => set({ dialog: 'life' })}>
      <span><b>{rs(life.money)}</b><small>Day {life.day}</small></span>{BARS.map(([k, icon]) => <span key={k} className={'gauge ' + k + (life[k] < 25 ? ' low' : '')}><Icon n={icon} s={15} /><i className="fill"><i style={{ width: `${life[k]}%` }} /></i></span>)}</button><button className="handy" aria-label="Your phone" title="Your phone" onClick={() => set({ dialog: 'phone' })}><Icon n="phone" s={21} /></button></div>
    <Asked /><AskedHome /><LawBar /><Ringing /><Along /><Friends /><ContestBar /><OnMission /><Goal /><Carried /><Due /><Busy />
    {!busy && offers.slice(0, 3).map((o, i) => <button key={o.id} className={'offer' + (o.no ? ' not' : '')} onClick={() => take(o)}>{KEYS[i] ? <kbd>{KEYS[i]}</kbd> : <Icon n={o.icon} s={18} />}<span><b>{o.text}</b>{o.no ? <small>{o.no}</small> : o.n ? <small>{o.n > 0 ? '+' : ''}{rs(o.n)}{o.at && ` · ${o.at}`}</small> : o.at && <small>{o.at}</small>}</span></button>)}
  </div>
  <div className={'nightfall' + (dark ? ' on' : '')} aria-live="polite"><p>{dark}</p></div>
  {life.over && <div className="veil"><div className="sheet over" role="dialog" aria-modal aria-label="This life is over"><div className="body"><h2>This life is over</h2><p>{life.over}</p><dl><div><dt>Days</dt><dd>{life.day}</dd></div><div><dt>Earned</dt><dd>{rs(life.earned)}</dd></div><div><dt>Shifts</dt><dd>{life.shifts}</dd></div></dl><p>The city goes on, and so can you: with the same looks, and {rs(4000)} in the pocket.</p><div className="row"><button className="main" autoFocus onClick={() => void anew()}>Begin a new life</button><button className="soft" onClick={() => walk(false)}>Look around from above</button></div></div></div></div>}</>
}
const WANTS = [['food', 'food', 'Food'], ['work', 'work', 'Work'], ['doctor', 'cross', 'Doctor'], ['school', 'school', 'School']] as const
/** All about his life: what he has, where he lives, what he can, and what happened. */
export function LifeSheet() {
  const self = useStore(s => s.self), on = useStore(s => playing(s)), { life: l, data } = useNow(), trades = Object.entries(l.trades).sort((p, q) => q[1] - p[1])
  return <Sheet title={self?.name ? `The life of ${self.name}` : 'Your life'}><dl className="sums"><div><dt>In the pocket</dt><dd>{rs(l.money)}</dd></div>{l.debt > 0 && <div><dt>Owed</dt><dd className="due">{rs(l.debt)}</dd></div>}<div><dt>Earned so far</dt><dd>{rs(l.earned)}</dd></div><div><dt>Day</dt><dd>{l.day}</dd></div></dl><Worth />
    <div className="gauges">{BARS.map(([k, icon, name]) => <span key={k} className={'gauge ' + k + (l[k] < 25 ? ' low' : '')}><Icon n={icon} s={17} /><small>{name}</small><i className="fill"><i style={{ width: `${l[k]}%` }} /></i><small>{Math.round(l[k])}</small></span>)}</div>
    <p className="hint">Time passes only while you play. Eat, sleep and earn: whoever has an empty stomach or no sleep gets weak, then ill, and can die.</p>
    {on && <Weather />}
    {on && data && <><h3>Show me the way to the nearest</h3><div className="row wants">{WANTS.map(([w, icon, name]) => <button key={w} className="soft" onClick={() => guide(w)}><Icon n={icon} s={17} /> {name}</button>)}{l.room && <button className="soft" onClick={() => guide('home')}><Icon n="home" s={17} /> My home</button>}</div></>}
    <AtBank on={on} />
    {on && <Known />}
    <AtHome on={on} />
    <Vehicle on={on} />
    <Owned on={on} />
    <h3>Your body</h3><ul className="plain">{bodily(l).map(t => <li key={t}>{t}</li>)}</ul>{on && <button className="soft" disabled={!l.cover && (l.money < COVER || l.ill > 0 || l.cold)} onClick={insure}><Icon n="shield" s={17} /> {l.cover ? 'End the insurance' : `Insure yourself for ${rs(COVER)} a month`}</button>}
    <h3>Business</h3>{l.firms.length ? <ul className="list">{l.firms.map(f => <li key={f.id}><button onClick={() => { firm.choose(f.id); set({ dialog: 'firm' }) }}><Icon n="shop" /><span><b>{f.name}</b><small>{LEVELS[f.level].is[0].toUpperCase() + LEVELS[f.level].is.slice(1)}{f.area && ` in ${f.area}`} · {full(f) ? 'the till is full' : `${rs(f.till)} in the till`}</small></span></button></li>)}</ul> : <p>None yet. With {rs(6000)} you can open a stall of your own, it can grow into a company, and you can have five of them.</p>}{on && <div className="row">{!l.firm && <button className="soft" onClick={() => set({ dialog: 'firm' })}><Icon n="shop" s={17} /> Open a business</button>}<button className="soft" onClick={() => set({ dialog: 'houses' })}><Icon n="work" s={17} /> Companies of the city</button></div>}
    <h3>Work</h3>{trades.length ? <ul className="plain">{trades.slice(0, 6).map(([t, n]) => <li key={t}><b>{t[0].toUpperCase() + t.slice(1)}</b> {n} {n === 1 ? 'shift' : 'shifts'}{n < 40 && `, a better wage after ${n < 15 ? 15 : 40}`}</li>)}</ul> : <p>No shift so far. Stalls, shops, offices, stations and hospitals all need hands: stand there, and the work is offered.</p>}
    {l.degrees.length > 0 && <><h3>Degrees</h3><ul className="plain">{l.degrees.map(d => <li key={d}><b>{DEGREES[d]?.name}</b> {DEGREES[d]?.short}</li>)}</ul></>}{(l.certs.length > 0 || Object.keys(l.study).length > 0) && data && <><h3>Learned</h3><ul className="plain">{Object.entries(l.study).filter(([k]) => data.courses[k]).map(([k, n]) => <li key={k}><b>{data.courses[k][0]}</b> {l.certs.includes(k) ? 'finished' : `${n} of ${data.courses[k][2]} lessons`}</li>)}</ul></>}
    {on && <Calm />}
    <h3>What happened</h3><ol className="plain lines">{[...l.lines].reverse().slice(0, 30).map((q, i) => <li key={l.lines.length - i}><small>Day {q.day}</small><span>{q.text}</span>{q.n ? <b className={q.n > 0 ? 'plus' : ''}>{q.n > 0 ? '+' : ''}{rs(q.n)}</b> : null}</li>)}</ol>
    <button className="bad" onClick={() => { if (confirm('Begin a new life? Money, the accounts at the bank, home, trades and courses of this one are gone.')) { set({ dialog: null }); void anew() } }}>Begin a new life</button></Sheet>
}
/** What the weather and the hour do to him and to the city just now. */
function Weather() { const soak = useNow(s => Math.round(s.life.soak / 20)), cold = useNow(s => s.life.cold), list = told(sky(), { soak: soak * 20, cold }); return list.length ? <ul className="plain sky">{list.map(q => <li key={q}>{q}</li>)}</ul> : null }
/** All that he has, in one word, and how far it is to the next. */
function Worth() {
  const l = useNow(s => s.life), b = useBank(s => s.b), put = (b?.sav?.n ?? 0) + (b?.cur?.n ?? 0) + (b?.fds ?? []).reduce((n, f) => n + f.now, 0), owed = l.debt + (b?.loan?.left ?? 0), firms = l.firms.reduce((n, f) => n + share(f, mine.id), 0), all = l.money + put + firms + worth(useGoods(s => s.g)) + held(useShares(s => s.m), useShares(s => s.own)) - owed, q = standing(all)
  return <div className="worth"><p><b>{q.name}</b><small>{rs(Math.round(all))} in all: pocket, bank, business and what you own{owed > 0 && ', less what is owed'}</small></p>{q.next && <><i className="fill"><i style={{ width: `${q.k * 100}%` }} /></i><small>{q.next}: from {rs(q.to)}</small></>}</div>
}
/** Whom of the people he knows, the best friends first, and his own agents. */
function Known() {
  const ties = useFolk(s => s.ties), me = useStore(s => s.me), ids = [...new Set([...(me?.agents ?? []), ...Object.keys(ties)])].map(id => world.agents.get(id)).filter(a => !!a).sort((a, b) => Number(own(b.id)) - Number(own(a.id)) || (ties[b.id] ?? 0) - (ties[a.id] ?? 0))
  return <><h3>People you know</h3>{ids.length ? <ul className="list mates">{ids.slice(0, 20).map(a => <li key={a.id}><button onClick={() => find(a.id)}><Icon n="people" /><span><b>{a.name}</b><small>{own(a.id) ? 'Yours' : LEVEL(ties[a.id] ?? 0)} · {a.act.label} · Show the way</small></span></button><Hearts n={ties[a.id] ?? 0} /></li>)}</ul> : <p>Nobody yet. Everybody in the street can be talked to: stand beside somebody, and the button appears.</p>}</>
}
export const Hearts = ({ n }: { n: number }) => <span className="hearts" role="img" aria-label={`${hearts(n)} of 5 hearts`}>{[1, 2, 3, 4, 5].map(k => <svg key={k} width="13" height="12" viewBox="0 0 13 12" className={k <= hearts(n) ? 'on' : ''}><path d="M6.500 11.500 1.300 6.300A3.200 3.200 0 0 1 6.500 2.400a3.200 3.200 0 0 1 5.200 3.900Z" /></svg>)}</span>
/** At a school or a college: the courses, and what each is good for. */
export function Courses() {
  const { life: l, data, offers } = useNow(); if (!data) return null; const here = offers.some(o => o.kind === 'learn')
  return <Sheet title="Courses"><p>A course has some lessons of half a minute each. With it the same work pays more, and some work is only for those who have learned it.</p><ul className="list">{Object.entries(data.courses).map(([id, [name, , lessons, full]]) => { const price = lessonAt(full), jobs = trades(data, id), has = l.certs.includes(id), n = l.study[id] ?? 0; return jobs.length ? <li key={id}><button disabled={has || !here || l.money < price} onClick={() => lesson(id)}><Icon n={has ? 'badge' : 'school'} /><span><b>{name}</b><small>{has ? 'Finished' : `${rs(price)} a lesson · ${n ? `${n} of ` : ''}${lessons} lessons`} · for {jobs.slice(0, 3).join(', ')}{jobs.length > 3 ? ' and more' : ''}</small></span></button></li> : null })}</ul><h3>{UNIVERSITY}</h3><p>A degree needs two finished courses and an exam of {EXAM.ask} questions, {EXAM.right} of them right. After that every shift in its trades brings {rs(EXTRA)} more, and only with one can somebody become a director.</p><ul className="list">{Object.entries(DEGREES).map(([id, q]) => { const no = missing(l, id), has = l.degrees.includes(id), left = waits(l, 'exam ' + id); return <li key={id}><button disabled={has || !here || no.length > 0 || left > 0 || l.money < q.fee} onClick={() => exam.sit(id)}><Icon n={has ? 'badge' : 'school'} /><span><b>{q.name}</b><small>{has ? 'You have it' : no.length ? `First: ${no.map(c => data.courses[c][0]).join(' and ')}` : left ? `Again in ${Math.ceil(left / 60)} minutes of play` : `The exam costs ${rs(q.fee)}`} · for {q.trades.slice(0, 3).join(', ')}</small></span></button></li> })}</ul>{l.degrees.map(d => <Certificate key={d} d={d} save />)}{!here && <p className="hint">Go to a school to take a lesson or an exam{phone ? '' : ': "Your life" shows the way'}.</p>}</Sheet>
}
