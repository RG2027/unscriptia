import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { aim } from '../camera/Rig'
import { get, now, useStore, type Layout } from '../net'
import { boat } from './city'
import { bend, isReal } from './bend'
import { ball, player, PLAYERS } from './cricket'
import { cone, glowMat, lacquerMat, Parts, seeded, solidMat, uTime } from './geo'
import { heard, rolls } from './heard'
import { flatSeen } from './People'
import { COACHES, trainsAt } from './rails'
import { groundHeight, night, pitchNear, sandAt, wallAt, wet } from './Town'
import { bus, car, coach, crowdGeometry, crowdMaterial, rickshaw, scooter, taxi } from './vehicles'

// Everything here is scenery. It runs in the browser only: the server knows nothing about it.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), HIDE = new THREE.Matrix4().makeScale(0, 0, 0)
const set = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, turn: number, s = 1, tilt = 0) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, turn, 0)), S.setScalar(s)))

/** Many copies of one painted model: one draw call for its body and one for its lights. */
function useFleet(make: () => Parts, n: number) {
  const f = useMemo(() => { const p = make(), a = new THREE.InstancedMesh(p.merged('solid')!, lacquerMat, n), g = p.merged('glow'), b = g && new THREE.InstancedMesh(g, glowMat, n); a.castShadow = a.receiveShadow = true; for (const m of [a, b]) if (m) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setMatrixAt(i, HIDE) } return { a, b, all: [a, b].filter(Boolean) as THREE.InstancedMesh[] } }, [n])
  useEffect(() => () => f.all.forEach(m => { m.geometry.dispose(); m.dispose() }), [f]); return f
}
const CROSS = [-76, -40, 0, 40, 76]
/** The signals: each crossing stops the traffic for 11 of every 46 seconds. */
export const redLight = (x: number, t: number) => ((t + x * .37) % 46 + 46) % 46 < 11
type Car = { kind: number; n: number; lane: number; x: number; v: number; max: number; len: number }
/** Black and yellow taxis serve the south. From Bandra on, it is all auto-rickshaws. */
const SUBURBS = -244
const LANES: [number, number][] = [[8, 1], [10.9, 1], [15.1, -1], [18, -1], [-54.4, 1], [-49, -1]], KINDS = ['taxi', 'car', 'bus', 'auto', 'scooter'] as const, LEN = [4.1, 4, 9, 2.6, 1.9], RANGE = 190

function Traffic({ l, busy }: { l: Layout; busy: number }) {
  const fleets = [useFleet(taxi, 30), useFleet(car, 20), useFleet(bus, 8), useFleet(rickshaw, 30), useFleet(scooter, 14)], beams = useRef<THREE.InstancedMesh>(null!), mat = useRef<THREE.MeshBasicMaterial>(null!)
  const tex = cone()
  const cars = useMemo(() => {
    const r = seeded(9), count = [0, 0, 0, 0, 0], cap = [30, 20, 8, 30, 14], list: Car[] = []
    LANES.forEach((_, lane) => { const n = Math.round((lane < 4 ? 12 : 10) * busy); for (let i = 0; i < n; i++) { const q = r(); let kind = q < .42 ? 0 : q < .66 ? 1 : q < .76 ? 2 : 4; if (count[kind] >= cap[kind]) kind = 0; if (count[kind] >= cap[kind]) continue; list.push({ kind, n: count[kind]++, lane, x: -RANGE + (i + r() * .5) * RANGE * 2 / n, v: 5, max: (kind === 2 ? 6.4 : kind === 4 ? 9.4 : 8) + r() * 2.2, len: LEN[kind] }) } })
    const c = new THREE.Color(), tones = ['#e8dcc6', '#8fa39a', '#a33a4e', '#33506b', '#c9b48a', '#6f7a78', '#d98b6a']; for (const k of [1, 4]) for (let i = 0; i < cap[k]; i++) fleets[k].a.setColorAt(i, c.set(tones[(i * 3 + k) % 7])); return list
  }, [busy])
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, .08), t = now(), n = night(); mat.current.opacity = n * .42; beams.current.visible = n > .05
    fleets.forEach(f => f.all.forEach(m => { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, HIDE) }))
    // Where people stand on the road, so that drivers brake for them.
    const people = [...flatSeen.values()].filter(p => (p.z > 5.6 && p.z < 20.4) || (p.z < -45.6 && p.z > -57.8))
    LANES.forEach(([z, dir], lane) => {
      const row = cars.filter(c => c.lane === lane).sort((a, b) => (b.x - a.x) * dir)
      row.forEach((c, i) => {
        let free = 60; const next = row[(i - 1 + row.length) % row.length]; if (next !== c) { let gap = (next.x - c.x) * dir; if (gap < 0) gap += RANGE * 2; free = gap - (next.len + c.len) / 2 - 1.1 }
        const road = z > 0 ? 13 : -51.7, near = l.areas.find(a => Math.abs(a.x - c.x) < 82)
        if (near) for (const o of CROSS) { const d = (near.x + o - c.x) * dir - c.len / 2 - 2.6; if (d > -.6 && d < 26 && (redLight(near.x + o, t) || people.some(p => Math.abs(p.x - near.x - o) < 2.6 && Math.abs(p.z - road) < 8))) free = Math.min(free, d) }
        const want = Math.min(c.max, Math.sqrt(Math.max(0, 2 * 4.2 * Math.max(0, free - .3)))); c.v += THREE.MathUtils.clamp(want - c.v, -9 * dt, 2.6 * dt); if (free < .35) c.v = 0; c.x += c.v * dir * dt
        if (c.x - aim.x > RANGE) c.x -= RANGE * 2; else if (c.x - aim.x < -RANGE) c.x += RANGE * 2
        const f = fleets[c.kind === 0 && c.x < SUBURBS ? 3 : c.kind], b = bend(c.x, z), turn = b.turn + dir * Math.PI / 2; if (!inWay(camera, b.x, b.z, c.len / 2 + .8)) f.all.forEach(m => set(m, c.n, b.x, .03 + (c.v > .5 ? Math.sin(t * 9 + c.n) * .008 : 0), b.z, turn))
        const k = cars.indexOf(c); rolls('o' + k, c.kind === 0 && c.x < SUBURBS ? 'auto' : KINDS[c.kind], b.x, 0, b.z, turn, c.v, c.len, free < 2.5, dt); const reach = c.len / 2 + 2.4; M.compose(P.set(b.x + Math.sin(turn) * reach, .13, b.z + Math.cos(turn) * reach), Q.setFromEuler(E.set(0, turn, 0)).multiply(FLAT), S.set(2.6, 5, 1)); beams.current.setMatrixAt(k, M)
      })
    })
    S.set(1, 1, 1); fleets.forEach(f => f.all.forEach(m => { m.instanceMatrix.needsUpdate = true })); beams.current.count = cars.length; beams.current.instanceMatrix.needsUpdate = true
  })
  return <>{fleets.flatMap((f, i) => f.all.map((m, j) => <primitive key={i + '-' + j} object={m} />))}<instancedMesh ref={beams} args={[undefined, undefined, 90]} frustumCulled={false} renderOrder={2}><planeGeometry args={[1, 1]} /><meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></instancedMesh></>
}
/** While the camera follows somebody, nothing of the scenery passes right in front of the lens. */
function inWay(camera: THREE.Camera, x: number, z: number, wide: number) {
  if (!get().follow) return false
  const dx = aim.x - camera.position.x, dz = aim.z - camera.position.z, n = Math.hypot(dx, dz); if (n > 14 || n < .5) return false
  const px = x - camera.position.x, pz = z - camera.position.z, along = (px * dx + pz * dz) / n, off = Math.abs(px * dz - pz * dx) / n
  return along > -wide && along < n - .9 && off < wide + along * .12
}
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI))

function Trains({ l }: { l: Layout }) {
  const head = useFleet(() => coach(1), 10), mid = useFleet(() => coach(0), 30), tail = useFleet(() => coach(-1), 10)
  useFrame(() => {
    const t = now(); let h = 0, m = 0; for (const f of [head, mid, tail]) f.all.forEach(q => { for (let i = 0; i < q.count; i++) q.setMatrixAt(i, HIDE) })
    for (const tr of trainsAt(l, t, aim.x - 240, aim.x + 240)) for (let c = 0; c < COACHES; c++) {
      const dir = tr.line.way, z = l.trains.tracks[dir > 0 ? 0 : 1], x = tr.x + dir * (2 - c) * 12.6, y = .12 + (tr.moving > .3 ? 1 : 0) * Math.sin(t * 7 + c) * .012, f = c === 0 ? head : c === COACHES - 1 ? tail : mid, i = c && c < COACHES - 1 ? m++ : c ? h - 1 : h++; if (i < f.a.count) f.all.forEach(q => set(q, i, x, y, z, dir * Math.PI / 2))
    }
    for (const f of [head, mid, tail]) f.all.forEach(q => { q.instanceMatrix.needsUpdate = true })
  })
  return <>{[head, mid, tail].flatMap((f, i) => f.all.map((q, j) => <primitive key={i + '-' + j} object={q} />))}</>
}

const TOPS = ['#c8432f', '#e07b2c', '#e8ae3c', '#5f8f56', '#2f7f94', '#7a4f94', '#d9698a', '#f3e8d2', '#f6ead2', '#2f8f84', '#8fa86a', '#a9cbd2'], LOWS = ['#2f3448', '#4a4648', '#8a6a4a', '#3f5a4e', '#c9b48a', '#33506b'], SKINS = ['#e2b48c', '#c58a5c', '#a2683f', '#8d5834', '#6f4326'], HAIRS = ['#1d1716', '#241b19', '#2f211b', '#8f8a84']
type Walker = { x: number; z: number; v: number; mode: 'walk' | 'cross' | 'sit' | 'stand' | 'sand' | 'play'; face: number; at: number; k: number; size: number; brolly: boolean }
/** The crowd: strangers who walk the promenade, wait at the signals and sit on the sea wall. They are not agents. */
function Crowd({ l, n }: { l: Layout; n: number }) {
  const list = useMemo(() => {
    const r = seeded(77), out: Walker[] = []
    const rows: [number, number, number][] = [[22.6, 1.2, .3], [27, .9, .26], [3.4, 1, .16], [-43.9, .7, .14], [-59.6, 1, .14]]
    for (let i = 0; i < n; i++) {
      const q = r(), size = .93 + r() * .14, brolly = r() < .62, k = r() * 6.28, base = { size, brolly, k, at: r() }
      if (q < .62) { let u = r(), row = rows[0]; for (const w of rows) { if (u < w[2]) { row = w; break } u -= w[2] } const d = r() < .5 ? 1 : -1; out.push({ ...base, mode: 'walk', x: r() * 160 - 80, z: row[0] + (r() - .5) * row[1] * 1.6 + d * .3, v: d * (.95 + r() * .6), face: 0 }) }
      else if (q < .74) { const sea = r() < .72; out.push({ ...base, mode: 'cross', x: CROSS[Math.floor(r() * 5)] + (r() - .5) * 2.4, z: sea ? 13 : -51.7, v: (r() < .5 ? 1 : -1) * (1.5 + r() * .5), face: sea ? 8.2 : 6.6 }) }
      else if (q < .9) out.push({ ...base, mode: 'sit', x: -38 + Math.floor(r() * 18) * 6 + 2 + r() * 2.2, z: 29.55, v: 0, face: (r() - .5) * .5 })
      else { const far = r() < .35; out.push({ ...base, mode: 'stand', x: r() * 48 + 1, z: far ? -99.1 - r() * .9 : -91 - r() * 2.1, v: 0, face: Math.PI + (r() - .5) * .9 }) }
    }
    // More people for the beaches. They only show where there is sand.
    for (let i = 0; i < Math.round(n * .22); i++) { const still = r() < .4, d = r() < .5 ? 1 : -1; out.push({ size: .93 + r() * .14, brolly: false, k: r() * 6.28, at: r(), mode: 'sand', x: r() * 160 - 80, z: 33.4 + r() * 12, v: still ? 0 : d * (.5 + r() * .5), face: still ? (r() - .5) * 2.4 : 0 })
    }
    // They come first in the list, so there is always room for a full match.
    for (let i = PLAYERS - 1; i >= 0; i--) out.unshift({ size: .95 + r() * .08, brolly: false, k: i, at: 0, mode: 'play', x: 0, z: 0, v: 0, face: 0 })
    return out
  }, [n])
  const [men, women, shade] = useMemo(() => {
    const mat = crowdMaterial(), r = seeded(5), c = new THREE.Color(), make = (saree: boolean) => {
      const g = crowdGeometry(saree), pick = (tones: string[]) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(tones[Math.floor(r() * tones.length)]).toArray(a, i * 3); return new THREE.InstancedBufferAttribute(a, 3) }
      g.setAttribute('aTop', pick(TOPS)); g.setAttribute('aLow', pick(saree ? TOPS : LOWS)); g.setAttribute('aSkin', pick(SKINS)); g.setAttribute('aHair', pick(HAIRS)); g.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
      const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m
    }
    const u = new Parts(8); u.add(new THREE.SphereGeometry(.72, 12, 5, 0, Math.PI * 2, 0, 1.15), '#ffffff', { p: [0, 1.4, 0] }, 'solid', .1); u.cyl(.013, .013, 1, '#c9c6bd', [0, 1.6, 0], undefined, 5); const um = new THREE.InstancedMesh(u.merged('solid')!, solidMat, n); um.frustumCulled = false; um.castShadow = true; for (let i = 0; i < n; i++) um.setColorAt(i, c.set(['#2b2f38', '#2b2f38', '#c8432f', '#2f7f94', '#e8ae3c', '#7a4f94'][i % 6])); return [make(false), make(true), um]
  }, [n])
  const red = useRef<THREE.Mesh>(null!)
  useEffect(() => () => [men, women, shade].forEach(m => { m.geometry.dispose(); m.dispose() }), [men])
  useFrame(({ camera }) => {
    const t = now(), late = night(), rain = wet.value, hourly = 1 - late * .45 - rain * .3
    let a = 0, b = 0, u = 0, close = 0; const named = [...flatSeen.values()].filter(p => Math.abs(p.x - aim.x) < 60), field = late < .5 && rain < .3 ? pitchNear(l, aim.x) : null
    red.current.visible = !!field; if (field) { const p = ball(t), q = bend(field[0] + p[0], field[1] + p[2]); red.current.position.set(q.x, p[1] + .06, q.z) }
    list.forEach((w, i) => {
      if (w.at > hourly) return
      let x = w.x, z = w.z, walk = 0, face = w.face, sit = 0, steps = 0; const middle = Math.round((aim.x - x) / 160) * 160
      if (w.mode === 'play') { if (!field) return; const p = player(w.k, t); x = field[0] + p.x; z = field[1] + p.z; face = p.face; walk = p.walk; steps = t * 2.2 }
      else if (w.mode === 'sand') { if (rain > .4) return; if (w.v) { x += (t * w.v) % 160; walk = 1; steps = x * w.v / Math.abs(w.v); face = w.v > 0 ? Math.PI / 2 : -Math.PI / 2 } x += Math.round((aim.x - x) / 160) * 160; if (!sandAt(l, x)) return }
      else if (w.mode === 'walk') { x += (t * w.v) % 160; x += Math.round((aim.x - x) / 160) * 160; z += Math.sin(x * .13 + w.k) * .35; walk = 1; steps = x * w.v / Math.abs(w.v); face = w.v > 0 ? Math.PI / 2 : -Math.PI / 2 }
      else {
        x += middle
        if (w.mode === 'cross') { const c = Math.round((x - middle) / 1), o = CROSS.reduce((p, q) => (Math.abs(q - c) < Math.abs(p - c) ? q : p)) + middle, at = ((t + o * .37) % 46 + 46) % 46, turnNo = Math.floor((t + o * .37) / 46), side = (turnNo % 2 ? 1 : -1) * Math.sign(w.v), start = .8 + w.at * 1.6, len = w.face * 2, gone = THREE.MathUtils.clamp((at - start) * Math.abs(w.v) * 1.25, 0, len); z = w.z - side * w.face + side * gone; walk = gone > 0 && gone < len ? 1 : 0; steps = gone; face = gone < len ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI : 0 }
        if (w.mode === 'sit') { sit = 1; if (rain > .4 || !wallAt(l, x)) return }
        if (!l.areas.some(q => Math.abs(q.x - x) < 80)) return
      }
      if (Math.abs(x - aim.x) > 170 || a + b >= n) return
      // The crowd steps aside for the people who live here.
      if (!sit && w.mode !== 'play') for (const p of named) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 1.15) { const k = (1.15 - d) * .85 / Math.max(d, .01); x += d > .01 ? dx * k : .9; z += dz * k } }
      const q = bend(x, z); if (Math.hypot(q.x - aim.x, q.z - aim.z) < 40) close++; if (inWay(camera, q.x, q.z, .75)) return
      const m = i % 5 < 2 ? women : men, at = i % 5 < 2 ? b++ : a++, turn = face + q.turn, pose = m.geometry.attributes.aPose as THREE.InstancedBufferAttribute
      set(m, at, q.x, groundHeight(l, x, z) + (sit ? .03 : .04), q.z, turn, w.size); pose.setXYZ(at, steps * 5.1 + w.k, walk, sit)
      if (w.brolly && rain > .35 && !sit) { S.setScalar(1); set(shade, u++, q.x + Math.cos(turn) * .06, .04, q.z, turn, Math.min(1, (rain - .35) * 4)) }
    })
    heard.crowd = close; men.count = a; women.count = b; shade.count = u; shade.visible = u > 0; for (const m of [men, women]) { m.instanceMatrix.needsUpdate = true; (m.geometry.attributes.aPose as THREE.InstancedBufferAttribute).needsUpdate = true } shade.instanceMatrix.needsUpdate = true
  })
  return <><primitive object={men} /><primitive object={women} /><primitive object={shade} /><mesh ref={red} castShadow><sphereGeometry args={[.085, 8, 6]} /><meshStandardMaterial color="#a3262a" roughness={.5} /></mesh></>
}

/** Birds that circle over the roofs, everywhere in the city. */
export function Birds() {
  const birds = useRef<THREE.InstancedMesh>(null!)
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .34, -.09, 0, -.05, .09, 0, -.05, 0, 0, .34, .09, 0, -.05, 0, 0, -.42, 0, 0, .34, 0, 0, -.42, -.09, 0, -.05, .06, 0, .12, .95, 0, -.12, .06, 0, -.14, -.06, 0, .12, -.06, 0, -.14, -.95, 0, -.12], 3)); g.computeVertexNormals(); return g }, [])
  const mat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ color: '#4a4850', roughness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float id = float(gl_InstanceID); transformed.y += abs(position.x) * sin(uTime * (7. + mod(id, 4.)) + id) * .75 * smoothstep(-.5, .4, sin(uTime * .6 + id));') }; return m }, [])
  useFrame(() => {
    const t = uTime.value, day = 1 - night(), real = isReal(aim.x), base = Math.round(aim.x / 160) * 160, mid = real ? Math.round(aim.z / 160) * 160 : 0, high = real ? 14 : 0; birds.current.count = day > .25 && wet.value < .5 ? 34 : 0
    for (let i = 0; i < birds.current.count; i++) { const flock = i % 3, a = t * (.2 + flock * .05) + i * .5 + Math.sin(i * 7) * .8, r = 11 + (i * 5) % 13, c = [[-20, 17, 46], [18, 40, -72], [-45, 22, -76]][flock]; set(birds.current, i, base + c[0] + Math.cos(a) * r, c[1] + high + Math.sin(a * 2 + i) * 3 + (i % 5), mid + c[2] + 6 + Math.sin(a) * r * .8, -a, .8 + (i % 4) * .1) } birds.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={birds} args={[geo, mat, 40]} frustumCulled={false} />
}
/** Kites over the beach, boats on the swell. */
function Drift() {
  const kites = useRef<THREE.Group>(null!), boats = useRef<THREE.Group>(null!)
  const hulls = useMemo(() => ['#2f7f94', '#c8432f', '#e8ae3c', '#5f8f56', '#7a4f94'].map(c => { const k = new Parts(4); boat(k, c); return [k.merged('solid')!] }), [])
  const kite = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, .55, 0, -.42, 0, 0, .42, 0, 0, 0, -.5, 0, .42, 0, 0, -.42, 0, 0, 0, -.5, 0, -.13, -.75, 0, .13, -.75, 0], 3)); g.computeVertexNormals(); return g }, [])
  useFrame(() => {
    const t = uTime.value, day = 1 - night(), base = Math.round(aim.x / 160) * 160
    kites.current.visible = day > .3 && wet.value < .3; kites.current.children.forEach((k, i) => { const s = i * 2.1; k.position.set(base - 62 + i * 7 + Math.sin(t * .5 + s) * 2.4, 19 + (i * 3.3) % 9 + Math.sin(t * .8 + s) * 1.2, 46 + (i % 3) * 5); k.rotation.set(-.5, .3, Math.sin(t * 1.3 + s) * .35) })
    boats.current.children.forEach((b, i) => { const x = base + [-28, 22, 64, -66, 6][i], z = 62 + [6, 18, 4, 14, 40][i] + Math.sin(t * .05 + i) * 5; b.position.set(x + Math.sin(t * .04 + i * 2) * 9, -1.35 + Math.sin(t * .9 + i * 1.7) * .13 * (1 + wet.value), z); b.rotation.set(Math.sin(t * .8 + i) * .05, i * 1.3 + Math.sin(t * .06 + i) * .3, Math.sin(t * 1.1 + i * 2) * .07 * (1 + wet.value)) })
  })
  return <><group ref={kites}>{['#c8432f', '#e8ae3c', '#2f7f94', '#d9698a', '#7a4f94'].map(c => <mesh key={c} geometry={kite}><meshStandardMaterial color={c} side={THREE.DoubleSide} roughness={.9} /></mesh>)}</group><group ref={boats}>{hulls.map((g, i) => <mesh key={i} geometry={g[0]} material={solidMat} castShadow />)}</group></>
}
/** In the monsoon the sea climbs over the wall. */
function Splash({ l }: { l: Layout }) {
  const ref = useRef<THREE.Points>(null!), n = 1500, geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); return g }, []), rnd = useMemo(() => { const r = seeded(3); return Float32Array.from({ length: n * 4 }, r) }, [])
  const tex = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c) }, []); useEffect(() => () => tex.dispose(), [tex])
  useFrame(() => {
    ref.current.visible = wet.value > .4; if (!ref.current.visible) return
    const t = uTime.value, p = geo.attributes.position as THREE.BufferAttribute, B = 7
    for (let i = 0; i < n; i++) { const b = i % B, T = 3.4 + b * .43, q = t / T + b * .31, turn = Math.floor(q), k = (q - turn) * 2.6, x0 = aim.x - 62 + (((turn * 37 + b * 53) % 124) + 124) % 124, a = l.areas.find(o => Math.abs(o.x - x0) < 80); if (k > 1 || !a || !wallAt(l, x0)) { p.setXYZ(i, 0, -50, 0); continue } const [r1, r2, r3] = [rnd[i * 4], rnd[i * 4 + 1], rnd[i * 4 + 2]], h = (3 + r1 * 4.6) * wet.value, x = x0 + (r2 - .5) * 7, w = bend(x, 31.4 - k * 3.4 * r3 + r1); p.setXYZ(i, w.x, -.7 + h * 4 * k * (1 - k) * (1 - r3 * .55), w.z) } p.needsUpdate = true
  })
  return <points ref={ref} geometry={geo} frustumCulled={false}><pointsMaterial map={tex} color="#f4f6f0" size={.27} transparent opacity={.62} depthWrite={false} /></points>
}
export function Life({ l }: { l: Layout }) {
  const level = useStore(s => s.level), n = { high: 230, medium: 170, low: 90 }[level]
  return <><Traffic l={l} busy={level === 'low' ? .6 : 1} key={level === 'low' ? 'few' : 'many'} /><Trains l={l} /><Crowd l={l} n={n} key={n} /><Drift /><Birds /><Splash l={l} /></>
}
