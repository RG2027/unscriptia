import * as THREE from 'three'
import { share } from '../light'
import type { Stop } from './busways'

// Numbers on buses and boards at bus stops. All texts of one kind share one picture, so each kind is one draw.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)
/** Many small signs out of one picture of cols x rows fields. */
export class Sheet {
  mesh: THREE.InstancedMesh; private g: CanvasRenderingContext2D; private map: THREE.CanvasTexture; private slot: THREE.InstancedBufferAttribute; private who: string[] = []; private used: number[] = []; private tick = 0; private n = 0
  constructor(private cols: number, private rows: number, private w: number, private h: number, wide: number, high: number, private cap: number, glow: number) {
    const c = document.createElement('canvas'); c.width = cols * w; c.height = rows * h; this.g = c.getContext('2d')!; this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4
    const g = new THREE.PlaneGeometry(wide, high); this.slot = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSlot', this.slot)
    const m = glow ? new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: this.map, roughness: .7 })
    m.onBeforeCompile = s => { share(s); s.vertexShader = 'attribute float aSlot;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = (vec2(mod(aSlot, ${cols}.), ${rows - 1}. - floor(aSlot / ${cols}.)) + uv) / vec2(${cols}., ${rows}.);`) }; m.customProgramCacheKey = () => `sheet${cols}x${rows}`
    this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false
  }
  begin() { this.n = 0; this.tick++ }
  /** Puts up a sign; `paint` draws it the first time. */
  put(key: string, x: number, y: number, z: number, turn: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (this.n >= this.cap) return; let i = this.who.indexOf(key)
    if (i < 0) { const N = this.cols * this.rows; if (this.who.length < N) i = this.who.length; else { i = 0; for (let k = 1; k < N; k++) if (this.used[k] < this.used[i]) i = k; if (this.used[i] === this.tick) return } this.who[i] = key; const g = this.g, { w, h } = this; g.save(); g.translate(i % this.cols * w, Math.floor(i / this.cols) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); paint(g, w, h); g.restore(); this.map.needsUpdate = true }
    this.used[i] = this.tick; this.slot.array[this.n] = i; this.mesh.setMatrixAt(this.n++, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), ONE))
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.slot.needsUpdate = true } }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.map.dispose(); this.mesh.dispose() }
}
const fit = (g: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, wide: number) => { do g.font = font(px--); while (g.measureText(text).width > wide && px > 9); return px + 1 }
/** The lit board over the windscreen and at the back: the number, and where the bus goes. */
export class Fronts {
  private s = new Sheet(2, 20, 256, 48, 1.9, .36, 60, 1); mesh = this.s.mesh
  begin() { this.s.begin() }
  put(ref: string, to: string, x: number, y: number, z: number, turn: number, base: THREE.Vector3) {
    const paint = (g: CanvasRenderingContext2D, w: number, h: number) => { g.fillStyle = '#121110'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffa52e'; g.textBaseline = 'middle'; g.textAlign = 'left'; const bold = (px: number) => `800 ${px}px "Figtree Variable", sans-serif`; fit(g, ref, bold, 40, 104); g.fillText(ref, 8, h / 2 + 2); const at = 18 + g.measureText(ref).width; if (to) { fit(g, to, px => `600 ${px}px "Figtree Variable", sans-serif`, 25, w - at - 6); g.fillText(to, at, h / 2 + 2) } }
    for (const [d, up, a] of [[5.262, 2.83, 0], [-5.245, 2.8, Math.PI]]) this.s.put(ref + '|' + to, x + Math.sin(turn) * d - base.x, y + up, z + Math.cos(turn) * d - base.z, turn + a, paint)
  }
  end() { this.s.end() }
  dispose() { this.s.dispose() }
}
/** The lit name of its last station over the windows of a train, F for fast and S for slow. */
export class Plates {
  private s = new Sheet(3, 16, 320, 34, 2.5, .27, 24, 1); mesh = this.s.mesh
  begin() { this.s.begin() }
  put(name: string, x: number, y: number, z: number, turn: number, base: THREE.Vector3) {
    const d = 10.28; this.s.put(name, x + Math.sin(turn) * d - base.x, y + 3.43, z + Math.cos(turn) * d - base.z, turn, (g, w, h) => { const all = name.toUpperCase().split(' '), kind = all.pop()![0]; g.fillStyle = '#121110'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffa52e'; g.textBaseline = 'middle'; g.textAlign = 'center'; const text = all.join(' ') + '  ' + kind; fit(g, text, px => `800 ${px}px "Figtree Variable", sans-serif`, 30, w - 14); g.fillText(text, w / 2, h / 2 + 2) })
  }
  end() { this.s.end() }
  dispose() { this.s.dispose() }
}
/** Beside the doors of a coach that is for some only, on both sides: for women, for the elderly, for people with a disability. */
export class HerSigns {
  private s = new Sheet(1, 3, 384, 60, 2.05, .32, 48, 0); mesh = this.s.mesh
  begin() { this.s.begin() }
  put(whom: 'women' | 'part' | 'senior', end: number, x: number, y: number, z: number, turn: number, base: THREE.Vector3) {
    const c = Math.cos(turn), s = Math.sin(turn); for (const at of whom === 'women' ? [-8.75, -3.45, 3.45, 8.75] : whom === 'part' ? [end * 5, end * 8.75] : [-8.75, -3.45, 3.45, 8.75]) for (const side of [-1, 1]) {
      const kind = whom !== 'senior' ? 'women' : at < 0 ? 'old' : 'help', X = side * 1.632
      this.s.put(kind, x + X * c + at * s - base.x, y + 3.11, z - X * s + at * c - base.z, turn + side * Math.PI / 2, (g, w, h) => { const [bg, a, b] = kind === 'women' ? ['#b02a5c', 'महिला', 'LADIES'] : kind === 'old' ? ['#2f6f4a', 'वरिष्ठ नागरिक', 'SENIOR CITIZENS'] : ['#1f4f94', 'दिव्यांग', 'DIVYANGJAN']; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, `${a}   ${b}`, px => `700 ${px}px "Figtree Variable", "Noto Sans Devanagari", sans-serif`, 36, w - 24); g.fillText(`${a}   ${b}`, w / 2, h / 2 + 2) })
    }
  }
  end() { this.s.end() }
  dispose() { this.s.dispose() }
}
/** The nearest bus stops: a red board on a pole with the name and the numbers that stop there. */
export class StopBoards {
  group = new THREE.Group(); private s = new Sheet(2, 8, 384, 192, 1.24, .62, 32, 0); private poles: THREE.InstancedMesh; private at = { x: 1e9, z: 0, v: -1, bx: 0, bz: 0 }
  constructor() { this.poles = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, 2.9, .07).translate(0, 1.45, 0), new THREE.MeshStandardMaterial({ color: '#7d8488', roughness: .6 }), 16); this.poles.frustumCulled = false; this.poles.count = 0; this.group.add(this.poles, this.s.mesh); this.poles.castShadow = true }
  update(all: () => Stop[], version: number, x: number, z: number, lift: (x: number, z: number) => number, base: THREE.Vector3) {
    if (this.at.v === version && Math.hypot(this.at.x - x, this.at.z - z) < 12 && this.at.bx === base.x && this.at.bz === base.z) return; this.at = { x, z, v: version, bx: base.x, bz: base.z }
    const near = all().filter(q => Math.abs(q[1] - x) < 140 && Math.abs(q[2] - z) < 140).map(q => ({ q, d: Math.hypot(q[1] - x, q[2] - z) })).filter(q => q.d < 140).sort((a, b) => a.d - b.d).slice(0, 16); this.s.begin()
    near.forEach(({ q: [name, X, Z, turn, refs] }, i) => {
      const y = lift(X, Z); this.poles.setMatrixAt(i, M.makeTranslation(X - base.x, y, Z - base.z)); const sx = Math.cos(turn) * -.66, sz = -Math.sin(turn) * -.66
      for (const [f, a] of [[.05, 0], [-.05, Math.PI]]) this.s.put(name + Math.round(X), X + sx + Math.sin(turn) * f - base.x, y + 2.5, Z + sz + Math.cos(turn) * f - base.z, turn + a, (g, w, h) => {
        g.fillStyle = '#b3241c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4efe4'; g.fillRect(8, 78, w - 16, h - 86); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff'; fit(g, name, px => `700 ${px}px "Figtree Variable", sans-serif`, 40, w - 24); g.fillText(name, w / 2, 42)
        g.fillStyle = '#1d1b17'; const rows = [refs.slice(0, 6), refs.slice(6, refs.length > 12 ? 11 : 12)]; if (refs.length > 12) rows[1].push('...'); rows.filter(r => r.length).forEach((r, k, all) => { const text = r.join('   '); fit(g, text, px => `700 ${px}px "Figtree Variable", sans-serif`, 34, w - 36); g.fillText(text, w / 2, all.length > 1 ? 106 + k * 46 : 130) })
      })
    }); this.poles.count = near.length; this.poles.visible = near.length > 0; this.poles.instanceMatrix.needsUpdate = true; this.s.end()
  }
  dispose() { this.s.dispose(); this.poles.geometry.dispose(); (this.poles.material as THREE.Material).dispose(); this.poles.dispose() }
}
