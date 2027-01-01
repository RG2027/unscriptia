import * as THREE from 'three'

/** Where the viewer's own character is drawn this frame, and the eyes that the camera was moved back from. The camera writes it (camera/Rig.tsx), scene/Myself.tsx draws it. */
export const shown = {
  /** street: he goes by foot.ts. room: inside a house. ride: in the frame of a vehicle. */ where: 'street' as 'street' | 'room' | 'ride',
  x: 0, y: 0, z: 0, turn: 0, speed: 0, walked: 0, sits: false,
  /** The camera stands behind him in a room: his eyes come back before the next frame, because everything else there counts from them. */ pulled: false, eye: new THREE.Vector3(),
}
/** How far one can go back from a point before a wall of the room (x, z, x, z) is in the way. dx, dz: the way back, one metre long on the ground. */
export function wallBehind(walls: number[][] | null, x: number, z: number, dx: number, dz: number, far: number) {
  let best = far; for (const [a, b, c, d] of walls ?? []) { const ex = c - a, ez = d - b, D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const k = ((a - x) * ez - (b - z) * ex) / D, u = ((a - x) * dz - (b - z) * dx) / D; if (k > 0 && k < best && u > -.02 && u < 1.02) best = k } return best
}
/** The same inside a vehicle: a box of half its width and half its length. */
export const boxBehind = (half: [number, number], x: number, z: number, dx: number, dz: number, far: number) => Math.min(far, ...([[x, dx, half[0]], [z, dz, half[1]]] as const).map(([p, d, h]) => Math.abs(d) < 1e-6 ? far : Math.max(0, ((d > 0 ? h : -h) - p) / d)))
// What stands on the floor of a room and is too high or too wide to step over. In a shop it is everything but what hangs, lies flat or is moved aside: the same list that the test of the shops goes by.
const SHOP = new Set(['punkha', 'light', 'panel', 'tube', 'chandelier', 'menu', 'numbers', 'poster', 'photos', 'tvset', 'keys', 'ledge', 'street', 'shutter', 'glazing', 'pane', 'leaf', 'frame', 'wallclock', 'noticeboard', 'cooler', 'brewer', 'mirror', 'chart', 'trains', 'routes', 'highstool', 'chair', 'stool', 'optics', 'runner', 'figure', 'seat'])
const HARD = new Set(['schoolbench', 'pew', 'column', 'sofa', 'table', 'wardrobe', 'bureau', 'cupboard', 'fridge', 'studydesk', 'dining', 'kitchen', 'bigbed', 'innbed', 'bed', 'bunk', 'sickbed', 'sideunit', 'dresser', 'vanity', 'minibar', 'labbench', 'washer', 'stacks', 'boardtable', 'altar', 'pcs', 'reading', 'couch', 'optable', 'scan', 'bellcart', 'buffet', 'prep', 'teabar', 'files', 'roundsofa', 'shelves', 'confess', 'range', 'serverrack', 'copier', 'stretcher', 'organ'])
/** The middle on the map, the cosine and sine of its turn, half its width and half its depth. */
export type Block = [number, number, number, number, number, number]
export function blocks(p: { x: number; z: number; items: [string, number, number, number, number, number, number][]; hall?: { what?: string; trade?: string } }): Block[] {
  const shop = p.hall?.what === 'shop'; return p.items.filter(i => shop ? !SHOP.has(i[0]) : HARD.has(i[0])).map(([what, x, z, t, w, d]) => [x + p.x, z + p.z, Math.cos(t), Math.sin(t), w / 2, (what === 'mess' ? .31 : what === 'column' ? w : d > 0 && d < 3 ? d : .5) / 2])
}
const BODY = .17, deep = ([a, b, c, s, w, d]: Block, x: number, z: number) => Math.min(w + BODY - Math.abs((x - a) * c - (z - b) * s), d + BODY - Math.abs((x - a) * s + (z - b) * c))
/** A step in a room past what stands there: straight on, along it, or not at all. Whoever stands in something already, as behind a counter, gets out of it. */
export function past(list: Block[] | null, x0: number, z0: number, x: number, z: number): [number, number] {
  const free = (a: number, b: number) => !list?.some(q => { const n = deep(q, a, b); return n > 0 && n > deep(q, x0, z0) - 1e-5 }); return free(x, z) ? [x, z] : free(x, z0) ? [x, z0] : free(x0, z) ? [x0, z] : [x0, z0]
}
