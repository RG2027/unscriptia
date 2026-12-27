import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { lens } from '../../camera/Rig'
import { get } from '../../net'
import { trip } from '../../find/nav'
import { ask, current, F, useFind, type Leg } from '../../find/state'
import { origin } from '../bend'
import { uTime } from '../geo'
import { roofAt, tiles } from './tiles'

// What the search draws into the city: the line of the way on streets and rails, the arrow of the traveller, and the pin on a place.
/** The name over the pin, dark on a light plate. */
function nameTag(name: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '600 40px "Figtree Variable", system-ui, sans-serif', text = name.length > 36 ? name.slice(0, 35).trim() + '…' : name; g.font = font; c.width = Math.ceil(g.measureText(text).width) + 48; c.height = 68
  g.font = font; g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(1, 1, c.width - 2, 66, 20); g.fill(); g.fillStyle = '#3a2a20'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, 35); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; return { map, wide: c.width / c.height }
}
const line = (color: string, dots: boolean, ghost: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: !ghost, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false, uniforms: { uW: { value: 2 }, uC: { value: new THREE.Color(color) }, uA: { value: ghost ? .38 : .96 }, uDone: { value: -1 }, uT: uTime },
  vertexShader: 'attribute vec2 aN; attribute float aS; uniform float uW; varying float vX, vS; void main() { vX = gl_VertexID % 2 == 0 ? 1. : -1.; vS = aS; vec3 p = position; p.xz += aN * uW * vX; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
  fragmentShader: `uniform vec3 uC; uniform float uW, uA, uDone, uT; varying float vX, vS; void main() { float e = abs(vX), a = uA; vec3 c = uC;
    ${dots ? 'float s = (fract(vS / (uW * 3.)) - .5) * 3.; float d = length(vec2(s, vX)); if (d > 1.) discard; c = mix(c, vec3(1.), smoothstep(.62, .74, d));' : 'c = mix(c, vec3(1.), smoothstep(.72, .8, e)); float f = fract((vS - uT * uW * 2.) / (uW * 7.) + e * .12); if (e < .5 && f > .5 && f < .62) c = mix(c, vec3(1.), .75);'}
    if (vS < uDone) { c = mix(c, vec3(.62), .8); a *= .55; } gl_FragColor = vec4(c, a); #include <colorspace_fragment>
  }`.replace('; #include', ';\n#include') })
/** A flat ribbon along the points, wide as the material says. Around a corner the outer edge is drawn out. */
function ribbon(l: Leg, x0: number, z0: number) {
  const p = l.pts, n = p.length / 3, pos = new Float32Array(n * 6), nor = new Float32Array(n * 4), s = new Float32Array(n * 2), ix: number[] = []
  for (let i = 0; i < n; i++) {
    const a = i ? i - 1 : i, b = i < n - 1 ? i + 1 : i; let ax = p[i * 3] - p[a * 3], az = p[i * 3 + 1] - p[a * 3 + 1], bx = p[b * 3] - p[i * 3], bz = p[b * 3 + 1] - p[i * 3 + 1]; const A = Math.hypot(ax, az), B = Math.hypot(bx, bz); if (A) { ax /= A; az /= A } if (B) { bx /= B; bz /= B } if (!A) { ax = bx; az = bz } if (!B) { bx = ax; bz = az }
    let mx = ax + bx, mz = az + bz; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m; const k = 1 / Math.max(.6, mx * ax + mz * az)
    for (let j = 0; j < 2; j++) { pos.set([p[i * 3] - x0, p[i * 3 + 2] + .16, p[i * 3 + 1] - z0], i * 6 + j * 3); nor.set([-mz * k, mx * k], i * 4 + j * 2); s[i * 2 + j] = l.s[i] } if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(nor, 2)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setIndex(ix); return g
}
function pinShape() {
  const p: THREE.Vector2[] = [new THREE.Vector2(0, 0)]; for (let i = 0; i <= 12; i++) { const a = -.95 + i / 12 * (Math.PI / 2 + .95); p.push(new THREE.Vector2(Math.cos(a) * .62, 2 + Math.sin(a) * .62)) } return new THREE.LatheGeometry(p, 20)
}
const V = new THREE.Vector3(), ray = new THREE.Raycaster(), DOTS = new THREE.Vector2(), top = (x: number, z: number) => { let h = 0; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) h = Math.max(h, roofAt(x + a, z + b)); return h }
/** The outline of the house at a point, in metres of the city. */
function houseAt(x: number, z: number) {
  for (const t of tiles.values()) { if (Math.abs(t.x - x) > 420 || Math.abs(t.z - z) > 420) continue; const a = x - t.x, b = z - t.z; for (const h of t.grid.get(Math.floor(a / 25) * 1000 + Math.floor(b / 25)) ?? []) { const r = h.r; let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > b !== r[j + 1] > b && a < (r[j] - r[i]) * (b - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; if (on) return Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2] + t.x, r[i * 2 + 1] + t.z]) } } return null
}
const edge = (o: number[][], x: number, z: number) => { let d = 1e9, on = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [ax, az] = o[j], [bx, bz] = o[i], dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(ax + dx * k - x, az + dz * k - z)); if (bz > z !== az > z && x < (ax - bx) * (z - bz) / (az - bz) + bx) on = !on } return on ? 0 : d }

export function Way() {
  const { camera, gl, events } = useThree(), open = useFind(s => s.open), place = useFind(s => s.place), to = useFind(s => s.to), plan = useFind(s => current(s)), pin = useRef<THREE.Group>(null!), arrow = useRef<THREE.Group>(null!), tour = useRef(0)
  const legs = useMemo(() => (open === 'way' || open === 'go') && plan ? plan.legs.map((l, n) => ({ l, n })).filter(q => q.l.pts.length > 3).map(({ l, n }) => { const m = l.pts.length / 3 >> 1, x = Math.round(l.pts[m * 3]), z = Math.round(l.pts[m * 3 + 1]); return { l, n, x, z, geo: ribbon(l, x, z), mats: [line(l.color, l.mode === 'walk', true), line(l.color, l.mode === 'walk', false)] } }) : [], [open === 'way' || open === 'go', plan])
  useEffect(() => () => legs.forEach(q => { q.geo.dispose(); q.mats.forEach(m => m.dispose()) }), [legs])
  const shape = useMemo(() => ({ pin: pinShape(), dot: new THREE.SphereGeometry(.26, 14, 10), ring: new THREE.RingGeometry(.8, 1, 40).rotateX(-Math.PI / 2), arrow: new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 1.3), new THREE.Vector2(.95, -1), new THREE.Vector2(0, -.5), new THREE.Vector2(-.95, -1)]), { depth: .3, bevelEnabled: false }).rotateX(Math.PI / 2) }), [])
  const goal = open === 'place' ? place : open === 'way' || open === 'go' ? to : null, high = useRef({ x: 0, z: 0, at: 0, y: 1 }), tag = useMemo(() => goal && goal.kind !== 'spot' ? nameTag(goal.name) : null, [goal?.name]); useEffect(() => () => tag?.map.dispose(), [tag])
  useFrame((_, dt) => {
    if (get().director || get().replay) tour.current = performance.now()
    const w = THREE.MathUtils.clamp(lens.far * .013, .55, 6); for (const q of legs) for (const m of q.mats) { m.uniforms.uW.value = w * (q.l.mode === 'walk' ? .8 : 1); m.uniforms.uDone.value = open !== 'go' || !trip.on ? -1 : q.n < trip.leg ? 1e9 : q.n === trip.leg ? trip.d : -1 }
    if (goal) {
      const h = high.current; if (h.x !== goal.x || h.z !== goal.z || (h.at -= dt) < 0) { h.x = goal.x; h.z = goal.z; h.at = .6; h.y = Math.min(9, top(goal.x, goal.z), Math.max(3.4, lens.far * .16)) }
      pin.current.position.set(goal.x, 0, goal.z); const s = THREE.MathUtils.clamp(camera.position.distanceTo(V.set(goal.x, h.y, goal.z)) * .021, .5, 26), [ring, body] = pin.current.children; body.position.y = h.y + Math.abs(Math.sin(uTime.value * 2.2)) * s * .25; body.scale.setScalar(s); ring.scale.setScalar(s * (1 + (uTime.value * .7 % 1) * .8)); ring.position.y = .2
    }
    arrow.current.visible = open === 'go' && trip.on; if (arrow.current.visible) { const s = THREE.MathUtils.clamp(lens.far * .026, .5, 5); arrow.current.position.set(trip.x, trip.y + .5 + s * .3, trip.z); arrow.current.rotation.y = trip.face; arrow.current.scale.setScalar(s) }
  })
  /** A press that hit no person: which house is it? The ray walks down to the first roof or wall. */
  useEffect(() => {
    const el: HTMLElement = events.connected ?? gl.domElement; let x0 = 0, y0 = 0, fingers = 0; const down = (e: PointerEvent) => { x0 = e.clientX; y0 = e.clientY; fingers = e.isPrimary === false ? 2 : 1 }
    const press = (e: MouseEvent) => {if (e.button || fingers > 1 || Math.hypot(e.clientX - x0, e.clientY - y0) > 7) return; setTimeout(() => { // a moment later: by then it is known whether a person was pressed
      if (get().sel || get().dialog || get().story || get().replay || get().director || performance.now() - tour.current < 900 || /search|way|go/.test(F().open)) return
            const r = el.getBoundingClientRect(); ray.setFromCamera(DOTS.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); const o = ray.ray.origin, d = ray.ray.direction
      for (let t = 1; t < 900; t += t < 60 ? .5 : 1.2) { const x = o.x + d.x * t + origin.x, z = o.z + d.z * t + origin.z, y = o.y + d.y * t; if (y < 0) break; if (y > 330 || y >= roofAt(x, z)) continue; const h = houseAt(x, z); return void ask(x, z, p => !!h && edge(h, p.x, p.z) < 1.6) }
    }) }
    el.addEventListener('pointerdown', down); el.addEventListener('click', press); return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('click', press) }
  }, [events.connected, gl, camera])
  return <>
    <group>{legs.map((q, i) => <group key={i} position={[q.x, 0, q.z]}>{q.mats.map((m, j) => <mesh key={j} geometry={q.geo} material={m} renderOrder={j ? 40 : 39} frustumCulled={false} />)}</group>)}</group>
    <group ref={pin} visible={!!goal}><mesh geometry={shape.ring} renderOrder={41}><meshBasicMaterial color="#d5432f" transparent opacity={.55} depthTest={false} depthWrite={false} toneMapped={false} /></mesh><group><mesh geometry={shape.pin} renderOrder={42}><meshBasicMaterial color="#d5432f" transparent depthTest={false} toneMapped={false} side={THREE.FrontSide} /></mesh><mesh geometry={shape.dot} position={[0, 2.02, 0]} renderOrder={43} scale={1.05}><meshBasicMaterial color="#fffaf0" transparent depthTest={false} toneMapped={false} /></mesh>{tag && <sprite position={[0, 4.15, 0]} scale={[tag.wide * 1.15, 1.15, 1]} renderOrder={45}><spriteMaterial key={tag.map.uuid} map={tag.map} transparent depthTest={false} toneMapped={false} fog={false} /></sprite>}</group></group>
    <group ref={arrow} visible={false}><mesh geometry={shape.arrow} renderOrder={44}><meshBasicMaterial color="#1a5fc4" transparent depthTest={false} toneMapped={false} side={THREE.DoubleSide} /></mesh><mesh geometry={shape.arrow} renderOrder={43} scale={1.35} position={[0, -.1, -.05]}><meshBasicMaterial color="#ffffff" transparent depthTest={false} toneMapped={false} side={THREE.DoubleSide} /></mesh></group>
  </>
}
