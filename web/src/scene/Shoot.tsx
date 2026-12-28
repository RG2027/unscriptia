import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { now, world, type Agent } from '../net'
import { share } from './light'

// A film set stands where a director is at work (server: world/bolly.py): the camera on its rails, two lamps, a reflector, the chair and the clapper. One shape and one draw call, and only for the set that is nearest.
const SEE = 260
export const directs = (a: Pick<Agent, 'act'>, t: number) => /^directing /.test(a.act?.label ?? '') && a.act.kind === 'look' && t < a.act.until
type Bit = [THREE.BufferGeometry, string, [number, number, number], [number, number, number]?]
function set() {
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), rod = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 8), out: THREE.BufferGeometry[] = [], bits: Bit[] = []
  const leg = (x: number, z: number, top: number, wide: number, c: string) => { for (const k of [0, 2.094, 4.189]) bits.push([rod(.018, top * 1.04), c, [x + Math.sin(k) * wide / 2, top / 2, z + Math.cos(k) * wide / 2], [-Math.cos(k) * wide * .92 / top, 0, Math.sin(k) * wide * .92 / top]]) }
  // the camera on a small car, on two rails
  for (const s of [-.35, .35]) bits.push([box(3.2, .05, .06), '#7d8086', [.9, .03, 2.1 + s]]); for (const s of [-.6, .1, .8, 1.5, 2.2]) bits.push([box(.1, .02, .95), '#8a6a45', [s, .01, 2.1]])
  bits.push([box(.9, .07, .85), '#2b2d33', [.9, .16, 2.1]]); leg(.9, 2.1, 1.35, .55, '#30333a'); bits.push([box(.24, .26, .5), '#1d1f25', [.9, 1.52, 2.1]], [rod(.075, .26), '#101116', [.9, 1.52, 2.46], [Math.PI / 2, 0, 0]], [rod(.13, .07), '#2a2c33', [.9, 1.74, 1.98], [0, 0, Math.PI / 2]], [rod(.13, .07), '#2a2c33', [.9, 1.74, 2.2], [0, 0, Math.PI / 2]], [box(.3, .02, .2), '#15161a', [.9, 1.68, 2.62], [.35, 0, 0]])
  // two lamps with their doors
  for (const [x, z, turn] of [[-1.9, 3.1, .5], [3.6, 3.2, -.5]]) { leg(x, z, 2.35, .9, '#4a4d55'); bits.push([box(.5, .42, .2), '#26282e', [x, 2.5, z], [.25, turn, 0]], [box(.42, .34, .02), '#fff3cf', [x + Math.sin(turn) * .11, 2.47, z + .11], [.25, turn, 0]]); for (const s of [-1, 1]) bits.push([box(.02, .4, .26), '#1d1f24', [x + s * .29, 2.48, z + .16], [.25, turn + s * .5, 0]]) }
  // the reflector on its stand, the chair of the director, a trunk, and the clapper on it
  leg(-2.4, 4.9, 1.2, .6, '#4a4d55'); bits.push([new THREE.CircleGeometry(.62, 24), '#f2e3b0', [-2.4, 1.5, 4.9], [0, 2.5, 0]])
  for (const s of [-.27, .27]) bits.push([box(.04, 1, .04), '#7b5a38', [-.9 + s, .5, .75], [0, 0, s * 1.2]], [box(.04, 1, .04), '#7b5a38', [-.9 + s, .5, 1.15], [0, 0, -s * 1.2]], [box(.05, .05, .5), '#7b5a38', [-.9 + s, .74, .95]]); bits.push([box(.55, .03, .42), '#1f4f57', [-.9, .52, .95]], [box(.55, .22, .03), '#1f4f57', [-.9, .98, .73]])
  bits.push([box(.9, .5, .55), '#3a3d45', [2.6, .25, .7]], [box(.92, .04, .57), '#8d9097', [2.6, .5, .7]], [box(.34, .26, .02), '#17181c', [2.5, .66, .7], [-.25, .3, 0]], [box(.34, .05, .025), '#f4f4f1', [2.5, .82, .67], [-.25, .3, .18]])
  for (const [g, c, at, turn] of bits) { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1))); const k = new THREE.Color(c), col = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < col.length; i += 3) k.toArray(col, i); n.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.push(n) }
  const g = mergeGeometries(out)!; out.forEach(o => o.dispose()); return g
}
export function Shoot() {
  const at = useRef(0), o = useMemo(() => { const m = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide })); (m.material as THREE.MeshStandardMaterial).onBeforeCompile = share; m.visible = false; m.castShadow = true; m.name = 'film set'; return m }, [])
  useEffect(() => () => { o.geometry.dispose(); (o.material as THREE.Material).dispose() }, [o])
  useFrame(({ camera }) => {
    const t = performance.now(); if (t < at.current) return; at.current = t + 700; const n = now(); let best: Agent | undefined, d = SEE
    for (const a of world.agents.values()) if (directs(a, n) && typeof a.act.x === 'number') { const k = Math.hypot(a.act.x - camera.position.x, a.act.z! - camera.position.z); if (k < d) { d = k; best = a } }
    o.visible = !!best; if (!best) return; if (!o.geometry.attributes.position) o.geometry = set(); o.position.set(best.act.x!, 0, best.act.z!); o.rotation.y = best.act.face ?? 0
  })
  return <primitive object={o} />
}
