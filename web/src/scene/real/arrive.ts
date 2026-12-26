import type * as THREE from 'three'

// A new station or landmark is many shapes and painted signs. Sent to the graphics chip all at once they stop the picture for a moment, so they come into view a few at a time.
const line: THREE.Mesh[] = []
/** Hides the parts of something new and puts them in the line. */
export function arrive(g: THREE.Object3D) { g.traverse(o => { const m = o as THREE.Mesh; if (m.geometry && m.visible) { m.visible = false; line.push(m) } }) }
/** Shows the next parts: about 6,000 triangles or one painted sign a frame, more where frames are long. True when nobody waits any more. */
export function show(much = 1) {
  for (let room = 18000 * much; room > 0 && line.length;) { const o = line.shift()!, g = o.geometry, m = o.material as THREE.MeshStandardMaterial; o.visible = true; room -= (g.index?.count ?? g.attributes.position?.count ?? 0) + (m.map ? 9000 : 500) }
  return !line.length
}
