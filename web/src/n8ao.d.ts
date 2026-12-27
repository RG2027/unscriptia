declare module 'n8ao' {
  import type { Pass } from 'postprocessing'
  import type { Camera, Color, Material, Scene } from 'three'
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number)
    override scene: Scene; autoDetectTransparency: boolean; effectCompositerQuad: { material: Material }; configureEffectCompositer(depth?: number, flat?: boolean): void
    configuration: { halfRes: boolean; depthAwareUpsampling: boolean; aoRadius: number; intensity: number; distanceFalloff: number; aoSamples: number; denoiseSamples: number; denoiseRadius: number; depthBufferType: number; color: Color }
  }
}
