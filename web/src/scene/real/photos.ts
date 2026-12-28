import { grab } from '../../files'
import * as THREE from 'three'
import { get } from '../../net'

// Photos of real surfaces (CC0, docs/ASSETS.md; made by tools/textures.py), stacked as the layers of two pictures: one for walls, one for the ground. A house picks its layer by its kind and its seed.
// Every layer only says how much brighter or redder a spot is than its mean (128): the shaders give the colour. So a grey dot stands for all of them until they are here, and nothing jumps when they come.
export const WALL = { peel: 0, flake: 1, patch: 2, moss: 3, brick: 4, block: 5, mosaic: 6, tile: 7, stone: 8, ashlar: 9, concrete: 10, rust: 11, sheet: 12, clay: 13, shutter: 14, wood: 15 }
export const GROUND = { road: 0, cracked: 1, grain: 2, slab: 3, paver: 4, square: 5, granite: 6, earth: 7, dry: 8, lush: 9, mud: 10, ballast: 11 }
/** Both lists as words of the shader language: W_BRICK, G_ROAD and so on. */
export const NAMED = [...Object.entries(WALL).map(([k, v]) => `#define W_${k.toUpperCase()} ${v}.`), ...Object.entries(GROUND).map(([k, v]) => `#define G_${k.toUpperCase()} ${v}.`)].join('\n') + '\n'
type Set = 'wall' | 'ground'
type Slot = { value: THREE.Texture; big: number; at: number; fine: { value: number } } // big: 0 nothing yet, 1 small, 2 full size, 3 bumps with roughness and contact shadows beside them (then fine is 1); at: what was asked for
const COUNT: Record<Set, number> = { wall: 16, ground: 12 }, slots = new WeakMap<THREE.WebGLRenderer, Map<string, Slot>>()
const grey = (() => { const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); t.needsUpdate = true; return t })()
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
const rest = (ms: number) => new Promise<void>(f => { const idle = (globalThis as any).requestIdleCallback; setTimeout(() => idle ? idle(() => f(), { timeout: 200 }) : f(), ms) })
/** Four layers come in one file and go to the graphics chip one by one, between frames. The texture is ours, not three's, which would keep a copy and send everything at once. */
async function load(r: THREE.WebGLRenderer, q: Slot, set: Set, bump: boolean, big: number): Promise<void> {
  const full = big > 2, gl = r.getContext() as WebGL2RenderingContext, S = r.state, size = big > 1 ? 512 : 256, n = COUNT[set], A = gl.TEXTURE_2D_ARRAY, wide = bump ? size * 2 : size, tex = gl.createTexture()!
  try {
    await rest(q.big ? 0 : 500) // the first view goes first
    const bind = () => { S.activeTexture(gl.TEXTURE0); S.bindTexture(A, tex); S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(gl.UNPACK_ALIGNMENT, 4) }
    bind(); gl.texStorage3D(A, Math.log2(size) + 1, bump && !full ? gl.RG8 : gl.RGBA8, size, size, n)
    const cv = document.createElement('canvas'); cv.width = wide; cv.height = size; const g = cv.getContext('2d', { willReadFrequently: bump })!
    for (let i = 0; i < n; i += 4) {
      const file = async (kind: string, what = '') => { const a = await grab(`/tex/${what}${set}${'abcdefgh'[i / 4]}${kind}.webp`); if (!a.ok) throw new Error('' + a.status); return createImageBitmap(await a.blob()) }
      const pic = await file(bump ? '-n' : big > 1 ? '' : '-s'), more = full ? await file('', 'rough') : null
      for (let k = 0; k < 4; k++) {
        await rest(16); g.drawImage(pic, 0, -k * size); bind()
        if (!bump) gl.texSubImage3D(A, 0, 0, 0, i + k, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv)
        else if (more) { const d = g.getImageData(0, 0, wide, size).data; g.drawImage(more, 0, -k * size); const s = g.getImageData(0, 0, wide, size).data, o = new Uint8Array(size * size * 4); for (let y = 0, e = 0; y < size; y++) for (let x = 0, p = y * wide * 4; x < size; x++, p += 4) { o[e++] = d[p]; o[e++] = d[p + size * 4]; o[e++] = s[p]; o[e++] = s[p + size * 4] } bind(); gl.texSubImage3D(A, 0, 0, 0, i + k, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, o) }
        else { const d = g.getImageData(0, 0, wide, size).data, o = new Uint8Array(size * size * 2); for (let y = 0, e = 0; y < size; y++) for (let x = 0, p = y * wide * 4; x < size; x++, p += 4) { o[e++] = d[p]; o[e++] = d[p + size * 4] } gl.texSubImage3D(A, 0, 0, 0, i + k, size, size, 1, gl.RG, gl.UNSIGNED_BYTE, o) }
      }
      pic.close(); more?.close()
    }
    await rest(16); bind(); gl.generateMipmap(A); gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(A, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(A, gl.TEXTURE_WRAP_T, gl.REPEAT)
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(A, e.TEXTURE_MAX_ANISOTROPY_EXT, big > 1 ? 4 : 2)
    const old = q.value; q.value = new THREE.ExternalTexture(tex); q.big = big; q.fine.value = full ? 1 : 0; if (old instanceof THREE.ExternalTexture) gl.deleteTexture(old.sourceTexture as WebGLTexture); S.unbindTexture()
  } catch { gl.deleteTexture(tex); if (full && !gl.isContextLost()) return load(r, q, set, bump, 2) /* then without the finer half */; setTimeout(() => { q.at = q.big; if (!gl.isContextLost()) ask(r, q, set, bump) }, 20000) }
}
function ask(r: THREE.WebGLRenderer, q: Slot, set: Set, bump: boolean) { const small = coarse() || get().level === 'low', want = !small ? bump && get().level === 'high' ? 3 : 2 : bump ? 0 : 1; if (want > q.at) { q.at = want; load(r, q, set, bump, want) } }
/** The uniform of one stack, the same object for every material. Bumps do not come on phones and on low quality: there the shaders do not ask for them. */
export function layers(r: THREE.WebGLRenderer, set: Set, bump = false) {
  let all = slots.get(r); if (!all) { slots.set(r, all = new Map()); r.domElement.addEventListener?.('webglcontextrestored', () => { for (const [k, q] of slots.get(r)!) { q.value = grey; q.big = q.at = q.fine.value = 0; ask(r, q, k.split('-')[0] as Set, k.endsWith('-n')) } }) }
  const key = set + (bump ? '-n' : ''); let q = all.get(key); if (!q) all.set(key, q = { value: grey, big: 0, at: 0, fine: { value: 0 } }); ask(r, q, set, bump); return q
}
/** After a change to a better quality: whatever is still missing for it. */
export function finer(r: THREE.WebGLRenderer) { for (const [k, q] of slots.get(r) ?? []) ask(r, q, k.split('-')[0] as Set, k.endsWith('-n')) }
