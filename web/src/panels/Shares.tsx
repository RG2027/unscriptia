import { useEffect, useState } from 'react'
import { set, toast, useStore } from '../net'
import { rs } from '../rupees'
import { HOUSES, type House } from '../play/houses'
import { useBank } from '../play/purse'
import { deal, playing, useNow } from '../play/now'
import { fee, held, look, moved, pct, useShares, type Market, type Price } from '../play/shares'
import { Go, Icon, Sheet } from './ui'

export const short = (n: number) => n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : rs(n)
/** The prices of the days before and the one of now, as a line. */
function Line({ q, w, h, big }: { q: Price; w: number; h: number; big?: boolean }) {
  const all = [...q.d.map(d => d[0]), q.p], lo = Math.min(...all), hi = Math.max(...all), x = (i: number) => 3 + i / (all.length - 1) * (w - 6), y = (v: number) => 5 + (hi - v) / (hi - lo || 1) * (h - 10), up = q.p >= all[0], pts = all.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')
  return <svg className={`line ${up ? 'up' : 'down'}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`The last ${q.d.length} days: between ${rs(lo)} and ${rs(hi)}, now ${rs(q.p)}`}>{big && <path className="under" d={`M${pts}L${x(all.length - 1)} ${h}L${x(0)} ${h}Z`} />}<path d={`M${pts}`} /><circle cx={x(all.length - 1)} cy={y(q.p)} r={big ? 4 : 2.6} /></svg>
}
const Move = ({ v }: { v: number }) => <b className={v > 0 ? 'plus' : v < 0 ? 'minus' : ''}>{pct(v)}</b>
export function SharesSheet() {
  const { m, own } = useShares(), on = useStore(s => playing(s)), [at, setAt] = useState<House | null>(null)
  useEffect(() => { const go = () => on ? void deal({ do: 'look' }) : void look(true); go(); const i = setInterval(go, 60000); return () => clearInterval(i) }, [on]); if (!m) return <Sheet title="Share market"><p>Looking at the board…</p></Sheet>
  if (at) return <One q={at} m={m} back={() => setAt(null)} />; const all = held(m, own), cost = Object.values(own).reduce((n, q) => n + q.cost, 0), name = (k: string) => HOUSES.find(q => q.id === k)?.name ?? ''
  return <Sheet title="Share market"><p>Parts of the six great houses. A price goes up and down with what the house takes in, and nobody here can push it.</p>
    {all > 0 && <dl className="sums"><div><dt>Your shares</dt><dd>{rs(all)}</dd></div><div><dt>Since you bought</dt><dd className={all >= cost ? 'plus' : 'minus'}>{all >= cost ? '+' : '-'}{rs(Math.abs(all - cost))}</dd></div></dl>}
    <ul className="quotes">{HOUSES.map(q => { const p = m.houses[q.id], has = own[q.id]; return <li key={q.id}><button onClick={() => setAt(q)}><i style={{ background: q.color }} /><span><b>{q.name}</b><small>{has ? `You have ${has.n.toLocaleString('en-IN')}` : q.does}</small></span><Line q={p} w={84} h={34} /><span className="now"><b>{rs(p.p)}</b><small><Move v={moved(p)} /></small></span></button></li> })}</ul>
    {m.told.length > 0 && <><h3>What is said about them</h3><ul className="plain">{m.told.slice(0, 4).map((t, i) => <li key={i}><Icon n={t.up ? 'up' : 'down'} s={15} /> <b>{name(t.h)}:</b> {t.t}. <small>{t.d < 1 ? 'Before the first day' : `Day ${t.d}`}</small></li>)}</ul></>}
    <p className="hint">The line shows {m.houses.isles.d.length} days of the city. This is money of the game and nothing else: no share here exists, and it is no advice for real ones.</p></Sheet>
}
function One({ q, m, back }: { q: House; m: Market; back: () => void }) {
  const p = m.houses[q.id], own = useShares(s => s.own[q.id]), money = useNow(s => s.life.money), sav = useBank(s => s.b?.sav?.n ?? 0), on = useStore(s => playing(s)), [n, setN] = useState(0), [by, setBy] = useState<'cash' | 'bank'>('cash'), purse = by === 'bank' ? sav : money, last = p.d.at(-1)?.[1] ?? 0
  let most = Math.max(0, Math.min(p.most - (own?.n ?? 0), Math.floor(purse / (p.p * (1 + m.fee))))); while (most > 0 && most * p.p + fee(m, most * p.p) > purse) most--; const sum = n * p.p, pay = sum + fee(m, sum), buy = n > 0 && n <= most, sell = n > 0 && n <= (own?.n ?? 0), word = n === 1 ? 'share' : 'shares'
  const go = async (what: 'buy' | 'sell') => { if (await deal({ do: what, h: q.id, n, p: p.p, by })) { toast(what === 'buy' ? `${n.toLocaleString('en-IN')} ${word} of ${q.name} are yours.` : `Sold for ${rs(sum - fee(m, sum))}.`); setN(0) } else void deal({ do: 'look' }) }
  return <Sheet title={q.name}><button className="soft small" onClick={back}><Icon n="back" s={16} /> All houses</button>
    <div className="price"><b>{rs(p.p)}</b><small><Move v={moved(p)} /> today, <Move v={moved(p, p.d.length)} /> in {p.d.length} days</small></div><Line q={p} w={360} h={120} big />
    <dl className="sums"><div><dt>Taken today</dt><dd>{short(p.took)}</dd></div><div><dt>Yesterday</dt><dd>{short(last)}</dd></div>{own && <div><dt>You have</dt><dd>{own.n.toLocaleString('en-IN')}</dd></div>}{own && <div><dt>Worth</dt><dd className={own.n * p.p >= own.cost ? 'plus' : 'minus'}>{rs(own.n * p.p)}</dd></div>}</dl>
    {own && <p className="hint">You paid {rs(own.cost)} for them, {rs(own.cost / own.n)} each.</p>}
    {on ? <><h3>How many</h3><div className="row sumsof">{[1, 10, 100, 1000].filter(k => k <= Math.max(1, most, own?.n ?? 0)).map(k => <button key={k} className="chip" aria-pressed={n === k} onClick={() => setN(n === k ? 0 : k)}>{k.toLocaleString('en-IN')}</button>)}{own && <button className="chip" aria-pressed={n === own.n} onClick={() => setN(own.n)}>All of mine</button>}<input type="number" inputMode="numeric" min={1} max={p.most} step={1} value={n || ''} placeholder="Or another number" aria-label="How many shares" onChange={e => setN(Math.max(0, Math.floor(Number(e.target.value)) || 0))} /></div>
      {sav > 0 && <div className="row"><button className="chip" aria-pressed={by === 'cash'} onClick={() => setBy('cash')}>From the pocket</button><button className="chip" aria-pressed={by === 'bank'} onClick={() => setBy('bank')}>From the savings</button></div>}
      <div className="row"><Go disabled={!buy} run={() => go('buy')}>{n ? `Buy for ${rs(pay)}` : 'Buy'}</Go>{own && <Go className="soft" disabled={!sell} run={() => go('sell')}>{n ? `Sell for ${rs(Math.max(0, sum - fee(m, sum)))}` : 'Sell'}</Go>}</div>
      <p className="hint">{most ? `You can buy up to ${most.toLocaleString('en-IN')} now. ` : (own?.n ?? 0) >= p.most ? 'Nobody holds more of one house. ' : ''}Each trade costs {(m.fee * 100).toFixed(1)}%, at least {rs(m.few)}. Every seventh day a share brings {(m.gift * 100).toFixed(1)}% of its price, paid when you look in here. A price can fall for a long time.</p></> : <p className="row"><button className="soft" onClick={() => set({ dialog: 'houses' })}>More about the houses</button></p>}</Sheet>
}
