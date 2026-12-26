import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aim, lens } from '../camera/Rig'
import { get, useStore, type Layout } from '../net'
import { bend, isReal } from './bend'
import { seeded, spot, uTime } from './geo'
import { heard, sweep, type Kind, type Mover } from './heard'
import { night, wet } from './weather'

// What the street does to the air and the light: smoke, steam, dust, spray, lamps, sparks, drops on the ground, lightning.
type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; a: number; tone: number }
const TONES = [[.93, .93, .94], [.36, .35, .37], [.7, .6, .46], [.86, .9, .94]] // steam, smoke, dust, spray
const SMOKE: Partial<Record<Kind, [number, number, number]>> = { auto: [1.6, .13, .3], scooter: [1, .08, .2], bus: [3, .24, .5], truck: [4, .3, .55], taxi: [.5, .08, .25] }
const LAMP: Partial<Record<Kind, [number, number]>> = { auto: [.45, .7], taxi: [.62, .72], car: [.65, .72], scooter: [0, .78], bus: [.95, .9], truck: [.9, .9], van: [.75, .9] }
/** From the middle of a vehicle to its rear lamps and to its headlights. */
const ENDS: Partial<Record<Kind, [number, number]>> = { auto: [1.37, 1.17], taxi: [1.97, 1.97], car: [1.96, 1.94], scooter: [.76, .58], truck: [2.96, 3.4], van: [2.34, 2.34] }
const lookFirst = matchMedia('(prefers-reduced-motion: reduce)')

export function Effects({ l }: { l: Layout }) {
  const level = useStore(s => s.level), room = { high: 520, medium: 340, low: 150 }[level], drops = { high: 2600, medium: 1700, low: 600 }[level]
  const air = useMemo(() => {
    const geo = new THREE.BufferGeometry(), list: Puff[] = []; for (const [k, n] of [['position', 3], ['aTone', 3], ['aLook', 2]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(room * n), n).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: spot() }, light: { value: 1 }, tall: { value: 800 } },
      vertexShader: 'attribute vec3 aTone; attribute vec2 aLook; varying vec3 vT; varying float vA; uniform float tall; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vT = aTone; vA = aLook.y * smoothstep(.6, 3., -p.z); gl_Position = projectionMatrix * p; gl_PointSize = min(220., aLook.x * tall * projectionMatrix[1][1] * .5 / max(.5, -p.z)); }',
      fragmentShader: 'uniform sampler2D map; uniform float light; varying vec3 vT; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vT * light, a * vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })
    const o = new THREE.Points(geo, mat); o.frustumCulled = false; o.renderOrder = 5; return { o, geo, mat, list }
  }, [room])
  const lamps = useMemo(() => {
    const n = 420, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const o = new THREE.Points(geo, new THREE.PointsMaterial({ map: spot(), size: .85, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); o.frustumCulled = false; o.renderOrder = 4; return { o, geo, n }
  }, [])
  // Rings where the drops hit the ground. They stay where they are when the camera moves.
  const rings = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), r = seeded(17); geo.index = p.index; geo.setAttribute('position', p.attributes.position); geo.setAttribute('uv', p.attributes.uv); geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from({ length: drops * 3 }, r), 3)); geo.instanceCount = drops
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime, mid: { value: new THREE.Vector2() }, much: { value: 0 }, wide: { value: 44 } },
      vertexShader: 'attribute vec3 aAt; uniform float uTime, wide; uniform vec2 mid; varying vec2 vU; varying float vK; void main(){ float q = uTime * 1.9 + aAt.z * 7., n = floor(q); vK = q - n; vU = uv * 2. - 1.; vec2 at = fract(aAt.xy + vec2(n * .618, n * .414)) * wide; at = mod(at - mid, wide) - wide * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * .3 + at.x, .1, position.z * .3 + at.y, 1.); }',
      fragmentShader: 'uniform float much; varying vec2 vU; varying float vK; void main(){ float d = length(vU), k = vK * 2.2; if (k > 1.) discard; float a = smoothstep(.16, 0., abs(d - k * .85)) * (1. - k) + smoothstep(.22, 0., d) * step(k, .25); gl_FragColor = vec4(vec3(.86, .92, .96), a * much * .55); }' })
    const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.renderOrder = 3; return { o, geo, mat, p }
  }, [drops])
  const bolt = useMemo(() => { const geo = new THREE.BufferGeometry(), o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide })); o.frustumCulled = false; o.visible = false; return o }, [])
  useEffect(() => () => { air.geo.dispose(); air.mat.dispose() }, [air]); useEffect(() => () => { rings.geo.dispose(); rings.p.dispose(); rings.mat.dispose() }, [rings])
  useEffect(() => () => { lamps.geo.dispose(); (lamps.o.material as THREE.Material).dispose(); bolt.geometry.dispose(); (bolt.material as THREE.Material).dispose() }, [lamps, bolt])
  const S = useMemo(() => ({ at: -99, big: false, spark: 0, stalls: [] as { x: number; z: number }[], look: 0, col: new THREE.Color() }), [])
  const puff = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, a: number, tone: number) => { if (air.list.length < room) air.list.push({ x, y, z, vx, vy, vz, age: 0, life, size, grow, a, tone }) }
  /** What an engine and its wheels leave behind. */
  const trail = (m: Mover, dt: number) => {
    const sx = -Math.sin(m.turn), sz = -Math.cos(m.turn), bx = m.x + sx * (m.len / 2 + .1), bz = m.z + sz * (m.len / 2 + .1), e = SMOKE[m.kind], j = () => Math.random() - .5
    if (e && Math.random() < e[0] * dt * (1 + Math.max(0, m.pull) * 2.2)) puff(bx + j() * .2, m.y + .38, bz + j() * .2, sx * (.7 - m.v * .1) + j() * .3, .35 + Math.random() * .3, sz * (.7 - m.v * .1) + j() * .3, 1.2 + Math.random(), e[2] * .6, e[2] * 1.7, e[1] * (1 + Math.max(0, m.pull) * .25), 1)
    if (m.v > 3.5 && wet.value > .35 && Math.random() < dt * m.v * .8) puff(bx + j(), m.y + .25, bz + j(), sx * 1.2 + j(), .7, sz * 1.2 + j(), .7, .35, 1.5, .13 * wet.value, 3)
    else if (m.v > 4.5 && wet.value < .1 && (m.kind === 'bus' || m.kind === 'truck') && Math.random() < dt * 5) puff(bx + j() * 1.6, m.y + .2, bz + j() * 1.6, sx * .8 + j(), .3, sz * .8 + j(), 1.9, .5, 1.9, .1, 2)
  }
  useFrame(({ camera, size, gl }, raw) => {
    const dt = get().paused ? 0 : Math.min(raw, .1), n = night(), x = aim.x, z = aim.z, bx = Math.round(x / 50) * 50, bz = Math.round(z / 50) * 50, near = lens.far < 150; heard.camera = camera
    for (const o of [air.o, lamps.o]) o.position.set(bx, 0, bz)
    if (near && dt) for (const m of heard.movers.values()) if (Math.hypot(m.x - x, m.z - z) < 75) trail(m, dt)
    // Steam over the kettles and pans of the food stalls.
    if ((S.look -= raw) < 0) { S.look = 1; const real = isReal(x); S.stalls = Object.values(l.places).filter(p => p.style === 'stall' && isReal(p.x) === real).map(p => bend(p.x, p.z)).filter(p => Math.hypot(p.x - x, p.z - z) < 70) }
    if (near) for (const p of S.stalls) if (Math.random() < dt * 5) puff(p.x + (Math.random() - .5) * .9, 1.35, p.z + (Math.random() - .5) * .4, .12, .55 + Math.random() * .35, .05, 1.8 + Math.random() * 1.2, .16, .75, .2, 0)
    // --- the air ---
    const P = air.geo.attributes.position as THREE.BufferAttribute, T = air.geo.attributes.aTone as THREE.BufferAttribute, L = air.geo.attributes.aLook as THREE.BufferAttribute; let k = 0
    for (let i = air.list.length - 1; i >= 0; i--) { const p = air.list[i]; if ((p.age += dt) > p.life || Math.abs(p.x - x) > 120 || Math.abs(p.z - z) > 120) { air.list[i] = air.list[air.list.length - 1]; air.list.pop() } }
    for (const p of air.list) { const q = p.age / p.life, drag = Math.exp(-dt * .9); p.vx = p.vx * drag + .18 * dt; p.vz *= drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; P.setXYZ(k, p.x - bx, p.y, p.z - bz); const c = TONES[p.tone]; T.setXYZ(k, c[0], c[1], c[2]); L.setXY(k++, p.size + p.grow * q, p.a * Math.min(1, q * 7) * (1 - q)) }
    air.geo.setDrawRange(0, k); air.o.visible = k > 0; if (k) P.needsUpdate = T.needsUpdate = L.needsUpdate = true; air.mat.uniforms.light.value = 1 - n * .68; air.mat.uniforms.tall.value = size.height * gl.getPixelRatio()
    // --- lamps: red when the brakes are on, amber when turning, warm in front at night ---
    const lp = lamps.geo.attributes.position as THREE.BufferAttribute, lc = lamps.geo.attributes.color as THREE.BufferAttribute; let c = 0; const lamp = (X: number, y: number, Z: number, r: number, g: number, b: number) => { if (c < lamps.n) { lp.setXYZ(c, X - bx, y, Z - bz); lc.setXYZ(c++, r, g, b) } }
    const blink = uTime.value % .72 < .38; for (const m of heard.movers.values()) {
      const w = LAMP[m.kind]; if (!w || Math.abs(m.x - x) > 130 || Math.abs(m.z - z) > 130) continue; const s = Math.sin(m.turn), q = Math.cos(m.turn), [half, nose] = ENDS[m.kind] ?? [m.len / 2 - .03, m.len / 2 - .03], ex = camera.position.x - m.x, ez = camera.position.z - m.z, seen = (ex * s + ez * q) / (Math.hypot(ex, ez) || 1), back = THREE.MathUtils.clamp(-seen * 3, 0, 1), fore = THREE.MathUtils.clamp(seen * 3, 0, 1), brake = m.pull < -.7 || m.v < .15 ? 1 : 0, red = (brake * (.6 + n * .4) + n * .28) * back
      for (const side of w[0] ? [-1, 1] : [0]) { const ox = q * w[0] * side, oz = -s * w[0] * side; if (red > .02) lamp(m.x - s * half + ox, m.y + w[1], m.z - q * half + oz, red, red * .07, red * .04); if (n * fore > .1) lamp(m.x + s * nose + ox, m.y + w[1], m.z + q * nose + oz, n * fore * .95, n * fore * .82, n * fore * .55); if (blink && Math.abs(m.spin) > .22 && m.v > .6 && side === Math.sign(m.spin)) for (const e of [-1, 1]) { const o = e < 0 ? -half : nose, a = e < 0 ? back : fore; if (a > .05) lamp(m.x + s * o + ox * 1.1, m.y + w[1], m.z + q * o + oz * 1.1, a, a * .5, a * .04) } }
      if (m.kind === 'van') { const on = uTime.value * 2.2 % 1 < .5; lamp(m.x + s * .9 + q * .45, 2.5, m.z + q * .9 - s * .45, on ? 1 : .1, .08, .05); lamp(m.x + s * .9 - q * .45, 2.5, m.z + q * .9 + s * .45, .1, .2, on ? .1 : 1) }
    }
    // The current jumps at a joint of the overhead wire.
    const f = heard.spark; if (f && f.n !== S.spark) { const age = (performance.now() - f.at) / 1000; if (age > .45) S.spark = f.n; else for (let i = 0; i < 9; i++) { const a = i * 2.4 + f.n, out = .3 + (i % 4) * .5, b = (1 - age / .45) * (i ? .9 : 1.6); lamp(f.x + Math.cos(a) * out * age * 3, f.y + (i ? .6 : 0) * age * 2 - 4.9 * age * age * (i ? 1 : 0), f.z + Math.sin(a) * out * age * 3, b * .8, b * .9, b * 1.2) } }
    lamps.geo.setDrawRange(0, c); lamps.o.visible = c > 0; if (c) lp.needsUpdate = lc.needsUpdate = true
    // --- rain on the ground, and the storm ---
    rings.o.visible = wet.value > .05 && lens.far < 90; rings.o.position.set(x, 0, z); rings.mat.uniforms.mid.value.set(((x % 44) + 44) % 44, ((z % 44) + 44) % 44); rings.mat.uniforms.much.value = wet.value
    if (wet.value > .7 && dt && (heard.storm -= dt) < 0) {
      heard.storm = 11 + Math.random() * 22; S.at = uTime.value; const far = 500 + Math.random() ** 1.4 * 3200; heard.thunder = { at: performance.now() + far / .34, far }; S.big = far < 1900 && !lookFirst.matches
      if (S.big) { // a bolt somewhere in the picture, thin branches included
        const v: number[] = [], seg = (X: number, Y: number, to: number, w: number, lean: number, depth: number) => { while (Y > to) { const nx = X + (Math.random() - .5) * 13 + lean, ny = Y - 5 - Math.random() * 9; v.push(X - w, Y, 0, X + w, Y, 0, nx + w, ny, 0, X - w, Y, 0, nx + w, ny, 0, nx - w, ny, 0); if (depth && Math.random() < .2) seg(nx, ny, ny - 30 - Math.random() * 40, w * .45, (Math.random() - .5) * 10, depth - 1); X = nx; Y = ny } }
        seg(0, 210, 0, .75, (Math.random() - .5) * 3, 2); bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry(); bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const a = Math.atan2(x - camera.position.x, z - camera.position.z) + (Math.random() - .5) * .7; bolt.position.set(camera.position.x + Math.sin(a) * 430, 0, camera.position.z + Math.cos(a) * 430); bolt.rotation.y = a + Math.PI
      }
    }
    // Two soft pulses, never quick flicker: some people cannot bear that.
    const age = uTime.value - S.at, pulse = age < 1.6 ? Math.exp(-age * 7) + (age > .4 ? .7 * Math.exp(-(age - .4) * 5) : 0) : 0; heard.flash = pulse * (S.big ? 1 : .4) * (lookFirst.matches ? .3 : 1); bolt.visible = S.big && age < .75 && wet.value > .5; (bolt.material as THREE.MeshBasicMaterial).opacity = Math.min(1, pulse * 1.3)
    sweep()
  })
  return <><primitive object={air.o} /><primitive object={lamps.o} /><primitive object={rings.o} /><primitive object={bolt} /></>
}
