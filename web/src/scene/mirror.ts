import * as THREE from 'three'
import { origin } from './bend'
import { MIRRORED, stage, uLight } from './light'
import { tMirror, uBase, uGaze, uMirror, uPlain } from './real/materials'
import { tiles } from './real/tiles'

// Water and wet roads mirror what stands on them: the city is drawn once more, upside down, small and simple, but only while a lake, the sea or a wet street is on screen. The level of the ground is the mirror.
const S = new THREE.Vector3(), LOOK = new THREE.Vector3(), UP = new THREE.Vector3(), M = new THREE.Matrix4(), PLANE = new THREE.Plane(), CLIP = new THREE.Vector4(), Q = new THREE.Vector4()
export class Mirror {
  map = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); private cam = new THREE.PerspectiveCamera(); private size = new THREE.Vector2(); private at = new THREE.Vector2()
  constructor() { this.cam.layers.set(MIRRORED); this.cam.matrixAutoUpdate = false }
  /** lens: the camera of the picture. water: a lake or the sea is on screen; wet streets blur what they mirror and see no farther than some houses, so they get a smaller picture. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, lens: THREE.PerspectiveCamera, water: boolean, size = 1) {
    if (uMirror.value && this.at.x === origin.x && this.at.y === origin.z && stage.frame % 2 === 0) return // every second frame: each spot of the ground knows where it was on the last picture
    this.at.set(origin.x, origin.z); lens.updateWorldMatrix(true, false); gl.getDrawingBufferSize(this.size); const k = (water ? .42 : .33) * size, w = Math.max(1, Math.round(this.size.x * k)), h = Math.max(1, Math.round(this.size.y * k)); if (this.map.width !== w || this.map.height !== h) this.map.setSize(w, h)
    const c = this.cam, e = lens.matrixWorld.elements; S.setFromMatrixPosition(lens.matrixWorld); if (S.y < .3) return this.off(); S.y *= -1; LOOK.set(-e[8], e[9], -e[10]).add(S); UP.set(e[4], -e[5], e[6]) // the eye below the ground, looking up
    c.position.copy(S); c.up.copy(UP); c.quaternion.setFromRotationMatrix(M.lookAt(S, LOOK, UP)); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.near = lens.near; c.far = lens.far; c.projectionMatrix.copy(lens.projectionMatrix)
    const base = uBase.value; uGaze.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse).multiply(M.makeTranslation(-base.x, 0, -base.y))
    // The near end of the view is laid onto the ground, so nothing below it can be seen (E. Lengyel's oblique frustum).
    PLANE.setComponents(0, 1, 0, .03).applyMatrix4(c.matrixWorldInverse); CLIP.set(PLANE.normal.x, PLANE.normal.y, PLANE.normal.z, PLANE.constant); const p = c.projectionMatrix.elements; Q.set((Math.sign(CLIP.x) + p[8]) / p[0], (Math.sign(CLIP.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); CLIP.multiplyScalar(2 / CLIP.dot(Q)); p[2] = CLIP.x; p[6] = CLIP.y; p[10] = CLIP.z + 1; p[14] = CLIP.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    const was = { t: gl.getRenderTarget(), plain: uPlain.value, auto: gl.shadowMap.autoUpdate, need: gl.shadowMap.needsUpdate, clear: gl.autoClear, tone: gl.toneMapping, moved: scene.matrixWorldAutoUpdate }, soft = uLight.uSoft.value
    const far = water ? 700 : 210, off: THREE.Object3D[] = []; for (const t of tiles.values()) if (t.group.visible && Math.hypot(Math.max(0, Math.abs(t.x - origin.x - S.x) - 250), Math.max(0, Math.abs(t.z - origin.z - S.z) - 250)) > far) { t.group.visible = false; off.push(t.group) }
    soft.z = 1; uPlain.value = 0; uMirror.value = 0; tMirror.value = null; /* nothing may look into the picture while it is drawn */ gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false; gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping; scene.matrixWorldAutoUpdate = false; gl.setRenderTarget(this.map); gl.clear(); gl.render(scene, c)
    for (const o of off) o.visible = true; soft.z = 0; uPlain.value = was.plain; gl.shadowMap.autoUpdate = was.auto; gl.shadowMap.needsUpdate = was.need; gl.autoClear = was.clear; gl.toneMapping = was.tone; scene.matrixWorldAutoUpdate = was.moved; gl.setRenderTarget(was.t)
    tMirror.value = this.map.texture; uMirror.value = 1
  }
  off() { uMirror.value = 0 }
  dispose() { this.off(); tMirror.value = null; this.map.dispose() }
}
