import type { Layout } from '../../net'
import type { Ground, Parts, V3 } from '../geo'
/** One painted sign: x, y, z in area coordinates, facing, size. */
export type SignAt = { text: string; bg: string; ink: string; w: number; h: number; p: V3; face: number }
/** Ground: from x to x, from z to z, height, texture, size of one tile. */
export type Strip = [number, number, number, number, number, Ground, number]
/** What an area gives to the browser. Each file is loaded only when the viewer comes near. */
export type AreaView = {
  /** Built one after the other in different frames, so that arriving never freezes the picture. */
  parts: ((l: Layout, ox: number) => Parts)[]; ground: Strip[]; signs: SignAt[]
  /** Buildings the camera must not hide people behind: x, z, half width, half depth, height. */
  boxes: number[][]
  /** Height of the ground where it is not flat. */
  height?: (x: number, z: number) => number
  beach?: { x0: number; x1: number; z0: number; z1: number; drop: number }
  wheel?: V3
  /** Middle of the oval of the toy train. */
  toy?: V3
  /** Middle of a cricket pitch that lies along x. */
  pitch?: [number, number]
  /** From x to x: no sea wall there, so nobody sits on it. */
  open?: [number, number][]
  /** Middle of a clock face and its radius. */
  clock?: number[]
}
