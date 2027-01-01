import { useState, type ReactNode } from 'react'
import { set, toast } from '../net'
import { account, cardNo } from '../play/card'
import { mine } from '../play/line'
import { bank, guide, useNow } from '../play/now'
import { BANK } from '../play/offers'
import { emi, FEE, FIXED, KEEP, lasts, LOAN, ONCE, percent, rated, ripe, SAVINGS, useBank, type Bank } from '../play/purse'
import { rs } from '../rupees'
import { CityCard, useHolder } from './Card'
import { Go, Icon, Sheet } from './ui'

const TABS = [['cash', 'Cash'], ['fixed', 'Deposit'], ['loan', 'Loan'], ['book', 'Passbook']] as const, NOTE = 'This is money of the game. It is never real money, and nobody here ever asks you for a real card, account or password.'
/** A sum: some to tap, or one's own. */
function Sum({ list, n, put, most, label }: { list: number[]; n: number; put: (n: number) => void; most: number; label: string }) { return <div className="row sumsof">{list.filter((q, i) => q <= most || i === 0).map(q => <button type="button" key={q} className="chip" aria-pressed={n === q} disabled={q > most} onClick={() => put(n === q ? 0 : q)}>{rs(q)}</button>)}<input type="number" inputMode="numeric" min={1} step={1} max={most} value={n || ''} placeholder="Another sum" aria-label={label} onChange={e => put(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></div> }
const does = (what: object, say: (r: string) => string) => async () => { const r = await bank(what); if (r) toast(say('')) }
const Box = ({ name, no, n, children }: { name: string; no: string; n: number; children?: ReactNode }) => <div className="purse"><small>{name}</small><b>{rs(n)}</b><small>{no}</small>{children}</div>
/** What came and went, the newest first. */
const Book = ({ b, most }: { b: Bank; most: number }) => b.book?.length ? <ol className="plain lines">{[...b.book].reverse().slice(0, most).map((q, i) => <li key={b.book!.length - i}><small>Day {q.d}</small><span>{q.t}<small> · {q.k === 'cur' ? 'current account, ' : ''}{rs(q.b)} after it</small></span><b className={q.n > 0 ? 'plus' : ''}>{q.n > 0 ? '+' : ''}{rs(q.n)}</b></li>)}</ol> : <p>Nothing so far.</p>
function Cash({ b, machine }: { b: Bank; machine: boolean }) {
  const life = useNow(s => s.life), [n, put] = useState(0), [from, setFrom] = useState<'sav' | 'cur'>('sav'), q = b.cur && from === 'cur' ? 'cur' : 'sav', has = q === 'cur' ? b.cur!.n - KEEP : b.sav!.n, out = machine ? Math.min(has, ONCE, q === 'sav' ? b.atm!.day : 1e9) : has, notes = !machine || n % 100 === 0, big = Math.max(life.money, out)
  return <>{b.cur && <div className="row"><button className="chip" aria-pressed={q === 'sav'} onClick={() => setFrom('sav')}>Savings</button><button className="chip" aria-pressed={q === 'cur'} onClick={() => setFrom('cur')}>Current</button></div>}
    <Sum list={machine ? [500, 1000, 2000, 5000, 10000] : [500, 1000, 5000, 20000]} n={n} put={put} most={big} label="Rupees" />
    <div className="row"><Go disabled={!n || n > out || !notes} run={async () => { if (await bank({ do: machine ? 'atm' : 'out', n, from: q })) { toast(`${rs(n)} in your pocket.`); put(0) } }}>{n ? `Take out ${rs(n)}` : 'Take out'}</Go><Go className="soft" disabled={!n || n > life.money} run={async () => { if (await bank({ do: 'in', n, from: q })) { toast(`${rs(n)} is in the bank.`); put(0) } }}>{n ? `Put in ${rs(n)}` : 'Put in'}</Go>{b.cur && !machine && <Go className="soft" disabled={!n || n > has} run={async () => { if (await bank({ do: 'move', n, from: q })) { toast('Moved to the other account.'); put(0) } }}>To the other account</Go>}</div>
    <p className="hint">You have {rs(life.money)} in the pocket.{machine ? ` The machine gives notes of ₹100, ₹200 and ₹500, up to ${rs(ONCE)} at a time${q === 'sav' ? `, and ${rs(b.atm!.day)} more today. ${b.atm!.free ? `${b.atm!.free} more this month are free` : 'This month they are no longer free'}, then it is ${rs(FEE)} each time` : ''}.` : ''}{q === 'cur' ? ` ${rs(KEEP)} has to stay in a current account.` : ''}</p></>
}
function Fixed({ b }: { b: Bank }) {
  const [n, put] = useState(0), [m, setM] = useState(6), has = b.sav!.n
  return <>{b.fds!.length > 0 && <ul className="plain">{b.fds!.map(f => <li key={f.i}><b>{rs(f.n)}</b> at {percent(f.rate)}, {rs(f.end)} in {lasts(f.left)} <button className="soft small" onClick={() => { if (confirm(`End it now? You get ${rs(f.now)} instead of ${rs(f.end)}: the rate for the time that it was there, less 1%.`)) void does({ do: 'break', i: f.i }, () => `${rs(f.now)} is back in your savings account.`)() }}>End it now</button></li>)}</ul>}
    <p>Money that you do not need for a while brings more here. It comes back by itself, with the interest, into your savings account.</p>
    <div className="row">{Object.entries(FIXED).map(([k, r]) => <button key={k} className="chip" aria-pressed={m === +k} onClick={() => setM(+k)}>{k} months · {percent(r)}</button>)}</div><Sum list={[1000, 5000, 10000, 50000]} n={n} put={put} most={has} label="Rupees to deposit" />
    <div className="row"><Go disabled={n < 1000 || n > has || b.fds!.length >= 5} run={async () => { if (await bank({ do: 'fd', n, m })) { toast(`Deposited. ${rs(ripe(n, m))} comes back.`); put(0) } }}>{n >= 1000 ? `Deposit ${rs(n)}` : 'Deposit'}</Go></div>
    <p className="hint">{n >= 1000 ? `${rs(n)} becomes ${rs(ripe(n, m))} in ${lasts(m * b.month!)}. ` : ''}A month at the bank is {lasts(b.month!)}. From {rs(1000)}, five at a time.</p></>
}
function Loan({ b }: { b: Bank }) {
  const [n, put] = useState(0), [m, setM] = useState(6), q = b.loan
  if (q) return <><dl className="sums"><div><dt>Still to pay</dt><dd className={q.late ? 'due' : ''}>{rs(q.left)}</dd></div><div><dt>Instalment</dt><dd>{rs(q.emi)}</dd></div><div><dt>Next one after</dt><dd className="is">{lasts(q.due)} of play</dd></div></dl>
    {q.late ? <p className="warn">Three instalments were missed. Until the loan is paid, a half of what your business brings goes to the bank.</p> : q.missed > 0 && <p className="warn">{q.missed === 1 ? 'One instalment was' : 'Two instalments were'} missed. After the third the bank takes what is in your accounts.</p>}
    <p>It is taken from your accounts by itself. It waits while you are away: only the time that you play counts.</p><Sum list={[Math.min(q.emi, q.left), 5000, q.left].filter((x, i, a) => x <= q.left && a.indexOf(x) === i)} n={n} put={put} most={Math.min(b.sav!.n, q.left)} label="Rupees to pay back" /><div className="row"><Go disabled={!n || n > b.sav!.n} run={async () => { if (await bank({ do: 'repay', n })) { toast('Paid.'); put(0) } }}>{n ? `Pay back ${rs(n)} now` : 'Pay back now'}</Go></div></>
  return <><p>For a stall, a shop or a hard week: {percent(LOAN)} a year, and 1% at the start. The instalments are taken from your savings account, one for each {lasts(2400)} that you play.</p>{b.why ? <p className="hint">{b.why}</p> : <>
    <div className="row">{[3, 6, 12].map(k => <button key={k} className="chip" aria-pressed={m === k} onClick={() => setM(k)}>{k} instalments</button>)}</div><Sum list={[2000, 5000, 10000, 50000, 200000]} n={n} put={put} most={b.most!} label="Rupees to borrow" />
    <div className="row"><Go disabled={n < 2000 || n > b.most!} run={async () => { if (await bank({ do: 'loan', n, m })) { toast(`${rs(n)} is in your savings account, less 1%.`); put(0) } }}>{n >= 2000 ? `Borrow ${rs(n)}` : 'Borrow'}</Go></div><p className="hint">{n >= 2000 && n <= b.most! ? `${m} times ${rs(emi(n, m))}: about ${rs(emi(n, m) * m)} in all. ` : ''}Up to {rs(b.most!)}, a half of what you have earned yourself. Borrowed money cannot be given to others.</p></>}</>
}
/** The counter of the bank. */
export function BankSheet() {
  const b = useBank(s => s.b), me = useHolder(), firm = useNow(s => s.life.firm), money = useNow(s => s.life.money), [tab, setTab] = useState<typeof TABS[number][0]>('cash'); if (!b || !me) return null; const no = cardNo(mine.id)
  if (!b.card) return <Sheet title={BANK}><p>"Good day. May I see your city card?" You have none yet. It takes one moment, costs nothing, and the number is yours alone.</p><CityCard who={me} /><Go run={does({ do: 'card' }, () => 'Your city card is ready.')}><Icon n="badge" s={17} /> Make my city card</Go><p className="hint">{NOTE}</p></Sheet>
  if (!b.sav) return <Sheet title={BANK}><p>"Welcome, {me.name.split(' ')[0]}. Your card is fine. Shall I open a savings account?"</p><CityCard who={me} /><Go run={does({ do: 'open' }, () => 'Your savings account is open.')}><Icon n="bank" s={17} /> Open a savings account</Go><p className="hint">{percent(SAVINGS)} interest a year, no smallest sum, five free withdrawals a month at the machine. {NOTE}</p></Sheet>
  return <Sheet title={BANK}><div className="purses"><Box name="Savings account" no={account(no, 'S')} n={b.sav.n}>{b.sav.acc > 0 && <small>{rs(b.sav.acc)} interest on its way</small>}</Box>{b.cur && <Box name="Current account" no={account(no, 'C')} n={b.cur.n} />}</div>
    <div className="tabs" role="tablist" aria-label="At the counter">{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
    <div role="tabpanel" className="teller">{tab === 'cash' ? <><Cash b={b} machine={false} />{!b.cur ? firm && <><h3>A current account</h3><p>For who runs a business: when the till is full, the takings go to the bank by themselves, for 1%. No limit at the machine, and no interest. {rs(KEEP)} has to stay in it.</p><Go className="soft" disabled={money < KEEP} run={does({ do: 'current' }, () => 'Your current account is open.')}>Open it with {rs(KEEP)}</Go></> : <><h3>Current account</h3><Go className="soft" run={async () => { if (confirm('Close the current account? What is in it goes to your savings account.')) await does({ do: 'close' }, () => 'The current account is closed.')() }}>Close it</Go></>}</> : tab === 'fixed' ? <Fixed b={b} /> : tab === 'loan' ? <Loan b={b} /> : <Book b={b} most={60} />}</div>
    <p className="hint">Your score is {b.score}, {rated(b.score!)}: paid instalments raise it, missed ones lower it. {NOTE}</p></Sheet>
}
/** The cash machine: day and night, without the counter. */
export function MachineSheet() {
  const b = useBank(s => s.b); if (!b) return null
  return <Sheet title="Cash machine">{b.sav ? <><div className="purses"><Box name="Savings account" no={account(cardNo(mine.id), 'S')} n={b.sav.n} />{b.cur && <Box name="Current account" no={account(cardNo(mine.id), 'C')} n={b.cur.n} />}</div><Cash b={b} machine /><h3>The last five</h3><Book b={b} most={5} /><p className="hint">{NOTE}</p></> : <><p>"Please insert your bank card." You have no account yet. The counter of {BANK} opens one, from 9:00 to 18:00.</p><button className="main" onClick={() => guide('bank')}><Icon n="way" s={17} /> Show me the way</button></>}</Sheet>
}
/** The bank in "Your life". */
export function AtBank({ on }: { on: boolean }) {
  const b = useBank(s => s.b); return <><h3>City card and bank</h3><p>{!b?.card ? 'No card yet. It takes one tap, and the bank asks for it.' : !b.sav ? 'You have your card, and no account yet.' : <>{rs(b.sav.n)} in the savings account{b.cur && <>, {rs(b.cur.n)} in the current one</>}{b.fds!.length > 0 && <>, {rs(b.fds!.reduce((s, f) => s + f.now, 0))} in deposits</>}.{b.loan && <> {rs(b.loan.left)} of a loan is left.</>}</>}</p><div className="row"><button className="soft" onClick={() => set({ dialog: 'card' })}><Icon n="badge" s={17} /> {b?.card ? 'My city card' : 'Make my city card'}</button>{on && <button className="soft" onClick={() => guide('bank')}><Icon n="bank" s={17} /> Way to the bank</button>}</div></>
}
