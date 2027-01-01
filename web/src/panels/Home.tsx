import { set } from '../net'
import { dear } from '../play/prices'
import { CARE, COOLER, IDLE, owed, power, RENT, UNIT, until } from '../play/bills'
import { dark } from '../play/life'
import { guide, home, useGoods, useNow } from '../play/now'
import { useBank } from '../play/purse'
import { rs } from '../rupees'
import { Icon } from './ui'

const NAME = { rent: 'Rent of a month', care: 'Upkeep of your own', power: 'Power' }
/** Bills that wait: a line beside his purse until they are paid. */
export function Due() {
  const bills = useNow(s => s.life.bills), age = useNow(s => Math.floor(s.life.age / 30) * 30); if (!bills.length) return null; const late = bills.some(b => b.late), first = Math.min(...bills.filter(b => !b.late).map(b => b.due - age), 1e9)
  return <button className={'offer' + (late ? ' late' : '')} onClick={() => set({ dialog: 'life' })}><Icon n="bill" s={18} /><span><b>{bills.length === 1 ? 'A bill' : `${bills.length} bills`}: {rs(owed({ bills }))}</b><small>{late ? 'Not paid in time' : `To be paid ${until(first)}`}</small></span></button>
}
/** His home: where it is, its bills, and what the next ones will be. */
export function AtHome({ on }: { on: boolean }) {
  const l = useNow(s => s.life), sav = useBank(s => s.b?.sav?.n), h = l.home, out = dark(l), homes = useGoods(s => s.g).filter(q => q.k === 'home')
  if (!l.room && !homes.length) return <><h3>Home</h3><p>None yet. Walk to the door of a house with homes and rent a room, {rs(dear(RENT, 'rooms'))} a month and the power, or buy a home in it. A bench costs nothing, and the back pays for it.</p></>
  return <><h3>Home</h3><p>{homes.length > 0 && `${homes.length === 1 ? 'A home' : `${homes.length} homes`} of your own, ${rs(CARE * homes.length)} a month for the upkeep`}{l.room && `${homes.length ? ', and a' : 'A'} rented room${l.room.area && ` in ${l.room.area}`}, ${rs(dear(RENT, 'rooms'))} a month`}{h && `. The next bills come ${until(h.next - l.age)} of play`}.{out && <b> The light is out until the late power bill is paid.</b>}</p>
    {l.bills.length > 0 && <ul className="contacts">{l.bills.map((b, i) => <li key={b.k + b.due}><span><b>{NAME[b.k]} · {rs(b.n)}</b><small className={b.late ? 'due' : ''}>{b.late ? 'Late, 5% is added' : `To be paid ${until(b.due - l.age)}`}</small></span><button className="soft small" disabled={!on || b.n > l.money} onClick={() => void home.pay(i, 'cash')}>Pay cash</button>{sav !== undefined && <button className="soft small" disabled={!on || b.n > sav} onClick={() => void home.pay(i, 'bank')}>From the bank</button>}</li>)}</ul>}
    {h && <><p className="hint">Power so far: about {rs(power(h.units + IDLE * Math.max(1, homes.length)))} this month at ₹{UNIT.toFixed(2)} a unit{h.cooler && !out ? `, and ${rs(power(COOLER))} for the cooler` : ''}.</p>{on && <div className="row wants"><button className="soft" aria-pressed={h.cooler} onClick={() => home.cooler(!h.cooler)}><Icon n="wind" s={17} /> Cooler: {h.cooler ? 'on' : 'off'}</button>{sav !== undefined && <button className="soft" aria-pressed={h.auto} onClick={() => home.auto(!h.auto)}><Icon n="bank" s={17} /> The bank pays by itself: {h.auto ? 'yes' : 'no'}</button>}{l.room && <><button className="soft" onClick={() => guide('home')}><Icon n="way" s={17} /> Show the way</button><button className="soft" disabled={l.bills.length > 0} onClick={home.leave}>Give the room up</button></>}</div>}
      <p className="hint">A month is 40 minutes of play. It stands still while you are away. With a cooler you wake up healthier, for about {rs(power(COOLER))} more. A late bill costs 5%{l.room ? '; after three late rents the room is gone' : ''}.</p></>}</>
}
