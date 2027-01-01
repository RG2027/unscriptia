import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { now, set, useStore } from '../net'
import { HOUSES, meets, walks, type House } from '../play/houses'
import { useNow } from '../play/now'
import { Figure } from './character'
import './forge'
import { plate } from './Others'
import { hitGeo, hitMat } from './People'
import { pose } from './play'
import { townHour } from './road'
import { indoors } from './rooms'

// The owners of the great houses, before their doors at the hours when one can meet them. Each is made when the viewer comes near, and costs one draw call and his name.
function Owner({ q, x, z }: { q: House; x: number; z: number }) {
  const fig = useMemo(() => new Figure(q.look as never, walks), [q]), group = useRef<THREE.Group>(null!), { camera, size } = useThree(), turn = useRef(0)
  const tag = useMemo(() => { const b = plate(q.owner), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); s.center.set(.5, 0); s.renderOrder = 19; s.userData = b; return s }, [q])
  useEffect(() => () => { fig.dispose(); tag.material.map?.dispose(); tag.material.dispose() }, [fig, tag])
  useFrame((_, raw) => {
    const G = group.current, C = camera.position, dist = Math.hypot(C.x - x, C.y - 1.5, C.z - z); G.visible = !indoors.on && dist < 160 && dist > .6; if (!G.visible) return
    const to = dist < 14 ? Math.atan2(C.x - x, C.z - z) : 0; turn.current += Math.atan2(Math.sin(to - turn.current), Math.cos(to - turn.current)) * Math.min(1, raw * 2.5); G.rotation.y = turn.current; fig.near(dist); fig.update(pose({ walked: 0, speed: 0, up: 0, rain: false, bend: 0, t: performance.now() / 1000, dt: Math.min(raw, .1), phase: q.day % 6 }))
    tag.visible = dist < 30; const k = 2 * Math.tan((camera as THREE.PerspectiveCamera).fov * Math.PI / 360) * dist / size.height * THREE.MathUtils.clamp(15 / dist, .5, 1) * .86; tag.scale.set(tag.userData.w * k, tag.userData.h * k, 1); tag.position.set(0, 1.86 * (q.look.height as number), 0)
  })
  return <group ref={group} position={[x, .07, z]}><primitive object={fig.root} /><primitive object={tag} /><mesh geometry={hitGeo} material={hitMat} onClick={e => { if (e.delta < 8) { e.stopPropagation(); set({ dialog: 'houses' }) } }} /></group>
}
export function Owners() {
  const layout = useStore(s => s.layout), data = useNow(s => s.data), eye = useThree(s => s.camera).position, [here, setHere] = useState<House | null>(null), next = useRef(0)
  const spots = useMemo(() => new Map(HOUSES.map(q => { const p = data?.places.find(p => p[0] === q.at); return [q.id, p ? [p[1], p[2]] as const : null] })), [data])
  useFrame(() => { const t = performance.now(); if (t < next.current || !layout) return; next.current = t + 1200; const q = meets(townHour(layout, now())) ? HOUSES.find(q => { const p = spots.get(q.id); return p && Math.hypot(p[0] - eye.x, p[1] - eye.z) < 180 }) ?? null : null; if (q !== here) setHere(q) })
  const p = here && spots.get(here.id); return here && p ? <Owner key={here.id} q={here} x={p[0]} z={p[1]} /> : null
}
