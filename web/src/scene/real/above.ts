import { grab } from '../../files'
import * as THREE from 'three'
import { air } from '../air'
import { PICTURES, SHEETS } from './abovelist'
import { distant } from './materials'

// The city beyond the houses that are drawn, as somebody in an aircraft sees it: pictures from straight above, painted from the same map by tools/city/above.py. Nothing of it is loaded or drawn unless one flies.
const SIDE = 4000, SEEN = 4200, have = new Set(SHEETS)
type Sheet = { o: THREE.Mesh; m: THREE.MeshStandardMaterial; map: THREE.Texture | null }
export class Above {
  group = new THREE.Group(); private up = new Map<string, Sheet>(); private geo: THREE.PlaneGeometry | null = null; private sea: THREE.DataTexture | null = null; private busy = 0
  constructor() { this.group.visible = false }
  /** near: up to here the houses stand, so that no picture is needed. */
  update(x: number, z: number, near: number) {
    const on = air.high > 12; this.group.visible = on; if (!on) { if (this.up.size && !air.high) this.clear(); return }
    distant.uNear.value = near; const want: [number, string][] = []; for (let a = Math.floor((x - SEEN) / SIDE); a <= Math.floor((x + SEEN) / SIDE); a++) for (let b = Math.floor((z - SEEN) / SIDE); b <= Math.floor((z + SEEN) / SIDE); b++) want.push([Math.hypot((a + .5) * SIDE - x, (b + .5) * SIDE - z), a + '_' + b])
    want.sort((p, q) => p[0] - q[0]); const keys = new Set(want.map(q => q[1])); for (const [k, s] of this.up) if (!keys.has(k)) this.drop(k, s)
    for (const [, k] of want) if (!this.up.has(k) && (!have.has(k) || this.busy < 2)) this.add(k)
  }
  private add(k: string) {
    this.geo ??= new THREE.PlaneGeometry(SIDE, SIDE, 8, 8).rotateX(-Math.PI / 2); const [a, b] = k.split('_').map(Number), m = distant.make(SIDE), o = new THREE.Mesh(this.geo, m), s: Sheet = { o, m, map: null }; o.position.set((a + .5) * SIDE, -.02, (b + .5) * SIDE); o.renderOrder = -9.5; this.group.add(o); this.up.set(k, s)
    if (!have.has(k)) { if (!this.sea) { this.sea = new THREE.DataTexture(new Uint8Array([74, 108, 112, 255]), 1, 1); this.sea.colorSpace = THREE.SRGBColorSpace; this.sea.needsUpdate = true } m.map = this.sea; return }
    o.visible = false; this.busy++; grab(`${PICTURES}/${k}.webp`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.blob() }).then(q => createImageBitmap(q)).then(q => {
      if (this.up.get(k) !== s) { q.close(); return } const t = new THREE.Texture(q); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; t.onUpdate = () => { q.close(); t.onUpdate = null }; s.map = t; m.map = t; m.needsUpdate = true; o.visible = true
    }).catch(() => { /* the plain ground shows there */ }).finally(() => { this.busy-- })
  }
  private drop(k: string, s: Sheet) { this.group.remove(s.o); s.m.dispose(); s.map?.dispose(); this.up.delete(k) }
  clear() { for (const [k, s] of [...this.up]) this.drop(k, s) }
  dispose() { this.clear(); this.geo?.dispose(); this.sea?.dispose(); this.geo = this.sea = null }
}
