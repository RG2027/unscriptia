import * as THREE from 'three'
import type { Look } from '../net'
import { buildBody } from './character'
import { Parts } from './geo'
import { woods } from './real/landmarks'
import * as marks from './real/marks'
import * as more from './real/marks2'
import type { SignAt } from './real/shapes'

// The heavy shapes, body by body and landmark by landmark, as plain numbers. Runs in forge.worker.ts, or on the page where there is no worker.
export type Job = { look: Look; q: number } | { mark: string; seed: number; more: boolean; arg?: number }
type List = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array
/** A shape as numbers: name, list, how many belong to one corner, and whether they count from 0 to 1. */
export type Flat = { at: [string, List, number, boolean][]; i: List | null }
export type Made = { body?: Flat; solid?: Flat; glow?: Flat; leaf?: Flat; signs?: SignAt[]; woods?: [number, number, number, number][] }
const flat = (g: THREE.BufferGeometry): Flat => ({ at: Object.entries(g.attributes).map(([k, a]) => [k, (a as THREE.BufferAttribute).array as List, a.itemSize, a.normalized]), i: g.index ? g.index.array as List : null })
export function work(j: Job): Made {
  if ('look' in j) return { body: flat(buildBody(j.look, j.q)) }
  const k = new Parts(j.seed), signs: SignAt[] = [], out: Made = { signs }; woods.length = 0; (j.more ? more : marks).make[j.mark]?.(k, signs, j.arg); if (woods.length) out.woods = [...woods]; woods.length = 0
  for (const part of ['solid', 'glow', 'leaf'] as const) { const g = k.merged(part); if (g) out[part] = flat(g) } return out
}
