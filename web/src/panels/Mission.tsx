import { useEffect, useState } from 'react'
import { set, toast, useStore } from '../net'
import { rs } from '../rupees'
import { foot } from '../scene/foot'
import { company } from '../play/folk'
import { playing, quest, whereabouts } from '../play/now'
import { far, open, paid, time, toward, useMission, wants } from '../play/mission'
import { Icon, Sheet } from './ui'

const clock = () => performance.now() / 1000
const ICONS: Record<string, string> = { tiffins: 'food', pictures: 'film', letter: 'send', guest: 'people', lost: 'key', lamps: 'bulb', bells: 'temple' }
/** The mission in hand: an arrow to the next place, what is done, and the time. Pressing it opens all of it. */
export function OnMission() {
  const m = useMission(s => s.on), end = useMission(s => s.end), ask = useMission(s => s.ask), on = useStore(s => playing(s)), [at, setAt] = useState({ d: 0, turn: 0, name: '', left: 0 })
  useEffect(() => { if (!m) return; const look = () => { const q = toward(m, foot.x, foot.z, whereabouts); setAt({ d: Math.round(q?.d ?? 0), turn: q ? Math.round((foot.yaw - Math.atan2(q.x - foot.x, q.z - foot.z)) * 180 / Math.PI) : 0, name: q?.s.name ?? '', left: Math.round(m.until - clock()) }) }; look(); const i = setInterval(look, 200); return () => clearInterval(i) }, [m])
  useEffect(() => { if (!ask) return; const i = setTimeout(() => useMission.setState({ ask: null }), 85000); return () => clearTimeout(i) }, [ask]); if (!on) return null
  const done = m ? m.stops.filter(s => s.got).length : 0, no = m ? wants(m, company().length) : ''
  return <>{ask && <div className="asked" role="alertdialog" aria-label={`${ask.name} asks you along`}><p><b>{ask.name}</b> asks you to come along: <b>{ask.title}</b>. Each of you is paid, and more than alone.</p><div className="row"><button className="main" onClick={() => void quest({ do: 'yes' })}>Come along</button><button className="soft" onClick={() => void quest({ do: 'no' })}>No, thank you</button></div></div>}
    {end && <div className="asked done" role="status"><p><b>{end.title}</b> is done: <b>{paid(end)}</b>.{end.name && ` People call you "${end.name}" now.`}</p></div>}
    {m && <button className={'offer quest' + (at.left < 0 ? ' late' : '')} aria-label={`${m.title}. ${done} of ${m.stops.length} done. Open it`} onClick={() => set({ dialog: 'mission' })}><i style={{ transform: `rotate(${at.turn}deg)` }}><Icon n="up" s={18} /></i><span><b>{at.name}</b><small>{no || <>{far(at.d)} · {done} of {m.stops.length} · {at.left >= 0 ? time(at.left) : 'late, half pay'}</>}</small></span></button>}</>
}
/** All missions that are offered here, or the one in hand. */
export function MissionSheet() {
  const { on: m, offers, n, name, next, left } = useMission(), on = useStore(s => playing(s)), [busy, setBusy] = useState(false), [sure, setSure] = useState(false); useEffect(() => { void quest({ do: 'look' }) }, []); useEffect(() => { if (!on) set({ dialog: null }) }, [on])
  const take = async (kind: string) => { setBusy(true); const ok = await quest({ do: 'take', kind }); setBusy(false); if (ok) { set({ dialog: null }); toast('Follow the arrow. You are seen there by yourself: no key is needed.') } }
  const [, beat] = useState(0); useEffect(() => { const i = setInterval(() => beat(q => q + 1), 1000); return () => clearInterval(i) }, [])
  if (m) { const now = open(m), no = wants(m, company().length), s = Math.round(m.until - clock()); return <Sheet title={m.title}><p>{m.text}</p><dl className="sums"><div><dt>{m.crew.length > 1 ? 'Pay for each of you' : 'Pay'}</dt><dd>{rs(m.pay)}</dd></div><div><dt>Time left</dt><dd className={s < 0 ? 'due' : ''}>{s >= 0 ? time(s) : 'Late: half pay'}</dd></div></dl>{no && <p className="asked still">{no}</p>}
    <ol className="gates">{m.stops.map((q, i) => <li key={q.k + i} className={q.got ? 'got' : now.includes(q) ? 'now' : ''}><i>{q.got ? <svg width="14" height="14" viewBox="0 0 14 14" aria-label="Done"><path d="M2 7.500 5.500 11 12 3.500" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg> : i + 1}</i><span><b>{q.name}</b><small>{q.got ? m.crew.length > 1 ? `Done by ${m.crew.find(c => c.id === q.got)?.name ?? 'one who has left'}` : 'Done' : far(Math.hypot((whereabouts(q.who ?? '') ?? q).x - foot.x, (whereabouts(q.who ?? '') ?? q).z - foot.z))}</small></span></li>)}</ol>
    {m.crew.length > 1 && <p className="hint">With you: {m.crew.map(c => c.name).join(', ')}.</p>}{m.kind !== 'lost' && m.crew.length < 4 && <p className="hint">Friends can come along, up to four of you: stand beside them, press their name and ask. Each is paid a quarter more for every friend.</p>}
    {sure ? <div className="sure"><small>Then nothing is paid, and nobody is angry.</small><button className="soft small" onClick={() => { void quest({ do: 'drop' }); set({ dialog: null }) }}>Give it up</button><button className="soft small" onClick={() => setSure(false)}>Go on</button></div> : <button className="soft" onClick={() => setSure(true)}>Give it up</button>}</Sheet> }
  return <Sheet title="Missions"><p><b>{name}</b>{n > 0 && `, with ${n} ${n === 1 ? 'mission' : 'missions'} done`}. {next > 0 && `From ${next} on people trust you more, and pay more. `}{left > 0 ? `The next ${left === 1 ? 'one' : left} today ${left === 1 ? 'pays' : 'pay'} half as much again.` : 'The best pay of this day is earned, the usual one goes on.'}</p>
    {offers === null ? <p>Asking around…</p> : offers.length ? <ul className="quests">{offers.map(q => <li key={q.kind}><i><Icon n={ICONS[q.kind] ?? 'flag'} /></i><div><h3>{q.title}<b>{rs(q.pay)}</b></h3><small>{q.who[0].toUpperCase() + q.who.slice(1)}</small><p>{q.text}</p><p className="tags"><span>{q.stops.length === 1 ? q.stops[0] : `${q.stops.length} places`}</span><span>{far(q.far)}</span><span>{time(q.secs)}</span>{q.crew > 1 && <span className="two">Takes two players</span>}{q.agent && <span className="two">With a friend of the city</span>}</p><button className="main small" disabled={busy} onClick={() => void take(q.kind)}>Take it</button></div></li>)}</ul> : <p>Nobody asks for anything just here. Walk on to the next station or market.</p>}
    <p className="hint">You can walk, drive or take the train. Every place is a place on the map of this city, and the people who ask are made up.</p></Sheet>
}
