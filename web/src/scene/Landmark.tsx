import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hour } from '../net'
import { bend } from './bend'
import { glowMat, Parts, solidMat, uTime } from './geo'

const PI = Math.PI
/** The cable bridge across the bay between Dadar and Bandra. One mesh, always there, so the whole coast has something to look at. */
export function SeaLink() {
  const list = useMemo(() => {
    const k = new Parts(77), Z = 104, x0 = -330, x1 = -150, C = '#d9cfbd', R = '#e6ddcd', deck = 9.5
    k.slab(x1 - x0, .9, 9, C, [(x0 + x1) / 2, deck, Z]); for (const s of [-1, 1]) { k.slab(x1 - x0, .5, .2, R, [(x0 + x1) / 2, deck + .7, Z + s * 4.4]); for (let x = x0 + 3; x < x1; x += 7) k.ball(.24, '#ffdf9e', [x, deck + 1.7, Z + s * 4.3], undefined, 'glow', 5) }
    k.slab(x1 - x0, .06, .16, '#efe6d2', [(x0 + x1) / 2, deck + .5, Z])
    for (let x = x0 + 8; x < x1; x += 14) if (Math.abs(x + 270) > 9 && Math.abs(x + 210) > 9) for (const s of [-1, 1]) k.slab(1.4, deck + 2, 1.8, C, [x, deck / 2 - 1.2, Z + s * 2.6])
    // Two towers, each like hands put together, and a fan of cables from the top.
    k.flood(() => { for (const x of [-270, -210]) {
      for (const s of [-1, 1]) { k.slab(3, 24, 2.6, C, [x, 10.5, Z + s * 6.1], [s * .06, 0, 0]); k.slab(2.8, 27, 2.3, R, [x, 35, Z + s * 3.6], [-s * .16, 0, 0]) }
      k.slab(3.2, 1.8, 13.4, C, [x, 7.6, Z]); k.slab(2.8, 13, 3.4, R, [x, 53.5, Z]); k.slab(1.4, 4, 1.6, C, [x, 61.4, Z]); k.ball(.6, '#ff6a4a', [x, 64, Z], undefined, 'glow', 6)
      for (const d of [-1, 1]) for (let i = 1; i <= 11; i++) for (const s of [-1, 1]) { const top = 59.4 - (11 - i) * 1.25, run = i * 2.55, len = Math.hypot(run, top - deck - .8); k.slab(.13, len, .13, '#f0e9dc', [x + d * run / 2, (top + deck + .8) / 2, Z + s * 2.6], [s * -.05, 0, d * Math.atan2(run, top - deck - .8)]) }
    } })
    return (['solid', 'glow'] as const).flatMap(q => k.cells(q).map(g => [g, q === 'solid' ? solidMat : glowMat] as const))
  }, [])
  useEffect(() => () => list.forEach(x => x[0].dispose()), [list])
  return <>{list.map(([g, m], i) => <mesh key={i} geometry={g} material={m} />)}</>
}
/** A small white plane that comes in low over Juhu, as they do all day. */
export function Plane() {
  const ref = useRef<THREE.Group>(null!)
  const list = useMemo(() => {
    const k = new Parts(78), W = '#f6f0e4', T = '#c8604a'; k.cyl(1.15, 1.15, 12, W, [0, 0, 0], [PI / 2, 0, 0], 14); k.ball(1.15, W, [0, 0, 6], [1, 1, 1.9], 'solid', 14); k.add(new THREE.ConeGeometry(1.15, 4.6, 14), W, { p: [0, .3, -8.2], r: [-PI / 2 - .08, 0, 0] })
    for (const s of [-1, 1]) { k.slab(8.6, .16, 2.4, '#e4dccb', [s * 4.9, -.35, .2], [0, s * .34, s * .07]); k.slab(3, .12, 1.3, '#e4dccb', [s * 1.7, .7, -9], [0, s * .36, 0]); k.cyl(.52, .44, 2, T, [s * 3.7, -1, 1.5], [PI / 2, 0, 0], 12); k.slab(.04, .3, 10, T, [s * 1.15, -.15, 0]); for (let i = 0; i < 11; i++) k.slab(.05, .34, .28, '#ffd9a0', [s * 1.14, .3, 4.6 - i * .9], undefined, 'glow') }
    k.slab(.18, 3.1, 1.9, T, [0, 2.2, -9], [-.42, 0, 0]); k.slab(1.5, .4, .3, '#4a5560', [0, .5, 7.2]); k.ball(.13, '#ff6a4a', [-9.1, 0, -1.2], undefined, 'glow', 5); k.ball(.13, '#9ed8c8', [9.1, 0, -1.2], undefined, 'glow', 5)
    return (['solid', 'glow'] as const).flatMap(q => k.cells(q).map(g => [g, q === 'solid' ? solidMat : glowMat] as const))
  }, [])
  useEffect(() => () => list.forEach(x => x[0].dispose()), [list])
  // One passes about every minute and a half, from the sea to the runway behind the houses. Fewer at night.
  useFrame(() => { const every = hour() > 5 ? 90 : 260, t = (uTime.value + 40) % every, z = 330 - t * 26, b = bend(-440, 0); ref.current.visible = z > -330; ref.current.position.set(b.x + z * .12, 34 + z * .16, z); ref.current.rotation.set(.05, PI + .12, 0) })
  return <group ref={ref}>{list.map(([g, m], i) => <mesh key={i} geometry={g} material={m} />)}</group>
}
