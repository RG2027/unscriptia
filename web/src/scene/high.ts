import { groupPasses } from '@react-three/postprocessing'
import { N8AOPostPass } from 'n8ao'
import * as THREE from 'three'

// What only high quality needs comes in a file of its own: the other levels never load it.
export { Mirror } from './mirror'
export { Mist } from './mist'
export { Shade } from './shade'
/** Contact shadows, worked out for every fourth dot. Left to itself the package draws every see-through thing twice more in each frame, only to leave it out. Here whatever must stay clean, the speech bubbles, says so in the fourth number of the picture (People.tsx), and nothing is drawn again. */
export function corners(scene: THREE.Scene, camera: THREE.Camera) {
  const p = new N8AOPostPass(new THREE.Scene(), camera), make = p.configureEffectCompositer; p.autoDetectTransparency = false; p.scene = scene
  p.configureEffectCompositer = function (...a) { make.apply(this, a); const m = this.effectCompositerQuad.material as THREE.ShaderMaterial, from = 'finalAo = mix(finalAo, 1.0, fogFactor);'; if (!m.fragmentShader.includes(from)) throw new Error('shader piece corners'); m.fragmentShader = m.fragmentShader.replace(from, from + ' finalAo = mix(1.0, finalAo, clamp(sceneTexel.a, 0.0, 1.0));') }
  Object.assign(p.configuration, { halfRes: true, depthAwareUpsampling: true, aoRadius: 1.1, intensity: 2.1, distanceFalloff: .9, aoSamples: 8, denoiseSamples: 4, denoiseRadius: 12 }); p.configuration.color.set('#3a2430'); p.configureEffectCompositer(p.configuration.depthBufferType); groupPasses.add(p); return p
}
