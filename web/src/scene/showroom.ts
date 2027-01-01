import * as THREE from 'three'
import { fine, type Own } from '../play/wheel'
import { cabinMat, Shell } from './inside/shape'
import { mahal, vayu } from './luxury'
import { car, rickshaw, scooter } from './vehicles'

/** One vehicle alone, to be looked at before it is bought. */
export class Shown extends Shell {
  constructor(kind: Own, tone: string) {
    super(); const paint = cabinMat.clone(), f = fine(kind, tone); paint.onBeforeCompile = cabinMat.onBeforeCompile; if (kind !== 'auto') paint.color.set(tone); this.dead.push(() => paint.dispose())
    this.build(kind === 'scooter' ? scooter('none') : kind === 'auto' ? rickshaw(false, true) : f === 'vayu' ? vayu() : f === 'mahal' ? mahal() : car(), this.group, paint)
    const b = new THREE.Box3().setFromObject(this.group), s = b.getSize(new THREE.Vector3()), k = 2.5 / Math.max(s.z, s.y * 1.9); this.group.scale.setScalar(k); this.group.position.set(0, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k)
  }
}
