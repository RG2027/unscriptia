import { useEffect, useState } from 'react'
import { set, useStore } from '../net'
import { rs } from '../rupees'
import { useBank } from '../play/purse'
import { chime } from '../sound'
import { call, dial, guide, playing } from '../play/now'
import { visit } from '../play/together'
import { ANSWERS, FITS, PAY, SAYS, usePhone, worded, type Contact } from '../play/phone'
import { Icon, Sheet } from './ui'

/** The mark of the city's payment app: a coin that is given back in two halves. */
export const Mark = ({ s = 34 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 34 34" aria-hidden><rect width="34" height="34" rx="9" fill="#e07b2c" /><path d="M15.500 7.500a9.500 9.500 0 000 19z" fill="#fff7e6" /><path d="M19 8.500a9.500 9.500 0 010 19z" fill="#2b2f45" /></svg>
const SUMS = [50, 100, 500, 2000]
function Pay({ who, back }: { who: Contact; back: () => void }) {
  const b = useBank(s => s.b), left = usePhone(s => s.p?.left ?? 0), [n, setN] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(0), sum = Math.floor(Number(n)), has = b?.sav?.n ?? 0
  if (done) return <div className="paid" role="status"><Mark s={56} /><b>{rs(done)}</b><p>to {who.name}</p><button className="main" autoFocus onClick={back}>Done</button></div>
  if (!b?.sav) return <><p>{PAY} pays out of a savings account. Open one at the counter of the bank first.</p><div className="row"><button className="main" onClick={() => guide('bank')}><Icon n="way" s={17} /> Show me the bank</button><button className="soft" onClick={back}>Back</button></div></>
  return <><p className="payto"><Mark /> <span>To <b>{who.name}</b><small>{rs(has)} in your savings account</small></span></p><div className="row sumsof">{SUMS.map(q => <button key={q} className="chip" aria-pressed={sum === q} disabled={q > has} onClick={() => setN(String(q))}>{rs(q)}</button>)}<input type="number" inputMode="numeric" min={1} max={has} value={n} placeholder="Or another sum" aria-label="Rupees to pay" onChange={e => setN(e.target.value)} /></div>
    <div className="row"><button className="main" disabled={busy || !(sum >= 1) || sum > has || sum > left} onClick={async () => { setBusy(true); const ok = await dial({ do: 'pay', to: who.id, n: sum }); setBusy(false); if (ok) { chime('paid'); setDone(sum) } }}>{sum >= 1 ? `Pay ${rs(sum)}` : 'Pay'}</button><button className="soft" onClick={back}>Back</button></div><p className="hint">Only what you have earned yourself can be given away. {rs(left)} can still go out today. It is money of this city.</p></>
}
function Call({ who, back }: { who: Contact; back: () => void }) {
  const out = usePhone(s => s.out), mine = out?.id === who.id ? out : null
  return <><p className="payto"><i className="dial"><Icon n="phone" s={20} /></i><span><b>{who.name}</b><small>{mine ? mine.answer ? 'On the line' : 'It rings' : who.on ? 'In the city now' : 'Not in the city just now'}</small></span></p>
    {mine && <div className="says"><p className="mine">{SAYS[mine.say]}</p>{mine.answer && <p><b>{who.name.split(' ')[0]}</b>{ANSWERS[mine.answer]}</p>}</div>}
    <div className="callwords">{Object.entries(SAYS).map(([k, t]) => <button key={k} className="soft" disabled={!who.on} onClick={() => void call(who, k)}>{t}</button>)}</div><div className="row"><button className="soft" onClick={back}>Back</button></div></>
}
export function PhoneSheet() {
  const p = usePhone(s => s.p), on = useStore(s => playing(s)), [at, setAt] = useState<{ id: string; what: 'pay' | 'call' } | null>(null), who = at && p?.contacts.find(c => c.id === at.id); useEffect(() => { void dial({ do: 'look' }) }, []); useEffect(() => { if (!on) set({ dialog: null }) }, [on])
  if (who) return <Sheet title={at.what === 'pay' ? PAY : 'Call'}>{at.what === 'pay' ? <Pay who={who} back={() => setAt(null)} /> : <Call who={who} back={() => setAt(null)} />}</Sheet>
  return <Sheet title="Your phone"><div className="apps"><button onClick={() => set({ dialog: 'mission' })}><i style={{ background: '#b8641c' }}><Icon n="flag" /></i>Missions</button><button onClick={() => set({ dialog: 'contest' })}><i style={{ background: '#5b4a8f' }}><Icon n="cup" /></i>Contests</button><button onClick={() => set({ dialog: 'jail' })}><i style={{ background: '#3f5a50' }}><Icon n="shield" /></i>Jail</button><button onClick={() => set({ dialog: 'card' })}><i style={{ background: '#2f7f94' }}><Icon n="badge" /></i>City card</button><button onClick={() => guide('bank')}><i style={{ background: '#23508a' }}><Icon n="bank" /></i>Bank</button><button onClick={() => set({ dialog: 'shares' })}><i style={{ background: '#2c6b4a' }}><Icon n="chart" /></i>Shares</button><button onClick={() => set({ dialog: 'mayor' })}><i style={{ background: '#b0822a' }}><Icon n="people" /></i>Mayor</button><button onClick={() => set({ dialog: 'family' })}><i style={{ background: '#8f4a5b' }}><Icon n="home" /></i>Family</button><button onClick={() => set({ dialog: 'prices' })}><i style={{ background: '#4d6b2f' }}><Icon n="rupee" /></i>Prices</button><button onClick={() => set({ dialog: 'houses' })}><i style={{ background: '#8a5a3c' }}><Icon n="work" /></i>Companies</button><button onClick={() => set({ dialog: 'life' })}><i style={{ background: '#a33a4e' }}><Icon n="heart" /></i>My life</button><button onClick={() => set({ dialog: 'paper' })}><i style={{ background: '#5b6f8f' }}><Icon n="news" /></i>Paper</button></div>
    <h3>Contacts</h3>{p?.contacts.length ? <ul className="contacts">{[...p.contacts].sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name)).map(c => <li key={c.id}><span><b>{c.name}</b><small className={c.on ? 'here' : ''}>{c.on ? 'In the city now' : 'Away'}</small></span><button className="soft small" onClick={() => setAt({ id: c.id, what: 'call' })}><Icon n="phone" s={16} /> Call</button><button className="soft small" onClick={() => setAt({ id: c.id, what: 'pay' })}><Icon n="rupee" s={16} /> Pay</button><More c={c} /></li>)}</ul> : <p>Nobody yet. Stand beside another player, press their name, and swap numbers. Both have to agree.</p>}
    {!!p?.log.length && <><h3>Lately</h3><ul className="plain lines">{p.log.slice(0, 15).map((q, i) => <li key={p.log.length - i}><small>Day {q.d}</small><span><b>{q.who}</b> {worded(q)}</span>{q.n ? <b className={q.n > 0 ? 'plus' : ''}>{q.n > 0 ? '+' : ''}{rs(q.n)}</b> : null}</li>)}</ul></>}
    <p className="hint">Calls are a few ready sentences: nobody is heard, and nobody can write to you. {PAY} exists only in this city.</p></Sheet>
}
/** Takes somebody out of the phone, for good if he likes. */
function More({ c }: { c: Contact }) {
  const [sure, setSure] = useState(false), go = (what: string) => { setSure(false); void dial({ do: what, who: c.id }) }
  return sure ? <div className="sure"><small>Then neither of you can call or pay the other by phone.</small><button className="soft small" onClick={() => go('drop')}>Take out</button><button className="soft small" onClick={() => go('block')}>Take out, and no new requests</button><button className="soft small" onClick={() => setSure(false)}>Keep</button></div> : <button className="soft small" aria-label={`Take ${c.name} out of the phone`} title="Take out" onClick={() => setSure(true)}><Icon n="close" s={15} /></button>
}
/** Somebody rings, or asks for the number: a card over the city, never in the way of the wheel. */
export function Ringing() {
  const { ring, ask, fresh } = usePhone(), on = useStore(s => playing(s)); useEffect(() => { if (ring) return chime('ring') }, [ring, fresh]); useEffect(() => { if (!ask) return; const i = setTimeout(() => usePhone.setState({ ask: null }), 85000); return () => clearTimeout(i) }, [ask]); if (!on) return null
  return <>{ask && <div className="asked" role="alertdialog" aria-label={`${ask.name} wants to swap numbers`}><p><b>{ask.name}</b> wants to swap numbers. You can call each other then, and pay by phone.</p><div className="row"><button className="main" onClick={() => { usePhone.setState({ ask: null }); void dial({ do: 'yes' }) }}>Swap</button><button className="soft" onClick={() => { usePhone.setState({ ask: null }); void dial({ do: 'no' }) }}>No, thank you</button></div></div>}
    {ring && <div className="asked ringing" role="alertdialog" aria-label={`${ring.name} calls`}><p><i className="dial"><Icon n="phone" s={18} /></i><b>{ring.name}</b> "{SAYS[ring.say]}"</p><div className="row">{FITS[ring.say].map((k, i) => <button key={k} className={i ? 'soft' : 'main'} onClick={() => { usePhone.setState({ ring: null }); void dial({ do: 'answer', say: k }).then(ok => { if (ok && k === 'coming') void visit(ring.id) }) }}>{ANSWERS[k]}</button>)}<button className="soft" aria-label="Do not answer" onClick={() => usePhone.setState({ ring: null })}><Icon n="close" s={16} /></button></div></div>}</>
}
