import { Owners } from './Owners'
import { air } from './air'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA } from '@react-three/postprocessing'
import type { BloomEffect, EffectComposer as Composer } from 'postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { aim, Rig } from '../camera/Rig'
import { areaAt, get, hour, phone, rank, rankOf, set, useStore, type Layout } from '../net'
import { origin } from './bend'
import { glowMat, gone, uDark, uLamps, uNight, uTime } from './geo'
import { Effects } from './Effects'
import { Shoot } from './Shoot'
import { gate, wait } from './gate'
import { Grade, PlainGrade } from './grade'
import { stage } from './light'
import { hazeOf } from './haze'
import { Birds } from './Life'
import { dots, pace, Pace } from './Pace'
import { People } from './People'
import { Myself } from './Myself'
import { Alongs } from './Along'
import { Photographer } from './portrait'
import { Waiting } from './Own'
import { Marks } from './Marks'
import { Others } from './Others'
import { Sky } from './Sky'
import { Real } from './real/Real'
import { Way } from './real/Way'
import { Own, Things } from './Things'
import { Woes } from './woes'
import { blackout, breeze, night, wet } from './weather'
import { Rooms } from './RoomView'
import { RideView } from './RideView'
import { opened } from './real/opened'
import { indoors } from './rooms'
import { hire, state } from './real/tiles'

hire()
/** The code of high quality (high.ts). */
let fine: typeof import('./high') | null = null
const finer = () => import('./high').then(o => { fine = o }); if (get().level === 'high') finer().catch(() => {})

/** Colours are finished by the effects, or by the renderer when there are none. Set here, so that a change of quality never rebuilds the city. */
function Tone({ post }: { post: boolean }) { const gl = useThree(s => s.gl); useFrame(() => { gl.toneMapping = post ? THREE.NoToneMapping : THREE.NeutralToneMapping }); return null }

/** Keeps the picture shut until its shaders are there (gate.ts). */
function Gate({ composer, post, dots: tell }: { composer: RefObject<Composer | null>; post: boolean; dots: (n: number) => void }) {
  const { gl, scene, camera } = useThree(), own = useMemo(() => gl.render, [gl])
  useFrame(() => { gl.render = own }, -2); useFrame(() => { const c = stage.composer = composer.current, no = () => {}; delete (c as { render?: unknown } | null)?.render; if (!wait(gl, scene, camera, c, post)) return tell(dots(rank(), pace.scale)) /* only now: a canvas of another size is empty until something is drawn */; if (c) c.render = no; else gl.render = no }); return null
}
/** Everything stands in one group that is moved so that the viewer is always close to zero. The camera travels in it. */
function Frame({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!), camera = useThree(s => s.camera), scene = useThree(s => s.scene), m = useRef(new THREE.Matrix4())
  useLayoutEffect(() => { const g = ref.current; scene.matrixAutoUpdate = false; g.add(camera); camera.lookAt = ((x: THREE.Vector3 | number, y?: number, z?: number) => { const t = typeof x === 'number' ? new THREE.Vector3(x, y, z) : x; camera.quaternion.setFromRotationMatrix(m.current.lookAt(camera.position, t, camera.up)) }) as typeof camera.lookAt; return () => { g.remove(camera) } }, [camera])
  useFrame((_, dt) => {
    uTime.value += Math.min(dt, .1); uDark.value = night(); const n = indoors.on && !opened.on ? 0 : uDark.value; uNight.value = n
    breeze(indoors.on && !opened.on ? .1 : 1, get().level !== 'low')
    const off = blackout(); gone.r = off ? 650 : 0; if (off) { gone.x = off.x; gone.z = off.z } uLamps.value = off && Math.hypot(aim.x - off.x, aim.z - off.z) < 650 ? 0 : n; glowMat.emissiveIntensity = .02 + uLamps.value * 1.5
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
/** The glow of medium quality is worked out on half the dots: it is soft anyway. */
const half = (b: BloomEffect | null) => { if (!b || Object.hasOwn(b.mipmapBlurPass, 'setSize')) return; b.luminancePass.resolution.scale = .5; const p = b.mipmapBlurPass, own = p.setSize.bind(p); p.setSize = (w, h) => own(Math.max(1, w >> 1), Math.max(1, h >> 1)) }
/** Everything that happens to the picture as a whole. High: far and soft shadows, a mirror for water and wet roads, mist with light in it, contact shadows. Medium: glow. All: the grade of the hour. */
function Finish({ level, composer }: { level: 'low' | 'medium' | 'high'; composer: RefObject<Composer | null> }) {
  const { gl, scene, camera } = useThree(), [, came] = useState(0), high = level === 'high' && fine, grade = useMemo(() => level === 'low' ? new PlainGrade() : new Grade(), [level])
  const extra = useMemo(() => { if (!high) return null; const shade = new high.Shade(), mirror = new high.Mirror(); return { shade, mirror, corners: high.corners(scene, camera), mist: new high.Mist(camera as THREE.PerspectiveCamera, { map: shade.map.depthTexture, matrix: shade.matrix }), tick: 0 } }, [high, camera])
  useEffect(() => () => grade.dispose(), [grade]); useEffect(() => () => { extra?.shade.dispose(); extra?.mirror.dispose(); extra?.mist.dispose(); extra?.corners.dispose() }, [extra])
  useEffect(() => { let gone = false; const go = (n = 0) => { finer().then(() => { if (!gone) came(1) }, () => { if (n < 4) setTimeout(() => { if (!gone) go(n + 1) }, 3000) }) }; if (level === 'high' && !fine) go(); return () => { gone = true } }, [level])
  useFrame(() => {
    const h = hour(), w = wet.value; if (indoors.on && !opened.on) { grade.mood(12.5, 0, 0); if (extra) { extra.corners.enabled = pace.ease < 2; extra.mist.ease(false); extra.mist.amount = 0; extra.mirror.off() } return } grade.mood(h, w, stage.grey); if (!extra || gate.shut) return
    const ease = pace.ease; extra.shade.update(gl, aim.x, aim.z); extra.corners.enabled = ease < 2; { const c = extra.corners.configuration, r = air.high ? .22 : 1.1; if (c.aoRadius !== r) c.aoRadius = r } /* a wall right beside the eyes shows grain otherwise */ extra.mist.ease(ease > 0); extra.mist.amount = ease < 2 ? hazeOf(h, w, stage.grey) : 0
    if (extra.tick++ % 12 === 0) { const c = camera.position, n = night() * (.35 + extra.mist.amount), near = n > .02 ? stage.lamps.filter(p => Math.hypot(p[0] - c.x, p[2] - c.z) < 90).sort((a, b) => Math.hypot(a[0] - c.x, a[2] - c.z) - Math.hypot(b[0] - c.x, b[2] - c.z)) : []; extra.mist.lamps.forEach((v, i) => { const p = near[i]; if (p) v.set(p[0] - origin.x, p[1], p[2] - origin.z, n * .06); else v.w = 0 }) }
    const water = state.water-- > 0; if (ease < 2 && (w > .06 || water)) extra.mirror.draw(gl, scene, camera as THREE.PerspectiveCamera, water, ease ? .7 : 1); else extra.mirror.off()
  })
  if (level === 'high' && !high) return null
  return <EffectComposer stencilBuffer multisampling={0} key={level} ref={composer}>
    {extra ? <primitive object={extra.corners} /> : <></>}{extra ? <primitive object={extra.mist} /> : <></>}
    {level === 'low' ? <></> : <Bloom intensity={.5} luminanceThreshold={1.05} luminanceSmoothing={.25} mipmapBlur {...level === 'medium' ? { levels: 6, ref: half } : {}} />}<primitive object={grade} />{level === 'low' ? <></> : <SMAA />}
  </EffectComposer>
}
/** What belongs to the open air. It is not drawn while the viewer is in a room. */
function Out({ children }: { children: ReactNode }) { const ref = useRef<THREE.Group>(null!); useFrame(() => { ref.current.visible = !indoors.on }); return <group ref={ref}>{children}</group> }
export function Scene() {
  const l = useStore(s => s.layout), level = useStore(s => s.level), composer = useRef<Composer>(null), [dpr, setDpr] = useState(() => dots(rank(), 1)), look = useStore(rankOf), smooth = useRef(level === 'low' && phone).current // the effects smooth edges themselves: only a picture that starts without them needs a canvas that does, which takes four times the memory
  if (!l) return null
  const plain = level === 'low', post = !plain || !smooth
  return (
    <Canvas frameloop="never" shadows={{ type: level === 'high' ? THREE.BasicShadowMap : THREE.PCFShadowMap }} dpr={dpr} camera={{ fov: 38, near: .3, far: 900, position: [-6905, 34, 420] }}
      gl={{ stencil: true, antialias: smooth, powerPreference: 'high-performance', preserveDrawingBuffer: false }} aria-label="Live 3D view of the city">
      <Pace composer={composer} /><Tone post={post} />
      <Frame><Where l={l} /><Sky /><Out><Things /><Own /><Shoot /><Birds /><Effects l={l} /><Way /></Out><People /><Rig /><Myself /><Rooms /><RideView /><Waiting /><Owners /><Others /><Alongs /><Out><Marks /></Out><Photographer />{/* After the camera has moved: these leave out what it does not see. */}<Real l={l} /><Out><Woes /></Out><Gate composer={composer} post={post} dots={setDpr} /></Frame>
      {post && <Finish key={look} level={level} composer={composer} />}
    </Canvas>
  )
}
