import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { aim, Rig } from '../camera/Rig'
import { get, set, useStore, type Layout } from '../net'
import { bend, EDGE, origin } from './bend'
import { glowMat, uNight, uTime } from './geo'
import { Effects } from './Effects'
import { Birds, Life } from './Life'
import { People } from './People'
import { Sky } from './Sky'
import { Real } from './real/Real'
import { Things, Town } from './Town'
import { night } from './weather'

const LOWER = { high: 'medium', medium: 'low', low: 'low' } as const
/** Lowers the quality on a slow machine. It judges only once the city stands: building it is slow on every machine. */
function Watch() {
  const ready = useStore(s => s.ready), [on, go] = useState(false)
  useEffect(() => { if (!ready) return; const i = setTimeout(() => go(true), 4000); return () => clearTimeout(i) }, [ready])
  return on ? <PerformanceMonitor bounds={() => [28, 58]} flipflops={2} onDecline={() => { if (get().quality === 'auto') set({ level: LOWER[get().level] }) }} /> : null
}
/** Colours are finished by the effects, or by the renderer when there are none. Set here, so that a change of quality never rebuilds the city. */
function Tone({ post }: { post: boolean }) { const gl = useThree(s => s.gl); useFrame(() => { gl.toneMapping = post ? THREE.NoToneMapping : THREE.NeutralToneMapping }); return null }

/** Everything stands in one group that is moved so that the viewer is always close to zero. The camera travels in it. */
function Frame({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!), camera = useThree(s => s.camera), m = useRef(new THREE.Matrix4())
  useLayoutEffect(() => { const g = ref.current; g.add(camera); camera.lookAt = ((x: THREE.Vector3 | number, y?: number, z?: number) => { const t = typeof x === 'number' ? new THREE.Vector3(x, y, z) : x; camera.quaternion.setFromRotationMatrix(m.current.lookAt(camera.position, t, camera.up)) }) as typeof camera.lookAt; return () => { g.remove(camera) } }, [camera])
  useFrame((_, dt) => {
    uTime.value += Math.min(dt, .1); const n = night(); glowMat.emissiveIntensity = .02 + n * 1.5; uNight.value = n
    const real = aim.x < EDGE, x = real ? aim.x : 0, z = real ? aim.z : 0; if (!real || Math.hypot(x - origin.x, z - origin.z) > 1500) { origin.x = Math.round(x / 100) * 100; origin.z = Math.round(z / 100) * 100 } ref.current.position.set(-origin.x, 0, -origin.z)
  }, -1)
  return <group ref={ref}>{children}</group>
}
/** Which part of the city is on screen: only that one is loaded. */
function Where({ l }: { l: Layout }) {
  const clock = useRef(1); useFrame((_, dt) => {
    const region = aim.x < EDGE ? 'real' : 'old'; if (region !== get().region) set({ region }); if (region === 'old' || (clock.current += dt) < .4) return; clock.current = 0
    const far = (x: number, z: number) => Math.hypot(x - aim.x, z - aim.z), list = l.areas.filter(a => a.real && far(a.x, a.platform.z) < 1900), near = list.map(a => a.id).join(' '), here = l.areas.reduce((p, q) => (far(q.x, q.platform.z) < far(p.x, p.platform.z) ? q : p)).id; if (near !== get().near) set({ near }); if (here !== get().here) set({ here })
  }); void bend; return null
}
export function Scene() {
  const l = useStore(s => s.layout), level = useStore(s => s.level), region = useStore(s => s.region)
   if (!l) return null
  const post = level !== 'low'
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={level === 'high' ? [1, 1.75] : level === 'medium' ? [1, 1.25] : [.8, 1.25]} camera={{ fov: 38, near: .3, far: 900, position: [40, 34, 78] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }} aria-label="Live 3D view of the city">
      <Watch /><Tone post={post} />
      <Frame><Where l={l} /><Sky />{region === 'old' ? <><Town l={l} /><Life l={l} /></> : <><Real l={l} /><Things /><Birds /></>}<People /><Effects l={l} /><Rig /></Frame>
      {post && <EffectComposer multisampling={0} key={level}>
        {level === 'high' ? <N8AO halfRes aoRadius={1.1} intensity={2.1} distanceFalloff={.9} color="#3a2430" /> : <></>}
        <Bloom intensity={.5} luminanceThreshold={1.05} luminanceSmoothing={.25} mipmapBlur /><ToneMapping mode={ToneMappingMode.NEUTRAL} /><HueSaturation saturation={-.16} /><Vignette offset={.28} darkness={.42} /><SMAA />
      </EffectComposer>}
    </Canvas>
  )
}
