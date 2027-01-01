import { foot } from './foot'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { cover } from '../panels/slide'
import { get, now, select, small, useStore, world, type Agent } from '../net'
import { chosenMat, personMat } from './geo'
import { origin } from './bend'
import { wet } from './weather'
import { below, stationFloor } from './rails'
import { deckAt, treads } from './real/tiles'
import { Figure, spare } from './character'
import './forge'
import { rowAt } from './stadium'
import { aboard, out } from './aboard'
import { WAIT } from './lift'
import { BUS_IN, MARK, road, SEATS, seatOf } from './road'
import { indoors, roomAt, roomOf } from './rooms'
import { whereIs, type Spot } from '../where'
export { whereIs }

export function bubbleTexture(name: string, text: string) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!, S = 2, max = 330
  const font = `600 ${21 * S}px "Figtree Variable", sans-serif`; g.font = font
  const lines: string[] = []; let line = ''
  for (const w of text.split(' ')) { if (line && g.measureText(line + ' ' + w).width > max * S) { lines.push(line); line = w } else line = line ? line + ' ' + w : w }
  lines.push(line)
  g.font = `${17 * S}px "Young Serif", serif`; const nameW = name ? g.measureText(name).width : 0; g.font = font
  const w = Math.max(nameW, ...lines.map(l => g.measureText(l).width)) + 40 * S, head = name ? 24 * S : 0, h = lines.length * 27 * S + 26 * S + head
  cv.width = w + 8 * S; cv.height = h + 22 * S
  g.translate(4 * S, 3 * S); g.shadowColor = 'rgba(43,47,69,.35)'; g.shadowBlur = 5 * S; g.shadowOffsetY = 2 * S; g.fillStyle = '#fffaf0'
  g.beginPath(); g.roundRect(0, 0, w, h, 17 * S); g.fill()
  g.shadowBlur = 0; g.shadowOffsetY = 0; g.beginPath(); g.moveTo(w / 2 - 11 * S, h - 3 * S); g.quadraticCurveTo(w / 2 - 3 * S, h + 8 * S, w / 2 - 7 * S, h + 15 * S); g.quadraticCurveTo(w / 2 + 9 * S, h + 9 * S, w / 2 + 12 * S, h - 3 * S); g.fill()
  g.shadowColor = 'transparent'; g.textBaseline = 'middle'; if (name) { g.fillStyle = '#2f7f7a'; g.font = `${17 * S}px "Young Serif", serif`; g.fillText(name, 20 * S, 24 * S) }
  g.fillStyle = '#2b2f45'; g.font = font; lines.forEach((l, i) => g.fillText(l, 20 * S, head + 27 * S + i * 27 * S))
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace
  return { t, w: cv.width / S, h: cv.height / S }
}
const ringGeo = new THREE.RingGeometry(.42, .5, 40).rotateX(-Math.PI / 2)
/** What somebody does in a shop or a restaurant: which seat or place they take there. */
const doing = (act: { kind: string; anim?: string | null; label?: string }) => act.kind === 'court' ? /^on the bench/.test(act.label ?? '') ? 'judge' : /^speaking for/.test(act.label ?? '') ? 'law' : 'party' : act.kind === 'work' ? 'work' : act.kind === 'hospital' ? 'lie' : /bedside/.test(act.label ?? '') ? 'bedside' : act.anim === 'eat' ? 'eat' : ''
export const hitGeo = new THREE.CapsuleGeometry(.42, 1.2, 3, 8).translate(0, .95, 0), hitMat = new THREE.MeshBasicMaterial({ visible: false })
const head = new THREE.Vector3(), ORIGIN = new THREE.Vector3()
const zero: Spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** True while the other one in a talk has a bubble up: two labels side by side cover each other. */
const mateSpeaks = (id: string | null | undefined, t: number) => { const say = id ? world.agents.get(id)?.say : undefined; return !!say && t - say.at < 1.8 + Math.min(6.5, say.text.length * .055) }
/** Last drawn position of everyone, for the camera and for sounds. */
export const seen = new Map<string, THREE.Vector3>()
/** Where the head of somebody who lies down is. */
export const lain = new Map<string, [number, number]>()
/** The same as `seen` on the ground, for traffic. */
export const flatSeen = new Map<string, { x: number; z: number; turn?: number }>()

/** The viewer's own character, among those whom people look at. */
const YOU = 'you'
type Seer = { turn: number; eye: string; met: string; greet: number; see: number }
/** Whom somebody looks at: whoever comes near, and a friend in passing is greeted. Asked twice a second, and only of people near the camera. */
function eye(id: string, S: Seer, at: THREE.Vector3, dist: number, act: Agent['act'], dt: number) {
  if (S.greet) S.greet = S.greet + dt / 1.5 >= 1 ? 0 : S.greet + dt / 1.5
  const you = foot.on && !indoors.on && get().self ? foot : null // the viewer who plays somebody is looked at like everybody else, and greeted back when he waves
  if (dist > 45 || act.kind === 'talk' || act.kind === 'sleep' || act.ride || act.by) { S.eye = ''; return null }
  if ((S.see -= dt) < 0) {
    S.see = .5; S.eye = ''; let best = 4.6; for (const [k, v] of seen) { if (k === id) continue; const d = Math.hypot(v.x - at.x, v.z - at.z); if (d < best && d > .4 && Math.abs(v.y - at.y) < 1.5) { best = d; S.eye = k } } if (you) { const d = Math.hypot(you.x - at.x, you.z - at.z); if (d < best && Math.abs(you.y - at.y) < 1.5) { best = d; S.eye = YOU } if (d < 9 && !S.greet && /^(wave|namaste)$/.test(you.act?.what ?? '')) { S.eye = S.met = YOU; S.greet = .001; best = 9 } }
    if (S.eye && best < 3.4 && S.met !== S.eye && !S.greet) { S.met = S.eye; if (((id.charCodeAt(id.length - 1) + S.eye.charCodeAt(S.eye.length - 1)) % 5) < 3) S.greet = .001 }
  }
  const o = S.eye === YOU ? you : S.eye ? seen.get(S.eye) : null; if (!o) return null
  let y = (Math.atan2(o.x - at.x, o.z - at.z) - S.turn) % (Math.PI * 2); if (y > Math.PI) y -= Math.PI * 2; if (y < -Math.PI) y += Math.PI * 2
  return Math.abs(y) < 1.9 ? y : null // nobody turns the head right round
}

function Person({ id }: { id: string }) {
  const a = world.agents.get(id)!, group = useRef<THREE.Group>(null!), ring = useRef<THREE.Mesh>(null!)
  const fig = useMemo(() => new Figure(a.look, a.gait, true), [id]), spot = useMemo(() => ({ ...zero }), []), size = useThree(s => s.size), camera = useThree(s => s.camera)
  const sprite = useMemo(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, sizeAttenuation: true, color: new THREE.Color(1.16, 1.16, 1.16) })); s.center.set(.5, 0); s.renderOrder = 20; s.visible = false; return s }, [])
  const shown = useRef({ bench: '', row: 0, seat: 0, off: null as [number, number] | null, key: '', w: 1, h: 1, turn: a.act.face, first: true, walked: 0, away: false, lies: false, up: 0, ask: 0, room: null as string | null, within: false, sits: false, swing: 0, eye: '', met: '', greet: 0, see: 0, near: null as string | null, rest: Math.floor(Math.random() * 8) })
  useEffect(() => () => { fig.dispose(); sprite.material.map?.dispose(); sprite.material.dispose(); seen.delete(id); flatSeen.delete(id); lain.delete(id) }, [])
  useFrame((_, raw) => {
    const A = world.agents.get(id); if (!A) return; if (A.act.kind === 'along' && A.act.with && !get().replay) { group.current.visible = false; shown.current.first = true; return } // Along.tsx draws him
    if (!shown.current.first && shown.current.away && (++shown.current.rest & 7) && get().sel !== id) return // who is far out of view is looked after now and then
    const dt = Math.min(raw, .1), act = A.act, bus = act.by === 'bus' ? road.bus(MARK + id) : null, car = act.by === 'auto' || act.by === 'cab' || act.by === 'bike' || act.by === 'car' ? road.car(MARK + id) : null, t = aboard.on && (act.ride || bus || car) ? aboard.t : now(), S = shown.current; whereIs(A, t, spot)
    // Who is in a room is seen by those who look into it, also in bed, and by nobody in the street.
    if (S.first || ++S.ask % 6 === 0 || S.near !== indoors.on) { S.near = indoors.on; S.room = act.ride || act.by || act.up ? null : roomAt(spot.x, spot.z, act.floor)?.id ?? null; S.within = act.kind !== 'walk' && !!act.place && !!get().layout?.places[act.place]?.trade; if (!S.room && indoors.host && act.kind !== 'walk' && indoors.host(id, act.place, doing(act))) S.room = indoors.on; fig.dress(S.room && S.room === indoors.on ? roomOf(S.room)?.hall?.what ?? null : null) } const lies = (act.pose === 'lie' || S.lies) && !!S.room && S.room === indoors.on, asleep = act.kind === 'sleep' && !lies || (act.kind === 'film' || S.within) && !S.room || S.room !== indoors.on; group.current.visible = !asleep
    S.sits = false; S.up = 0; if (S.room !== indoors.on) S.lies = false; if (S.room && S.room === indoors.on && indoors.host) { const h = indoors.host(id, act.place, doing(act)); if (h) { spot.x = h[0]; spot.z = h[1]; spot.face = h[2]; S.sits = h[3] === 1; S.up = h[4] ?? 0; S.lies = h[3] === 13 } }
    const f = flatSeen.get(id) ?? flatSeen.set(id, { x: 0, z: 0 }).get(id)!; f.x = asleep ? 1e6 : spot.x; f.z = spot.z; f.turn = spot.face
    if (act.pose === 'sit' ? S.seat !== act.until : S.row) { S.seat = act.until; S.row = act.pose === 'sit' ? rowAt(act.x, act.z) ?? 0 : 0 } // in the stand of a stadium
    // Whoever gets up from a bench stands before it, not in it.
    if (act.pose !== 'sit' && act.kind !== 'walk' && !act.ride && !act.by) { const key = Math.round(spot.x * 5) + ' ' + Math.round(spot.z * 5); if (S.bench !== key) { S.bench = key; const b = get().layout?.seats.find(q => Math.abs(q[0] - spot.x) < .95 && Math.abs(q[1] - spot.z) < .95); S.off = b ? [Math.sin(b[2]) * .62, Math.cos(b[2]) * .62] : null } if (S.off) { spot.x += S.off[0]; spot.z += S.off[1] } }
    const y = lies ? .56 : S.room && S.room === indoors.on ? .02 + S.up : spot.h !== undefined ? treads(spot.h) : act.ride ? 1.02 + (spot.y ?? 0) : bus ? bus.rest > 1.8 ? .12 : bus.y + BUS_IN.floor + .06 : car ? car.y + .07 + SEATS[car.kind].mate[2] : act.by ? .42 : treads((stationFloor(spot.x, spot.z) || deckAt(spot.x, spot.z, S.first ? 0 : group.current.position.y) || S.row) + (act.pose === 'sit' && act.place === 'promenade' ? .66 : .05)) // the sea wall is higher than a bench
    if (lies) { spot.x += Math.sin(spot.face) * .86; spot.z += Math.cos(spot.face) * .86; lain.set(id, [spot.x - Math.sin(spot.face) * 1.6, spot.z - Math.cos(spot.face) * 1.6]) } else lain.delete(id); const G = group.current.position, far = Math.hypot(G.x - spot.x, G.z - spot.z), ox = G.x, oz = G.z
    if (bus) { const [a, b] = seatOf(id), w = bus.rest > 1.8, [p, q] = out(bus, w ? 2.4 : a, w ? BUS_IN.doors[1] : b); if (w) { spot.x = act.path![0][0]; spot.z = act.path![0][1]; const k = Math.max(0, Math.min(1, (WAIT - bus.rest - 3.6) / 1.6)); spot.x += (p - spot.x) * k; spot.z += (q - spot.z) * k; if (k) spot.face = bus.turn - Math.PI / 2 } else { spot.x = p; spot.z = q; spot.face = bus.turn } }
    else if (car) { const [a, b] = SEATS[car.kind].mate; [spot.x, spot.z] = out(car, a, b); spot.face = car.turn }
    else if (act.by) { spot.x -= Math.sin(spot.face) * .7; spot.z -= Math.cos(spot.face) * .7 }
    if (S.first || far > (act.by ? 9 : 3)) { G.set(spot.x, y, spot.z); S.turn = spot.face; S.first = false } else { const k = act.ride && !act.ride.steps && act.ride.queue === undefined || bus || car ? 1 : Math.min(1, dt * 12); G.x += (spot.x - G.x) * k; G.z += (spot.z - G.z) * k; G.y += (y - G.y) * k; S.walked += Math.hypot(G.x - ox, G.z - oz) }
    let turn = spot.face; const other = act.kind === 'talk' && act.with && act.pose !== 'sit' ? seen.get(act.with) : null
    if (other) turn = Math.atan2(other.x - G.x, other.z - G.z)
    let diff = (turn - S.turn) % (Math.PI * 2); if (diff > Math.PI) diff -= Math.PI * 2; if (diff < -Math.PI) diff += Math.PI * 2
    S.swing += (Math.max(-3, Math.min(3, diff * 7)) - S.swing) * Math.min(1, dt * 5); S.turn += diff * (car ? 1 : Math.min(1, dt * 7)); if (lies) S.turn = spot.face; group.current.rotation.set(lies ? -Math.PI / 2 : 0, S.turn, 0, 'YXZ')
    let v = seen.get(id); if (!v) seen.set(id, v = new THREE.Vector3()); v.copy(G)
    const { sel } = get(), dist = camera.position.distanceTo(G), body = foot.on && foot.back > 0 && !!get().self, age = A.say ? t - A.say.at : 99, hold = A.say ? 1.8 + Math.min(6.5, A.say.text.length * .055) : 0, speaking = age < hold - .5 && age >= -1 && !asleep
    const here = !asleep && dist < 700 && !(body && !indoors.on && Math.hypot(camera.position.x - G.x, camera.position.z - G.z) < .8 && Math.abs(camera.position.y - G.y - 1) < 1.3) && !(foot.on && !body && !indoors.on && Math.hypot(G.x - foot.x, G.z - foot.z) < .5); S.away = dist > 900; group.current.visible = here && act.by !== 'car'; /* behind the wheel, under the roof */ if (here !== !!fig.root.parent) { if (here) group.current.add(fig.root); else group.current.remove(fig.root) } /* the bones of who is far away are not worked out */ fig.root.visible = (!bus || bus.rest > 1.8 || aboard.on?.seat.id === bus.id) && act.by !== 'ambulance' && !(car?.kind === 'taxi' && aboard.on?.seat.id !== car.id) && !(act.by && below(f.x, f.z)); if (here && fig.bare) fig.near(dist); if (!asleep && dist < 130) fig.near(dist), fig.update({ kind: act.by ? 'rest' : act.kind, pose: S.sits || act.by && !(bus && bus.rest > 1.8) ? 'sit' : act.pose, anim: act.anim, speaking, mood: A.mood, walked: S.walked, speed: spot.speed, t: performance.now() / 1000, dt, phase: A.gait.phase, label: act.label, bend: act.kind === 'walk' && !act.by ? S.swing : 0, look: eye(id, S, G, dist, act, dt), greet: S.greet, rain: wet.value > .3 && !S.room && !act.ride && !act.by && act.pose !== 'sit' && !(stationFloor(spot.x, spot.z) && act.kind !== 'walk') })
    // One label at a time: speech, else the name when chosen, else a small sign of thinking.
    const talk = age < hold && age >= -1 && !asleep, key = asleep ? '' : talk ? 's' + A.say!.at : sel === id && !(act.kind === 'talk' && mateSpeaks(act.with, t)) ? 'n' : act.kind === 'think' && A.ai ? '…' : ''
    if (key !== S.key) {
      S.key = key; sprite.material.map?.dispose(); sprite.material.map = null
      if (key) { const b = talk ? bubbleTexture(A.name, A.say!.text) : bubbleTexture('', key === '…' ? '…' : A.name); sprite.material.map = b.t; S.w = b.w; S.h = b.h }
      sprite.material.needsUpdate = true
    }
    const reach = talk ? 46 : 60; sprite.visible = !!key && dist < reach
    if (sprite.visible) {
      const M = sprite.material, clean = get().level === 'high' ? THREE.CustomBlending : THREE.NormalBlending; if (M.blending !== clean) { M.blending = clean; M.blendSrc = THREE.SrcAlphaFactor; M.blendDst = M.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; M.blendSrcAlpha = THREE.ZeroFactor } // no contact shadows on words (high.ts)
      // Keep the words readable: about the same size on screen, slightly smaller far away.
      const cam = camera as THREE.PerspectiveCamera, px = (2 * Math.tan(cam.fov * Math.PI / 360) * dist) / size.height, scale = px * THREE.MathUtils.clamp(15 / dist, .55, 1) * (small() ? .74 : .82)
      // Speech and the name of the chosen person stay inside the picture: beside the panel, below the clock, and never cut off at the edge.
      if (talk || sel === id) {
        const W = size.width, wide = !small(), bw = S.w * scale / px, bh = S.h * scale / px; head.set(G.x, G.y + (act.pose === 'sit' ? 1.72 : 1.98) * A.look.height, G.z).sub(ORIGIN.set(origin.x, 0, origin.z)).project(camera)
        const hx = (head.x + 1) / 2 * W, hy = (1 - head.y) / 2 * size.height, right = W - (cover.right ? cover.right + 10 : 8), on = hx > 0 && hx < right && head.z < 1, tab = size.height < 521 ? 106 : wide ? 0 : 122, left = get().me && hy - bh * .6 < tab ? 200 : 8 /* past the button "My people" */
        sprite.center.set(on ? THREE.MathUtils.clamp(.5, Math.max(.06, 1 - (right - hx) / bw), Math.max(.06, Math.min(.94, (hx - left) / bw))) : .5, on ? THREE.MathUtils.clamp((bh - hy + (!wide ? 122 : size.height < 521 ? 106 : 76)) / bh, 0, .4) : 0)
      } else sprite.center.set(.5, 0)
      sprite.scale.set(S.w * scale, S.h * scale, 1); if (lies) sprite.position.set(0, 1.5 * A.look.height, .5); else sprite.position.set(0, bus && bus.rest <= 1.8 && aboard.on?.seat.id !== bus.id ? 2.5 : (act.pose === 'sit' || bus && bus.rest <= 1.8 ? 1.72 : 1.98) * A.look.height, 0); sprite.material.opacity = Math.min(1, talk ? Math.min((hold - age) * 4, (age + .1) * 6) : 1, (reach - dist) / 6)
    }
    ring.current.visible = sel === id && !(aboard.on && (act.ride || act.by)) && !(bus && bus.rest <= 1.8); fig.mesh.material = sel && (sel === id || (act.kind === 'talk' && act.with === sel)) ? chosenMat : personMat
  })
  return (
    <group ref={group}>
      <primitive object={fig.root} /><primitive object={sprite} />
      <mesh ref={ring} geometry={ringGeo} position-y={.09}><meshBasicMaterial color="#e6a32e" transparent opacity={.9} depthWrite={false} /></mesh>
      <mesh geometry={hitGeo} material={hitMat} onClick={e => { if (e.delta < 8) { e.stopPropagation(); select(id) } }} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')} />
    </group>
  )
}
export function People() {
  useStore(s => s.people)
  const first = useMemo(spare, []); return <><primitive object={first} />{[...world.agents.keys()].map(id => <Person key={id} id={id} />)}</>
}
