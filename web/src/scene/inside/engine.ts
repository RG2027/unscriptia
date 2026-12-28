import * as THREE from 'three'
import { F, piece, Put } from './build'
import { CIVIC } from './civicware'

/** The engine that stands in the fire stations (civicware.ts), in the lacquer of the street. */
export function engine() {
  const o = piece(), c = new THREE.Color(), col: number[] = []; CIVIC.fireengine(new Put(o).at(0, 0, 0), 2.4, 7.4, 0)
  for (let i = 0; i < o.c.length; i += 4) { c.setRGB(o.c[i] / 255, o.c[i + 1] / 255, o.c[i + 2] / 255, THREE.SRGBColorSpace); const lit = o.c[i + 3] === F.lamp ? 10 : 0; col.push(c.r + lit, c.g + lit, c.b + lit) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(o.n), 3, true)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(o.i); return g
}
