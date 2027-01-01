import { spoken } from '../lingo'
import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { api, get, rewind, select, set, toast, useStore, dayName } from '../net'
import { Turn } from './Dialogs'
import { Icon } from './ui'
import { JOB } from './words'
import { rs } from '../rupees'

const first = (n: string) => n.split(' ')[0], KIND: Record<string, string> = { close: 'Closest friend', friends: 'Friend', rivals: 'Rival' }
/** One milestone in plain words: what happened, more about it, and its colour. */
export function told(e: any, name: string) {
  const d = e.data, me = first(name)
  switch (e.type) {
    case 'thing_added': return [`${me} built ${d.thing.name}`, d.thing.text ? `The sign says: “${d.thing.text}”` : `A ${d.thing.kind}, paid with money ${me} had saved.`, 'made']
    case 'attempt': return [`${me} tried to ${d.name.toLowerCase()}`, `It failed. ${d.reason}`, 'failed']
    case 'skill_added': return [`${me} worked out how to ${d.skill.name.toLowerCase()}`, 'Others can learn it now.', 'made']
    case 'bond': return d.kind === 'friends' ? [`${me} and ${d.name} became friends`, '', 'warm'] : d.kind === 'close' ? [`${d.name} became one of the closest people in ${me}’s life`, '', 'warm'] : d.kind === 'rivals' ? [`${me} and ${d.name} fell out`, '', 'failed'] : d.was === 'rivals' ? [`${me} and ${d.name} made peace`, '', 'warm'] : [`${me} and ${d.name} drifted apart`, '', '']
    case 'screen': return d.title && d.title !== d.was ? [`${me} got further in the films`, `From today: ${d.title}.`, 'made'] : null
    case 'rank': return d.title ? [`${me} was asked to lead`, `From today: ${d.title}.`, ''] : [`${me} came late too often`, `No longer ${d.was}.`, '']
    case 'job': return [`${me} gave up being a ${d.was}`, `New work: ${(JOB[d.job] ?? d.job).toLowerCase()}.`, '']
    case 'meeting': return [d.kind === 'wedding' ? `${d.name}` : `${me} called people together`, `“${d.text}”`, 'made']
    case 'became': return [`${me} has slowly changed: less ${d.was}, more ${d.now}`, 'It came out of many days, one by one.', 'made']
    case 'cert': return [`${me} finished a course: ${d.name}`, 'Every lesson was paid with money from work.', 'made']
    case 'flat': return d.flat ? [`${me} bought a flat`, `Booked with ${rs(d.flat.price)}. No more rent.`, 'made'] : [`${me} had to sell the flat`, '', 'failed']
    case 'land': return d.owner ? [`${me} bought a piece of land`, '', 'made'] : null
    case 'family': { const f = d.family, kid = f?.kids?.[f.kids.length - 1]; return !f?.partner ? [`${me} lives alone again`, '', 'failed'] : kid && Math.abs(kid.born - e.t) < 5 ? [`${kid.name} was born`, '', 'warm'] : Math.abs((f.since ?? 0) - e.t) < 5 ? [`${me} got married`, '', 'warm'] : null }
    case 'guest': return [`${me} went to ${d.name}`, '', '']
  }
  return null
}
/** The page of one life. It opens from a link: #/life/ID */
export function Story({ id }: { id: string }) {
  const [s, setS] = useState<any>(null), [err, setErr] = useState(''), me = useStore(x => x.me)
  useEffect(() => { setS(null); setErr(''); api(`/agents/${id}/story`).then(setS).catch(e => setErr(e.message)) }, [id, me?.name])
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const close = () => { location.hash = '' }, a = s?.agent, who = useMemo(() => a && { look: a.look, gait: a.gait }, [a])
  const share = async () => { try { await navigator.clipboard.writeText(location.href); toast('Link copied.') } catch { toast(location.href) } }
  const days = s ? [...s.days].reverse().filter((d: any) => d.events.length || d.quote || d.diary || d.day === s.first) : []
  return <article className="story" aria-label={a ? `The life of ${a.name}` : 'A life story'}>
    <div className="bar"><button className="soft" onClick={close}><Icon n="back" s={18} /> Back to the city</button>{a && <button className="soft" onClick={share}><Icon n="link" s={18} /> Copy link</button>}</div>
    {err && <p className="lost">{err}</p>}
    {!a && !err && <p className="lost">Opening the book…</p>}
    {a && <div className="page">
      <header>
        <div className="portrait" style={{ background: `linear-gradient(${a.house.wall}, #f3d9b0)` }}><Canvas camera={{ position: [0, .3, 4.1], fov: 34 }} dpr={[1, 1.75]}><hemisphereLight args={['#e5eef0', '#b08c66', 1.5]} /><directionalLight position={[2.5, 4, 4]} intensity={2.6} color="#ffe6c0" /><Turn who={who} /></Canvas></div>
        <div><h1>{a.name}</h1><p className="sentence">{a.sentence}</p>
          <dl><dt>Work</dt><dd>{JOB[a.job] ?? a.job}</dd><dt>Dream</dt><dd>To {a.dream.replace(/^to /i, '')}</dd><dt>Past</dt><dd>{a.backstory}</dd><dt>In the city</dt><dd>{s.today - s.first + 1 === 1 ? 'since today' : `for ${s.today - s.first + 1} days`}</dd></dl>
          <button className="main" onClick={() => { close(); if (get().status === 'live') select(a.id); else set({ sel: a.id }) }}><Icon n="target" s={18} /> See {first(a.name)} now</button></div>
      </header>
      {(s.bonds.length > 0 || s.made.length > 0) && <section className="ties">
        {s.bonds.length > 0 && <div><h2>People</h2><ul>{s.bonds.map((b: any) => <li key={b.id} className={b.kind}><a href={'#/life/' + b.id}>{b.name}</a><span>{KIND[b.kind]}</span></li>)}</ul></div>}
        {s.made.length > 0 && <div><h2>Built</h2><ul>{s.made.map((x: any) => <li key={x.id}><b>{x.name}</b><span>{x.item ? `sells ${x.item}` : x.kind}</span></li>)}</ul></div>}
      </section>}
      <h2>Day by day</h2>
      <ol className="days">{days.map((d: any) => <li key={d.day}>
        <h3>{dayName(d.day)}, day {d.day}{d.day === s.today && <small> today</small>}</h3>
        <div>{d.diary && <p className="diary">{d.diary}</p>}
          {d.events.map((e: any, i: number) => { const t = told(e, a.name); return t && <p key={i} className={'fact ' + t[2]}><b>{t[0]}</b>{t[1] && <span>{t[1]}</span>}{e.type !== 'attempt' && <button className="quiet" onClick={() => rewind(a.id, e.t)}><Icon n="play" s={14} /> Watch</button>}</p> })}
          {d.quote && <p className="quote">“{spoken(d.quote.text)}”<span>{d.quote.to ? `to ${d.quote.to}` : 'to a passer-by'}, one of {d.talks} things said that day</span><button className="quiet" onClick={() => rewind(a.id, d.quote.t)}><Icon n="play" s={14} /> Watch</button></p>}
          {d.day === s.first && <p className="fact"><b>{first(a.name)} {a.resident ? 'was here when the city opened' : 'arrived in Mumbai'}</b></p>}</div>
      </li>)}</ol>
      <p className="hint">{s.mine ? 'Only you can see the diary. Everyone else sees the public events.' : a.resident ? 'Lives by free routines, and the diary is open to everyone.' : 'The diary is private. Only the owner can read it.'}</p>
    </div>}
  </article>
}
