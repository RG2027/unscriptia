import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { now, select, small, useStore, world } from '../net'
import { greet } from '../play/folk'
import { mine } from '../play/line'
import { at, others, OWN, placeOf, type Spot } from '../play/others'
import { begin, beside, placeFor } from '../play/beside'
import { aboard, out } from './aboard'
import { Figure } from './character'
import { aside, foot } from './foot'
import './forge'
import { bubbleTexture, flatSeen, hitGeo, hitMat, seen } from './People'
import { stationFloor } from './rails'
import { treads } from './real/tiles'
import { road, SEATS, type Small } from './road'
import { indoors } from './rooms'
import { shown } from './shown'
import { wet } from './weather'
import { led } from '../where'

// People of the city who go along with a player. Where they are is worked out here from where that player is: behind him in the street and in rooms, and on a free place beside him in a vehicle.
const clock = () => performance.now() / 1000, none = (): Spot => ({ x: 0, z: 0, y: 0, turn: 0, sx: 0, sz: 0, st: 0, speed: 0 }), sp = none(), wall: [number, number] = [0, 0]
function Friend({ id, side }: { id: string; side: number }) {
  const a = world.agents.get(id)!, fig = useMemo(() => new Figure(a.look, a.gait, true), [id]), group = useRef<THREE.Group>(null!), { camera, size } = useThree(), S = useRef({ w: begin(), in: '', key: '', w2: 1, h: 1, y: 0 })
  const words = useMemo(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, color: new THREE.Color(1.16, 1.16, 1.16) })); s.center.set(.5, 0); s.renderOrder = 20; s.visible = false; return s }, [])
  useEffect(() => () => { fig.dispose(); words.material.map?.dispose(); words.material.dispose(); seen.delete(id); flatSeen.delete(id); led.delete(id) }, [])
  useFrame((_, raw) => {
    const A = world.agents.get(id), s = S.current, G = group.current, t = clock(), dt = Math.min(raw, .1); if (!A || !A.act.with) { G.visible = false; return }
    const me = A.act.with === mine.id, o = me ? null : others.get(A.act.with), p = o && at(o, t, sp), here = indoors.on ? 'r:' + indoors.on : ''; let show = false, sits = false, where = '', speed = 0
    if (me && aboard.on && aboard.at || p && placeOf(o!.place)) { // in a vehicle
      const q = me ? null : placeOf(o!.place)!, R = aboard.on, mate = !me && !!R && OWN.test(q!.kind) ? R.seat.id === q!.id : !me && !!R && R.seat.id === q!.id && R.seat.part === q!.part, car = !me && !mate && OWN.test(q!.kind) && q!.kind !== 'bus' && !indoors.on && !R ? road.mate(q!.id) : null, f = me || mate ? aboard.at : car && { ...car, y: car.y + .07, roll: 0 }; where = 'ride'
      if (f) {
        const host = me ? aboard.me : { x: p!.sx, z: p!.sz }, taken = R && (me || mate) ? [...(mate ? [aboard.me] : []), ...[...others.values()].filter(k => k !== o && placeOf(k.place)?.id === (q?.id ?? R.seat.id)).map(k => k.steps.at(-1)).filter(k => !!k).map(k => ({ x: k!.sx, z: k!.sz }))] : []
        const seat = R && (me || mate) ? placeFor(R.places.filter(k => R.partFor(k.id) === R.seat.part), side < 0 ? { x: host.x + .3, z: host.z - .5 } : host, taken) : q!.kind === 'scooter' ? null : { x: -host.x, z: host.z, yaw: 0, high: 1.2 }
        if (seat) { const [x, z] = out(f, seat.x, seat.z), floor = R && (me || mate) ? R.floor : SEATS[q!.kind as Small]?.floor ?? 0; sits = !!R?.seated || seat.high < 1.36; show = true; G.position.set(x, f.y + floor + (sits ? seat.high - 1.05 * A.look.height - .1 : 0), z); G.rotation.set(f.pitch, f.turn, f.roll, 'YXZ'); G.rotateY(sits ? 0 : seat.yaw) }
      }
      s.w.on = false
    } else if (me ? foot.on : p) {
      const room = me ? shown.where === 'room' : !!o!.place; where = room ? me ? 'r:' + indoors.on : o!.place : ''; if (s.in !== where) s.w.on = false
      const host = me ? room ? { x: shown.x, z: shown.z, turn: shown.turn, speed: shown.speed } : { x: foot.x, z: foot.z, turn: foot.turn, speed: foot.speed } : p!, hy = room ? .02 : me ? foot.y : p!.y, w = beside(s.w, host, side, dt); if (me && !room && w.speed && (wall[0] = w.x, wall[1] = w.z, aside(wall, hy))) { w.x = wall[0]; w.z = wall[1] } show = where === here && (!me || !!useStore.getState().walk); speed = w.speed
      const y = room ? .02 : treads(Math.max(hy, .05)); s.y += (y - s.y) * (Math.abs(y - s.y) > 1 ? 1 : Math.min(1, dt * 12)); G.position.set(w.x, s.y, w.z); G.rotation.set(0, w.turn, 0, 'YXZ')
      if (!room) { let v = seen.get(id); if (!v) seen.set(id, v = new THREE.Vector3()); v.copy(G.position); const k = flatSeen.get(id) ?? flatSeen.set(id, { x: 0, z: 0 }).get(id)!; k.x = w.x; k.z = w.z; k.turn = w.turn } else { let v = seen.get(id); if (!v) seen.set(id, v = new THREE.Vector3()); v.copy(G.position); flatSeen.set(id, { x: w.x, z: w.z }) }
    }
    s.in = where; if (!show) { seen.delete(id); flatSeen.delete(id); led.delete(id) } else { const q = led.get(id) ?? led.set(id, { x: 0, z: 0, turn: 0, y: 0, speed: 0 }).get(id)!; q.x = G.position.x; q.z = G.position.z; q.y = G.position.y; q.turn = s.w.turn; q.speed = speed }
    const dist = camera.position.distanceTo(G.position), T = now(), age = A.say ? T - A.say.at : 99, hold = A.say ? 1.8 + Math.min(6.5, A.say.text.length * .055) : 0, talk = age < hold && age >= -1; G.visible = show && dist < 260 && dist > .45; words.visible = false; if (!G.visible) return
    fig.near(dist); fig.update({ kind: sits ? 'rest' : speed > .08 ? 'walk' : talk ? 'talk' : 'look', pose: sits ? 'sit' : 'stand', anim: null, speaking: talk && age < hold - .5, mood: A.mood, walked: s.w.gone, speed, t, dt, phase: A.gait.phase, label: '', bend: 0, look: null, greet: 0, rain: wet.value > .3 && !where && !stationFloor(G.position.x, G.position.z) })
    const key = talk ? 's' + A.say!.at : ''; if (key !== s.key) { s.key = key; words.material.map?.dispose(); words.material.map = null; if (key) { const b = bubbleTexture(A.name, A.say!.text); words.material.map = b.t; s.w2 = b.w; s.h = b.h } words.material.needsUpdate = true }
    if (key && dist < 46) { const cam = camera as THREE.PerspectiveCamera, px = 2 * Math.tan(cam.fov * Math.PI / 360) * dist / size.height, k = px * THREE.MathUtils.clamp(15 / dist, .55, 1) * (small() ? .74 : .82); words.visible = true; words.scale.set(s.w2 * k, s.h * k, 1); words.position.set(0, (sits ? 1.62 : 1.98) * A.look.height, 0); words.material.opacity = Math.min(1, (hold - age) * 4, (age + .1) * 6, (46 - dist) / 6) }
  })
  return <group ref={group}><primitive object={fig.root} /><primitive object={words} /><mesh geometry={hitGeo} material={hitMat} onClick={e => { if (e.delta < 8) { e.stopPropagation(); if (a.act.with === mine.id && mine.key) greet(id); else select(id) } }} /></group>
}
/** Everybody who goes along with somebody, and which side is his. */
export function Alongs() {
  const [all, setAll] = useState(''), replay = useStore(s => s.replay), n = useRef(0)
  useFrame(() => { if (++n.current % 15) return; const next = [...world.agents.values()].filter(a => a.act.kind === 'along' && a.act.with).sort((a, b) => a.act.t0 - b.act.t0 || (a.id < b.id ? -1 : 1)).map(a => a.id + ':' + a.act.with).join(' '); if (next !== all) setAll(next) })
  if (replay || !all) return null; const count = new Map<string, number>()
  return <>{all.split(' ').map(k => { const [id, host] = k.split(':'), i = count.get(host) ?? 0; count.set(host, i + 1); return <Friend key={id} id={id} side={i ? -1 : 1} /> })}</>
}
