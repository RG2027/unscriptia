import * as THREE from 'three'
import type { Parts } from '../geo'

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0)
/** A bar from one point to another. */
export function rod(k: Parts, a: ArrayLike<number>, b: ArrayLike<number>, t: number, c: string) { V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = V.length(); E.setFromQuaternion(Q.setFromUnitVectors(UP, V.divideScalar(L))); k.slab(t, L, t, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [E.x, E.y, E.z]) }
