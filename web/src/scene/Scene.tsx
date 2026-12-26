import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { Rig } from '../camera/Rig'
import { get, set, useStore } from '../net'
import { Life } from './Life'
import { People } from './People'
import { Sky } from './Sky'
import { Town } from './Town'

const LOWER = { high: 'medium', medium: 'low', low: 'low' } as const
/** Lowers the quality on a slow machine. It judges only once the city stands: building it is slow on every machine. */
function Watch() {
  const ready = useStore(s => s.ready), [on, go] = useState(false)
  useEffect(() => { if (!ready) return; const i = setTimeout(() => go(true), 4000); return () => clearTimeout(i) }, [ready])
  return on ? <PerformanceMonitor bounds={() => [28, 58]} flipflops={2} onDecline={() => { if (get().quality === 'auto') set({ level: LOWER[get().level] }) }} /> : null
}
/** Colours are finished by the effects, or by the renderer when there are none. Set here, so that a change of quality never rebuilds the city. */
function Tone({ post }: { post: boolean }) { const gl = useThree(s => s.gl); useFrame(() => { gl.toneMapping = post ? THREE.NoToneMapping : THREE.NeutralToneMapping }); return null }

export function Scene() {
  const l = useStore(s => s.layout), level = useStore(s => s.level)
   if (!l) return null
  const post = level !== 'low'
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={level === 'high' ? [1, 1.75] : level === 'medium' ? [1, 1.25] : [.8, 1.25]} camera={{ fov: 38, near: .3, far: 900, position: [40, 34, 78] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }} aria-label="Live 3D view of the city">
      <Watch /><Tone post={post} />
      <Sky /><Town l={l} /><Life l={l} /><People /><Rig />
      {post && <EffectComposer multisampling={0} key={level}>
        {level === 'high' ? <N8AO halfRes aoRadius={1.1} intensity={2.1} distanceFalloff={.9} color="#3a2430" /> : <></>}
        <Bloom intensity={.5} luminanceThreshold={1.05} luminanceSmoothing={.25} mipmapBlur /><ToneMapping mode={ToneMappingMode.NEUTRAL} /><Vignette offset={.28} darkness={.42} /><SMAA />
      </EffectComposer>}
    </Canvas>
  )
}
