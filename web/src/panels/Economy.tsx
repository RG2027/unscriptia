import { useEffect } from 'react'
import { rs } from '../rupees'
import { toast, useStore } from '../net'
import { look, useEconomy, type Economy } from '../play/economy'
import { lasts } from '../play/fame'
import { economy, playing } from '../play/now'
import { change, says, TAX, type Day, type Kind } from '../play/prices'
import { Go, Icon, Sheet } from './ui'

const THINGS: [Kind | 'wage', string, string][] = [['food', 'Food', 'food'], ['rooms', 'Rooms and rents', 'home'], ['fuel', 'Petrol and CNG', 'fuel'], ['wage', 'Wages', 'work']]
const AT: Record<Kind | 'wage', number> = { wage: 2, food: 3, fuel: 4, rooms: 5 }
/** The last weeks as a line, with the usual price as a dashed one. */
function Line({ days, k }: { days: Day[]; k: number }) {
  const v = days.length > 1 ? days.map(d => d[k]) : [1, days[0]?.[k] ?? 1], y = (n: number) => 15 - (n - 1) / .3 * 14
  return <svg className="course" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path className="usual" d={`M0 ${y(1)}H100`} /><path d={v.map((n, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1) * 100).toFixed(1)} ${y(n).toFixed(1)}`).join('')} /></svg>
}
/** In the paper: a line about the prices. */
export function Dear() { const e = useEconomy(s => s.e); useEffect(() => { void look() }, []); return e && <section><h4>Prices</h4><p>{says(e.days)}</p></section> }
const parts = [...TAX].reverse()
function Mine({ e }: { e: Economy }) {
  return <><h3>Your tax</h3><dl className="sums"><div><dt>Takings this week</dt><dd>{rs(e.took ?? 0)}</dd></div><div><dt>Tax on them</dt><dd>{rs(e.paid ?? 0)}</dd></div></dl>
    <h3>Help</h3><p>Whoever has worked and has almost nothing left gets ₹600 from the city's purse, once in a week of the city.</p>{e.no ? <p className="hint">{e.no}</p> : <div className="row"><Go run={async () => { if (await economy({ do: 'help' })) toast('₹600 from the city. Get something to eat first.') }}>Ask for help</Go></div>}</>
}
export function EconomySheet() {
  const e = useEconomy(s => s.e), on = useStore(s => playing(s)); useEffect(() => { on ? void economy({ do: 'look' }) : void look() }, [on]); if (!e) return <Sheet title="Prices and taxes"><p>Asking at the market…</p></Sheet>
  return <Sheet title="Prices and taxes"><p>Prices move a little every day. When most of those who play earn more, things get dearer and wages follow; when they earn less, things get cheaper. {says(e.days)}</p>
    <ul className="prices">{THINGS.map(([k, name, icon]) => { const n = k === 'wage' ? e.wage : e.price[k]; return <li key={k}><Icon n={icon} s={20} /><span><b>{name}</b><small>{change(n) === 'the same' ? 'As always' : `${change(n)} than usual`}</small></span><Line days={e.days} k={AT[k]} /></li> })}</ul>
    <h3>The tax on takings</h3><p>What a business brings is free of tax up to {rs(parts[0][0])} in a week of the city. {parts.map(([least, part], i) => `Beyond ${rs(least)} it is ${part * 100}%${i < parts.length - 1 ? '. ' : ''}`).join('')}. Wages are never taxed. This week ends in {lasts(e.left)}.</p>
    {on && <Mine e={e} />}
    <h3>The city's purse</h3><dl className="sums"><div><dt>In it</dt><dd>{rs(e.chest)}</dd></div><div><dt>Tax this week</dt><dd>{rs(e.got)}</dd></div><div><dt>Help this week</dt><dd>{rs(e.gave)}</dd></div></dl><p className="hint">Only money of the game. Nothing of it can be bought or paid out.</p></Sheet>
}
