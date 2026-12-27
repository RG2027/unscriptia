import * as THREE from 'three'
import { glowMat, lacquerMat, type Parts } from '../geo'
import { emuMat } from '../real/moving'

// What the insides of all vehicles share: painted parts, and flat pictures from one sheet.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
export const FONT = '"Figtree Variable", Arial, sans-serif'
/** The paint inside a small vehicle: by day the light of all its windows comes back from pale walls, at night that of its lamps. */
export const cabinMat = lacquerMat.clone(); cabinMat.side = THREE.FrontSide; cabinMat.onBeforeCompile = (s, r) => { lacquerMat.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.24, .245, .25), vec3(.62, .6, .54), uNight);') }
export class Shell {
  group = new THREE.Group(); protected dead: (() => void)[] = []
  constructor() { this.group.rotation.order = 'YXZ' }
  /** Paints and lamps, each in one draw. */
  protected build(k: Parts, into: THREE.Object3D = this.group, paint: THREE.Material = emuMat) { for (const [kind, mat] of [['solid', paint], ['glow', glowMat]] as const) { const g = k.merged(kind); if (!g) continue; const o = new THREE.Mesh(g, mat); o.castShadow = kind === 'solid'; o.receiveShadow = true; o.frustumCulled = false; into.add(o); this.dead.push(() => g.dispose()) } }
  /** A flat picture: size, its part of the sheet, where it hangs and which way it looks. */
  protected quad(w: number, h: number, u: [number, number, number, number], x: number, y: number, z: number, turn: number, to: THREE.BufferGeometry[]) { const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, u[0] + a.getX(i) * u[2], u[1] + a.getY(i) * u[3]); g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, turn, 0)), ONE)); to.push(g) }
  protected join(list: THREE.BufferGeometry[]) { const g = new THREE.BufferGeometry(), n = list.length, p = new Float32Array(n * 12), m = new Float32Array(n * 12), u = new Float32Array(n * 8), idx: number[] = []; list.forEach((q, i) => { p.set(q.attributes.position.array, i * 12); m.set(q.attributes.normal.array, i * 12); u.set(q.attributes.uv.array, i * 8); idx.push(...[...q.index!.array].map(v => v + i * 4)); q.dispose() }); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(idx); return g }
  protected show(g: THREE.BufferGeometry, map: THREE.Texture, glow: number) { const mat = new THREE.MeshStandardMaterial({ map, roughness: .7, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow }), o = new THREE.Mesh(g, mat); o.frustumCulled = false; this.group.add(o); this.dead.push(() => { g.dispose(); mat.dispose(); map.dispose() }); return mat }
  dispose() { this.dead.forEach(f => f()) }
}
