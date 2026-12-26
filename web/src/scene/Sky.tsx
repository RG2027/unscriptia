import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hour, useStore } from '../net'
import { uTime } from './geo'
import { wet as wetGround } from './Town'
import { aim } from '../camera/Rig'

// hour, top, horizon, sun colour, sun strength, sky fill, ground fill, fill strength
const KEYS: [number, string, string, string, number, string, string, number][] = [
  [0, '#161c3a', '#38406a', '#8fa6e0', .95, '#6474b4', '#4c4858', 1.6], [5, '#28305a', '#7a6a86', '#a9a8dc', .75, '#757ab2', '#544c5a', 1.5], [6.4, '#6f8fc0', '#f7c39c', '#ffc08c', 2.1, '#b4bbdc', '#8a7a6c', 1.35],
  [8.5, '#4f97d0', '#e9e6d4', '#fff0d8', 3.1, '#c3dbf5', '#a0927e', 1.85], [13, '#3f8ccc', '#d8e8ea', '#fff8ea', 3.3, '#c6e0fa', '#a59782', 1.95], [16.6, '#5b98cc', '#f8dcb2', '#ffe0b0', 3.3, '#c8d4ee', '#a28d74', 1.9],
  [18.3, '#5a6cae', '#fda36c', '#ffa566', 2.9, '#aea6d0', '#8a6c62', 1.45], [19.6, '#333a6c', '#b06d7a', '#b494c8', .95, '#8482b8', '#605066', 1.6], [21, '#1a2145', '#434a78', '#8fa6e0', .95, '#6676b6', '#4e4a5a', 1.6], [24, '#161c3a', '#38406a', '#8fa6e0', .95, '#6474b4', '#4c4858', 1.6]]
const A = new THREE.Color(), C = new THREE.Color(), GREY = new THREE.Color('#8d97a0')

export function Sky() {
  const { scene, gl, camera } = useThree(), domeRef = useRef<THREE.Mesh>(null!), weather = useStore(s => s.weather), level = useStore(s => s.level), sun = useRef<THREE.DirectionalLight>(null!), hemi = useRef<THREE.HemisphereLight>(null!), clouds = useRef<THREE.Group>(null!), rain = useRef<THREE.LineSegments>(null!), wet = useRef(0), grey = useRef(0)
  const dome = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() }, stars: { value: 0 }, uTime },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, glow; uniform float stars, uTime;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.54); }
      void main(){ vec3 n = normalize(d); vec3 c = mix(low, top, smoothstep(-.02, .36, n.y)); float s = max(0., dot(n, normalize(sun)));
        c += glow * (pow(s, 900.) * 3. + pow(s, 24.) * .32 + pow(s, 5.) * .12);
        vec3 q = n * 130., g = floor(q); float st = step(.988, h(g)) * 1.5 * smoothstep(.46, .1, length(q - g - .5)) * smoothstep(.05, .3, n.y); c += st * stars * (.55 + .45 * sin(uTime * 2. + h(g.zxy) * 30.));
        gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include') }), [])
  const rainGeo = useMemo(() => { const g = new THREE.BufferGeometry(), n = 1500, p = new Float32Array(n * 6), o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 60, y = Math.random() * 22, z = (Math.random() - .5) * 60; p.set([x, y, z, x + .02, y + .55, z], i * 6); o[i * 2] = o[i * 2 + 1] = y } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('o', new THREE.BufferAttribute(o, 1)); return g }, [])
  const rainMat = useMemo(() => { const m = new THREE.LineBasicMaterial({ color: '#dbe8ee', transparent: true, opacity: 0, depthWrite: false }); m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = 'uniform float uTime; attribute float o;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += mod(o - uTime * 17., 22.) - o;') }; return m }, [])
  const puffs = useMemo(() => Array.from({ length: 10 }, (_, i) => ({ x: -260 + i * 58, y: 92 + (i * 37) % 40, z: -240 + (i * 61) % 110, s: 9 + (i * 13) % 9 })), [])
  const cloudMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6e8', roughness: 1, fog: false, transparent: true, opacity: .92 }), [])
  const fog = useMemo(() => (scene.fog = new THREE.Fog('#fff', 90, 430)), [scene]), dir = useMemo(() => new THREE.Vector3(), [])
  const tick = useRef(0); useEffect(() => { gl.shadowMap.autoUpdate = level === 'high'; return () => { gl.shadowMap.autoUpdate = true } }, [level])
  useFrame((_, dt) => {
    // Shadows are redrawn every second frame, or every third on phones. Nobody sees it, and it saves a lot of work.
    if (++tick.current % (level === 'low' ? 3 : 2) === 0) gl.shadowMap.needsUpdate = true
    const h = hour(), i = KEYS.findIndex((k, n) => h >= k[0] && h <= KEYS[n + 1][0]), a = KEYS[i], b = KEYS[i + 1], f = (h - a[0]) / (b[0] - a[0]), mix = (n: 1 | 2 | 3 | 5 | 6) => A.set(a[n]).lerp(C.set(b[n]), f)
    grey.current += ((weather === 'rain' ? .8 : weather === 'cloudy' ? .34 : 0) - grey.current) * Math.min(1, dt * .4); wet.current += ((weather === 'rain' ? 1 : 0) - wet.current) * Math.min(1, dt * .5)
    const g = grey.current, light = Math.min(1, (a[4] + (b[4] - a[4]) * f) / 3), dull = GREY.clone().multiplyScalar((.25 + .75 * light) * (1 - .34 * wet.current)), day = h > 5.6 && h < 19.3
    dome.uniforms.top.value.copy(mix(1).lerp(dull, g)); dome.uniforms.low.value.copy(mix(2).lerp(dull, g * .9)); fog.color.copy(dome.uniforms.low.value); fog.near = 95 - g * 55; fog.far = 440 - g * 190; wetGround.value = wet.current
    const day01 = day ? (h - 5.6) / 13.7 : ((h < 12 ? h + 24 : h) - 19.3) / 10.3, ang = Math.PI * (day01 * .84 + .08); dir.set(Math.cos(ang) * .85, Math.sin(ang) * .82 + .12, .62 - .22 * Math.sin(ang)).normalize()
    dome.uniforms.sun.value.copy(dir); dome.uniforms.glow.value.copy(mix(3)).multiplyScalar((1 - g) * (day ? 1 : .35)); dome.uniforms.stars.value = (1 - light * 2.5 > 0 ? 1 - light * 2.5 : 0) * (1 - g)
    // The sunlight follows the camera, in steps of one shadow pixel so that shadows do not shimmer.
    const S = sun.current, step = 90 / (level === 'high' ? 2048 : 1024), tx = Math.round(aim.x / step) * step, tz = Math.round(aim.z / step) * step
    S.color.copy(mix(3)); S.intensity = (a[4] + (b[4] - a[4]) * f) * (1 - g * .72); S.position.set(tx + dir.x * 80, dir.y * 80, tz + dir.z * 80); S.target.position.set(tx, 0, tz); S.target.updateMatrixWorld()
    hemi.current.color.copy(mix(5)); hemi.current.groundColor.copy(mix(6)); hemi.current.intensity = (a[7] + (b[7] - a[7]) * f) * (1 + g * .25 + g * .8 * (1 - wet.current) - wet.current * .24) // thin clouds spread the light into the shade
    clouds.current.position.x = ((uTime.value * .55) % 60) - 30 + aim.x; domeRef.current.position.copy(camera.position); cloudMat.color.copy(mix(2)).lerp(C.set('#ffffff'), .6 * light).multiplyScalar(.5 + .5 * light); cloudMat.emissive.copy(cloudMat.color); cloudMat.emissiveIntensity = .5; rain.current.visible = wet.current > .02; rainMat.opacity = wet.current * .42; rain.current.position.set(aim.x, 0, aim.z); gl.toneMappingExposure = 1.06
  })
  return (
    <>
      <mesh ref={domeRef} material={dome} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[600, 32, 20]} /></mesh>
      <hemisphereLight ref={hemi} /><directionalLight ref={sun} castShadow={level !== 'low' || true} shadow-mapSize={level === 'high' ? [2048, 2048] : [1024, 1024]} shadow-bias={-.0008} shadow-normalBias={.11} shadow-radius={1.3} key={level}>
        <orthographicCamera attach="shadow-camera" args={[-46, 46, 46, -46, 1, 190]} />
      </directionalLight>
      <group ref={clouds}>{puffs.map((c, i) => <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>{[[0, 0, 0, 1], [1, -.1, .2, .75], [-1, -.12, 0, .7], [.4, .35, -.1, .7], [1.7, -.25, 0, .45]].map((p, j) => <mesh key={j} position={[p[0], p[1], p[2]]} scale={[p[3] * 1.2, p[3] * .7, p[3]]} material={cloudMat}><icosahedronGeometry args={[1, 3]} /></mesh>)}</group>)}</group>
      <lineSegments ref={rain} geometry={rainGeo} material={rainMat} frustumCulled={false} />
    </>
  )
}
