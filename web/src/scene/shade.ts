import * as THREE from 'three'
import { origin } from './bend'
import { CASTS, FAR, NEAR, stage, uLight } from './light'
import { state } from './real/tiles'

// The shadows of high quality: a second map for what lies farther away than the first one reaches. It is drawn again only when the viewer, the sun or the city has moved, so it costs next to nothing in most frames.
const FROM = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0)
export class Shade {
  map = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType) }); private hide = new THREE.WebGLRenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512, 512, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  cam = new THREE.OrthographicCamera(-FAR.half, FAR.half, FAR.half, -FAR.half, FAR.near, FAR.far); matrix = new THREE.Matrix4(); private scene = new THREE.Scene(); private paint = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 }); private crowns: THREE.InstancedMesh[] = []; private crown = new THREE.IcosahedronGeometry(2.7, 1).scale(1, .8, 1).translate(0, 5, 0); private at = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private seen = -1; private when = 0; private zero = new THREE.Vector2(1e9, 0); private ready: WebGLTexture | null = null
  constructor() {
    const d = this.map.depthTexture!; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; const h = this.hide.depthTexture!; h.minFilter = h.magFilter = THREE.NearestFilter
    this.paint.colorWrite = false; this.scene.overrideMaterial = this.paint; this.scene.matrixWorldAutoUpdate = false; this.cam.layers.set(CASTS); this.cam.matrixAutoUpdate = false
  }
  /** x, z: the middle of the view on the map. Called before the picture is drawn. */
  update(gl: THREE.WebGLRenderer, x: number, z: number) {
    const sun = stage.sun; if (!sun || !stage.city) return; const now = performance.now(), gone = this.zero.x !== origin.x || this.zero.y !== origin.z || Math.hypot(x - this.at.x, z - this.at.z) > 90, moved = Math.hypot(x - this.at.x, z - this.at.z) > 26
    if (!this.when || !stage.fresh && (moved || now - this.when > 700 && (this.dir.distanceTo(stage.dir) > .006 || this.seen !== state.version || now - this.when > 9000)) || gone) { this.draw(gl, x, z); this.when = now; this.seen = state.version; this.dir.copy(stage.dir); this.zero.set(origin.x, origin.z) }
    // The near map as it was a frame ago, made small: enough to say how far away a caster is.
    const from = sun.shadow.map; if (from && (!stage.fresh || !uLight.tHide.value)) {
      const g = gl.getContext() as WebGL2RenderingContext, p = gl.properties as unknown as { get(o: object): { __webglFramebuffer?: WebGLFramebuffer; __webglTexture?: WebGLTexture } }, had = gl.getRenderTarget(); if (!p.get(this.hide).__webglFramebuffer) { gl.initRenderTarget(this.hide) } const a = p.get(from).__webglFramebuffer, b = p.get(this.hide).__webglFramebuffer
      const t = p.get(from.depthTexture!).__webglTexture; if (t && this.ready !== t) { this.ready = t; gl.state.activeTexture(g.TEXTURE0); gl.state.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v) } // the graphics chip compares and blends; three would only do so for its own blur
      if (a && b) { gl.setRenderTarget(this.hide); gl.state.disable(g.SCISSOR_TEST); g.bindFramebuffer(g.READ_FRAMEBUFFER, a); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, b); g.blitFramebuffer(0, 0, from.width, from.height, 0, 0, 512, 512, g.DEPTH_BUFFER_BIT, g.NEAREST); g.bindFramebuffer(g.READ_FRAMEBUFFER, null); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null); gl.setRenderTarget(null); gl.setRenderTarget(had); uLight.tHide.value = this.hide.depthTexture }
    }
    // Where a spot of the near map lies on the far one. The sun may have gone a little since that was drawn.
    if (stage.fresh) { sun.updateWorldMatrix(true, false); sun.target.updateWorldMatrix(true, false); sun.shadow.updateMatrices(sun) } uLight.uFar.value.copy(sun.shadow.matrix).invert().premultiply(this.matrix); uLight.tFar.value = this.map.depthTexture; uLight.uSoft.value.set((NEAR.far - NEAR.near) / NEAR.half / 2 * (.032 + .05 * stage.grey), 1, 0, 0)
  }
  private draw(gl: THREE.WebGLRenderer, x: number, z: number) {
    const c = this.cam, d = stage.dir, was = { t: gl.getRenderTarget(), clear: gl.autoClear }; this.at.set(x, 0, z); c.position.set(x - origin.x + d.x * FAR.back, d.y * FAR.back, z - origin.z + d.z * FAR.back); c.quaternion.setFromRotationMatrix(M.lookAt(c.position, FROM.set(x - origin.x, 0, z - origin.z), UP)); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert()
    this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); const sets = stage.trees?.() ?? []
    sets.forEach((s, i) => { let o = this.crowns[i]; if (!o || o.instanceMatrix.array !== s.m) { o?.dispose(); o = this.crowns[i] = new THREE.InstancedMesh(this.crown, this.paint, 0); o.instanceMatrix = new THREE.InstancedBufferAttribute(s.m, 16); o.frustumCulled = false; o.layers.enable(CASTS); o.matrixAutoUpdate = false } o.count = Math.min(s.n, 1500); o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, o.count * 16); o.instanceMatrix.needsUpdate = true; o.matrixWorld.makeTranslation(s.x - origin.x, 0, s.z - origin.z) })
    this.scene.children = [stage.city!, ...this.crowns]; gl.autoClear = false; gl.setRenderTarget(this.map); gl.clearDepth(); gl.render(this.scene, c); this.scene.children = []; gl.autoClear = was.clear; gl.setRenderTarget(was.t)
  }
  dispose() { this.map.depthTexture?.dispose(); this.map.dispose(); this.hide.depthTexture?.dispose(); this.hide.dispose(); this.paint.dispose(); this.crown.dispose(); this.crowns.forEach(o => o.dispose()); uLight.tHide.value = uLight.tFar.value = null; uLight.uSoft.value.set(0, 0, 0, 0) }
}
