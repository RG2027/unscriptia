import { useEffect, useRef, useState } from 'react'
import { get, now, set, useStore } from '../net'
import { foot } from '../scene/foot'
import { rs } from '../rupees'
import { portrait } from '../scene/portrait'
import { townDay, townHour } from '../scene/road'
import { crowd, FIRMS, LEVELS, MATES, MORE, rate, share, tookOn, TRADES, value, WAGE, wageAt, wages, type Firm } from '../play/firm'
import { fortune, HOUSES, rank, RANKS, soFar, takes, walks, type House } from '../play/houses'
import { boards, opening, useJobs } from '../play/jobs'
import { mine } from '../play/line'
import { custom, firm, guide, playing, useNow } from '../play/now'
import { Icon, Sheet } from './ui'

const short = (n: number) => n >= 1e7 ? `₹${(n / 1e7).toFixed(1)} crore` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : rs(n)
/** What came in on each of the last seven days, as bars: today is the last. */
function Week({ f }: { f: Firm }) {
  const list = Array.from({ length: 7 }, (_, i) => tookOn(f, f.today - 6 + i)), most = Math.max(1, ...list)
  return <div className="week" role="img" aria-label={`The last seven days: ${list.map(n => rs(n)).join(', ')}`}>{list.map((n, i) => <span key={i} className={i === 6 ? 'now' : ''}><small>{n >= 1 ? n >= 1000 ? `${Math.round(n / 100) / 10}k` : Math.round(n) : ''}</small><i style={{ height: `${Math.max(n > 0 ? 4 : 1, n / most * 58)}px` }} /><small>{i === 6 ? 'Today' : i === 5 ? 'Yesterday' : `${6 - i} ago`}</small></span>)}</div>
}
/** The businesses of his own: what to sell and under which name, and later the people, the till, the days and the next step. */
export function FirmSheet() {
  const l = useNow(s => s.life), self = useStore(s => s.self), [fresh, setFresh] = useState(!l.firm || opening.on)
  useEffect(() => { opening.on = false }, []); const n = useRef(l.firms.length); useEffect(() => { if (l.firms.length !== n.current) { n.current = l.firms.length; setFresh(!l.firms.length) } }, [l.firms.length])
  const tabs = l.firms.length > 0 && <div className="tabs firms" role="tablist" aria-label="Your businesses">{l.firms.map(f => <button key={f.id} role="tab" aria-selected={!fresh && f.id === l.firm?.id} onClick={() => { setFresh(false); firm.choose(f.id) }}><i style={{ background: TRADES[f.kind].color }} />{f.name}</button>)}{l.firms.length < FIRMS && <button role="tab" aria-selected={fresh} onClick={() => setFresh(true)}>+ One more</button>}</div>
  return fresh || !l.firm ? <Sheet title={l.firms.length ? 'Another business' : 'A business of your own'}>{tabs}<Open money={l.money} first={(self?.name ?? '').split(' ')[0]} n={l.firms.length} /></Sheet> : <Sheet title={l.firm.name}>{tabs}<Run f={l.firm} money={l.money} /></Sheet>
}
function Open({ money, first, n }: { money: number; first: string; n: number }) {
  const [kind, setKind] = useState('chai'), [name, setName] = useState(''), t = TRADES[kind], usual = first ? `${first}'s ${t.name.toLowerCase()}` : t.name
  return <><p>It stands in the street, right before you, and everybody sees it. It earns while you play: when you serve there yourself, or when you pay somebody who does. {n ? `You have ${n} of ${FIRMS} so far, and every one of them has its own till and its own people.` : 'Later you can share it with friends, and open up to five.'}</p><ul className="list trades">{Object.entries(TRADES).map(([k, q]) => <li key={k}><button aria-pressed={k === kind} onClick={() => setKind(k)}><i style={{ background: q.color }} /><span><b>{q.name}</b><small>{rs(q.cost)} · best from {q.best.map(([a, b]) => `${a}:00 to ${b}:00`).join(' and ')}</small></span></button></li>)}</ul>
    <label>Its name<input value={name} maxLength={28} placeholder={usual.slice(0, 28)} onChange={e => setName(e.target.value)} /></label><div className="row"><button className="main" disabled={money < t.cost} onClick={() => void firm.open(kind, name || usual)}>Open it here for {rs(t.cost)}</button>{money < t.cost && <p className="hint">You have {rs(money)}.</p>}</div></>
}
function Run({ f, money }: { f: Firm; money: number }) {
  const hour = townHour(get().layout!, now()), L = LEVELS[f.level], next = LEVELS[f.level + 1], t = TRADES[f.kind], near = Math.hypot(f.x - foot.x, f.z - foot.z) < 9, c = crowd(f.kind, hour), air = custom(f)
  return <><dl className="sums"><div><dt>In the till</dt><dd>{rs(f.till)}</dd></div><div><dt>Today</dt><dd>{rs(tookOn(f, f.today))}</dd></div><div><dt>Taken so far</dt><dd>{rs(f.took)}</dd></div></dl><div className="gauges"><span className="gauge till"><Icon n="rupee" s={17} /><small>Till</small><i className="fill"><i style={{ width: `${f.till / L.till * 100}%` }} /></i><small>{Math.round(f.till / L.till * 100)}%</small></span></div>
    <p className="hint">It is {L.is}{f.area && ` in ${f.area}`}. {c === 0 ? 'It is night, and nobody buys.' : c > 1 ? `People want ${t.sells} now.` : 'A quiet hour.'}{c > 0 && air !== 1 && ` The weather makes it ${Math.round(Math.abs(air - 1) * 100)}% ${air > 1 ? 'better' : 'worse'}.`} The till holds {rs(L.till)}: come by and empty it, or nothing more is sold.</p>
    <h3>Day by day</h3><Week f={f} />
    <h3>People who work for you</h3><div className="row staff"><button className="soft" aria-label="One less" disabled={!f.staff} onClick={() => firm.hire(-1)}>-</button><b>{f.staff} of {L.staff}</b><button className="soft" aria-label="One more" disabled={f.staff >= L.staff} onClick={() => firm.hire(1)}>+</button>{L.staff > 4 && f.staff < L.staff && <button className="soft" onClick={() => firm.hire(L.staff)}>All of them</button>}</div><p className="hint">{rs(WAGE)} a minute for each while it is open, off what comes in. {f.staff ? c ? `Now it brings about ${rs(Math.max(0, rate(f, hour, false, air) - wages(f, hour)))} a minute, and more while you serve there.` : 'It opens again at six.' : `Without anybody it earns only while ${f.mates.length > 1 ? 'one of you serves' : 'you serve'} there.`}</p>
    <h3>Other players who work here</h3><p>{f.jobs ? `Anybody can work a shift here, also while you are away. The customers pay their wage of ${rs(wageAt(f.level, 0))}, and ${rs(wageAt(f.level, 0) * MORE)} more go into your till.` : 'Nobody else can work here now.'}</p>{f.crew.length > 0 && <ul className="plain">{f.crew.map(([n, name], i) => <li key={i}><b>{name}</b> {n} {n === 1 ? 'shift' : 'shifts'}</li>)}</ul>}{f.boss && <button className="soft" onClick={() => firm.jobs(!f.jobs)}>{f.jobs ? 'Take nobody on' : 'Take people on'}</button>}
    <h3>Who runs it</h3><ul className="plain">{f.mates.map((m, i) => <li key={m.id}><b>{m.name}</b> {i ? '' : 'opened it, '}put in {rs(m.put)}{m.on ? '' : ', not in the city now'}{f.boss && i > 0 && <button className="soft small" onClick={() => { if (confirm(`Go on without ${m.name}? They get back a half of what they put in.`)) void firm.part(m.id) }}>Part ways</button>}</li>)}</ul><p className="hint">{f.mates.length > 1 ? `The takings go to all ${f.mates.length} in equal shares, whoever empties the till. If it is sold, each gets back according to what they put in.` : f.boss && f.mates.length < MATES ? 'Up to four friends can run it together. Stand beside one of them, press their name, and ask.' : ''}</p>
    {next && <><h3>The next step</h3><p>Make it {next.is}: about {Math.round(next.rate / L.rate * 10) / 10} times the business, with {next.staff} people.</p><button className="main" disabled={money < next.cost} onClick={() => void firm.grow()}>Grow for {rs(next.cost)}</button>{f.mates.length > 1 && <p className="hint">You pay it, and it counts as yours when the business is sold.</p>}</>}
    <h3>More</h3><div className="row">{!near && f.boss && <button className="soft" onClick={() => void firm.move()}>Move it here</button>}{!near && <button className="soft" onClick={() => guide('firm')}><Icon n="way" s={17} /> Show the way</button>}{f.boss ? <button className="soft" onClick={() => { if (confirm(f.mates.length > 1 ? `Sell ${f.name} for ${rs(value(f))}? About ${rs(share(f, f.mates[0].id))} of it is yours.` : `Sell ${f.name} for ${rs(value(f))}?`)) void firm.sell() }}>Sell it for {rs(value(f))}</button> : <button className="soft" onClick={() => { if (confirm(`Leave ${f.name}? You get back a half of what you put in.`)) void firm.part() }}>Leave the business</button>}</div></>
}

const faces = new Map<string, string>()
function Face({ q }: { q: House }) {
  const [src, setSrc] = useState(faces.get(q.id)); useEffect(() => { let gone = false; if (!src) void portrait(q.look as never, walks).then(c => { if (!c || gone) return; faces.set(q.id, c.toDataURL('image/jpeg', .88)); setSrc(faces.get(q.id)) }); return () => { gone = true } }, [q.id, src])
  return <i className="face" style={{ background: q.color }}>{src && <img src={src} alt="" />}</i>
}
/** The companies of the city: the great houses with their owners, and the businesses of the other players. */
export function Houses() {
  const l = useNow(s => s.life), data = useNow(s => s.data), on = useStore(s => playing(s)), { list, shifts } = useJobs(), [, tick] = useState(0); useEffect(() => { void boards(true); const i = setInterval(() => tick(n => n + 1), 10000); return () => clearInterval(i) }, [])
  const L = get().layout; if (!L) return null; const h = townHour(L, now()), day = townDay(L, now()), r = rank(l), step = RANKS[r.at], up = RANKS[r.at + 1], here = foot.on, far = (q: { x: number; z: number }) => Math.hypot(q.x - foot.x, q.z - foot.z), km = (m: number) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`
  const spot = (q: House) => { const p = data?.places.find(p => p[0] === q.at); return p && { x: p[1], z: p[2] } }, go = (name: string, x: number, z: number) => { useNow.setState({ goal: { name, x, z } }); set({ dialog: null }) }, others = list.filter(b => b.jobs && !b.mates.includes(mine.id)).sort((a, b) => far(a) - far(b)).slice(0, 12), course = r.course && data?.courses[r.course]?.[0]
  return <Sheet title="Companies of the city"><p>{on ? <>You can work as <b>{step.trade}</b> in any of these houses: {rs(step.pay)} a shift. {up && <>Next comes {up.trade} with {rs(up.pay)}{r.shifts || course || r.degree ? `: ${[r.shifts && `${r.shifts} more shifts`, course && `the course ${course}`, r.degree && 'a degree in commerce or law'].filter(Boolean).join(' and ')}.` : '.'}</>}</> : 'Whoever plays here can begin in any of them as a helper, and rise to director.'}</p>
    <ul className="houses">{HOUSES.map(q => { const p = spot(q); return <li key={q.id}><Face q={q} /><div><b>{q.name}</b><small>{q.does[0].toUpperCase() + q.does.slice(1)}, in {q.area} · {q.people.toLocaleString('en-IN')} people</small><p><b>{q.owner}</b> {q.began}. Worth about {short(fortune(q))}.</p><small>Today {short(soFar(q, day, h))} so far, yesterday {short(takes(q, day - 1))}.</small>{on && p && <button className="soft small" onClick={() => go(q.name, p.x, p.z)}><Icon n="way" s={16} /> {here ? km(far(p)) : 'Show the way'}</button>}</div></li> })}</ul>
    <h3>Businesses of other players</h3>{others.length ? <ul className="list">{others.map(b => <li key={b.id}><button disabled={!on} onClick={() => go(b.name, b.x, b.z)}><Icon n="shop" /><span><b>{b.name}</b><small>{b.who && `${b.who} · `}{b.area && `${b.area} · `}{rs(wageAt(b.level, shifts[b.id] ?? 0))} a shift{here ? ` · ${km(far(b))}` : ''}</small></span></button></li>)}</ul> : <p>Nobody takes people on now. Open a business yourself, and others can work in it.</p>}
    <p className="hint">The great houses and their owners exist only in this city. They were rich when it began. Everybody else becomes rich by working, trading and building.</p></Sheet>
}
