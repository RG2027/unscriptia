import * as THREE from 'three'
import { seeded, uTime } from './geo'
import { share } from './light'

// Trees from cards: one picture with sprays of leaves, a palm leaf and a whole tree seen from far away. A crown costs a fifth of a modelled one and has real edges.
type Cell = [number, number]
const SPRAY: Cell = [0, 0], FINE: Cell = [1, 0], WHOLE: Cell = [0, 1], FROND: Cell = [1, 1], N = 256
/** A pointed leaf from x, y in the direction a. */
function leaf(g: CanvasRenderingContext2D, x: number, y: number, a: number, L: number, w: number, color: string, vein = true) {
  const c = Math.cos(a), s = Math.sin(a), P = (u: number, v: number): [number, number] => [x + c * u * L - s * v * w, y + s * u * L + c * v * w]
  g.fillStyle = color; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(...P(.35, 1), ...P(1, 0)); g.quadraticCurveTo(...P(.35, -1), x, y); g.fill(); if (!vein) return
  g.strokeStyle = 'rgba(255,255,220,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(...P(.9, 0)); g.stroke()
}
function picture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = N * 2; const g = cv.getContext('2d')!, r = seeded(77), tone = (k: number, warm = r()) => `rgb(${Math.round((168 + 54 * warm) * k)},${Math.round((196 + 18 * warm) * k)},${Math.round((126 - 26 * warm) * k)})`
  const inside = (c: Cell, fn: () => void) => { g.save(); g.translate(c[0] * N, c[1] * N); g.beginPath(); g.rect(5, 5, N - 10, N - 10); g.clip(); fn(); g.restore() }
  for (const [c, twigs, L, w] of [[SPRAY, 15, 34, 9], [FINE, 24, 20, 5]] as const) inside(c, () => {
    for (let i = 0; i < twigs; i++) { const a = i * 2.39996 + r() * .5, R = (.35 + .65 * Math.sqrt((i + 1) / twigs)) * N * .45, k = .5 + .5 * i / twigs, x = N / 2 + Math.cos(a) * R, y = N / 2 + Math.sin(a) * R; g.strokeStyle = '#6a5a3c'; g.lineWidth = 2; g.beginPath(); g.moveTo(N / 2 + Math.cos(a) * 14, N / 2 + Math.sin(a) * 14); g.lineTo(x, y); g.stroke()
      for (let j = 0; j < 9; j++) { const t = .25 + .75 * j / 8, s = j === 8 ? 0 : j % 2 ? 1 : -1; leaf(g, N / 2 + Math.cos(a) * R * t, N / 2 + Math.sin(a) * R * t, a + s * (.75 + r() * .5), L * (.75 + r() * .4) * (1 - .25 * t), w * (.8 + r() * .4), tone(k * (.72 + r() * .38))) } } })
  // a tree as it stands three streets away
  inside(WHOLE, () => {
    g.strokeStyle = '#7a644c'; g.lineCap = 'round'; for (const [x, y, w] of [[128, 120, 11], [96, 120, 6], [162, 112, 6]]) { g.lineWidth = w; g.beginPath(); g.moveTo(128, 256); g.quadraticCurveTo(128, 178, x, y); g.stroke() }
    const lumps: [number, number, number][] = [[128, 74, 56], [78, 104, 46], [180, 100, 48], [104, 60, 40], [158, 56, 40], [54, 124, 28], [206, 122, 28], [128, 116, 44]]
    for (let pass = 0; pass < 3; pass++) for (const [x, y, R] of lumps) for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * (1 - pass * .12), px = x + Math.cos(a) * d - pass * 3, py = y + Math.sin(a) * d * .85 - pass * 4, up = (y + R - py) / (R * 2); leaf(g, px, py, r() * 6.283, 9 + r() * 6, 4, tone((.34 + .2 * pass) + .34 * up + r() * .1), false) }
  })
  // half folded, the leaflets hang from the rib and grow short towards the tip
  inside(FROND, () => { for (let i = 0; i < 62; i++) { const t = i / 61, x = 6 + t * 236, L = 118 * Math.sin(Math.PI * (.2 + .76 * t)) ** .8; for (const s of [-1, 1]) if (r() < .95) leaf(g, x, N / 2, s * (1.12 - .55 * t) , L * (.82 + r() * .22), 4.6, tone(.6 + r() * .4), false) } g.strokeStyle = '#b9b071'; g.lineWidth = 4; g.beginPath(); g.moveTo(2, N / 2); g.lineTo(246, N / 2); g.stroke() })
  g.fillStyle = tone(.55, .3); g.fillRect(N * 2 - 14, N * 2 - 14, 14, 14) // a full patch, for the shade inside a crown
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.flipY = false; return t
}
const made: [THREE.Material | null, THREE.Material | null] = [null, null]; let drawn: THREE.CanvasTexture | null = null
/** plain: light without gloss, for weak computers. Leaves lie over each other many times, so their paint is what a tree costs. */
export function foliage(plain = false) {
  const old = made[+plain]; if (old) return old; const map = drawn ??= picture(), all = { map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide } as const
  const m = made[+plain] = plain ? new THREE.MeshLambertMaterial({ ...all, color: '#dfe0d6' }) : new THREE.MeshStandardMaterial({ ...all, roughness: .8 })
  m.onBeforeCompile = s => {
    share(s); s.uniforms.uTime = uTime
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 stem = instanceMatrix[3].xyz; float luck = fract(sin(dot(floor(stem.xz + modelMatrix[3].xz), vec2(12.9898, 78.233))) * 43758.5453); vColor.rgb *= mix(vec3(.8, .92, .86), vec3(1.16, 1.06, .92), luck);
      float sway = clamp(position.y * .12, 0., .8), beat = uTime * 1.1 + stem.x * .35 + stem.z * .2; transformed.x += sin(beat + position.y * .4) * .08 * sway + sin(uTime * 3.7 + position.x * 5. + position.z * 4.) * .018 * sway; transformed.z += cos(beat * .83 + position.x * .3) * .06 * sway;
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      // Smaller pictures of the leaves mix with the empty space between them: take that out of the colour, and keep the crown as full as it is close by.
      .replace('#include <map_fragment>', `{ vec4 pic = texture2D(map, vMapUv); vec2 px = dFdx(vMapUv) * 512., py = dFdy(vMapUv) * 512.; float lod = max(0., .5 * log2(max(dot(px, px), dot(py, py)))); diffuseColor.rgb *= pic.rgb / max(pic.a, .25); vec3 flatN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a = pic.a * (1. + lod * .35) * mix(1., smoothstep(.06, .3, abs(dot(flatN, normalize(vViewPosition)))), step(vMapUv.x + vMapUv.y, 1.94)); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float near = smoothstep(2.5, 6., length(vViewPosition)); vec2 q = floor(mod(gl_FragCoord.xy, 4.)); float d = fract(52.98 * fract(dot(q + .5, vec2(.0671, .5837)))); if (near < .999 && d > near) discard; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float through = max(0., dot(normalize(-vViewPosition), directionalLights[0].direction)); reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(.9, 1., .35) * (.05 + .16 * through * through * through); }
      #endif`)
  }; return m
}
class Cards {
  p: number[] = []; n: number[] = []; c: number[] = []; u: number[] = []
  /** Four corners in turn; `at`: where in the picture; `up`: the light falls as on a ball around the middle of the crown. */
  quad(q: THREE.Vector3[], [cx, cy]: Cell, up: THREE.Vector3 | THREE.Vector3[], col: THREE.Color, dim: number | number[] = 1, span = [0, 0, 1, 1]) {
    const uv = [[span[0], span[3]], [span[2], span[3]], [span[2], span[1]], [span[0], span[1]]]; for (const i of [0, 1, 2, 0, 2, 3]) { const v = q[i], w = Array.isArray(up) ? up[i] : up, k = Array.isArray(dim) ? dim[i] : dim; this.p.push(v.x, v.y, v.z); this.n.push(w.x, w.y, w.z); this.c.push(col.r * k, col.g * k, col.b * k); this.u.push((cx + .03 + uv[i][0] * .94) / 2, (cy + .03 + uv[i][1] * .94) / 2) }
  }
  solid(g: THREE.BufferGeometry, col: THREE.Color) { const a = g.attributes.position, b = g.attributes.normal; for (let i = 0; i < a.count; i++) { this.p.push(a.getX(i), a.getY(i), a.getZ(i)); this.n.push(b.getX(i), b.getY(i), b.getZ(i)); this.c.push(col.r, col.g, col.b); this.u.push(.99, .99) } g.dispose() }
  done() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g }
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** A crown of a few clumps: a dark middle, and sprays of leaves around it. */
export function crown(seed: number, blobs: [number, number, number, number][], tone: string, thick: number, fine = false) {
  const r = seeded(seed), k = new Cards(), c = new THREE.Color(tone), mid = blobs.reduce((s, b) => s.add(V(b[0], b[1], b[2]).multiplyScalar(1 / blobs.length)), V()), low = Math.min(...blobs.map(b => b[1] - b[3])), high = Math.max(...blobs.map(b => b[1] + b[3]))
  for (const [x, y, z, R] of blobs) {
    k.solid(new THREE.IcosahedronGeometry(R * .62, 1).scale(1, .8, 1).translate(x, y, z), c)
    const n = Math.round(R * thick); for (let i = 0; i < n; i++) {
      const b = 1 - 1.75 * (i + .5) / n, a = i * 2.39996 + r(), q = Math.sqrt(1 - b * b), out = V(Math.cos(a) * q, b, Math.sin(a) * q), at = V(x, y, z).addScaledVector(V(out.x, out.y * .82, out.z), R * (.82 + r() * .3)), size = (fine ? .78 : .92) * (.75 + r() * .5) * Math.min(1.25, .55 + R * .28)
      const face = out.clone().add(V(r() - .5, r() * .9, r() - .5).multiplyScalar(1.1)).normalize(), s = V(r() - .5, r() - .5, r() - .5).cross(face).normalize(), t = face.clone().cross(s).multiplyScalar(size); s.multiplyScalar(size)
      const up = at.clone().sub(mid).normalize().add(out).add(V(0, .35, 0)).normalize(), h = (at.y - low) / (high - low), dim = (.82 + .5 * h) * (.85 + r() * .3)
      k.quad([at.clone().sub(s).sub(t), at.clone().add(s).sub(t), at.clone().add(s).add(t), at.clone().sub(s).add(t)], fine ? FINE : SPRAY, up, c, dim)
    }
  } return k.done()
}
/** The same tree from far away: two pictures that cross, and one from above. */
export function farTree(tone: string) {
  const k = new Cards(), c = new THREE.Color(tone), up = V(0, 1, 0), W = 3.7, H = 7.2, y = 4.9
  for (const [a, b] of [[1, 0], [0, 1]]) { const e = V(a * W, 0, b * W), n = V(b, .5, a).normalize(); k.quad([e.clone().negate(), e.clone(), e.clone().setY(H), e.clone().negate().setY(H)], WHOLE, [n, n, up, up], c, [.72, .72, .95, .95]) }
  k.quad([V(-W * .8, y, W * .8), V(W * .8, y, W * .8), V(W * .8, y, -W * .8), V(-W * .8, y, -W * .8)], SPRAY, up, c, .85); return k.done()
}
/** Twelve leaves in two rings, each bent twice. */
export function palmTop(tone: string, h: number, many = 12) {
  const k = new Cards(), r = seeded(9), c = new THREE.Color(tone); for (let i = 0; i < many; i++) {
    const a = i * 2.39996 + r() * .2, L = 2.7 + r() * .6, lift = i < many / 3 ? .75 : i < many * .7 ? .3 : -.2, X = Math.cos(a), Z = Math.sin(a), P = (t: number) => V(X * L * t * (1 - .1 * t), h + lift * L * .5 * t - L * .52 * t * t, Z * L * t * (1 - .1 * t)), side = V(-Z, 0, X), up = V(X * .35, 1, Z * .35).normalize(), dim = .72 + .4 * (1 - i / many)
    for (let j = 0; j < 3; j++) { const t0 = j / 3, t1 = (j + 1) / 3, A = P(t0), B = P(t1), w = .62, sag = V(0, -.16, 0); for (const e of [-1, 1]) { const o = side.clone().multiplyScalar(e * w).add(sag), q = [A.clone().add(o), B.clone().add(o), B, A]; k.quad(e < 0 ? q : q, FROND, up, c, dim, [t0, .5, t1, e < 0 ? 0 : 1]) } }
  } return k.done()
}
