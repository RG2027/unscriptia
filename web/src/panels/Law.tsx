import { useEffect, useState } from 'react'
import { set, useStore } from '../net'
import { rs } from '../rupees'
import { chime } from '../sound'
import { foot } from '../scene/foot'
import { AWAY, clock, HARD, LONG, MILD, ten, time, useLaw } from '../play/law'
import { guide, judge, law, playing, useNow } from '../play/now'
import { Icon, Sheet } from './ui'

const useBeat = (ms: number, on = true) => { const [, go] = useState(0); useEffect(() => { if (!on) return; const i = setInterval(() => go(n => n + 1), ms); return () => clearInterval(i) }, [ms, on]) }
/** What the law has to do with him just now: a pocket that was emptied, police on the way, the time that is left to sit. */
export function LawBar() {
  const { jail, wanted, robbed, case: c } = useLaw(), on = useStore(s => playing(s)), [busy, setBusy] = useState(false); useBeat(500, !!(jail || wanted || robbed)); const t = clock(); if (!on) return null
  const out = wanted && wanted.police ? Math.hypot(foot.x - wanted.x, foot.z - wanted.z) : 0
  return <>{robbed && t < robbed.until && <div className="asked" role="alertdialog" aria-label="Somebody had a hand in your pocket"><p>{robbed.n ? <><b>{rs(robbed.n)}</b> are gone from your pocket.</> : <><b>A hand in your pocket.</b> Nothing is gone.</>} Call the police, and {robbed.n ? 'you have them back at once' : 'they look for whoever it was'}.</p><div className="row"><button className="main" disabled={busy} onClick={() => { setBusy(true); void law({ do: 'report' }).then(ok => { setBusy(false); useLaw.setState({ robbed: null }); if (ok && robbed.n) chime('paid') }) }}>Call the police</button><button className="soft" onClick={() => useLaw.setState({ robbed: null })}>Let it be</button></div></div>}
    {c && !jail && <button className="offer law" onClick={() => set({ dialog: 'court' })}><Icon n="shield" s={18} /><span><b>The judge is waiting</b><small>Say what happened</small></span></button>}
    {wanted && !c && t < wanted.until && <div className={'offer law' + (wanted.police > t ? ' late' : '')} role="status"><Icon n="shield" s={18} /><span>{wanted.police > t ? <><b>Police in {time(wanted.police - t)}</b><small>{out < AWAY ? `${Math.round(out)} of ${AWAY} m away` : 'Far enough. Keep away'}</small></> : <><b>They know your face: {time(wanted.until - t)}</b><small>Keep away from every police post</small></>}</span></div>}
    {jail && <button className="offer law" onClick={() => set({ dialog: 'jail' })}><Icon n="clock" s={18} /><span><b>Free in {time(Math.max(0, jail.until - t))}</b><small>It goes on while you are away</small></span></button>}</>
}
/** Before the judge: what he is said to have done, and what he says to it. */
export function CourtSheet() {
  const { case: c, verdict: v, record } = useLaw(), money = useNow(s => s.life.money), [how, setHow] = useState<'guilty' | 'not'>('guilty'), [busy, setBusy] = useState(false); useEffect(() => () => useLaw.setState({ verdict: null }), [])
  if (v) return <Sheet title="The judgment">{v.free ? <p>There is not enough against you. You can go.</p> : v.fine ? <p>You pay a fine of <b>{rs(v.fine)}</b>, and then you can go.</p> : <p>You sit for <b>{time(v.secs ?? 0)}</b> minutes. The time goes on while you are away.</p>}<button className="main" autoFocus onClick={() => set({ dialog: null })}>{v.free || v.fine ? 'Go' : 'Go along'}</button></Sheet>
  if (!c) return <Sheet title="The court"><p>There is no case against you.</p></Sheet>
  const k = how === 'guilty' ? MILD : HARD, fine = ten(c.fine * k), secs = Math.round(Math.min(LONG, c.secs * k)), go = async (by: string) => { setBusy(true); await judge(how, by); setBusy(false) }
  return <Sheet title="The court"><p>You had your hand in the pocket of <b>{c.who}</b>{c.n ? <> and took <b>{rs(c.n)}</b></> : ', and took nothing'}. {c.seen ? `${c.seen === 1 ? 'One person has' : `${c.seen} people have`} seen it.` : 'Nobody else has seen it.'}{record > 0 && ` It is not the first time: ${record} ${record === 1 ? 'case' : 'cases'} before.`}</p>
    <h3>What do you say?</h3><div className="row wants"><button className="chip" aria-pressed={how === 'guilty'} onClick={() => setHow('guilty')}>I did it</button><button className="chip" aria-pressed={how === 'not'} onClick={() => setHow('not')}>It was not me</button></div><p className="hint">{how === 'guilty' ? 'Whoever owns up gets less.' : c.seen > 1 ? 'With so many who have seen it, hardly anybody will believe you, and then it costs more.' : c.seen ? 'Somebody has seen it: perhaps you are believed, and if not, it costs more.' : 'Nobody has seen it: you may well be believed. If not, it costs more.'}</p>
    <h3>And then</h3><div className="row"><button className="main" disabled={busy || money < fine} onClick={() => void go('fine')}>Pay {rs(fine)}</button><button className="soft" disabled={busy} onClick={() => void go('jail')}>Sit for {time(secs)}</button></div>{money < fine && <p className="hint">You have {rs(money)}.</p>}</Sheet>
}
/** In jail, or at its gate: how long it takes, work and bail, and who sits there. */
export function JailSheet() {
  const { jail, inside } = useLaw(), money = useNow(s => s.life.money), room = useStore(s => s.room), layout = useStore(s => s.layout), [busy, setBusy] = useState(false), here = room?.startsWith('jail:') ? room.slice(5) : ''; useBeat(1000); useEffect(() => { void law({ do: 'look' }) }, [room])
  const frees = async (to?: string) => { setBusy(true); const ok = await law({ do: 'bail', ...(to && { to }) }); setBusy(false); if (ok && !to) set({ dialog: null }) }
  return <Sheet title="House of Correction">{jail ? <><dl className="sums"><div><dt>Free in</dt><dd>{time(Math.max(0, jail.until - clock()))}</dd></div><div><dt>Or pay</dt><dd>{rs(jail.bail)}</dd></div></dl><p>Your time goes on while you are away. In the workshop a shift brings {rs(60)} and takes 25 seconds off. Food and a bunk cost nothing, and friends can come and see you.</p><div className="row"><button className="main" disabled={busy || money < jail.bail} onClick={() => void frees()}>Pay {rs(jail.bail)} and go</button></div></> : <p>Whoever was caught with a hand in somebody else's pocket sits here for some minutes. It is a house of this city only: clean beds, a workshop, books, and a room for visitors.</p>}
    <h3>Who sits just now</h3>{inside.length ? <ul className="list mates">{inside.map(q => <li key={q.id}><span><b>{q.name}</b><small>{time(q.left)} left · {layout?.places[q.at]?.name ?? 'In the city'}</small></span>{q.at === here ? <button className="soft small" disabled={busy || money < q.bail} onClick={() => void frees(q.id)}>Pay {rs(q.bail)}</button> : !jail && <button className="soft small" onClick={() => { const p = layout?.places[q.at]; set({ dialog: null }); if (p) useNow.setState({ goal: { name: p.name, x: p.x, z: p.z } }) }}>Show the way</button>}</li>)}</ul> : <p>Nobody.</p>}
    {!jail && !here && <button className="soft" onClick={() => { set({ dialog: null }); guide('police') }}><Icon n="way" s={17} /> To the nearest gate</button>}</Sheet>
}
/** Whether he wants to have anything to do with it at all. */
export function Calm() {
  const { calm, record } = useLaw(), [busy, setBusy] = useState(false), turn = async () => { setBusy(true); await law({ do: 'calm', on: !calm }); setBusy(false) }
  return <><h3>Law</h3><p>{record ? `${record} ${record === 1 ? 'case' : 'cases'} before the court. After two weeks nobody speaks of it.` : 'No case before the court.'}</p><label className="pick"><input type="checkbox" checked={calm} disabled={busy} onChange={() => void turn()} /><span>Leave me out of theft<small>Nobody can reach into your pocket, and you reach into nobody's. It can be changed once an hour.</small></span></label></>
}
