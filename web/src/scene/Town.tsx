import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { aim, flight } from '../camera/Rig'
import { get, hour, set, useStore, world, type Layout, type Thing } from '../net'
import type { AreaView, SignAt, Strip } from './areas/types'
import { BAY, bend, bendZ, DEEP, EDGE, isReal } from './bend'
import { NAMEPLATE, thingParts } from './buildings'
import { chawl, far, skyline } from './city'
import { stationFloor } from './rails'
import { night, wet } from './weather'
import { Plane, SeaLink } from './Landmark'
import { glowMat, groundTexture, leafMat, Parts, signTexture, solidMat, spot, uNight, uTime, type Ground, type V3 } from './geo'

/** The areas, each in a file of its own that is loaded only when the viewer comes near. */
const FILES: Record<string, () => Promise<{ view: AreaView }>> = {
  fort: () => import('./areas/fort'), colaba: () => import('./areas/colaba'), dadar: () => import('./areas/dadar'), bandra: () => import('./areas/bandra'), juhu: () => import('./areas/juhu'), borivali: () => import('./areas/borivali'),
}
const views = new Map<string, AreaView>(), lamps = new Map<string, Parts['lamps']>()
export { night, wet }

/** Height of the ground at a point of the straight map. */
export function groundHeight(l: Layout, x: number, z: number) {
  if (isReal(x)) return stationFloor(x, z)
  const a = l.areas.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p)); return views.get(a.id)?.height?.(x - a.x, z) ?? 0
}
const viewAt = (l: Layout, x: number) => { const a = l.areas.find(q => Math.abs(q.x - x) <= 80), v = a && views.get(a.id); return v ? { v, x: x - a.x } : null }
/** Is there sand to walk on, or a sea wall to sit on, at this point of the coast? */
export function sandAt(l: Layout, x: number) { const q = viewAt(l, x), b = q?.v.beach; return !!b && q!.x > b.x0 + 3 && q!.x < b.x1 - 3 }
export function wallAt(l: Layout, x: number) { const q = viewAt(l, x), b = q?.v.beach; return !!q && !(b && q.x > b.x0 - 1 && q.x < b.x1 + 3) && !q.v.open?.some(o => q.x > o[0] - 1 && q.x < o[1] + 1) }
/** The nearest cricket pitch in a loaded area, on the straight map. */
export function pitchNear(l: Layout, x: number) { for (const a of l.areas) { const p = views.get(a.id)?.pitch; if (p && Math.abs(a.x + p[0] - x) < 130) return [a.x + p[0], p[1]] } return null }
/** Buildings of the loaded areas, on the straight map: x, z, half width, half depth, height. */
export function boxesNear(l: Layout, x: number) { return l.areas.filter(a => !a.real && Math.abs(a.x - x) < 130).flatMap(a => (views.get(a.id)?.boxes ?? []).map(b => [b[0] + a.x, b[1], b[2], b[3], b[4]])) }

function Built({ parts, shadow = true, ...rest }: { parts: Parts; shadow?: boolean } & Record<string, any>) {
  const g = useMemo(() => (['solid', 'glow', 'leaf'] as const).flatMap((k, i) => parts.cells(k).map(x => [x, i] as const)), [parts])
  useEffect(() => () => g.forEach(x => x[0].dispose()), [g])
  return <group {...rest}>{g.map(([x, i], n) => <mesh key={n} geometry={x} material={[solidMat, glowMat, leafMat][i]} castShadow={shadow && i !== 1} receiveShadow={shadow} />)}</group>
}
/** After dark every board has a small lamp above it, so that names can be read. */
const lampAbove = (s: THREE.WebGLProgramParametersWithUniforms) => { s.uniforms.uNight = uNight; s.fragmentShader = 'uniform float uNight;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 1. + uNight * 2.6 * vec3(1., .88, .7);') }
function Sign({ text, bg, ink, w, h, ...rest }: { text: string; bg: string; ink: string; w: number; h: number } & Record<string, any>) {
  const map = useMemo(() => signTexture(text, bg, ink, 512, Math.round(512 * h / w)), [text, bg, ink, w, h])
  useEffect(() => () => map.dispose(), [map])
  return <mesh {...rest}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={.9} emissiveMap={map} emissive="#ffffff" emissiveIntensity={.16} onBeforeCompile={lampAbove} /></mesh>
}

const mats = new Map<Ground, THREE.MeshStandardMaterial>()
function groundMat(t: Ground) {
  let m = mats.get(t)
  if (!m) { mats.set(t, m = new THREE.MeshStandardMaterial({ map: groundTexture(t), roughness: .95 })) }
  return m
}
function strip([x0, x1, z0, z1, y, , size]: Strip, ox: number, height?: AreaView['height']) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / 4)), nz = Math.max(1, Math.ceil((z1 - z0) / (height ? 2 : 14))), g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) { const x = x0 + (p.getX(i) + .5) * (x1 - x0), z = z1 - (p.getY(i) + .5) * (z1 - z0); p.setXYZ(i, x + ox, y + (height?.(x, z) ?? 0), bendZ(x + ox, z)); uv.setXY(i, (x + ox) / size, z / size) }
  g.computeVertexNormals(); return g
}
function AreaGround({ v, ox }: { v: AreaView; ox: number }) {
  const list = useMemo(() => {
    const by = new Map<Ground, THREE.BufferGeometry[]>(); const put = (t: Ground, g: THREE.BufferGeometry) => by.set(t, [...(by.get(t) ?? []), g])
    v.ground.forEach(s => put(s[5], strip(s, ox))); if (v.beach) { const b = v.beach; put('sand', strip([b.x0, b.x1, b.z0, b.z1, .055, 'sand', 9], ox, (_x, z) => -Math.max(0, z - 30) * b.drop)) }
    return [...by].map(([t, g]) => [t, mergeGeometries(g)!] as const)
  }, [v, ox])
  useEffect(() => () => list.forEach(x => x[1].dispose()), [list])
  return <>{list.map(([t, g]) => <mesh key={t} geometry={g} material={groundMat(t)} receiveShadow />)}</>
}

/** The Arabian Sea: small waves, sun glitter, and foam that follows the curve of the coast. */
function Sea() {
  const ref = useRef<THREE.Mesh>(null!)
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#3f8088', roughness: .2, metalness: .08 })
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uTime; s.uniforms.uBeach = beach; s.uniforms.uNight = uNight
      s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;')
      s.fragmentShader = 'uniform float uTime, uNight; uniform vec2 uBeach[6]; varying vec3 vW;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec2 p = vW.xz; float fade = 1. / (1. + length(vViewPosition) * .012);
        float a = sin(p.x * .9 + uTime * .9 + sin(p.y * .7 + uTime * .5)), b = sin(p.y * 1.3 - uTime * 1.2 + sin(p.x * .6)), c = sin((p.x + p.y) * 3.3 + uTime * 1.9), d = sin(p.x * 2.3 - p.y * 2.9 - uTime * 1.4);
        normal = normalize(normal + (viewMatrix * vec4(a * .09 + (c + d) * .05, 0., b * .11 + (c - d) * .045, 0.)).xyz * (.35 + fade));`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float shore = ${DEEP.toFixed(1)} * (1. - cos(vW.x * ${(Math.PI * 2 / BAY).toFixed(6)})), sand = 0.;
        for (int i = 0; i < 6; i++) sand = max(sand, smoothstep(uBeach[i].x - 2., uBeach[i].x + 2., vW.x) * (1. - smoothstep(uBeach[i].y - 2., uBeach[i].y + 2., vW.x)));
        float off = vW.z - shore - mix(33.6, 47., sand), n = sin(vW.x * .55 + sin(vW.z * .4) * 1.4) * .5 + sin(vW.x * 1.7 + uTime * .3) * .25;
        float wave = sin(off * mix(1.1, .62, sand) - uTime * .75 + n * 1.6), lace = smoothstep(.2, 1., sin(vW.x * 2.1 + sin(vW.z * 3.) * 1.5) * sin(vW.z * 2.7 + uTime * .6) + .65);
        float foam = smoothstep(.62, .96, wave) * exp(-max(off, 0.) * mix(.22, .13, sand)) * (.45 + .55 * lace) + smoothstep(1.4, -.6, off + n) * .55 * (.5 + .5 * lace);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .60, .55), exp(-max(off, 0.) * .07) * .6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .95, .9), clamp(foam, 0., .92));`)
        // At night every lamp of the Necklace draws a trembling golden line on the water.
        .replace('#include <emissivemap_fragment>', `{ float at = off + sand * 14., row = abs(fract((vW.x + 76. + 3.85 + sin(vW.z * 1.9 + uTime * 1.6) * .35 + sin(vW.z * 5.3 - uTime * 2.3) * .3) / 7.7) - .5) * 7.7;
          float line = exp(-row * row * 1.7) * exp(-max(at, 0.) * .085) * (.62 + .2 * sin(vW.z * 7.1 + uTime * 2. + vW.x * 1.7) + .18 * sin(vW.z * 12.7 - uTime * 3.1 + vW.x * 3.)); totalEmissiveRadiance += vec3(1., .62, .27) * line * uNight * .85; }`)
    }
    return m
  }, [])
  useFrame(() => { ref.current.position.x = Math.round(aim.x / 20) * 20; mat.color.set('#3f8088').lerp(new THREE.Color('#566f74'), wet.value * .8) })
  return <mesh ref={ref} position={[0, -1, 220]} rotation-x={-Math.PI / 2} material={mat} receiveShadow><planeGeometry args={[1000, 440, 1, 1]} /></mesh>
}
const beach = { value: Array.from({ length: 6 }, () => new THREE.Vector2(9e5, 9e5)) }

const POOLS = 1200
/** Soft pools of light under the lamps, and a halo at every lamp head. Much cheaper than real lights, and they work on phones. */
function LampLight() {
  const tex = spot()
  const built = useStore(s => s.built), near = useStore(s => s.near), ref = useRef<THREE.InstancedMesh>(null!), mat = useRef<THREE.MeshBasicMaterial>(null!)
  const spots = useMemo(() => {
    const out: Parts['lamps'] = [...lamps.values()].flat()
    world.things.forEach(t => { const b = bend(t.x, t.z), f = t.face + b.turn; if (t.kind === 'lamp') out.push({ p: [b.x, 3.15, b.z], size: 7 }); else if (['shop', 'gallery', 'school', 'stage', 'workshop', 'stall'].includes(t.kind)) out.push({ p: [b.x + Math.sin(f) * 3, 2.4, b.z + Math.cos(f) * 3], size: 5.5, bare: true }) }); return out.slice(0, POOLS)
  }, [built, near])
  useEffect(() => { const m = new THREE.Matrix4(); spots.forEach((s, i) => ref.current.setMatrixAt(i, m.makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(s.size, s.size, 1)).setPosition(s.p[0], (s.p[1] < 1 ? s.p[1] - 3 : 0) + .11 + (i % 40) * .0006, s.p[2]))); ref.current.count = spots.length; ref.current.instanceMatrix.needsUpdate = true }, [spots])
  const halo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(spots.filter(s => !s.bare).flatMap(s => s.p), 3)); return g }, [spots]); useEffect(() => () => halo.dispose(), [halo])
  const haloMat = useMemo(() => { const m = new THREE.PointsMaterial({ map: tex, size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, color: '#ffd9a0' }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n gl_PointSize = max(gl_PointSize, 5.);') }; return m }, [])
  useFrame(() => { const n = night(); mat.current.opacity = n * .62; haloMat.opacity = n * .8; ref.current.visible = n > .02 })
  return <><instancedMesh ref={ref} args={[undefined, undefined, POOLS]} frustumCulled={false} renderOrder={2}><planeGeometry args={[1, 1]} /><meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></instancedMesh><points geometry={halo} material={haloMat} frustumCulled={false} renderOrder={3} /></>
}

/** Every room of the lane. A room gets its own door, colours and name when somebody moves in. */
function Homes({ l, id, ox }: { l: Layout; id: string; ox: number }) {
  useStore(s => s.people)
  const lived = new Map([...world.agents.values()].map(a => [a.home, a])), mine = l.homes.map((h, i) => ({ h, i, a: lived.get(i) })).filter(x => x.h.area === id), key = mine.map(x => x.a?.id ?? '').join()
  const parts = useMemo(() => { const k = new Parts(31 + ox, ox); mine.forEach(({ h, i, a }) => k.at([h.x - ox, 0, h.z], h.face, () => chawl(k, i, a?.house))); return k }, [key])
  return <><Built parts={parts} />{mine.map(({ h, i, a }) => { if (!a) return null; const b = bend(h.x, h.z); return <group key={i} position={[b.x, 0, b.z]} rotation-y={h.face + b.turn}><Sign text={a.name} bg="#f0e0c2" ink="#4e3526" w={1.3} h={.32} position={[-.9, 2.42, 2.2]} /></group> })}</>
}
function ThingView({ t }: { t: Thing }) {
  const parts = useMemo(() => thingParts(t), [t.id, t.color, t.kind]), ref = useRef<THREE.Group>(null!), born = useRef(performance.now()), plate = NAMEPLATE[t.kind], b = bend(t.x, t.z)
  useFrame(() => { const k = Math.min(1, (performance.now() - born.current) / 900), s = k < 1 ? 1 + Math.sin(k * Math.PI * 2.2) * .12 * (1 - k) - Math.pow(1 - k, 3) : 1; ref.current.scale.set(1, Math.max(.01, s), 1) })
  return <group ref={ref} position={[b.x, 0, b.z]} rotation-y={t.face + b.turn}><Built parts={parts} />{plate && <Sign text={t.name} bg={t.kind === 'sign' ? t.color : '#f7ebd2'} ink={t.kind === 'sign' ? '#fff7e6' : '#4e3526'} w={plate[2]} h={plate[2] * (t.kind === 'sign' ? .38 : .17)} position={[0, plate[0], plate[1]]} rotation-y={t.kind === 'bridge' ? Math.PI : 0} />}</group>
}
export function Things() { useStore(s => s.built); const near = useStore(s => s.near).split(' '); return <>{[...world.things.values()].filter(t => !t.area || near.includes(t.area)).map(t => <ThingView key={t.id} t={t} />)}</> }

/** The big wheel on the beach. */
function Wheel({ at, ox }: { at: V3; ox: number }) {
  const ref = useRef<THREE.Group>(null!), cars = useRef<THREE.Group>(null!), b = bend(at[0] + ox, at[2]), R = 5.2
  const [legs, ring] = useMemo(() => {
    const a = new Parts(3), k = new Parts(4); for (const z of [-1, 1]) for (const s of [-1, 1]) a.box(.22, 7.4, .22, '#c8604a', [s * 1.5, 3.3, z], [0, 0, s * .42], .03); a.cyl(.2, .2, 2.4, '#4a4648', [0, 6.6, 0], [Math.PI / 2, 0, 0])
    for (const z of [-.7, .7]) { k.add(new THREE.TorusGeometry(R, .08, 5, 40), '#f3e2be', { p: [0, 0, z] }); k.add(new THREE.TorusGeometry(R * .55, .05, 5, 30), '#e0a33a', { p: [0, 0, z] }); for (let i = 0; i < 5; i++) k.slab(.08, R * 2, .08, '#2f7f7a', [0, 0, z], [0, 0, i * Math.PI / 5]); for (let i = 0; i < 30; i++) k.ball(.09, ['#ffdf9e', '#ff9c6a', '#9ed8c8'][i % 3], [Math.cos(i * .2094) * R, Math.sin(i * .2094) * R, z * 1.12], undefined, 'glow', 5) }
    return [a, k]
  }, [])
  const car = useMemo(() => ['#c8432f', '#2f7f94', '#e8ae3c', '#7a4f94'].map(c => { const k = new Parts(5); k.box(1.1, .6, 1.15, c, [0, -.9, 0], undefined, .1); k.box(1.2, .1, 1.25, '#f3e2be', [0, .05, 0], undefined, .03); for (const s of [-.5, .5]) k.slab(.05, .9, .05, '#4a4648', [s, -.4, 0]); return k }), [])
  useFrame(() => { const a = uTime.value * .16; ref.current.rotation.z = a; cars.current.children.forEach((c, i) => c.position.set(Math.cos(a + i * Math.PI / 5) * R, Math.sin(a + i * Math.PI / 5) * R, 0)) })
  return <group position={[b.x, at[1], b.z]} rotation-y={b.turn + .5}><Built parts={legs} /><group position={[0, 6.6, 0]}><group ref={ref}><Built parts={ring} /></group><group ref={cars}>{Array.from({ length: 10 }, (_, i) => <group key={i}><Built parts={car[i % 4]} /></group>)}</group></group></group>
}

/** The toy train: an engine with a tall chimney and three open coaches of children, round and round the lake. */
function ToyTrain({ at, ox }: { at: V3; ox: number }) {
  const ref = useRef<THREE.Group>(null!), b = bend(at[0] + ox, at[2])
  const cars = useMemo(() => ['#c8432f', '#2f7f94', '#e8ae3c', '#5f8f56'].map((c, n) => {
    const k = new Parts(80 + n); for (const x of [-.5, .5]) for (const z of [-.36, .36]) k.cyl(.17, .17, .08, '#33343a', [x, .3, z], [Math.PI / 2, 0, 0], 10)
    if (!n) { k.box(1.7, .3, .8, '#33343a', [0, .48, 0], undefined, .05); k.cyl(.33, .33, 1.05, c, [.25, .95, 0], [0, 0, Math.PI / 2], 14); k.box(.55, 1.15, .82, c, [-.52, 1.15, 0], undefined, .06); k.box(.75, .1, 1, '#e8ae3c', [-.52, 1.78, 0], undefined, .04); k.cyl(.15, .09, .5, '#33343a', [.55, 1.45, 0], undefined, 9); k.ball(.13, '#e8ae3c', [.1, 1.32, 0], undefined, 'solid', 8); k.ball(.17, '#fff0c8', [.82, 1, 0], [.5, 1, 1], 'glow') }
    else { k.box(1.6, .5, .84, c, [0, .62, 0], undefined, .06); for (const x of [-.74, .74]) for (const z of [-.38, .38]) k.cyl(.025, .025, 1, '#f3e2be', [x, 1.3, z], undefined, 5); for (let i = 0; i < 6; i++) k.slab(.29, .05, 1.04, i % 2 ? '#f3e2be' : c, [-.72 + i * .29, 1.82, 0]); for (const [x, z, h] of [[-.4, -.17, 0], [-.35, .2, 1], [.35, -.15, 2], [.4, .18, 3]] as const) { k.cyl(.1, .13, .34, ['#d9698a', '#e8ae3c', '#2f8f84', '#7a4f94'][(h + n) % 4], [x, 1, z], undefined, 8); k.ball(.14, ['#8a5a3c', '#a8714a', '#6b4430'][(h + n) % 3], [x, 1.28, z], undefined, 'solid', 9); k.ball(.148, '#241b18', [x - .02, 1.32, z], [1, .85, 1], 'solid', 8) } }
    return k
  }), [])
  // It waits at the halt for a quarter of every round.
  useFrame(() => { const T = 34, q = (uTime.value % T) / T, go = Math.min(1, q / .76), s = go * go * (3 - 2 * go); ref.current.children.forEach((c, i) => { const a = -Math.PI / 2 + s * Math.PI * 2 - i * .19 * (1 + .25 * Math.cos(2 * (s * Math.PI * 2 - Math.PI / 2))), x = Math.cos(a) * 12, z = Math.sin(a) * 6.6; c.position.set(x, .08, z); c.rotation.y = -Math.atan2(Math.cos(a) * 6.6, -Math.sin(a) * 12) }) })
  return <group ref={ref} position={[b.x, at[1], b.z]} rotation-y={b.turn}>{cars.map((k, i) => <group key={i}><Built parts={k} /></group>)}</group>
}

function Area({ l, id, ox }: { l: Layout; id: string; ox: number }) {
  const [v, ready] = useState(views.get(id)), [step, more] = useState(0), made = useRef<Parts[]>([]), wait = useRef(0), [list, done] = useState<Parts[]>()
  useEffect(() => { let on = true; if (!v) FILES[id]().then(m => { views.set(id, m.view); if (on) ready(m.view) }); return () => { on = false } }, [])
  useEffect(() => { if (!list) return; lamps.set(id, list.flatMap(p => p.lamps)); set(s => ({ built: s.built + 1 })); return () => { lamps.delete(id) } }, [list])
  // Show one block of buildings per frame, so that arriving in an area never freezes the picture.
  useFrame(() => {
    if (list) { if (step <= list.length) more(step + 1); else if (!get().ready) set({ ready: true }); return }
    if (!v || wait.current++ % 3) return
    const m = made.current; if (m.length < v.parts.length) m.push(v.parts[m.length](l, ox)); else done(m)
  })
  if (!v || !list) return <Far ox={ox} seed={ox} />
  return <>
    <AreaGround v={v} ox={ox} />{step > 0 && <Homes l={l} id={id} ox={ox} />}{list.slice(0, step).map((p, i) => <Built key={i} parts={p} />)}{v.wheel && <Wheel at={v.wheel} ox={ox} />}{v.toy && <ToyTrain at={v.toy} ox={ox} />}
    {v.clock && <Hands at={v.clock} ox={ox} />}{v.signs.map((s, i) => <Placed key={i} s={s} ox={ox} />)}
  </>
}
/** The station clock shows the real time of the city. */
function Hands({ at: [x, y, z, r], ox }: { at: number[]; ox: number }) {
  const h = useRef<THREE.Group>(null!), m = useRef<THREE.Group>(null!), b = bend(x + ox, z); useFrame(() => { const t = hour(); h.current.rotation.z = -t / 12 * Math.PI * 2; m.current.rotation.z = -(t % 1) * Math.PI * 2 })
  return <group position={[b.x, y, b.z]} rotation-y={b.turn}>{([[h, .5, .17], [m, .78, .1]] as const).map(([q, l, w], i) => <group key={i} ref={q} position-z={i * .03}><mesh position-y={r * l / 2 - .1}><boxGeometry args={[w, r * l, .03]} /><meshStandardMaterial color="#3a2a24" /></mesh></group>)}</group>
}
function Placed({ s, ox }: { s: SignAt; ox: number }) { const b = bend(s.p[0] + ox, s.p[2]); return <Sign text={s.text} bg={s.bg} ink={s.ink} w={s.w} h={s.h} position={[b.x, s.p[1], b.z]} rotation-y={s.face + b.turn} /> }
function Far({ ox, seed }: { ox: number; seed: number }) {
  const parts = useMemo(() => far(ox, Math.abs(seed)), [ox]); useEffect(() => { lamps.set('far' + ox, parts.lamps); return () => { lamps.delete('far' + ox) } }, [parts]); return <Built parts={parts} shadow={false} />
}
/** Towers behind the railway, always there. */
function Behind({ ox }: { ox: number }) { const parts = useMemo(() => { const k = new Parts(57 + ox, ox); k.paint(-80, 80, -330, -111.8, '#b9a98c', -.02); skyline(k, -80, 80, -168, -122, 17, 12, 68); skyline(k, -80, 80, -230, -180, 9, 30, 90); return k }, [ox]); return <Built parts={parts} shadow={false} /> }

/** Ticket windows in the front wall of an older station house: nobody boards a train without a ticket. */
function Tickets({ t }: { t: { x: number; z: number; face: number } }) {
  const parts = useMemo(() => { const k = new Parts(44); k.slab(3.9, .4, .12, '#7a2a1e', [0, 2.72, .02]); k.slab(3.8, .1, .5, '#b3a48e', [0, 1.02, .22]); k.slab(4.1, .1, 1, '#a5503a', [0, 3.02, .45], [.16, 0, 0]); for (const x of [-1.1, 0, 1.1]) { k.slab(.9, 1.15, .08, '#f0e0c2', [x, 1.68, 0]); k.slab(.7, .95, .06, '#ffe2ae', [x, 1.66, .04], undefined, 'glow'); for (let i = -2; i < 3; i++) k.slab(.025, .95, .03, '#5b6468', [x + i * .14, 1.66, .09]) } for (const x of [-.55, .55]) k.slab(.05, .95, 1.1, '#5b6468', [x, .5, .9]); return k }, []), wall = t.x === 9.5 ? -66.44 : -68.44
  return <group position={[t.x, 0, wall]}><Built parts={parts} /><Sign text="TICKETS" bg="#7a2a1e" ink="#ffe9b8" w={3.4} h={.36} position={[0, 2.72, .1]} /></group>
}
export function Town({ l }: { l: Layout }) {
  const near = useStore(s => s.near), camera = useThree(s => s.camera), clock = useRef(0), old = useMemo(() => l.areas.filter(a => !a.real), [l]), ends = old.map(a => a.x), beyond = [Math.min(...ends) - BAY, Math.max(...ends) + BAY]
  useFrame((_, dt) => {
    mats.forEach((m, t) => { const road = t === 'road' || t === 'tile' || t === 'cobble' || t === 'path'; m.roughness = .95 - (road ? .62 : .2) * wet.value; m.color.setScalar(1 - (road ? .38 : .25) * wet.value) })
    if ((clock.current += dt) > .4) {
      clock.current = 0; const was = near.split(' '), x = flight.to ?? (aim.x * 2 + camera.position.x) / 3, list = old.filter(a => Math.abs(a.x - x) < (was.includes(a.id) ? 150 : 118)).map(a => a.id).join(' '); if (list !== near) set({ near: list })
      if (x < EDGE) return; const here = old.reduce((p, q) => (Math.abs(q.x - aim.x) < Math.abs(p.x - aim.x) ? q : p)).id; if (here !== get().here) set({ here })
      old.forEach((a, i) => { const b = views.get(a.id)?.beach; beach.value[i % 6].set(b ? a.x + b.x0 : 9e5, b ? a.x + b.x1 : 9e5) })
    }
  })
  return <group>
    <Sea />{l.tickets.map(t => <Tickets key={t.x} t={t} />)}{old.map(a => near.split(' ').includes(a.id) ? <Area key={a.id} l={l} id={a.id} ox={a.x} /> : <Far key={a.id + '-far'} ox={a.x} seed={a.x} />)}
    {beyond.map(x => <Far key={x} ox={x} seed={x} />)}{[...ends, ...beyond].map(x => <Behind key={x} ox={x} />)}<Things /><LampLight /><SeaLink /><Plane />
  </group>
}
