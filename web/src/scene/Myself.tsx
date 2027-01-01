import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useStore } from '../net'
import type { Self } from '../me'
import { aboard } from './aboard'
import { wheel } from './drive'
import { Figure } from './character'
import './forge'
import { floorHere, foot } from './foot'
import { pose, seat, step } from './play'
import { treads } from './real/tiles'
import { shown } from './shown'
import { stationFloor } from './rails'
import { wet } from './weather'

// The viewer's own character, one draw call like everybody else. He is only there while the viewer walks. The others see him through scene/Others.tsx.
function Body({ who }: { who: Self }) {
  const fig = useMemo(() => new Figure(who.look, who.gait), [who]), group = useRef<THREE.Group>(null!), camera = useThree(s => s.camera), S = useRef({ gone: foot.gone, walked: 0, turn: foot.turn, bend: 0 })
  useEffect(() => () => fig.dispose(), [fig])
  useFrame((_, raw) => {
    const s = S.current, G = group.current, dt = Math.min(raw, .1), ride = shown.where === 'ride', room = shown.where === 'room'
    let speed = foot.speed, up = 0, rain = false; const sits = foot.act?.what === 'sit'
    if (ride) { const at = aboard.at; if (!aboard.on || !at) { G.visible = false; return } G.position.set(shown.x, shown.y, shown.z); G.rotation.set(at.pitch, at.turn, at.roll, 'YXZ'); G.rotateY(shown.turn); speed = shown.speed; s.turn = shown.turn; s.walked += shown.speed * dt }
    else if (room) { G.position.set(shown.x, .02, shown.z); s.turn = shown.turn; G.rotation.set(0, s.turn, 0, 'YXZ'); speed = shown.speed; s.walked += speed * dt / step(speed) }
    else {
      const way = foot.gone - s.gone; s.gone = foot.gone; s.walked += way / step(speed); up = foot.up; const d = Math.atan2(Math.sin(foot.turn - s.turn), Math.cos(foot.turn - s.turn)); s.bend += (Math.max(-3, Math.min(3, d / Math.max(dt, .004))) - s.bend) * Math.min(1, dt * 6); s.turn = foot.turn; rain = wet.value > .3 && !stationFloor(foot.x, foot.z)
      if (sits && seat.on) { seat.high = Math.max(0, floorHere(seat.x, seat.z, 1.3) - .47); G.position.set(seat.x, .05 + seat.high, seat.z) } else { const y = treads(Math.max(foot.y, .05)); G.position.set(foot.x, up ? y + up : G.position.y + (y - G.position.y) * (Math.abs(y - G.position.y) > 1 ? 1 : Math.min(1, dt * 16)), foot.z) }
      G.rotation.set(0, s.turn, 0, 'YXZ')
    }
    const C = camera.position, dist = Math.hypot(C.x - G.position.x, C.y - G.position.y - 1.3, C.z - G.position.z); G.visible = foot.back > 0 && foot.on && dist > .62; if (!G.visible) return // so near that one would look into his head
    fig.dress(ride && aboard.on?.seat.kind === 'scooter' ? 'scooter' : null); fig.near(dist); const o = pose({ walked: s.walked, speed: speed < .12 ? 0 : speed, up, rain, bend: s.bend, t: performance.now() / 1000, dt, phase: who.gait.phase }); if (ride && shown.sits) Object.assign(o, { kind: 'rest', pose: 'sit', anim: aboard.on?.driven ? aboard.on.seat.kind === 'scooter' ? 'ride' : 'drive' : null, label: '', bend: aboard.on?.driven ? wheel.left * 2 : 0 }); fig.update(o)
  })
  return <group ref={group}><primitive object={fig.root} /></group>
}
export function Myself() { const who = useStore(s => s.self), on = useStore(s => s.walk); return who && on ? <Body who={who} /> : null }
