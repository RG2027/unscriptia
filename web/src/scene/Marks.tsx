import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { open, useMission } from '../play/mission'
import { useContest } from '../play/contest'
import { whereabouts } from '../play/now'
import { foot } from './foot'
import { uTime } from './geo'

// Where a mission wants him, and the gates of a race: a ring on the ground and a faint light over it, one draw call for all of them.
const MOST = 8, M = new THREE.Matrix4()
/** A ring, and a tube of light that fades upwards. */
function shape() {
  const at: number[] = [], tone: number[] = [], idx: number[] = [], n = 40, add = (r: number, y: number, a: number) => { for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; at.push(Math.cos(t) * r, y, Math.sin(t) * r); tone.push(1, .72, .2, a) } }
  const band = (a: number, b: number) => { for (let i = 0; i < n; i++) idx.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1) }; const w = n + 1
  add(1.45, .16, .1); add(1.75, .16, .95); add(2.02, .16, .95); add(2.3, .16, 0); band(0, w); band(w, 2 * w); band(2 * w, 3 * w); add(1.88, .17, .42); add(1.88, 5, .12); add(1.88, 12, 0); band(4 * w, 5 * w); band(5 * w, 6 * w)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 4)); g.setIndex(idx); return g
}
export function Marks() {
  const m = useMission(s => s.on), r = useContest(s => s.race), ref = useRef<THREE.InstancedMesh>(null!), geo = useMemo(shape, []), mat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []); useEffect(() => () => { geo.dispose(); mat.dispose() }, [])
  useFrame(() => {
    const mesh = ref.current; if (!mesh) return; let n = 0; if (m && foot.on) for (const s of open(m)) { const p = s.who ? whereabouts(s.who) ?? s : s, d = Math.hypot(p.x - foot.x, p.z - foot.z); if (d > 600 || n >= MOST) continue; const k = (s.who ? .55 : 1) * (1 + Math.sin(uTime.value * 2.4) * .05); M.makeScale(k, 1, k).setPosition(p.x, 0, p.z); mesh.setMatrixAt(n++, M) }
    if (r && foot.on) for (const [i, g] of r.gates.entries()) if ((i === r.at || i === r.at + 1) && n < MOST && Math.hypot(g.x - foot.x, g.z - foot.z) < 900) { const k = i === r.at ? 2.6 + Math.sin(uTime.value * 2.4) * .12 : 1.2; M.makeScale(k, i === r.at ? 1.6 : .6, k).setPosition(g.x, 0, g.z); mesh.setMatrixAt(n++, M) }
    mesh.count = n; mesh.visible = n > 0; if (n) mesh.instanceMatrix.needsUpdate = true
  })
  return (m || r) && <instancedMesh ref={ref} args={[geo, mat, MOST]} frustumCulled={false} renderOrder={5} raycast={() => null} />
}
