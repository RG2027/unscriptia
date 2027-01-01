import { useShallow } from 'zustand/react/shallow'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore, world, type Thing } from '../net'
import { NAMEPLATE, thingParts } from './buildings'
import { glowMat, leafMat, Parts, signTexture, solidMat, uNight } from './geo'
import { share } from './light'
import { TRADES } from '../play/firm'
import { useNow } from '../play/now'

function Built({ parts }: { parts: Parts }) {
  const g = useMemo(() => (['solid', 'glow', 'leaf'] as const).flatMap((k, i) => parts.cells(k).map(x => [x, i] as const)), [parts])
  useEffect(() => () => g.forEach(x => x[0].dispose()), [g])
  return <group>{g.map(([x, i], n) => <mesh key={n} geometry={x} material={[solidMat, glowMat, leafMat][i]} castShadow={i !== 1} receiveShadow />)}</group>
}
/** After dark every board has a small lamp above it, so that names can be read. */
const lampAbove = (s: THREE.WebGLProgramParametersWithUniforms) => { share(s); s.uniforms.uNight = uNight; s.fragmentShader = 'uniform float uNight;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 1. + uNight * 2.6 * vec3(1., .88, .7);') }
function Sign({ text, bg, ink, w, h, ...rest }: { text: string; bg: string; ink: string; w: number; h: number } & Record<string, any>) {
  const map = useMemo(() => signTexture(text, bg, ink, 512, Math.round(512 * h / w)), [text, bg, ink, w, h])
  useEffect(() => () => map.dispose(), [map])
  return <mesh {...rest}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={.9} emissiveMap={map} emissive="#ffffff" emissiveIntensity={.16} onBeforeCompile={lampAbove} /></mesh>
}

export function ThingView({ t }: { t: Thing }) {
  const parts = useMemo(() => thingParts(t), [t.id, t.color, t.kind]), ref = useRef<THREE.Group>(null!), born = useRef(performance.now()), plate = NAMEPLATE[t.kind]
  useFrame(() => { const k = Math.min(1, (performance.now() - born.current) / 900), s = k < 1 ? 1 + Math.sin(k * Math.PI * 2.2) * .12 * (1 - k) - Math.pow(1 - k, 3) : 1; ref.current.scale.set(1, Math.max(.01, s), 1) })
  return <group ref={ref} position={[t.x, 0, t.z]} rotation-y={t.face}><Built parts={parts} />{plate && <Sign text={t.name} bg={t.kind === 'sign' ? t.color : '#f7ebd2'} ink={t.kind === 'sign' ? '#fff7e6' : '#4e3526'} w={plate[2]} h={plate[2] * (t.kind === 'sign' ? .38 : .17)} position={[0, plate[0], plate[1]]} />}</group>
}
/** How the business of a player looks in the street: a stall, and a shop when it has grown. */
export const standOf = (f: { id: string; kind: string; level: number; name: string; x: number; z: number; face: number }): Thing => ({ id: 'own' + f.kind, kind: f.level > 1 ? 'shop' : 'stall', name: f.name, owner: null, maker: '', text: '', color: TRADES[f.kind].color, x: f.x, z: f.z, face: f.face, item: TRADES[f.kind].shape, price: 0, stock: 1, members: [] })
/** The business of whoever plays. Those of the others: Others.tsx. */
export function Own() {
  const on = useStore(s => s.walk && !!s.self && !s.replay), firms = useNow(useShallow(s => s.life.firms.map(f => [f.id, f.kind, f.name, f.x, f.z, f.face, f.level > 1 ? 2 : 0].join('|'))))
  return on ? <>{firms.map(k => <Mine key={k} k={k} />)}</> : null
}
function Mine({ k }: { k: string }) { const t = useMemo(() => { const [id, kind, name, x, z, face, level] = k.split('|'); return standOf({ id, kind, name, x: +x, z: +z, face: +face, level: +level }) }, [k]); return <ThingView t={t} /> }
/** What people have built, with its name. Only near the viewer. */
export function Things() { useStore(s => s.built); const near = useStore(s => s.near).split(' '); return <>{[...world.things.values()].filter(t => (!t.area || near.includes(t.area))).map(t => <ThingView key={t.id} t={t} />)}</> }
