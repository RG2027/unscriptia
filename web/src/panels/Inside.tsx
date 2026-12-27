import { useEffect, useState } from 'react'
import { aim, flight, flyPlace, lens } from '../camera/Rig'
import { useFind } from '../find/state'
import { get, now, set, useStore, world } from '../net'
import { indoors, roomAt, roomNear, roomOf, rooms, type Room } from '../scene/rooms'
import { whereIs } from '../where'
import { Icon, Sheet } from './ui'

/** Goes into a place. The camera follows as soon as its rooms are there. */
export function enter(r: Room) { flight.to = null; useFind.setState({ open: '' }); set({ room: r.id, sel: null, follow: false, director: null, dialog: null }) }
const spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
const guests = (r: Room) => [...world.agents.values()].filter(a => { if (a.act.ride) return false; whereIs(a, now(), spot); return roomAt(spot.x, spot.z)?.id === r.id })
/** At a place that one can go into: the way in. In a room: where one is, how one looks, and the way out. */
export function Doorway() {
  const room = useStore(s => s.room), sel = useStore(s => s.sel), [near, setNear] = useState<Room | null>(null), [open, setOpen] = useState(false), [eye, setEye] = useState(false)
  useEffect(() => { const i = setInterval(() => { setNear(lens.far < 170 && flight.to === null ? roomNear(aim.x, aim.z, 38) : null); setOpen(!!indoors.on); setEye(indoors.eye) }, 300); return () => clearInterval(i) }, [])
  const r = roomOf(room)
  if (r) return <div className={'doorbar' + (sel ? ' beside' : '')} role="status">
    <span className="what"><Icon n={r.kind === 'home' ? 'home' : 'shop'} s={18} /><b>{r.name}</b>{!open && <small>Opening the door…</small>}</span>
    {open && !sel && <button className="soft" onClick={() => { indoors.shot = { id: r.id, eye: !eye } }}>{eye ? 'See from above' : 'Stand inside'}</button>}
    <button className="main" onClick={() => set({ room: null, follow: false })}><Icon n="back" s={17} /> Go outside</button></div>
  return near && !sel ? <div className="doorbar"><button className="main" onClick={() => enter(near)}><Icon n="door" s={18} /> Look inside: {near.name}</button></div> : null
}
/** Every place that one can go into, and who is there now. */
export function Places() {
  useStore(s => s.people); const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(n => n + 1), 3000); return () => clearInterval(i) }, [])
  const l = get().layout!, area = (id: string) => l.areas.find(a => a.id === id)?.name ?? ''
  return <Sheet title="Places you can step into"><p>More doors open with every update. The rooms are our own design; the buildings stand where they stand in Mumbai.</p><ul className="list doors">{[...rooms()].sort((a, b) => Number(b.kind === 'mall') - Number(a.kind === 'mall')).map(r => { const g = guests(r); return <li key={r.id}><button onClick={() => enter(r)}><Icon n={r.kind === 'home' ? 'home' : 'shop'} /><span><b>{r.name}</b><small>{area(r.area)} · {g.length ? `${g.slice(0, 2).map(a => a.name).join(', ')}${g.length > 2 ? ` and ${g.length - 2} more` : ''} inside now` : 'nobody of our people inside now'}</small></span></button></li> })}</ul>
    <div className="row"><button className="soft" onClick={() => { const p = l.places.phoenix; set({ dialog: null }); if (p?.doors) flyPlace(p.doors[0][2], p.doors[0][3], true) }}><Icon n="target" s={17} /> See the mall from the street</button></div></Sheet>
}
