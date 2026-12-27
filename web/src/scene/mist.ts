import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import { uTime } from './geo'
import { DEEP } from './haze'
import { stage } from './light'

// Mist with light in it: haze lies low over streets, tracks and water, the sun draws shafts through it past houses and trees, and lamps have a glow after dark. A ray for every ninth dot walks through the air with the shadow maps at hand; the picture takes the result with an eye on distances, so edges stay clean.
/** How far the rays walk, in metres. */
const REACH = 260
const LAMPS = 10
export class Mist extends Effect {
  private low = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); private scene = new THREE.Scene(); private cam = new THREE.Camera(); private full = new THREE.BufferGeometry(); private mat: THREE.ShaderMaterial; private lens: THREE.PerspectiveCamera; private size = new THREE.Vector2(4, 4)
  /** Lamps near the viewer: x, height, z in the drawn world, and strength. */
  lamps: THREE.Vector4[]; amount = 0
  constructor(lens: THREE.PerspectiveCamera, private far: { map: THREE.Texture | null; matrix: THREE.Matrix4 }) {
    super('Mist', `uniform sampler2D tMist; uniform vec2 uStep; uniform float uOn;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) { if (uOn < .5) { outputColor = inputColor; return; } float z = getViewZ(depth), all = 0.; vec4 m = vec4(0.);
        for (int i = 0; i < 4; i++) { vec2 at = uv + (vec2(i & 1, i >> 1) * 2. - 1.) * uStep * .9, q = (floor(at / uStep) + .5) * uStep; float w = 1. / (.04 + abs(getViewZ(readDepth(q)) - z) / (-z)); m += texture2D(tMist, at) * w; all += w; }
        m /= all; outputColor = vec4(inputColor.rgb * m.a + m.rgb, inputColor.a); }`,
      { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['tMist', new THREE.Uniform(null)], ['uStep', new THREE.Uniform(new THREE.Vector2())], ['uOn', new THREE.Uniform(0)]]) })
    this.lens = lens; this.lamps = Array.from({ length: LAMPS }, () => new THREE.Vector4()); this.uniforms.get('tMist')!.value = this.low.texture; this.full.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Matrix4() }, tNear: { value: null }, uNear: { value: new THREE.Matrix4() }, tFar: { value: null }, uFar: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uThick: { value: 0 }, uLamps: { value: this.lamps }, uTime },
      vertexShader: 'varying vec2 vU; void main() { vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D tDepth; uniform highp sampler2DShadow tNear, tFar; uniform mat4 uBack, uEye, uNear, uFar; uniform vec3 uSun, uGlow, uAir; uniform float uThick, uTime; uniform vec4 uLamps[${LAMPS}];
      float open(vec3 p) { vec3 a = (uNear * vec4(p, 1.)).xyz; vec2 o = abs(a.xy - .5); if (max(o.x, o.y) < .495 && a.z < 1.) return texture(tNear, vec3(a.xy, a.z - .001)); a = (uFar * vec4(p, 1.)).xyz; o = abs(a.xy - .5); return max(o.x, o.y) < .495 && a.z < 1. ? texture(tFar, a) : 1.; }
      void main() {
        vec4 v = uBack * vec4(vU * 2. - 1., texture2D(tDepth, vU).r * 2. - 1., 1.); v.xyz /= v.w; float len = length(v.xyz), T = min(len, ${REACH}.); vec3 eye = uEye[3].xyz, d = mat3(uEye) * (v.xyz / len), sum = vec3(0.); float left = 1., was = 0., dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float s = dot(d, uSun), g = .62, phase = .3 + .85 * (1. - g * g) / pow(1. + g * g - 2. * g * s, 1.5) * .25; // light goes on through haze mostly the way it came
        for (int i = 0; i < 14; i++) {
          float k = (float(i) + 1.) / 14., to = T * k * k, dt = to - was, t = was + dt * dice; was = to; vec3 p = eye + d * t; float low = max(p.y, 0.) / ${DEEP}.; if (low > 7.) continue;
          float wisp = .8 + .34 * sin(p.x * .061 + uTime * .09 + 1.7 * sin(p.z * .043 - uTime * .05)) * sin(p.z * .07 + p.y * .2), thick = uThick * exp(-low) * wisp, stop = exp(-thick * dt); sum += left * (1. - stop) * (uGlow * phase * open(p) + uAir); left *= stop;
        }
        for (int i = 0; i < ${LAMPS}; i++) { vec4 l = uLamps[i]; if (l.w <= 0.) continue; vec3 q = l.xyz - eye; float b = dot(q, d), h = sqrt(max(dot(q, q) - b * b, .02)), y = eye.y + d.y * clamp(b, 0., T) - l.y; sum += vec3(1., .68, .36) * l.w * (atan((T - b) / h) + atan(b / h)) / h * smoothstep(1.4, -1., y) * smoothstep(9., 1., h); }
        gl_FragColor = vec4(sum, left); }` })
    const o = new THREE.Mesh(this.full, this.mat); o.frustumCulled = false; this.scene.add(o); this.scene.matrixWorldAutoUpdate = false
  }
  override setDepthTexture(t: THREE.Texture) { this.mat.uniforms.tDepth.value = t }
  private wide = new THREE.Vector2(4, 4); private step = 3
  /** Fewer rays: one for every 25th dot instead of every ninth. */
  ease(on: boolean) { const s = on ? 5 : 3; if (s !== this.step) { this.step = s; this.setSize(this.wide.x, this.wide.y) } }
  override setSize(w: number, h: number) { this.wide.set(w, h); this.size.set(Math.max(1, Math.ceil(w / this.step)), Math.max(1, Math.ceil(h / this.step))); this.low.setSize(this.size.x, this.size.y); (this.uniforms.get('uStep')!.value as THREE.Vector2).set(1 / this.size.x, 1 / this.size.y) }
  override update(gl: THREE.WebGLRenderer) {
    const u = this.mat.uniforms, sun = stage.sun, map = sun?.shadow.map?.depthTexture, on = this.amount > .07 && !!map && !!this.far.map && !!u.tDepth.value; this.uniforms.get('uOn')!.value = on ? 1 : 0; if (!on) return
    const c = this.lens; u.uBack.value.copy(c.projectionMatrixInverse); u.uEye.value.copy(c.matrixWorld); u.tNear.value = map; u.uNear.value.copy(sun!.shadow.matrix); u.tFar.value = this.far.map; u.uFar.value.copy(this.far.matrix); u.uSun.value.copy(stage.dir); u.uThick.value = this.amount * .0042
    u.uGlow.value.copy(stage.glow).multiplyScalar(.2); u.uAir.value.copy(stage.sky).multiplyScalar(.6); const was = gl.getRenderTarget(); gl.setRenderTarget(this.low); gl.render(this.scene, this.cam); gl.setRenderTarget(was)
  }
  override dispose() { this.low.dispose(); this.mat.dispose(); this.full.dispose(); super.dispose() }
}
