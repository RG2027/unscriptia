import { grab } from '../files'
import * as THREE from 'three'
import { uNight } from './geo'

// The light of real skies (CC0, docs/ASSETS.md; made by tools/textures.py) for whatever shines or lies in the shade. A picture only says how much brighter or redder a spot is than the mean of its height above the horizon; the colours are those of the drawn sky, so the two always agree. Without the picture the drawn clouds are mirrored.
type Name = 'day' | 'gold' | 'grey' | 'night'
/** Which sky an hour has. */
export const skyOf = (h: number, grey: number): Name => h < 5.4 || h > 19.7 ? 'night' : grey > .45 ? 'grey' : h < 8 || h > 16.4 ? 'gold' : 'day'
export class Skies {
  private have = new Map<Name, THREE.Texture | null>(); private from: Name | null = null; private to: Name | null = null; private k = 1; private gone = false; private none = new THREE.Texture()
  mat: THREE.ShaderMaterial
  constructor(dome: THREE.ShaderMaterial) {
    const u = dome.uniforms; this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...u, tA: { value: this.none }, tB: { value: this.none }, uMix: { value: new THREE.Vector3(0, 0, 0) }, uNight }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, glow, uMix; uniform float uNight; uniform sampler2D tA, tB;
      float h(float n){ return fract(sin(n * 91.7) * 437.58); }
      void main(){ vec3 n = normalize(d); float up = max(n.y, 0.), s = max(0., dot(n, normalize(sun))); vec3 c = mix(low, top, smoothstep(-.02, .36, n.y));
        vec2 at = vec2(fract((atan(n.z, n.x) - atan(sun.z, sun.x)) * .15915494 + .5), asin(up) * .63661977); at.y = clamp(1. - at.y, .004, .996);
        vec3 a = exp2(textureLod(tA, at, 0.).rgb * 8. - 4.), b = exp2(textureLod(tB, at, 0.).rgb * 8. - 4.); c *= mix(mix(vec3(1.), a, uMix.x), mix(vec3(1.), b, uMix.y), uMix.z);
        c += glow * (pow(s, 24.) * .3 + pow(s, 5.) * .1);
        float cell = floor(atan(n.z, n.x) * 26.), row = floor(n.y * 60.); c += vec3(1., .66, .34) * uNight * step(0., n.y) * smoothstep(.16, .0, n.y) * (.1 + 1.6 * step(.72, h(cell + row * 17.))); // the windows of a city all around, after dark
        gl_FragColor = vec4(c, 1.); }` })
  }
  private load(k: Name) {
    if (this.have.has(k)) return; this.have.set(k, null)
    grab(`/tex/sky${k}.webp`).then(r => { if (!r.ok) throw new Error('' + r.status); return r.blob() }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(p => {
      if (this.gone) return p.close(); const t = new THREE.Texture(p as unknown as HTMLImageElement); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; this.have.set(k, t)
    }).catch(() => { setTimeout(() => this.have.delete(k), 30000) })
  }
  /** Is there a picture of this sky to mirror? One sky goes over into the next in some steps: `step` says that the mirror is taken again now. */
  want(k: Name) { if (this.to !== k) { this.load(k); if (this.have.get(k)) { this.from = this.k < .5 ? this.from : this.to; this.to = k; this.k = 0 } } return !!this.to }
  get moving() { return this.k < 1 }
  step() { const u = this.mat.uniforms, t = (n: Name | null) => (n && this.have.get(n)) || null; this.k = Math.min(1, this.k + (this.from ? .25 : 1)); u.tA.value = t(this.from) ?? this.none; u.tB.value = t(this.to) ?? this.none; u.uMix.value.set(t(this.from) ? 1 : 0, t(this.to) ? 1 : 0, this.k) }
  dispose() { this.gone = true; for (const t of this.have.values()) if (t) { (t.image as unknown as ImageBitmap)?.close?.(); t.dispose() } this.mat.dispose(); this.none.dispose() }
}
