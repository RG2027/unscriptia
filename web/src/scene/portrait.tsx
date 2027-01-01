import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Look } from '../net'
import { Figure } from './character'
import './forge'

// Photographs for the card of the city. The picture is taken by the renderer that draws the city anyway, in one frame and into a small picture of its own, so that no second one has to be started on a phone.
type Order = { look: Look; gait: Record<string, number>; done: (c: HTMLCanvasElement | null) => void; fig?: Figure; until: number }
const line: Order[] = [], W = 300, H = 375, AA = 2
/** A picture of somebody, head and shoulders. Null if there is no time for it, or no 3D. */
export const portrait = (look: Look, gait: Record<string, number>) => new Promise<HTMLCanvasElement | null>(done => { const o = { look, gait, done, until: performance.now() + 9000 }; line.push(o); window.setTimeout(() => { const i = line.indexOf(o); if (i >= 0) { line.splice(i, 1); (o as Order).fig?.dispose(); done(null) } }, 9500) })
function take(gl: THREE.WebGLRenderer, fig: Figure, look: Look) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, W / H, .1, 20), h = look.height * 1.03, tall = look.hat && look.hat !== 'none' ? .06 : 0, rt = new THREE.WebGLRenderTarget(W * AA, H * AA, { colorSpace: THREE.SRGBColorSpace }), was = { tone: gl.toneMapping, light: gl.toneMappingExposure, rt: gl.getRenderTarget(), color: gl.getClearColor(new THREE.Color()), a: gl.getClearAlpha(), fine: gl.autoClear }
  const sun = new THREE.DirectionalLight('#fff0dc', 1.75), fill = new THREE.DirectionalLight('#dfeaff', .7); sun.position.set(1.6, 2.6, 2.6); fill.position.set(-2.4, 1, 1.5); s.add(sun, fill, new THREE.HemisphereLight('#f2f6f8', '#b9a48a', 1.1), fig.root); fig.root.rotation.y = .16
  cam.position.set(0, h * 1.53 + tall * .5, 1.95); cam.lookAt(0, h * 1.455 + tall * .5, 0); cam.updateMatrixWorld(); (rt as { isXRRenderTarget?: boolean }).isXRRenderTarget = true /* the colours of the screen and not those of a light */; gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1; gl.setRenderTarget(rt); gl.setClearColor('#a9cfcb', 1); gl.autoClear = true; gl.clear(); gl.render(s, cam)
  const raw = new Uint8Array(W * H * AA * AA * 4); gl.readRenderTargetPixels(rt, 0, 0, W * AA, H * AA, raw); gl.setRenderTarget(was.rt); gl.setClearColor(was.color, was.a); gl.autoClear = was.fine; gl.toneMapping = was.tone; gl.toneMappingExposure = was.light; rt.dispose()
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W * AA; c.height = H * AA; const px = g.createImageData(c.width, c.height); for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = ((c.height - 1 - y) * c.width + x) * 4, o = (y * c.width + x) * 4; for (let k = 0; k < 3; k++) px.data[o + k] = raw[i + k]; px.data[o + 3] = 255 }
  g.putImageData(px, 0, 0); return c
}
export function Photographer() {
  const gl = useThree(q => q.gl)
  useFrame(() => {
    const o = line[0]; if (!o) return; o.fig ??= new Figure(o.look, o.gait); o.fig.near(2); o.fig.update({ kind: 'look', speaking: false, mood: 'happy', walked: 0, speed: 0, t: 3.2, dt: 1 / 30, phase: o.gait.phase ?? 0 })
    if (o.fig.bare && performance.now() < o.until) return; line.shift(); let c: HTMLCanvasElement | null = null; try { if (!o.fig.bare) c = take(gl, o.fig, o.look) } catch (e) { console.error(e) } o.fig.dispose(); o.done(c)
  })
  return null
}
