import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import type { EffectComposer as Composer } from 'postprocessing'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { aim, Rig } from '../camera/Rig'
import { areaAt, get, phone, set, useStore, type Layout } from '../net'
import { origin } from './bend'
import { glowMat, uNight, uTime } from './geo'
import { Effects } from './Effects'
import { Birds, Cricket } from './Life'
import { dots, Pace } from './Pace'
import { People } from './People'
import { Sky } from './Sky'
import { Real } from './real/Real'
import { Way } from './real/Way'
import { Things } from './Things'
import { night } from './weather'

/** Colours are finished by the effects, or by the renderer when there are none. Set here, so that a change of quality never rebuilds the city. */
function Tone({ post }: { post: boolean }) { const gl = useThree(s => s.gl); useFrame(() => { gl.toneMapping = post ? THREE.NoToneMapping : THREE.NeutralToneMapping }); return null }

/** Everything stands in one group that is moved so that the viewer is always close to zero. The camera travels in it. */
function Frame({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!), camera = useThree(s => s.camera), scene = useThree(s => s.scene), m = useRef(new THREE.Matrix4())
  useLayoutEffect(() => { const g = ref.current; scene.matrixAutoUpdate = false; g.add(camera); camera.lookAt = ((x: THREE.Vector3 | number, y?: number, z?: number) => { const t = typeof x === 'number' ? new THREE.Vector3(x, y, z) : x; camera.quaternion.setFromRotationMatrix(m.current.lookAt(camera.position, t, camera.up)) }) as typeof camera.lookAt; return () => { g.remove(camera) } }, [camera])
  useFrame((_, dt) => {
    uTime.value += Math.min(dt, .1); const n = night(); glowMat.emissiveIntensity = .02 + n * 1.5; uNight.value = n
    if (Math.hypot(aim.x - origin.x, aim.z - origin.z) > 1500) { origin.x = Math.round(aim.x / 100) * 100; origin.z = Math.round(aim.z / 100) * 100 } const g = ref.current, P = g.position; if (P.x !== -origin.x || P.z !== -origin.z || g.matrixAutoUpdate) { P.set(-origin.x, 0, -origin.z); g.matrixAutoUpdate = false; g.updateMatrix(); g.updateMatrixWorld(true) } // whatever stands still is moved only here
  }, -1)
  return <group ref={ref}>{children}</group>
}
/** Which part of the city is on screen: only that one is loaded. */
function Where({ l }: { l: Layout }) {
  const clock = useRef(1); useFrame((_, dt) => {
    if ((clock.current += dt) < .4) return; clock.current = 0
    const far = (x: number, z: number) => Math.hypot(x - aim.x, z - aim.z), list = l.areas.filter(a => far(a.x, a.platform.z) < 3600), near = list.map(a => a.id).join(' '), here = areaAt(l, aim.x, aim.z).id; if (near !== get().near) set({ near }); if (here !== get().here) set({ here })
  }); return null
}
export function Scene() {
  const l = useStore(s => s.layout), level = useStore(s => s.level), composer = useRef<Composer>(null), [scale, rescale] = useState(1), smooth = useRef(level === 'low' && phone).current // the effects smooth edges themselves: only a picture that starts without them needs a canvas that does, which takes four times the memory
  if (!l) return null
  const plain = level === 'low', post = !plain || !smooth
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={dots(level, scale)} camera={{ fov: 38, near: .3, far: 900, position: [-6905, 34, 420] }}
      gl={{ stencil: true, antialias: smooth, powerPreference: 'high-performance', preserveDrawingBuffer: false }} aria-label="Live 3D view of the city">
      <Pace composer={composer} rescale={rescale} /><Tone post={post} />
      <Frame><Where l={l} /><Sky /><Things /><Birds /><People /><Effects l={l} /><Way /><Rig />{/* After the camera has moved: these leave out what it does not see. */}<Real l={l} /><Cricket /></Frame>
      {post && <EffectComposer stencilBuffer multisampling={0} key={level} ref={composer}>
        {plain ? <ToneMapping mode={ToneMappingMode.NEUTRAL} /> : <></>}{level === 'high' ? <N8AO halfRes aoRadius={1.1} intensity={2.1} distanceFalloff={.9} color="#3a2430" /> : <></>}
        {plain ? <></> : <><Bloom intensity={.5} luminanceThreshold={1.05} luminanceSmoothing={.25} mipmapBlur /><ToneMapping mode={ToneMappingMode.NEUTRAL} /><HueSaturation saturation={-.05} /><Vignette offset={.28} darkness={.42} /></>}<SMAA />
      </EffectComposer>}
    </Canvas>
  )
}
