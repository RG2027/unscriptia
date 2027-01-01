import { useEffect, useState } from 'react'
import { phone, set, toast, useStore } from '../net'
import { left, pumpNear, small } from '../play/own'
import { guide, rides, useNow } from '../play/now'
import { CAN, HOURS, LICENCE, limit, make, MAKES, noHire, PLAIN, RULES, TONES, type Own } from '../play/wheel'
import { rs } from '../rupees'
import type { Life } from '../play/life'
import { brake, wheel } from '../scene/drive'
import { foot } from '../scene/foot'
import { view } from '../scene/play'
import { Icon, Sheet } from './ui'
import { Stick } from './Walk'

const tankOf = (l: Life) => l.ride ? make(l.ride).tank : MAKES[wheel.kind].tank
const get_ = () => ({ v: Math.round(Math.abs(wheel.v) * 3.6), back: wheel.v < -.2, limit: wheel.limit, red: wheel.red, people: wheel.people, fuel: wheel.fuel / tankOf(useNow.getState().life), why: wheel.why && performance.now() - wheel.whyAt < 3000 ? wheel.why : '' })
/** At the wheel: the speed and what is allowed, the light ahead, the tank, and the way off. */
export function DriveBar() {
  const [at, setAt] = useState(get_), life = useNow(s => s.life), guest = useNow(s => s.guest), sel = useStore(s => s.sel), [eyes, setEyes] = useState(!foot.back); useEffect(() => { const i = setInterval(() => { setAt(get_()); setEyes(!foot.back) }, 120); return () => { clearInterval(i); brake.on = false } }, [])
  const over = at.limit > 0 && at.v > at.limit + 8, off = () => Math.abs(wheel.v) > 1.5 ? toast('Stop first, then get off.') : set({ aboard: null, follow: false })
  const word = at.why || (at.red ? 'The light is red' : at.people ? at.v > 1 ? 'Somebody is before you' : 'Somebody stands before you: steer past or go back' : at.fuel <= 0 ? 'The tank is empty: push it' : over ? 'Too fast for this road' : !at.limit ? 'Off the road' : guest ? `To ${guest.to}` : life.ride?.mine !== undefined ? `Your ${small(life.ride)}` : left(life))
  return <>{phone && <Stick name="Stick to drive with" />}
    {phone && <div className="deeds pedals"><div className="deedrow"><button className="icon" aria-label={eyes ? 'See it from behind' : 'Look through your own eyes'} aria-pressed={eyes} onClick={() => view(!foot.back)}><Icon n="eye" /></button><button className="icon" aria-label="Horn" onPointerDown={() => { wheel.horn = performance.now() }}><Icon n="sound" /></button><button className="icon hop" aria-label="Brake" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); brake.on = true }} onPointerUp={() => { brake.on = false }} onPointerCancel={() => { brake.on = false }}><Icon n="brake" s={30} /></button></div></div>}
    <div className={'doorbar driving' + (sel ? ' beside' : '')} role="status" aria-live="off" aria-label="At the wheel">
      <span className={'kmh' + (over ? ' over' : '')}><b>{at.back ? '-' : ''}{at.v}</b><small>km/h</small></span>
      {at.limit > 0 && <span className="allowed" role="img" aria-label={`${at.limit} kilometres an hour are allowed here`}>{at.limit}</span>}
      {at.red && <span className="stoplight" role="img" aria-label="Red light ahead" />}
      <span className={'gauge tank' + (at.fuel < .12 ? ' low' : '')} title={`${Math.round(at.fuel * 100)}% in the tank`}><Icon n="fuel" s={16} /><i className="fill"><i style={{ width: `${at.fuel * 100}%` }} /></i></span>
      <span className="what"><small aria-live="polite">{word}</small></span>
      {at.fuel < .12 && <button className="soft" onClick={() => void pumpNear()}>Pump</button>}
      <button className="main" onClick={off}><Icon n="back" s={17} /> Get off</button></div></>
}
/** At the station: what can be hired, what it costs, and the rules in a few lines. */
export function HireSheet() {
  const life = useNow(s => s.life), [kind, setKind] = useState<Own>('scooter'), [tone, setTone] = useState<Record<Own, string>>({ scooter: TONES.scooter[0], auto: TONES.auto[0], car: TONES.car[0] }), q = MAKES[kind], paints = TONES[kind].slice(0, PLAIN), no = noHire(life, kind)
  return <Sheet title="Drive yourself"><p>Hired for {HOURS} hours of the city, an hour of play. It stands at the road near by, and the time passes only while you play.</p>
    <ul className="list trades makes">{(Object.keys(MAKES) as Own[]).map(k => <li key={k}><button aria-pressed={k === kind} onClick={() => setKind(k)}><Icon n={k} s={26} /><span><b>{MAKES[k].name}</b><small>{rs(MAKES[k].price)} · {MAKES[k].text}{MAKES[k].licence && !life.certs.includes(LICENCE) ? ' Needs the driving licence.' : ''}</small></span></button></li>)}</ul>
    {paints.length > 1 && <div className="pickrow" role="group" aria-label="Colour"><span>Colour</span><div>{paints.map((c, i) => <button type="button" key={c} className="tone" style={{ background: c }} aria-label={`Colour ${i + 1} of ${paints.length}`} aria-pressed={tone[kind] === c} onClick={() => setTone({ ...tone, [kind]: c })} />)}</div></div>}
    <div className="row"><button className="main" disabled={!!no} onClick={() => rides(kind, tone[kind])}>Hire it for {rs(q.price)}</button>{no && <p className="hint">{no}</p>}{q.licence && !life.certs.includes(LICENCE) && <button className="soft" onClick={() => guide('school')}><Icon n="school" s={17} /> Show me a school</button>}</div>
    {life.ride && <p className="hint">{life.ride.mine !== undefined ? `Your ${small(life.ride)} goes home` : `You have a ${small(life.ride)} already. It goes back`} when you take another.</p>}
    <div className="row"><button className="soft" onClick={() => set({ dialog: 'vehicles' })}><Icon n="car" s={17} /> Or buy one of your own</button></div>
    <h3>On the road</h3><ul className="plain"><li>Keep to the left. {limit(4)} in lanes, {limit(3)} on main roads, {limit(0)} on highways.</li><li>Stop at a red light. The first time of everything is a warning, then it is {rs(RULES.s.fine)} to {rs(RULES.r.fine)}.</li><li>There is only a little in the tank: fill up at a petrol pump, {q.what} at {rs(q.cost)} a {kind === 'auto' ? 'kilo' : 'litre'}. Somebody brings a can for {rs(CAN.cost)}.</li><li>Before people it brakes by itself. Nobody gets hurt in this city.</li></ul>
    <p className="hint">{phone ? 'The stick steers and gives gas, pulled back it brakes and goes backwards. The round button is the brake.' : 'W and S for gas and brake, A and D to steer, Space for the hand brake, B for the horn, V to look from your seat.'}</p></Sheet>
}
/** In "Your life": what he has hired and where it stands. */
export function Vehicle({ on }: { on: boolean }) {
  const l = useNow(s => s.life), r = l.ride, q = r && make(r); return <><h3>Vehicle</h3>{r && q ? <p>{r.mine !== undefined ? `Your ${small(r)} stands at the road` : `A hired ${small(r)}, ${left(l)}`}, {Math.round(r.fuel / q.tank * 100)}% in the tank, {r.km.toFixed(1)} km so far.</p> : <p>None. At every railway station there are scooters, rickshaws and cars to hire.</p>}{on && r && !wheel.on && <div className="row"><button className="soft" onClick={() => guide('ride')}><Icon n="way" s={17} /> Show the way</button></div>}</>
}
