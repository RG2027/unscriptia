import * as THREE from 'three'
import { uTime } from '../geo'

// Open fires: each is one standing sheet that turns to the viewer, and the graphics chip draws the flames on it. Costs nothing per frame for the page.
const M = new THREE.Matrix4(), MOST = 14
export class Flames {
  readonly mesh: THREE.InstancedMesh; private list: [number, number, number, number][] = []
  constructor(private base: THREE.Vector3) {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime },
      vertexShader: `varying vec3 vP; void main() { vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[1].xyz); vec3 to = cameraPosition - o.xyz; to.y = 0.; to = normalize(to + vec3(.0001, 0., 0.)); vec3 r = vec3(to.z, 0., -to.x); vP = vec3(uv, fract(o.x * .137 + o.z * .071) * 17.); vec3 p = o.xyz + r * position.x * s * 1.15 + vec3(0., position.y * s, 0.) + to * .35; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform float uTime; varying vec3 vP; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main() { float x = vP.x - .5, y = vP.y, t = uTime * 1.7 + vP.z; vec2 q = vec2(x * 5. + vP.z, y * 3.2 - t * 1.5); q.x *= 1.3; float a = n(q) * .55 + n(q * 2.1 + 7.) * .3 + n(q * 4.3 + 3.) * .15; x += (n(vec2(y * 2.5 - t, vP.z)) - .5) * .22 * y; float w = .3 * pow(1. - y, .7) * (.65 + .35 * smoothstep(0., .16, y)) + .02, d = 1. - abs(x) / w, f = d * 1.05 + (a - .56) * 2.1 - y * .3; float on = smoothstep(0., .28, f) * smoothstep(0., .04, y); if (on < .01) discard;
          float hot = clamp(f * 1.15 - y * .35, 0., 1.); vec3 c = mix(vec3(.75, .09, .01), vec3(1., .36, .04), smoothstep(0., .45, hot)); c = mix(c, vec3(1., .78, .3), smoothstep(.4, .95, hot)); gl_FragColor = vec4(c * on * 1.5, on * .72); }` })
    this.mesh = new THREE.InstancedMesh(g, m, MOST); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.count = 0; this.mesh.name = 'flames'; this.mesh.visible = false
  }
  /** x, y, z and height of each fire. */
  set(list: [number, number, number, number][]) { this.list = list.slice(0, MOST); this.place() }
  place() { const b = this.base; this.mesh.visible = this.list.length > 0; this.mesh.count = this.list.length; if (!this.list.length) return; this.list.forEach(([x, y, z, s], i) => this.mesh.setMatrixAt(i, M.makeScale(s, s, s).setPosition(x - b.x, y, z - b.z))); this.mesh.instanceMatrix.needsUpdate = true }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose() }
}
