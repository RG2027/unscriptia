import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../net'
import { CARE, MONTH } from '../play/bills'
import { DRIVES, NAMES, price, rate, SHARE, sort, TELLS, VEHICLES, WEAR, WORN, type Good, type Vehicle, type Wear } from '../play/goods'
import { BRING, flat, guide, shop, useGoods, useNow } from '../play/now'
import { useBank } from '../play/purse'
import { LICENCE, make, TONES, type Own } from '../play/wheel'
import { rs } from '../rupees'
import { Shown } from '../scene/showroom'
import { dressed, Model } from './Play'
import { Icon, Sheet } from './ui'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The two ways to pay. What is not there cannot be paid. */
function Pay({ n, buy, no = '' }: { n: number; buy: (by: 'cash' | 'bank') => Promise<unknown>; no?: string }) {
  const cash = useNow(s => s.life.money), sav = useBank(s => s.b?.sav?.n), [busy, setBusy] = useState(false), go = (by: 'cash' | 'bank') => { setBusy(true); void buy(by).finally(() => setBusy(false)) }
  return <div className="paybar"><div className="row"><button className="main" disabled={busy || !!no || cash < n} onClick={() => go('cash')}>Pay {rs(n)} in cash</button>{sav !== undefined && <button className="soft" disabled={busy || !!no || sav < n} onClick={() => go('bank')}><Icon n="bank" s={17} /> From the bank</button>}</div>
    <p className="hint">{no || `In the pocket: ${rs(Math.floor(cash))}${sav !== undefined ? `. In the savings account: ${rs(Math.floor(sav))}` : ''}.${cash < n && (sav ?? 0) < n ? ` ${rs(Math.ceil(n - Math.max(cash, sav ?? 0)))} more is needed.` : ''}`}</p></div>
}
function Turning({ kind, tone }: { kind: Own; tone: string }) {
  const root = useRef<THREE.Group>(null!), still = useMemo(calm, []), at = useRef(-.7); useEffect(() => { const q = new Shown(kind, tone), g = root.current; g.add(q.group); return () => { g.remove(q.group); q.dispose() } }, [kind, tone])
  useFrame((_, dt) => { if (!still) at.current += Math.min(dt, .1) * .45; root.current.rotation.y = at.current }); return <group ref={root} position-y={-.62} />
}
const Ground = ({ y, r }: { y: number; r: number }) => <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow><circleGeometry args={[r, 48]} /><meshStandardMaterial color="#d9b98a" /></mesh>
/** At a showroom or a station: vehicles of his own. */
export function VehicleShop() {
  const life = useNow(s => s.life), own = useGoods(s => s.g), [k, setK] = useState<Vehicle>('scooter'), [tone, setTone] = useState(0), d = DRIVES[k], list = TONES[d.kind].slice(d.from, d.from + 4), paint = list[tone] ?? list[0], q = make({ kind: d.kind, tone: paint })
  const no = q.licence && !life.certs.includes(LICENCE) ? 'Needs the driving licence: three lessons at a school.' : own.filter(g => sort(g.k) === 'vehicle').length >= 5 ? 'Five vehicles are enough for one. Sell one first.' : ''
  return <Sheet title="A vehicle of your own"><p>It is yours for good. Somebody brings it to any road where you stand for {rs(BRING)}, and when you sell it you get {SHARE.vehicle * 100}% back.</p>
    <div className="stage room"><Canvas camera={{ position: [0, .75, 4.4], fov: 32 }} dpr={[1, 1.75]} aria-label={`The ${NAMES[k]}`}><hemisphereLight args={['#f2f6f8', '#b9a48a', 1.5]} /><directionalLight position={[2.5, 4, 4]} intensity={2.4} color="#fff0dc" /><Turning kind={d.kind} tone={paint} /><Ground y={-.63} r={1.75} /></Canvas></div>
    {list.length > 1 && <div className="pickrow" role="group" aria-label="Colour"><span>Colour</span><div>{list.map((c, i) => <button type="button" key={c} className="tone" style={{ background: c }} aria-label={`Colour ${i + 1} of ${list.length}`} aria-pressed={paint === c} onClick={() => setTone(i)} />)}</div></div>}
    <ul className="list trades makes">{(Object.keys(VEHICLES) as Vehicle[]).map(v => <li key={v}><button aria-pressed={v === k} onClick={() => { setK(v); setTone(0) }}><Icon n={DRIVES[v].kind} s={26} /><span><b>{NAMES[v]} · {rs(VEHICLES[v])}</b><small>{TELLS[v]}</small></span></button></li>)}</ul>
    <p className="hint">Up to {Math.round(q.top * 3.6)} km/h, a tank of {q.tank} {d.kind === 'auto' ? 'kilos' : 'litres'}{q.licence ? ', with a driving licence' : ', no licence needed'}.{(k === 'vayu' || k === 'mahal') && ' Rajhans is a house that exists only in this city.'}</p>
    <Pay n={VEHICLES[k]} no={no} buy={by => shop.buy(k, by, { tone: list.indexOf(paint) })} />{q.licence && !life.certs.includes(LICENCE) && <div className="row"><button className="soft" onClick={() => guide('school')}><Icon n="school" s={17} /> Show me a school</button></div>}</Sheet>
}
/** In a shop for clothes, jewellery, spectacles or shoes: what one does not get for nothing. He sees himself in it. */
export function WearShop() {
  const self = useStore(s => s.self), own = useGoods(s => s.g), [k, setK] = useState<Wear>('shades'), has = own.some(g => g.k === k), who = useMemo(() => self && dressed(self, WORN[k][0], WORN[k][1]), [self, k]), still = useMemo(calm, [])
  return <Sheet title="Fine things"><p>Everyday clothes cost nothing here. These do, and everybody sees them. What you buy waits under "Your character".</p>
    {who && <div className="stage room"><Canvas camera={{ position: [0, .5, 3], fov: 34 }} dpr={[1, 1.75]} aria-label={`You with: ${NAMES[k]}`}><hemisphereLight args={['#e5eef0', '#b08c66', 1.5]} /><directionalLight position={[2.5, 4, 4]} intensity={2.6} color="#ffe6c0" /><Model who={who} calm={still} /><Ground y={-.8} r={1.1} /></Canvas></div>}
    <ul className="list trades makes">{(Object.keys(WEAR) as Wear[]).map(v => <li key={v}><button aria-pressed={v === k} onClick={() => setK(v)}><Icon n="shirt" s={24} /><span><b>{NAMES[v]} · {own.some(g => g.k === v) ? 'yours' : rs(WEAR[v])}</b><small>{TELLS[v]}</small></span></button></li>)}</ul>
    {has ? <p className="hint">This is yours already.</p> : <Pay n={WEAR[k]} buy={by => shop.buy(k, by)} />}</Sheet>
}
/** At the door of a house: a home of his own in it. */
export function HomeShop() {
  const at = flat.at, own = useGoods(s => s.g); if (!at) return <Sheet title="A home of your own"><p>Stand at the door of a house with homes first.</p></Sheet>
  const n = price('home', at.x, at.z), full = own.filter(g => g.k === 'home').length >= 3
  return <Sheet title="A home of your own"><p><b>{at.name}</b>{at.area && `, ${at.area}`}</p><dl className="sums"><div><dt>Price</dt><dd>{rs(n)}</dd></div><div><dt>Upkeep</dt><dd>{rs(CARE)} a month</dd></div><div><dt>Back when you sell</dt><dd>{rs(Math.floor(n * SHARE.home))}</dd></div></dl>
    <ul className="plain"><li>No rent, ever. Sleeping here costs nothing and does you more good than a rented room.</li><li>Each month of {MONTH / 60} minutes of play you pay the upkeep and the power. While you are away nothing is counted.</li><li>{rate(at.x, at.z) > 1.8 ? 'This is one of the dear corners of the city. Further out a home costs less.' : 'Nearer to the southern tip of the city homes cost more.'}</li></ul>
    <Pay n={n} no={full ? 'Three homes are enough for one. Sell one first.' : ''} buy={by => shop.buy('home', by, { x: at.x, z: at.z, at: at.area })} /></Sheet>
}
/** In "Your life": what he owns, and what can be done with it. */
export function Owned({ on }: { on: boolean }) {
  const g = useGoods(s => s.g), ride = useNow(s => s.life.ride), look = useStore(s => s.self)?.look, l = useNow(s => s.life); if (!g.length) return <><h3>What you own</h3><p>Nothing that lasts yet. A showroom sells vehicles, a shop for clothes or jewellery fine things, and at the door of a house you can buy a home in it.</p></>
  const said = (q: Good) => { if (q.k === 'home') return q.at || 'In the city'; if (sort(q.k) === 'wear') { const [part, v] = WORN[q.k as Wear]; return look?.[part] === v ? 'You wear it' : 'In the cupboard' } const d = DRIVES[q.k as Vehicle], of = make({ kind: d.kind, tone: TONES[d.kind][d.from + (q.tone ?? 0)] }), fuel = ride?.mine === q.i ? ride.fuel : l.tanks[q.i] ?? of.tank * .5; return `${ride?.mine === q.i ? 'Stands at the road' : 'Stands at home'}, ${Math.round(fuel / of.tank * 100)}% in the tank` }
  return <><h3>What you own</h3><ul className="contacts">{g.map(q => { const s = sort(q.k); return <li key={q.i}><span><b>{NAMES[q.k]}</b><small>{said(q)}</small></span>
    <div className="pair">{on && s === 'vehicle' && (ride?.mine === q.i ? <button className="soft small" onClick={() => guide('ride')}>Show the way</button> : <button className="soft small" onClick={() => shop.bring(q)}>Bring it, {rs(BRING)}</button>)}{on && s === 'home' && <button className="soft small" onClick={() => shop.home(q)}>Show the way</button>}
    {on && <button className="soft small" onClick={() => { if (confirm(`Sell ${NAMES[q.k] === 'A home' ? 'this home' : `the ${NAMES[q.k].toLowerCase()}`} for ${rs(q.back)}? It cost ${rs(q.n)}.`)) void shop.sell(q) }}>Sell, {rs(q.back)}</button>}</div></li> })}</ul></>
}
