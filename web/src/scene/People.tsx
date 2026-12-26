import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { get, now, onlyTaxis, select, useStore, world, type Agent } from '../net'
import { chosenMat, personMat } from './geo'
import { origin } from './bend'
import { below, onTrain, stationFloor } from './rails'
import { Figure } from './character'

type Spot = { x: number; z: number; face: number; walked: number; speed: number; /** Height of the bridge below a train. */ y?: number }
/** Where someone is right now. The server sends only the path and its start time. */
export function whereIs(a: Agent, t: number, out: Spot) {
  const act = a.act
  // In the doorway of a coach, looking out over the city.
  if (act.ride) { const q = onTrain(get().layout!, act, t); if (q) { out.x = q.x; out.z = q.z; out.y = q.y; out.face = q.face; out.speed = 0; return out } }
  if (act.kind !== 'walk' || !act.path) { out.x = act.x; out.z = act.z; out.face = act.face; out.speed = 0; return out }
  const P = act.path, total = P.reduce((s, p, i) => i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0), gone = Math.max(0, t - act.t0); let d = 0, left = gone
  for (const [at, wait] of act.waits ?? []) { if (left * act.speed! <= at) break; left = Math.max(at / act.speed!, left - wait) }
  const held = left < gone && (act.waits ?? []).some(w => Math.abs(w[0] - left * act.speed!) < .01); d = Math.min(total, left * act.speed!)
  const point = (dist: number) => {
    let left = Math.max(0, Math.min(total, dist))
    for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (left <= l || i === P.length - 1) { const k = l ? Math.min(1, left / l) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k] } left -= l }
    return P[0]
  }
  const r = Math.min(.7, d, total - d), p = point(d - r), q = point(d + r), dx = q[0] - p[0], dz = q[1] - p[1], n = Math.hypot(dx, dz)
  // Round the corners, and keep to one side of the path so people pass each other.
  const side = (((a.home * 7) % 5) / 5 - .1) * (act.by ? 0 : .4) * Math.min(1, Math.min(d, total - d) / 2.2)
  out.x = (p[0] + q[0]) / 2 + (n ? -dz / n * side : 0); out.z = (p[1] + q[1]) / 2 + (n ? dx / n * side : 0); if (n > .01) out.face = Math.atan2(dx, dz)
  out.walked = d; out.speed = d < total && !held ? act.speed! : 0
  return out
}

function bubbleTexture(name: string, text: string) {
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
const hitGeo = new THREE.CapsuleGeometry(.42, 1.2, 3, 8).translate(0, .95, 0), hitMat = new THREE.MeshBasicMaterial({ visible: false })
const head = new THREE.Vector3(), ORIGIN = new THREE.Vector3()
const zero: Spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** True while the other one in a talk has a bubble up: two labels side by side cover each other. */
const mateSpeaks = (id: string | null | undefined, t: number) => { const say = id ? world.agents.get(id)?.say : undefined; return !!say && t - say.at < 1.8 + Math.min(6.5, say.text.length * .055) }
/** Last drawn position of everyone, for the camera and for sounds. */
export const seen = new Map<string, THREE.Vector3>()
/** The same on the ground, for traffic. */
export const flatSeen = new Map<string, { x: number; z: number; turn?: number }>()

function Person({ id }: { id: string }) {
  const a = world.agents.get(id)!, group = useRef<THREE.Group>(null!), ring = useRef<THREE.Mesh>(null!)
  const fig = useMemo(() => new Figure(a.look, a.gait, true), [id]), spot = useMemo(() => ({ ...zero }), []), size = useThree(s => s.size), camera = useThree(s => s.camera)
  const sprite = useMemo(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, sizeAttenuation: true, color: new THREE.Color(1.16, 1.16, 1.16) })); s.center.set(.5, 0); s.renderOrder = 20; s.visible = false; return s }, [])
  const shown = useRef({ bench: '', off: null as [number, number] | null, key: '', w: 1, h: 1, turn: a.act.face, first: true, walked: 0 })
  useEffect(() => () => { fig.dispose(); sprite.material.map?.dispose(); sprite.material.dispose(); seen.delete(id); flatSeen.delete(id) }, [])
  useFrame((_, raw) => {
    const A = world.agents.get(id); if (!A) return
    const dt = Math.min(raw, .1), t = now(), act = A.act, S = shown.current; whereIs(A, t, spot)
    const asleep = act.kind === 'sleep'; group.current.visible = !asleep
    const f = flatSeen.get(id) ?? flatSeen.set(id, { x: 0, z: 0 }).get(id)!; f.x = asleep ? 1e6 : spot.x; f.z = spot.z; f.turn = spot.face
    // Whoever gets up from a bench stands before it, not in it.
    if (act.pose !== 'sit' && act.kind !== 'walk' && !act.ride && !act.by) { const key = Math.round(spot.x * 5) + ' ' + Math.round(spot.z * 5); if (S.bench !== key) { S.bench = key; const b = get().layout?.seats.find(q => Math.abs(q[0] - spot.x) < .95 && Math.abs(q[1] - spot.z) < .95); S.off = b ? [Math.sin(b[2]) * .62, Math.cos(b[2]) * .62] : null } if (S.off) { spot.x += S.off[0]; spot.z += S.off[1] } }
    const y = act.ride ? 1.02 + (spot.y ?? 0) : act.by ? .42 : stationFloor(spot.x, spot.z) + (act.pose === 'sit' && act.place === 'promenade' ? .66 : .05) // the sea wall is higher than a bench
    const G = group.current.position, far = Math.hypot(G.x - spot.x, G.z - spot.z), ox = G.x, oz = G.z
    if (act.by) { spot.x -= Math.sin(spot.face) * .7; spot.z -= Math.cos(spot.face) * .7 }
    if (S.first || far > (act.by ? 9 : 3)) { G.set(spot.x, y, spot.z); S.turn = spot.face; S.first = false } else { const k = act.ride ? 1 : Math.min(1, dt * 12); G.x += (spot.x - G.x) * k; G.z += (spot.z - G.z) * k; G.y += (y - G.y) * k; S.walked += Math.hypot(G.x - ox, G.z - oz) }
    let turn = spot.face; const other = act.kind === 'talk' && act.with && act.pose !== 'sit' ? seen.get(act.with) : null
    if (other) turn = Math.atan2(other.x - G.x, other.z - G.z)
    let diff = (turn - S.turn) % (Math.PI * 2); if (diff > Math.PI) diff -= Math.PI * 2; if (diff < -Math.PI) diff += Math.PI * 2
    S.turn += diff * Math.min(1, dt * 7); group.current.rotation.y = S.turn
    let v = seen.get(id); if (!v) seen.set(id, v = new THREE.Vector3()); v.copy(G)
    const { sel, replay } = get(), dist = camera.position.distanceTo(G), age = A.say ? t - A.say.at : 99, hold = A.say ? 1.8 + Math.min(6.5, A.say.text.length * .055) : 0, speaking = age < hold - .5 && age >= -1 && !asleep
    const here = !asleep && dist < 700; group.current.visible = here; if (here !== !!fig.root.parent) { if (here) group.current.add(fig.root); else group.current.remove(fig.root) } /* the bones of who is far away are not worked out */ fig.root.visible = act.by !== 'ambulance' && !(act.by && (onlyTaxis(f.x, f.z) || below(f.x, f.z))); if (!asleep && dist < 130) fig.near(dist), fig.update({ kind: act.by ? 'rest' : act.kind, pose: act.by ? 'sit' : act.pose, anim: act.anim, speaking, mood: A.mood, walked: S.walked, speed: spot.speed, t: performance.now() / 1000, dt, phase: A.gait.phase })
    // One label at a time: speech, else the name when chosen, else a small sign of thinking.
    const talk = age < hold && age >= -1 && !asleep, key = asleep ? '' : talk ? 's' + A.say!.at : sel === id && !(act.kind === 'talk' && mateSpeaks(act.with, t)) ? 'n' : act.kind === 'think' && A.ai ? '…' : ''
    if (key !== S.key) {
      S.key = key; sprite.material.map?.dispose(); sprite.material.map = null
      if (key) { const b = talk ? bubbleTexture(A.name, A.say!.text) : bubbleTexture('', key === '…' ? '…' : A.name); sprite.material.map = b.t; S.w = b.w; S.h = b.h }
      sprite.material.needsUpdate = true
    }
    const reach = talk ? 46 : 60; sprite.visible = !!key && dist < reach
    if (sprite.visible) {
      // Keep the words readable: about the same size on screen, slightly smaller far away.
      const cam = camera as THREE.PerspectiveCamera, px = (2 * Math.tan(cam.fov * Math.PI / 360) * dist) / size.height, scale = px * THREE.MathUtils.clamp(15 / dist, .55, 1) * (size.width < 700 ? .74 : .82)
      // Speech and the name of the chosen person stay inside the picture: beside the panel, below the clock, and never cut off at the edge.
      if (talk || sel === id) {
        const W = size.width, wide = W > 760, bw = S.w * scale / px, bh = S.h * scale / px; head.set(G.x, G.y + (act.pose === 'sit' ? 1.72 : 1.98) * A.look.height, G.z).sub(ORIGIN.set(origin.x, 0, origin.z)).project(camera)
        const hx = (head.x + 1) / 2 * W, hy = (1 - head.y) / 2 * size.height, right = W - (wide && sel && !replay ? 392 : 8), on = hx > 0 && hx < right && head.z < 1
        sprite.center.set(on ? THREE.MathUtils.clamp(.5, Math.max(.06, 1 - (right - hx) / bw), Math.max(.06, Math.min(.94, (hx - 8) / bw))) : .5, on ? THREE.MathUtils.clamp((bh - hy + (wide ? 76 : 50)) / bh, 0, .4) : 0)
      } else sprite.center.set(.5, 0)
      sprite.scale.set(S.w * scale, S.h * scale, 1); sprite.position.set(0, (act.pose === 'sit' ? 1.72 : 1.98) * A.look.height, 0); sprite.material.opacity = Math.min(1, talk ? Math.min((hold - age) * 4, (age + .1) * 6) : 1, (reach - dist) / 6)
    }
    ring.current.visible = sel === id; fig.mesh.material = sel && (sel === id || (act.kind === 'talk' && act.with === sel)) ? chosenMat : personMat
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
  return <>{[...world.agents.keys()].map(id => <Person key={id} id={id} />)}</>
}
