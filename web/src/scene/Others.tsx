import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { set, small, useStore } from '../net'
import { useFame } from '../play/fame'
import { TRADES } from '../play/firm'
import { useJobs, type Board } from '../play/jobs'
import { mine } from '../play/line'
import { useNow } from '../play/now'
import { TONES, type Own } from '../play/wheel'
import { at, list, others, OWN, placeOf, type Other, type Spot, type Stall } from '../play/others'
import { aboard, out, type Pose } from './aboard'
import { Figure } from './character'
import './forge'
import type { SmallInside } from './inside/small'
import { flatSeen, hitGeo, hitMat, seen } from './People'
import { pose, step } from './play'
import { stationFloor } from './rails'
import { treads } from './real/tiles'
import { BUS_IN, road, SEATS, smallRide, type BusNow, type CarNow, type Small } from './road'
import { indoors } from './rooms'
import { standOf, ThingView } from './Things'
import { wet } from './weather'

// The characters of the other people who play: one draw call each, with their name above them, and the stalls and rickshaws that are theirs. Where they are comes from play/others.ts.
const clock = () => performance.now() / 1000, none = (): Spot => ({ x: 0, z: 0, y: 0, turn: 0, sx: 0, sz: 0, st: 0, speed: 0 }), sp = none(), host = none()
/** What another player has hired, as the traffic tells of its own (road.ts). */
const went = new Map<string, { m: number; x: number; z: number; t: number; v: number }>()
road.mate = id => {
  const o = others.get(id.slice(1)), q = o && placeOf(o.place); if (!o || !q || q.id !== id || !OWN.test(q.kind) || !at(o, clock(), host)) { went.delete(id); return null }
  let w = went.get(id); const t = clock(), floor = q.kind === 'bus' ? BUS_IN.floor : SEATS[q.kind as Small].floor; if (!w) went.set(id, w = { m: 0, x: host.x, z: host.z, t, v: 0 })
  if (t > w.t + .02) { const d = Math.hypot(host.x - w.x, host.z - w.z); w.m += d; w.v += (Math.min(25, d / (t - w.t)) - w.v) * Math.min(1, (t - w.t) * 4); w.x = host.x; w.z = host.z; w.t = t }
  const all = { id, x: host.x, z: host.z, y: host.y - floor - .07, turn: host.turn, pitch: 0, v: w.v, mate: o.who.name.split(' ')[0] }
  const own = /^drive ([a-l])( g)?$/.exec(o.what); if (own && q.kind in TONES) return { ...all, kind: q.kind as Small, tone: TONES[q.kind as Own]['abcdefghijkl'.indexOf(own[1])] ?? '#e8e4da', went: w.m, driven: true, guest: !!own[2] } satisfies CarNow
  return q.kind === 'bus' ? { ...all, ref: '', to: '', next: '', far: 0, rest: 0, stops: 0 } satisfies BusNow : { ...all, kind: q.kind as Small, tone: '#e8e4da', went: w.m } satisfies CarNow
}
/** The place of the viewer in the words of the others: the same as in play/line.ts, for every frame. */
function here(): string { const R = aboard.on; if (!R) return indoors.on ? 'r:' + indoors.on : ''; const q = R.seat, id = OWN.test(q.kind) ? q.id[0] === '@' ? q.id : '@' + mine.id : q.id; return `${q.kind}:${OWN.test(q.kind) ? 0 : q.part}:${id}` }

/** The name over somebody who plays: a dark plate, so that nobody takes it for words. */
export function plate(name: string) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!, S = 3, font = `700 ${19 * S}px "Figtree Variable", sans-serif`; g.font = font; const w = Math.ceil(g.measureText(name).width) + 24 * S, h = 30 * S; cv.width = w; cv.height = h
  g.fillStyle = 'rgba(31,35,52,.86)'; g.beginPath(); g.roundRect(0, 0, w, h, h / 2); g.fill(); g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fffaf0'; g.fillText(name, 12 * S, h / 2 + S)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { t, w: w / S, h: h / S }
}
function Mate({ o }: { o: Other }) {
  const mayor = useFame(s => s.f?.mayor?.id === o.id)
  const fig = useMemo(() => new Figure(o.who.look, o.who.gait), [o.who]), group = useRef<THREE.Group>(null!), { camera, size } = useThree(), S = useRef({ walked: 0, turn: 0, bend: 0, hop: 0, first: true, x: 0, z: 0 })
  const tag = useMemo(() => { const b = plate(mayor ? `${o.who.name}, mayor` : o.who.name), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, color: new THREE.Color(1.1, 1.1, 1.1) })); s.center.set(.5, 0); s.renderOrder = 19; s.userData = b; return s }, [o.who.name, mayor])
  useEffect(() => () => fig.dispose(), [fig]); useEffect(() => () => { tag.material.map?.dispose(); tag.material.dispose() }, [tag]); useEffect(() => () => { seen.delete(o.id); flatSeen.delete(o.id) }, [o.id])
  useFrame((_, raw) => {
    const s = S.current, G = group.current, t = clock(), dt = Math.min(raw, .1), p = at(o, t, sp), q = placeOf(o.place), own = here(); let sits = false, show = !!p
    if (p && q) {
      const hired = OWN.test(q.kind), same = o.place === own, f: Pose | null = same && aboard.at ? aboard.at : null, car = hired && q.kind !== 'bus' && !indoors.on && !aboard.on ? road.mate(q.id) : null; sits = o.high > 0; show = same && !!f || !!car // in a train only those who ride in the same coach see each other
      if (show) { const b = f ?? { ...car!, y: car!.y + .07, roll: 0 }, [x, z] = out(b, p.sx, p.sz), floor = aboard.on && f ? aboard.on.floor : SEATS[q.kind as Small]?.floor ?? 0; G.position.set(x, b.y + floor + (sits ? o.high - 1.05 * o.who.look.height - .1 : 0), z); G.rotation.set(b.pitch, b.turn, b.roll, 'YXZ'); G.rotateY(p.st); s.turn = p.st }
    } else if (p) {
      show = (o.place || '') === (indoors.on ? 'r:' + indoors.on : '') || !o.place && !!aboard.on; const d = Math.atan2(Math.sin(p.turn - s.turn), Math.cos(p.turn - s.turn)); s.bend += (Math.max(-3, Math.min(3, d / Math.max(dt, .004))) - s.bend) * Math.min(1, dt * 6); s.turn = p.turn
      if (o.what === 'hop' && !s.hop) s.hop = t; if (o.what !== 'hop' && t - s.hop > .8) s.hop = 0; const u = s.hop ? t - s.hop : 1, up = u < .8 ? Math.max(0, 3.9 * u - 4.9 * u * u) : 0
      const y = o.place || o.what === 'bench' ? p.y : treads(Math.max(p.y, .05)); G.position.set(p.x, (s.first || Math.abs(y - G.position.y) > 1 || up ? y : G.position.y + (y - G.position.y) * Math.min(1, dt * 14)) + up, p.z); G.rotation.set(0, s.turn, 0, 'YXZ'); s.first = false
      if (!o.place) { let v = seen.get(o.id); if (!v) seen.set(o.id, v = new THREE.Vector3()); v.copy(G.position); const w = flatSeen.get(o.id) ?? flatSeen.set(o.id, { x: 0, z: 0 }).get(o.id)!; w.x = p.x; w.z = p.z; w.turn = s.turn }
    }
    if (!p || o.place) { seen.delete(o.id); flatSeen.delete(o.id) }
    const dist = camera.position.distanceTo(G.position); G.visible = show && dist < 260 && dist > .5; if (!G.visible || !p) return
    s.walked += p.speed * dt / step(p.speed); fig.dress(q?.kind === 'scooter' ? 'scooter' : null); fig.near(dist); const a = o.what === 'bench' ? 'sit' : o.what === 'hop' ? undefined : o.what || undefined, body = pose({ walked: s.walked, speed: p.speed < .12 ? 0 : p.speed, up: s.hop && t - s.hop < .75 ? .3 : 0, rain: wet.value > .3 && !o.place && !stationFloor(p.x, p.z), bend: s.bend, t, dt, phase: o.who.gait.phase }, a, o.what === 'bench')
    if (q && sits) Object.assign(body, { kind: 'rest', pose: 'sit', anim: o.what.startsWith('drive ') ? q.kind === 'scooter' ? 'ride' : 'drive' : null, label: '' }); fig.update(body)
    const near = dist < 42; tag.visible = near; if (near) { const cam = camera as THREE.PerspectiveCamera, px = 2 * Math.tan(cam.fov * Math.PI / 360) * dist / size.height, k = px * THREE.MathUtils.clamp(15 / dist, .5, 1) * (small() ? .8 : .86); tag.scale.set(tag.userData.w * k, tag.userData.h * k, 1); tag.position.set(0, (sits || a === 'sit' ? 1.62 : 1.98) * o.who.look.height, 0); tag.material.opacity = Math.min(1, (42 - dist) / 6) }
  })
  return <group ref={group}><primitive object={fig.root} /><primitive object={tag} /><mesh geometry={hitGeo} material={hitMat} onClick={e => { if (e.delta < 8 && mine.key) { e.stopPropagation(); useNow.setState({ mate: o.id }); set({ dialog: 'mate' }) } }} /></group>
}
/** The rickshaw, taxi or scooter of another player, as somebody in the street sees it. */
function Cab({ o }: { o: Other }) {
  const [body, setBody] = useState<SmallInside | null>(null), q = placeOf(o.place)!, l = useStore(s => s.layout), level = useStore(s => s.level), root = useRef<THREE.Group>(null!)
  const ride = useMemo(() => l && smallRide(l, { kind: q.kind as Small, id: q.id, part: 0 }), [l, o.place])
  useEffect(() => { if (!l || !ride) return; let gone = false, b: SmallInside | null = null; void import('./inside/small').then(m => { if (!gone) setBody(b = new m.SmallInside(l, ride, level)) }); return () => { gone = true; setBody(null); b?.dispose() } }, [ride, level, l])
  useFrame((_, raw) => { if (!body || !ride || !root.current) return; const t = clock(), p = ride.pose(t); root.current.visible = !!p && !indoors.on && aboard.on?.seat.id !== q.id; if (p) body.update(t, Math.min(raw, .1), p) })
  return body && <group ref={root}><primitive object={body.group} /></group>
}
export function Others() {
  const [, tick] = useState(0), last = useRef(-1), [away, setAway] = useState<Board[]>([]), when = useRef(0), eye = useThree(s => s.camera).position, walk = useStore(s => s.walk && !!s.self), replay = useStore(s => s.replay); useFrame(() => { if (last.current !== list.n) { last.current = list.n; tick(list.n) } const t = clock(); if (t > when.current) { when.current = t + 1; const near = useJobs.getState().list.filter(b => Math.abs(b.x - eye.x) < 240 && Math.abs(b.z - eye.z) < 240).slice(0, 40); if (near.length !== away.length || near.some((b, i) => b !== away[i])) setAway(near) } }); if (replay) return null
  const all = [...others.values()], stalls = new Map<string, Stall>(), mineToo = walk ? mine.id : ''
  for (const b of away) if (!b.mates.includes(mineToo)) stalls.set(b.id, b); for (const o of all) for (const f of o.firms) if (TRADES[f.kind]) stalls.set(f.id, f); if (walk) for (const f of useNow.getState().life.firms) stalls.delete(f.id)
  return <>{all.map(o => <Mate key={o.id} o={o} />)}{all.map(o => { const q = placeOf(o.place); return q && q.kind !== 'bus' && OWN.test(q.kind) && q.id === '@' + o.id ? <Cab key={'cab' + o.id + q.kind} o={o} /> : null })}{[...stalls.values()].map(f => <Stand key={f.id + f.name + f.x + f.z + (f.level > 1)} f={f} />)}</>
}
function Stand({ f }: { f: NonNullable<Other['firm']> }) { const t = useMemo(() => standOf(f), [f.kind, f.name, f.x, f.z, f.face, f.level > 1]), root = useRef<THREE.Group>(null!); useFrame(() => { root.current.visible = !indoors.on }); return <group ref={root}><ThingView t={t} /></group> }

