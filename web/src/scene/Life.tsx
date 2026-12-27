import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { PITCHES } from './real/landmarks'
import { aim } from '../camera/Rig'
import { now } from '../net'
import { ball, player, PLAYERS } from './cricket'
import { uTime } from './geo'
import { share } from './light'
import { told } from './real/feast'
import { People as Folk } from './real/moving'
import { night, wet } from './weather'

// Everything here is scenery. It runs in the browser only: the server knows nothing about it.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1)
const set = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, turn: number, s = 1) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, turn, 0)), S.setScalar(s)))

/** Birds that circle over the roofs, everywhere in the city. */
export function Birds() {
  const birds = useRef<THREE.InstancedMesh>(null!)
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .34, -.09, 0, -.05, .09, 0, -.05, 0, 0, .34, .09, 0, -.05, 0, 0, -.42, 0, 0, .34, 0, 0, -.42, -.09, 0, -.05, .06, 0, .12, .95, 0, -.12, .06, 0, -.14, -.06, 0, .12, -.06, 0, -.14, -.95, 0, -.12], 3)); g.computeVertexNormals(); return g }, [])
  const mat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ color: '#4a4850', roughness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = s => { share(s); s.uniforms.uTime = uTime; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float id = float(gl_InstanceID); transformed.y += abs(position.x) * sin(uTime * (7. + mod(id, 4.)) + id) * .75 * smoothstep(-.5, .4, sin(uTime * .6 + id));') }; return m }, [])
  useFrame(() => {
    const t = uTime.value, day = 1 - night(), base = Math.round(aim.x / 160) * 160, mid = Math.round(aim.z / 160) * 160; birds.current.count = day > .25 && wet.value < .5 ? 34 : 0
    for (let i = 0; i < birds.current.count; i++) { const flock = i % 3, a = t * (.2 + flock * .05) + i * .5 + Math.sin(i * 7) * .8, r = 11 + (i * 5) % 13, c = [[-20, 17, 46], [18, 40, -72], [-45, 22, -76]][flock]; set(birds.current, i, base + c[0] + Math.cos(a) * r, c[1] + 14 + Math.sin(a * 2 + i) * 3 + (i % 5), mid + c[2] + 6 + Math.sin(a) * r * .8, -a, .8 + (i % 4) * .1) } birds.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={birds} args={[geo, mat, 40]} frustumCulled={false} />
}
/** Two matches that go on all day: on Azad Maidan and in Shivaji Park. */
export function Cricket() {
  const red = useRef<THREE.Mesh>(null!), base = useMemo(() => new THREE.Vector3(), []), men = useMemo(() => new Folk(PLAYERS, base), []); useEffect(() => () => men.dispose(), [men])
  useFrame(({ camera }) => {
    const f = night() < .5 && wet.value < .3 ? PITCHES.find(p => Math.hypot(p[0] - aim.x, p[1] - aim.z) < 260 && ![...told().meetings?.values() ?? []].some(m => Math.hypot(m.x - p[0], m.z - p[1]) < 45 && now() > m.at - 300 && now() < m.until)) : null; /* not where the people of the city hold something themselves */ men.group.visible = red.current.visible = !!f; if (!f) return
    const t = now(), b = ball(t); base.set(f[0], 0, f[1]); men.group.position.copy(base); red.current.position.set(f[0] + b[0], b[1] + .06, f[1] + b[2])
    men.begin(camera); for (let i = 0; i < PLAYERS; i++) { const p = player(i, t); men.put(f[0] + p.x, .05, f[1] + p.z, p.face, i * 5 + 7, t * 2.2, p.walk) } men.end()
  })
  return <><primitive object={men.group} /><mesh ref={red}><sphereGeometry args={[.085, 8, 6]} /><meshStandardMaterial color="#a3262a" roughness={.5} /></mesh></>
}
