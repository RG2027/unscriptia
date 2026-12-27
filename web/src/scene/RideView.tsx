import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import type { Camera, Group, WebGLRenderTarget } from 'three'
import { get, now, set, toast, useStore, world, type Layout } from '../net'
import { aboard, into, same, sit, type Kind, type Pose, type Ride, type Seat } from './aboard'
import { heard } from './heard'
import { stage } from './light'
import { seen } from './People'
import { coachOf } from './rails'
import { whereIs } from '../where'
import { seatIn, trainRide } from './ride'

// Riding along. The inside of a vehicle comes when somebody gets in, and goes when he gets off. Once a frame, before anything else moves, this file says where the vehicle is: everything else reads it there.
/** What the inside of any vehicle can do. crowd: people who stand on the map and not in its frame. */
export interface Cabin { group: Group; crowd?: Group; heads: number; update(t: number, dt: number, at: Pose, cam: Camera, agents: { x: number; z: number }[]): void; dispose(): void }
const KINDS: Record<Kind, { ride: (l: Layout, s: Seat) => Ride | null; cabin: () => Promise<(l: Layout, r: Ride, level: 'low' | 'medium' | 'high') => Cabin> }> = {
  train: { ride: trainRide, cabin: () => import('./inside/coach').then(m => (l, r, level) => new m.Coach(l, r, level)) },
}
/** The seat of an agent who is on the way in something that one can look into. */
export function seatWith(id: string | null): Seat | null { const a = id ? world.agents.get(id) : null, l = get().layout; if (!a?.act.ride || !l) return null; const c = coachOf(l, a.act, now()); return c === null ? null : seatIn(a.act.ride.line, a.act.ride.k, c) }
/** Gets in. place: where to; by default at the door. */
export function board(seat: Seat, place = '', keep = false) { if (!keep) set({ sel: null, follow: false }); aboard.place = place; set({ aboard: seat, room: null, director: null, dialog: null }) }
export function RideView() {
  const seat = useStore(s => s.aboard), level = useStore(s => s.level), l = useStore(s => s.layout), { gl, camera, scene } = useThree(), [view, setView] = useState<Cabin | null>(null), beat = useRef(0)
  useEffect(() => {
    if (!seat || !l) return; let gone = false, o: Cabin | null = null; const K = KINDS[seat.kind], ride = K.ride(l, seat); if (!ride?.pose(now())) { set({ aboard: null }); toast('That one is no longer on its way.'); return }
    K.cabin().then(async make => {
      if (gone) return; o = make(l, ride, level); aboard.t = now(); const at = ride.pose(aboard.t); if (!at) return set({ aboard: null }); o.update(aboard.t, 0, at, camera, [])
      const was = gl.getRenderTarget(); gl.setRenderTarget((stage.composer as { inputBuffer?: WebGLRenderTarget } | null)?.inputBuffer ?? null); const ready = gl.compileAsync(o.group, camera, scene); gl.setRenderTarget(was); await Promise.race([ready, new Promise(f => setTimeout(f, 2500))]); if (gone) return
      const old = aboard.on; aboard.on = ride; aboard.at = ride.pose(aboard.t = now()) ?? at; if (!old || old.seat.id !== seat.id || old.seat.part !== seat.part) { sit(ride, aboard.place, true); if (get().follow) { const who = he(get().sel); if (who) facing(who) } set(s => ({ cuts: s.cuts + 1 })) } setView(o)
    }, () => { if (!gone) { set({ aboard: null }); toast('This one cannot be opened just now.') } })
    return () => { gone = true; setView(null); o?.dispose(); if (!get().aboard && aboard.on) { aboard.on = null; aboard.out = !get().follow && !get().room && !get().director } }
  }, [seat?.kind, seat?.id, seat?.part, level, l])
  useFrame((_, raw) => {
    const s = get(), R = aboard.on
    if (s.follow && s.sel && (beat.current += raw) > .3) { // whoever is followed takes the viewer along: into the next train as well, once he has got in with somebody
      beat.current = 0; const his = seatWith(s.sel); if (s.aboard && !his) set({ aboard: null }); else if (his && (s.aboard || aboard.along) && !same(his, s.aboard) && his.id !== s.aboard?.id) board(his, 'with', true) }
    if (!R || !s.aboard) return; aboard.t = now(); const at = R.pose(aboard.t), n = R.news(aboard.t); if (!at || n.gone) { set({ aboard: null }); if (n.gone) toast(n.gone); return } aboard.at = at; const who = aboard.place === 'with' && s.follow ? he(s.sel) : null; if (who) watch(who, Math.min(raw, .1))
  }, -1.5)
  useFrame((_, raw) => { if (!view || !aboard.on || !aboard.at) return; view.update(aboard.t, get().paused ? 0 : Math.min(raw, .1), aboard.at, camera, [...world.agents.values()].filter(a => a.act.ride).map(a => seen.get(a.id)).filter(p => !!p)); heard.crowd = view.heads * .6; aboard.heads = view.heads })
  return view && <><primitive object={view.group} />{view.crowd && <primitive object={view.crowd} />}</>
}
const spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** Where somebody is at the clock of this frame: what was drawn last is already a step behind. */
const he = (id: string | null) => { const a = id ? world.agents.get(id) : null; return a ? whereIs(a, aboard.t, spot) : null }
/** Stands across from somebody in the same vehicle, beside the pole in the middle, and looks at him. */
function facing(who: { x: number; z: number }) { const [x, z] = into(aboard.at!, who.x, who.z), m = aboard.me, R = aboard.on!, y = Math.max(-9, Math.min(9, z)); m.x = 0; m.z = y + .62; for (let i = 0; i < 8; i++) [m.x, m.z] = R.step(m.x, m.z, -Math.sign(x) * .1, .01); m.high = 1.6; m.tilt = -.08; m.yaw = Math.atan2(x - m.x, z - m.z); aboard.place = 'with' }
/** Keeps him in view for as long as the viewer does not look elsewhere himself. */
function watch(who: { x: number; z: number }, dt: number) { const [x, z] = into(aboard.at!, who.x, who.z), m = aboard.me; let d = Math.atan2(x - m.x, z - m.z) - m.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); m.yaw += d * (1 - Math.exp(-dt * 2.5)) }
