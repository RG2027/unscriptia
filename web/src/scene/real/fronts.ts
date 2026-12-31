import { grab } from '../../files'
import * as THREE from 'three'
import { get, now } from '../../net'
import { open_, type Civic } from '../civics'
import { shopsOf } from '../doors'
import { uLamps } from '../geo'
import { share } from '../light'
import { busy, cafe, type Cafe } from '../irani'
import { TRADE, trade } from '../units'
import { weekday } from './busy'
import { hides } from './opened'
import { state, tiles } from './tiles'

// The fronts of the shops with a name: under each board one looks into the room that lies behind it, or at a shutter while it is closed. A front is one flat picture of a room (made from the rooms themselves, inside/shop.ts), moved a little with the eye of the viewer, so that it has depth. All of them are drawn in one go.
const LETTERS = 'rqcbkzfhjewgumosdlxvynitap', COLS = 8, ROWS = 7, FAR = { high: 230, medium: 170, low: 110 }, MOST = { high: 420, medium: 260, low: 130 }, GLASS = 'cbzjonidxyat' // after the letters come two pictures of Irani cafes
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3()
type Bay = { x: number; z: number; face: number; w: number; h: number; k: string; n: number; /** A house of the city itself (civics.ts). */ c?: Civic; /** An old Irani cafe: hours of its own, and doors that stand open. */ i?: Cafe | null }
const bays = new WeakMap<object, Bay[]>()
/** The bays of one tile: a wide shop has several, side by side. */
function baysOf(rooms: NonNullable<ReturnType<typeof shopsOf>>): Bay[] {
  let out = bays.get(rooms); if (out) return out; out = []; for (const r of rooms) { const q = r.hall!; if (q.what !== 'shop' && !q.wide || q.hid) continue; const o = r.outline, w = q.wide ?? Math.hypot(o[2] - o[0], o[3] - o[1]), m = Math.max(1, Math.round(w / 3.5)), W = w / m, c = Math.cos(r.face), s = Math.sin(r.face), n = Math.abs(Math.round(r.x * 7 + r.z * 13)); for (let i = 0; i < m; i++) { const a = (i - (m - 1) / 2) * W, own = q.what === 'shop' ? cafe(r.name, r.x, r.z) : null; const off = q.trade === 'p' ? .19 : .045 /* before the plinth that some big houses have */; out.push({ x: r.x + a * c + s * off, z: r.z - a * s + c * off, face: r.face, w: W, h: q.front ?? 2.55, k: q.trade ?? 'z', n: n + i, c: q.civic, i: own }) } } bays.set(rooms, out); return out
}
export class Fronts {
  mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private beat = 0; private near: Bay[] = []; private map: THREE.Texture; private gone = false; private wait = true
  constructor(private level: 'low' | 'medium' | 'high') {
    const most = MOST[level], g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0); g.setAttribute('aF', this.a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)); const map = this.map = new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = level === 'low' ? 1 : 4; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.flipY = false
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); m.onBeforeCompile = s => {
      share(s); s.uniforms.uFront = { value: map }; s.uniforms.uNight = uLamps
      s.vertexShader = 'attribute vec4 aF; flat varying vec4 vF; flat varying vec2 vS; varying vec2 vQ; flat varying vec3 vE;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vF = aF; vec3 ax = instanceMatrix[0].xyz, az = instanceMatrix[2].xyz; vS = vec2(length(ax), length(instanceMatrix[1].xyz)); vQ = vec2(position.x * vS.x, position.y * vS.y); vec3 e = cameraPosition - (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz; vE = vec3(dot(e, normalize(ax)), e.y, dot(e, normalize(az)));`)
      s.fragmentShader = 'uniform sampler2D uFront; uniform float uNight; flat varying vec4 vF; flat varying vec2 vS; varying vec2 vQ; flat varying vec3 vE; vec3 gFront = vec3(0.);\n' + s.fragmentShader.replace('#include <color_fragment>', `
        float side = vS.x * .5 - abs(vQ.x); vec3 fit = vec3(3.2 / vS.x, 2.55 / min(vS.y, 2.65), 1.), eye = vec3(vE.xy, max(.7, vE.z)) * fit, p0 = vec3(vQ, 0.) * fit, d = p0 - eye; // the ray goes on into a box as deep as a small shop, and the picture was taken 3 m before the opening
        float t = 5.5 / eye.z; if (abs(d.x) > 1e-4) t = min(t, max(0., (sign(d.x) * 1.6 - p0.x) / d.x)); if (abs(d.y) > 1e-4) t = min(t, max(0., ((d.y > 0. ? 2.62 : 0.) - p0.y) / d.y));
        vec3 far_ = p0 + d * t; vec2 hit = vec2(0., 1.3) + (far_.xy - vec2(0., 1.3)) * 3. / (3. - far_.z);
        vec2 uv = clamp(vec2(hit.x / 3.2 + .5, 1. - hit.y / 2.55), vec2(.012), vec2(.988)), cell = vec2(mod(vF.x, ${COLS}.), floor(vF.x / ${COLS}.)), raw = vec2(vQ.x / vS.x, 1. - vQ.y / vS.y) / vec2(${COLS}., ${ROWS}.); vec3 pic = textureGrad(uFront, (cell + uv) / vec2(${COLS}., ${ROWS}.), dFdx(raw), dFdy(raw)).rgb;
        float rib = .5 + .5 * sin(vQ.y * 78.), fineRib = 1. - smoothstep(.004, .03, fwidth(vQ.y)); vec3 tin = mix(vec3(.3, .33, .35), vec3(.16, .25, .32), step(.5, vF.z)); tin = mix(tin, vec3(.33, .25, .17), step(.8, vF.z)); vec3 shut = tin * mix(.86, .62 + .5 * rib, fineRib) * (.75 + .25 * smoothstep(0., .5, vQ.y)); float edge = 1. - smoothstep(.03, .05, side); shut = mix(shut, vec3(.12), max(edge, step(vS.y - .12, vQ.y)));
        bool glass = vF.w > .5 && vF.w < 1.5, gate = vF.w > 1.5; float px = vQ.x, wide = min(.62, vS.x * .22), fw = max(fwidth(vQ.x), .001), fh = max(fwidth(vQ.y), .001); // a glazed front: a frame, a door in the middle, and a little of the sky on the panes
        #define BAR(v, at, half_, soft) (1. - smoothstep(half_, half_ + soft, abs((v) - (at))))
        float frame = max(max(BAR(side, 0., .07, fw), BAR(abs(px), wide, .035, fw)), max(BAR(vQ.y, 0., .09, fh), BAR(vQ.y, 2.12, .03, fh))), strip = BAR(vQ.y, 1.05, .05, fh) * .55; vec3 metal = vF.z < .4 ? vec3(.055, .06, .068) : vF.z < .75 ? vec3(.5, .52, .54) : vec3(.12, .06, .03);
        float lintel = smoothstep(2.62, 2.62 + fh, vQ.y); bool open_ = vF.y > .5 && !gate; diffuseColor.rgb = open_ ? vec3(.015) : glass ? pic * .1 + vec3(.01, .012, .014) : shut; if (glass) diffuseColor.rgb = mix(diffuseColor.rgb, metal, frame); gFront = open_ ? pic * mix(.78, .95, uNight) * mix(vec3(1.), vec3(1.06, .99, .88), uNight) : vec3(0.); if (glass) gFront = mix(gFront, vec3(.75, .8, .84), strip * (open_ ? .5 : .12)) * (1. - frame); if (open_ || glass) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .085, .08), lintel); gFront *= 1. - lintel; }
        if (gate) { // the red folding gate of a fire station: four leaves, each with a pane at the height of the eyes
          float n = max(2., floor(vS.x / .9 + .5)), lw = vS.x / n, lx = (fract((px + vS.x * .5) / lw) - .5) * lw; vec2 q = abs(vec2(lx, vQ.y - 1.72)) - vec2(lw * .26, .34), r = abs(vec2(lx, vQ.y - .7)) - vec2(lw * .32, .5); float pane = 1. - smoothstep(-fw, fw, max(q.x, q.y)), seam = smoothstep(lw * .5 - .03 - fw, lw * .5 - .015, abs(lx)), rim = BAR(max(r.x, r.y), 0., .012, fw), top_ = smoothstep(vS.y - .16, vS.y - .16 + fh, vQ.y), foot = 1. - smoothstep(.0, .22, vQ.y);
          vec3 red = vec3(.4, .018, .014) * (1. - .35 * foot); diffuseColor.rgb = mix(mix(red, red * .35, max(seam, rim * .8)), vec3(.02, .028, .034), pane); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .6, .56), top_); gFront = vec3(1., .8, .5) * pane * (1. - top_) * uNight * .55; }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gFront;') }
    this.mesh = new THREE.InstancedMesh(g, m, most); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = 'fronts'
    grab('/tex/fronts2.webp').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.blob() }).then(b => createImageBitmap(b)).then(b => { if (this.gone) return b.close(); map.image = b; map.needsUpdate = true; this.wait = false }).catch(() => { /* the painted fronts of the walls stay */ })
  }
  update(x: number, z: number) {
    if (this.wait) return; const moved = Math.hypot(x - this.at.x, z - this.at.z) > 20 || this.seen !== state.version, t = performance.now(); if (!moved && t - this.beat < 2500) return
    if (moved) { // of the tiles around, one a picture is searched for its shops
      const far = FAR[this.level]; let more = false; const all: [number, Bay][] = []; for (const q of tiles.values()) { if (Math.abs(q.x - x) > 250 + far || Math.abs(q.z - z) > 250 + far) continue; const rooms = shopsOf(q, !more); if (!rooms) { more = true; continue } for (const b of baysOf(rooms)) { const d = Math.hypot(b.x - x, b.z - z); if (d < far) all.push([d, b]) } }
      if (!more) { this.at.set(x, 0, z); this.seen = state.version } else if (this.near.length && Math.hypot(x - this.at.x, z - this.at.z) < 60) return; all.sort((a, b) => a[0] - b[0]); this.near = all.slice(0, MOST[this.level]).map(q => q[1])
    }
    this.beat = t; const l = get().layout; if (!l) return; const s = now(), hour = (l.startHour + s / l.minute / 60) % 24, day = weekday(l, s); this.near.forEach((b, i) => { const own = ((b.n * .618) % 1 - .5) * .9, on = b.i ? busy(b.i, hour, day) > 0 : b.c ? open_(b.c, hour, day) > 0 : trade(b.k, (hour + own + 24) % 24, day) > 0 || TRADE[b.k][4] - TRADE[b.k][3] >= 24; this.mesh.setMatrixAt(i, M.compose(P.set(b.x, 0, b.z), Q.setFromAxisAngle(UP, b.face), S.set(b.w, hides(b.x, .6, b.z, b.h - .6) ? 0 : b.h, 1))); this.a.setXYZW(i, b.i ? 52 + b.n % 2 : LETTERS.indexOf(b.k) * 2 + b.n % 2, on ? 1 : 0, (b.n * .37) % 1, b.c === 'fire' ? 2 : b.c && b.c !== 'market' && b.c !== 'works' || !b.i && GLASS.includes(b.k) ? 1 : 0) })
    this.mesh.count = this.near.length; this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true
  }
  dispose() { this.gone = true; this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.map.dispose(); this.mesh.dispose() }
}
