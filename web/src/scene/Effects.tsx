import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aim, lens } from '../camera/Rig'
import { get, hour, now, rankOf, useStore, type Layout } from '../net'
import { seeded, spot, uTime } from './geo'
import { heard, sweep, type Kind, type Mover } from './heard'
import { MIRRORED, stage } from './light'
import { STUFF } from './real/kerb'
import { state, tiles } from './real/tiles'
import { SPECK, Specks, type Air } from './specks'
import { swell } from './shut'
import { night, wet } from './weather'
import { flooded, woe } from './woes'

// What the street does to the air and the light: smoke, steam, dust, spray, lamps, sparks, drops on the ground, lightning.
const SMOKE: Partial<Record<Kind, [number, number, number]>> = { auto: [1.6, .13, .3], scooter: [1, .08, .2], bus: [3, .24, .5], truck: [4, .3, .55], taxi: [.5, .08, .25] }
const LAMP: Partial<Record<Kind, [number, number]>> = { auto: [.45, .7], taxi: [.62, .72], car: [.65, .72], scooter: [0, .78], bus: [.95, .9], truck: [.9, .9], van: [.75, .9] }
/** From the middle of a vehicle to its rear lamps and to its headlights. */
const ENDS: Partial<Record<Kind, [number, number]>> = { auto: [1.37, 1.17], taxi: [1.97, 1.97], car: [1.96, 1.94], scooter: [.76, .58], truck: [2.96, 3.4], van: [2.34, 2.34] }
const lookFirst = matchMedia('(prefers-reduced-motion: reduce)')

/** Every place near the viewer that gives something off at this hour. */
function gather(l: Layout, x: number, z: number, h: number, dark: number, rain: boolean, near: boolean): Air[] {
  const out: Air[] = [], b = woe('fire', 800), left = b ? swell(now(), b.at, b.until, .06, .3) : 0; if (b && left > .1) out.push({ k: SPECK.blaze, n: Math.round(90 * left), x: b.x, y: 4.5, z: b.z, r: 2 }); if (!near) return out
  const calm = !lookFirst.matches, off = (a: number, b: number) => Math.hypot(a - x, b - z), cooks = h > 6 && h < 9.6 || h > 11.6 && h < 13.4 || h > 18 && h < 21.6
  for (const a of stage.airs?.() ?? []) if (calm || a.k < 20) out.push(a)
  if (calm && dark > .4 && !rain) for (const p of stage.lamps.filter(p => off(p[0], p[2]) < 75).sort((a, b) => off(a[0], a[2]) - off(b[0], b[2])).slice(0, 26)) out.push({ k: SPECK.insect, n: 22, x: p[0], y: p[1] - .25, z: p[2], r: .75 })
  if (calm && !rain) for (const s of stage.trees?.() ?? []) for (let i = 0; i < s.n; i++) { const m = i * 16, a = s.x + s.m[m + 12], b = s.z + s.m[m + 14]; if (off(a, b) < 55) out.push({ k: SPECK.leaf, n: 16, x: a, y: 3.4 * s.m[m + 5], z: b, r: 2.3 }) }
  for (const t of tiles.values()) { if (Math.abs(t.x - x) > 340 || Math.abs(t.z - z) > 340) continue
    if (t.clear && h > 6.3 && h < 23) for (let i = 0, a = t.clear; i < a.length; i += 6) { const k = a[i]; if ((k === STUFF.chai || k === STUFF.snack || k === STUFF.chaat) && off(a[i + 1], a[i + 2]) < 60) out.push({ k: k === STUFF.chai ? SPECK.steam : SPECK.hearth, n: 7, x: a[i + 1], y: 1.25, z: a[i + 2], r: k === STUFF.chai ? .32 : .42 }) }
    if (cooks && !rain) for (let i = 0; i < t.rooms.length; i += 4) if (i % 28 === 0) { const a = t.x + t.rooms[i], b = t.z + t.rooms[i + 2]; if (off(a, b) < 190) out.push({ k: SPECK.hearth, n: 11, x: a, y: t.rooms[i + 1] + 2.9, z: b, r: 1.1 }) } // a kitchen on a roof
    if (!rain) for (const b of t.boards) if (b.kind === 6 && off(b.x, b.z) < 90) for (const s of [-.5, .5]) out.push({ k: SPECK.incense, n: 9, x: b.x + Math.sin(b.face) * .9 + Math.cos(b.face) * s, y: 1, z: b.z + Math.cos(b.face) * .9 - Math.sin(b.face) * s, r: .1 }) // incense before a temple
  }
  return out
}
export function Effects({ l }: { l: Layout }) {
  const level = useStore(s => s.level), look = useStore(rankOf), drops = { max: 3600, high: 2600, medium: 1700, low: 600, ultra: 260 }[look]
  const air = useMemo(() => new Specks(level), [level]); useEffect(() => () => air.dispose(), [air])
  const lamps = useMemo(() => {
    const n = 420, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const o = new THREE.Points(geo, new THREE.PointsMaterial({ map: spot(), size: .85, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); o.frustumCulled = false; o.renderOrder = 4; o.layers.enable(MIRRORED); return { o, geo, n }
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
  useEffect(() => () => { rings.geo.dispose(); rings.p.dispose(); rings.mat.dispose() }, [rings])
  useEffect(() => () => { lamps.geo.dispose(); (lamps.o.material as THREE.Material).dispose(); bolt.geometry.dispose(); (bolt.material as THREE.Material).dispose() }, [lamps, bolt])
  const S = useMemo(() => ({ air: '', when: 0, at: -99, big: false, spark: 0, stalls: [] as { x: number; z: number }[], look: 0, col: new THREE.Color() }), [])
  const puff = air.puff.bind(air)
  /** What an engine and its wheels leave behind. */
  const trail = (m: Mover, dt: number) => {
    const sx = -Math.sin(m.turn), sz = -Math.cos(m.turn), bx = m.x + sx * (m.len / 2 + .1), bz = m.z + sz * (m.len / 2 + .1), e = SMOKE[m.kind], j = () => Math.random() - .5
    if (e && Math.random() < e[0] * dt * (1 + Math.max(0, m.pull) * 2.2)) puff(bx + j() * .2, m.y + .38, bz + j() * .2, sx * (.7 - m.v * .1) + j() * .3, .35 + Math.random() * .3, sz * (.7 - m.v * .1) + j() * .3, 1.2 + Math.random(), e[2] * .6, e[2] * 1.7, e[1] * (1 + Math.max(0, m.pull) * .25), 1)
    if (m.v > 1.2 && flooded(m.x, m.z)) for (const s of [-1, 1]) if (Math.random() < dt * m.v * 2.2) puff(m.x - sx * m.len * .3 + sz * s * .9, .3, m.z - sz * m.len * .3 - sx * s * .9, sx * .5 + sz * s * 1.7, 1.1, sz * .5 - sx * s * 1.7, .8, .3, 1.7, .3, 3)
    if (m.v > 3.5 && wet.value > .35 && Math.random() < dt * m.v * .8) puff(bx + j(), m.y + .25, bz + j(), sx * 1.2 + j(), .7, sz * 1.2 + j(), .7, .35, 1.5, .13 * wet.value, 3)
    else if (m.v > 4.5 && wet.value < .1 && (m.kind === 'bus' || m.kind === 'truck') && Math.random() < dt * 5) puff(bx + j() * 1.6, m.y + .2, bz + j() * 1.6, sx * .8 + j(), .3, sz * .8 + j(), 1.9, .5, 1.9, .1, 2)
  }
  useFrame(({ camera, size, gl }, raw) => {
    const dt = get().paused ? 0 : Math.min(raw, .1), n = night(), x = aim.x, z = aim.z, bx = Math.round(x / 50) * 50, bz = Math.round(z / 50) * 50, near = lens.far < 150; heard.camera = camera
    lamps.o.position.set(bx, 0, bz)
    if (near && dt) for (const m of heard.movers.values()) if (Math.hypot(m.x - x, m.z - z) < 75) trail(m, dt)
    // Steam over the kettles and pans of the food stalls.
    if ((S.look -= raw) < 0) { S.look = 1; S.stalls = Object.values(l.places).filter(p => p.style === 'stall' && Math.hypot(p.x - x, p.z - z) < 70) }
    if (near) for (const p of S.stalls) if (Math.random() < dt * 5) puff(p.x + (Math.random() - .5) * .9, 1.35, p.z + (Math.random() - .5) * .4, .12, .55 + Math.random() * .35, .05, 1.8 + Math.random() * 1.2, .16, .75, .2, 0)
    // --- the air: leaves, smoke, insects, sparks, dust and spray ---
    if (air.update(camera, x, z, size.height * gl.getPixelRatio(), n, wet.value)) S.air = ''
    if (level !== 'low' && (S.when -= raw) < 0) { S.when = 1; const h = hour(), key = [Math.round(x / 14), Math.round(z / 14), Math.round(n * 2), Math.floor(h * 2), wet.value > .3, state.version, stage.airs?.().length ?? 0, near, woe('fire', 800)?.id, Math.floor(h * 12) * +!!woe('fire', 800)].join(); if (key !== S.air && (near || woe('fire', 800))) { S.air = key; air.places(gather(l, x, z, h, n, wet.value > .3, near)) } }
    // --- lamps: red when the brakes are on, amber when turning, warm in front at night ---
    const lp = lamps.geo.attributes.position as THREE.BufferAttribute, lc = lamps.geo.attributes.color as THREE.BufferAttribute; let c = 0; const lamp = (X: number, y: number, Z: number, r: number, g: number, b: number) => { if (c < lamps.n) { lp.setXYZ(c, X - bx, y, Z - bz); lc.setXYZ(c++, r, g, b) } }
    const blink = uTime.value % .72 < .38; for (const m of heard.movers.values()) {
      const w = LAMP[m.kind]; if (!w || Math.abs(m.x - x) > 130 || Math.abs(m.z - z) > 130) continue; const s = Math.sin(m.turn), q = Math.cos(m.turn), [half, nose] = ENDS[m.kind] ?? [m.len / 2 - .03, m.len / 2 - .03], ex = camera.position.x - m.x, ez = camera.position.z - m.z, seen = (ex * s + ez * q) / (Math.hypot(ex, ez) || 1), back = THREE.MathUtils.clamp(-seen * 3, 0, 1), fore = THREE.MathUtils.clamp(seen * 3, 0, 1), brake = m.pull < -.7 || m.v < .15 ? 1 : 0, red = (brake * (.6 + n * .4) + n * .28) * back
      for (const side of w[0] ? [-1, 1] : [0]) { const ox = q * w[0] * side, oz = -s * w[0] * side; if (red > .02) lamp(m.x - s * half + ox, m.y + w[1], m.z - q * half + oz, red, red * .07, red * .04); if (n * fore > .1) lamp(m.x + s * nose + ox, m.y + w[1], m.z + q * nose + oz, n * fore * .95, n * fore * .82, n * fore * .55); if (blink && Math.abs(m.spin) > .22 && m.v > .6 && side === Math.sign(m.spin)) for (const e of [-1, 1]) { const o = e < 0 ? -half : nose, a = e < 0 ? back : fore; if (a > .05) lamp(m.x + s * o + ox * 1.1, m.y + w[1], m.z + q * o + oz * 1.1, a, a * .5, a * .04) } }
      if (m.kind === 'van') { const on = uTime.value * 2.2 % 1 < .5; lamp(m.x + s * .9 + q * .45, 2.5, m.z + q * .9 - s * .45, on ? 1 : .1, .08, .05); lamp(m.x + s * .9 - q * .45, 2.5, m.z + q * .9 + s * .45, .1, .2, on ? .1 : 1) }
    }
    // A fire: light behind the smoke, and the lamps of the engine turn on its roof.
    const fire = woe('fire', 500); if (fire) { const left = swell(now(), fire.at, fire.until, .06, .5); if (left > .2) for (let i = 0; i < 7; i++) { const a = i * 2.4, q = left * (.55 + .3 * Math.sin(uTime.value * (2.1 + i * .37) + i * 2)); lamp(fire.x + Math.cos(a) * (.6 + i * .3), 3.4 + (i % 3) * .8, fire.z + Math.sin(a) * (.6 + i * .3), q * 1.5, q * .62, q * .14) } }
    const e = heard.beacon; if (e) { const s = Math.sin(e.turn), q = Math.cos(e.turn); for (const side of [-1, 1]) { const w = .35 + .65 * Math.max(0, Math.sin(uTime.value * 4 + (side > 0 ? Math.PI : 0))); lamp(e.x + s * 2.6 + q * .3 * side, e.y, e.z + q * 2.6 - s * .3 * side, side > 0 ? .2 * w : 1.3 * w, .2 * w, side > 0 ? 1.4 * w : .1 * w) } }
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
