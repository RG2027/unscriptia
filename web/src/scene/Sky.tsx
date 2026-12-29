import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hour, rankOf, useStore } from '../net'
import { origin } from './bend'
import { uTime } from './geo'
import { MIRRORED, share, stage, uLight } from './light'
import { gate } from './gate'
import { DEEP, hazeOf } from './haze'
import { finer } from './real/photos'
import { Skies, skyOf } from './skies'
import { REACH } from './real/Real'
import { heard } from './heard'
import { murk, night, wet as wetGround } from './weather'
import { aim, lens } from '../camera/Rig'
import { aboard } from './aboard'
import { air } from './air'
import { opened } from './real/opened'
import { indoors, roomOf } from './rooms'

// hour, top, horizon, sun colour, sun strength, sky fill, ground fill, fill strength
const KEYS: [number, string, string, string, number, string, string, number][] = [
  [0, '#121a30', '#39435a', '#9db0d8', .95, '#6a7ea6', '#4f4b4c', 1.6], [5, '#28305a', '#7a6a86', '#a9a8dc', .75, '#757ab2', '#544c5a', 1.5], [6.4, '#6f8fc0', '#f7c39c', '#ffc08c', 2.1, '#b4bbdc', '#8a7a6c', 1.35],
  [8.5, '#4f97d0', '#e9e6d4', '#fff0d8', 3.1, '#c3dbf5', '#a0927e', 1.85], [13, '#3f8ccc', '#d8e8ea', '#fff8ea', 3.3, '#c6e0fa', '#a59782', 1.95], [16.6, '#5b98cc', '#f8dcb2', '#ffe0b0', 3.3, '#c8d4ee', '#a28d74', 1.9],
  [18.3, '#5f7db4', '#f8b183', '#ffb070', 2.9, '#aab0d0', '#8c7264', 1.5], [19.6, '#33436c', '#a8787a', '#b4a4c0', .95, '#828cae', '#62555c', 1.6], [21, '#151f38', '#454e66', '#9db0d8', .95, '#6c80a8', '#514c4e', 1.6], [24, '#121a30', '#39435a', '#9db0d8', .95, '#6a7ea6', '#4f4b4c', 1.6]]
const A = new THREE.Color(), C = new THREE.Color(), GREY = new THREE.Color('#8d97a0'), OPEN = new THREE.Color('#e9ebe8'), SIDE = new THREE.Vector3(), OVER = new THREE.Vector3(), WALL = new THREE.Color('#aebbc0')

/** The vehicle that the viewer rides in: no rain falls there. x, z, the way it points, and half its length, or -1. */
const uDry = { value: new THREE.Vector4(0, 0, 0, -1) }, uDryX = { value: 0 }
export function Sky() {
  const { scene, gl, camera } = useThree(), domeRef = useRef<THREE.Mesh>(null!), weather = useStore(s => s.weather), much = useStore(s => s.air?.much ?? 1), level = useStore(s => s.level), look = useStore(rankOf), fine = look === 'max' ? 4096 : look === 'high' ? 2048 : 1024, sun = useRef<THREE.DirectionalLight>(null!), hemi = useRef<THREE.HemisphereLight>(null!), rain = useRef<THREE.LineSegments>(null!), wet = useRef(0), grey = useRef(0)
  const dome = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() }, stars: { value: 0 }, grey: { value: 0 }, cloud: { value: new THREE.Color() }, uTime },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }', // behind everything, so that it is drawn last and only where the sky shows
    defines: { PUFFS: level === 'low' ? 3 : 5, MORE: level === 'low' ? '1.107' : '1.' }, fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, glow, cloud; uniform float stars, uTime, grey;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.54); }
      float g2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(vec3(i, 1.)), h(vec3(i + vec2(1., 0.), 1.)), f.x), mix(h(vec3(i + vec2(0., 1.), 1.)), h(vec3(i + 1., 1.)), f.x), f.y); }
      float puffs(vec2 p){ float a = 0., w = .5; for (int i = 0; i < PUFFS; i++) { a += w * g2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; w *= .5; } return a * MORE; }
      void main(){ vec3 n = normalize(d); vec3 c = mix(low, top, smoothstep(-.02, .36, n.y)); float s = max(0., dot(n, normalize(sun)));
        c += glow * (pow(s, 900.) * 3. + pow(s, 24.) * .32 + pow(s, 5.) * .12);
        vec3 q = n * 130., g = floor(q); float st = step(.988, h(g)) * 1.5 * smoothstep(.46, .1, length(q - g - .5)) * smoothstep(.05, .3, n.y); c += st * stars * (.55 + .45 * sin(uTime * 2. + h(g.zxy) * 30.));
        if (n.y > .015) { vec2 p = n.xz / (n.y + .14) * 1.15 + vec2(uTime * .006, uTime * .002); float f = puffs(p), at = mix(.53, .2, grey), m = smoothstep(at, at + .24, f) * smoothstep(.015, .17, n.y), dark = smoothstep(-.05, .16, puffs(p + normalize(sun.xz + .001) * .22) - f + (f - at) * .35); c = mix(c, cloud * mix(1.06, .7, dark) + glow * pow(s, 9.) * .35 * (1. - m * .5), m * .92); }
        gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include') }), [level === 'low'])
  const rainGeo = useMemo(() => { const g = new THREE.BufferGeometry(), n = { high: 5200, medium: 3600, low: 1500 }[level], p = new Float32Array(n * 6), o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 52, y = Math.random() * 22, z = (Math.random() - .5) * 52; p.set([x, y, z, x + .05, y + .5 + Math.random() * .4, z], i * 6); o[i * 2] = o[i * 2 + 1] = y } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('o', new THREE.BufferAttribute(o, 1)); return g }, [level])
  useEffect(() => () => rainGeo.dispose(), [rainGeo])
  const rainMat = useMemo(() => { const m = new THREE.LineBasicMaterial({ color: '#dbe8ee', transparent: true, opacity: 0, depthWrite: false }); m.onBeforeCompile = s => { share(s); s.uniforms.uTime = uTime; s.vertexShader = 'uniform float uTime; uniform vec4 uDry; uniform float uDryX; varying float vDry; attribute float o;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += mod(o - uTime * 17., 22.) - o; { vec2 d = (modelMatrix * vec4(transformed, 1.)).xz - uDry.xy; float c = cos(uDry.z), w = sin(uDry.z); vDry = abs(d.x * c - d.y * w) < uDryX && abs(d.x * w + d.y * c) < uDry.w ? 1. : 0.; }'); s.uniforms.uDry = uDry; s.uniforms.uDryX = uDryX; s.fragmentShader = 'varying float vDry;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (vDry > .5) discard;') }; return m }, [])
  const fog = useMemo(() => (scene.fog = new THREE.Fog('#fff', 90, 430)), [scene]), dir = useMemo(() => new THREE.Vector3(), []), goal = useMemo(() => new THREE.Object3D(), [])
  const mirror = useRef<{ tex: THREE.WebGLRenderTarget | null; at: number; age: number }>({ tex: null, at: 0, age: 0 }), pmrem = useMemo(() => new THREE.PMREMGenerator(gl), [gl]), ballGeo = useMemo(() => new THREE.SphereGeometry(600, 32, 20), []), floorGeo = useMemo(() => new THREE.CircleGeometry(640, 24).rotateX(-Math.PI / 2), []), floorMat = useMemo(() => new THREE.MeshBasicMaterial(), [])
  const skies = useMemo(() => new Skies(dome), [dome]); useEffect(() => () => skies.dispose(), [skies]); useEffect(() => finer(gl), [gl, level])
  useEffect(() => { const L = [sun.current, hemi.current, domeRef.current]; for (const o of L) o.layers.enable(MIRRORED); stage.sun = sun.current; return () => { stage.sun = null } }, [look])
  useEffect(() => () => { mirror.current.tex?.dispose(); mirror.current.tex = null; pmrem.dispose(); ballGeo.dispose(); floorGeo.dispose(); floorMat.dispose(); scene.environment = null }, [])
  const last = useRef(new THREE.Vector4(1e9)); useEffect(() => { gl.shadowMap.autoUpdate = false; return () => { gl.shadowMap.autoUpdate = true } }, [look])
  useFrame((_, dt) => {
    // Shadows are redrawn every second frame, or every third on phones. Nobody sees it, and it saves a lot of work.
    stage.fresh = ++stage.frame % (level === 'low' ? 3 : 2) === 0; if (stage.fresh || gate.shut || last.current.x !== origin.x || last.current.y !== origin.z || Math.hypot(last.current.z - aim.x, last.current.w - aim.z) > 8) { gl.shadowMap.needsUpdate = stage.fresh = true; last.current.set(origin.x, origin.z, aim.x, aim.z) }
    const h = hour(), i = KEYS.findIndex((k, n) => h >= k[0] && h <= KEYS[n + 1][0]), a = KEYS[i], b = KEYS[i + 1], f = (h - a[0]) / (b[0] - a[0]), mix = (n: 1 | 2 | 3 | 5 | 6) => A.set(a[n]).lerp(C.set(b[n]), f)
    grey.current += ((weather === 'rain' ? .8 : weather === 'fog' ? .3 + .35 * much : weather === 'cloudy' ? .34 : 0) - grey.current) * Math.min(1, dt * .4); wet.current += ((weather === 'rain' ? .5 + .5 * much : 0) - wet.current) * Math.min(1, dt * .5); murk.value += ((weather === 'fog' ? .3 + .7 * much : 0) - murk.value) * Math.min(1, dt * .4)
    const g = grey.current, light = Math.min(1, (a[4] + (b[4] - a[4]) * f) / 3), dull = GREY.clone().multiplyScalar((.25 + .75 * light) * (1 - .34 * wet.current)), day = h > 5.6 && h < 19.3
    dome.uniforms.top.value.copy(mix(1).lerp(dull, g).lerp(C.copy(dull).lerp(OPEN, .45 * light), murk.value * .8)); dome.uniforms.low.value.copy(mix(2).lerp(dull, g * .9)); fog.color.copy(dome.uniforms.low.value); /* up in an aircraft one sees much farther */ const far = Math.max(REACH[level] * (.55 + .45 * Math.min(1, lens.far / 90)), 4100 * THREE.MathUtils.smoothstep(air.high, 10, 170)); fog.near = far * (.48 - g * .24) * (1 - murk.value * .85); fog.far = far * (1.02 - g * .3) * (1 - murk.value * .5); wetGround.value = wet.current
    // Lightning brightens the clouds and, for a moment, the street.
    const flash = heard.flash; if (flash > .01) { dome.uniforms.top.value.lerp(C.set('#c9d4ff'), flash * .5); dome.uniforms.low.value.lerp(C.set('#e4e9ff'), flash * .55) }
    const day01 = day ? (h - 5.6) / 13.7 : ((h < 12 ? h + 24 : h) - 19.3) / 10.3, ang = Math.PI * (day01 * .84 + .08); dir.set(Math.cos(ang) * .85, Math.sin(ang) * .82 + .12, .62 - .22 * Math.sin(ang)).normalize(); const open = !!indoors.on && opened.on, room = !!indoors.on && !open; if (room) dir.set(.36, .86, .37).normalize() // in a room the light comes from its lamps, high above
    dome.uniforms.sun.value.copy(dir); dome.uniforms.glow.value.copy(mix(3)).multiplyScalar((1 - g) * (day ? 1 : .35)); dome.uniforms.stars.value = (1 - light * 2.5 > 0 ? 1 - light * 2.5 : 0) * (1 - g)
    // The sunlight follows the camera, in steps of one shadow pixel as the sun sees it, so that shadows do not shimmer.
    const S = sun.current, step = 92 / fine, side = SIDE.set(dir.z, 0, -dir.x).normalize(), up = OVER.copy(dir).cross(side), a1 = aim.x * side.x + aim.z * side.z, b1 = aim.x * up.x + aim.z * up.z, a2 = Math.round(a1 / step) * step - a1, b2 = Math.round(b1 / step) * step - b1, tx = aim.x + side.x * a2 + up.x * b2, ty = up.y * b2, tz = aim.z + side.z * a2 + up.z * b2
    S.color.copy(mix(3)); S.intensity = (a[4] + (b[4] - a[4]) * f) * (1 - g * .72) * (1 - murk.value * .45); S.position.set(tx + dir.x * 80, ty + dir.y * 80, tz + dir.z * 80); S.target = goal; goal.position.set(tx, ty, tz)
    hemi.current.color.copy(mix(5)); hemi.current.groundColor.copy(mix(6)); hemi.current.intensity = (a[7] + (b[7] - a[7]) * f) * (1 + g * .25 + g * .8 * (1 - wet.current) - wet.current * .24) * (1 + night() * .85) * (1 + flash * 1.3) // a city of this size is never quite dark; and thin clouds spread the light into the shade
    domeRef.current.position.copy(camera.position); dome.uniforms.grey.value = g; dome.uniforms.cloud.value.copy(mix(2)).lerp(C.set('#ffffff'), .6 * light).lerp(dull, g * .8).multiplyScalar(.42 + .58 * light)
    domeRef.current.visible = !room; if (room !== !!scene.background) scene.background = room ? WALL : null
    const late = room && (h >= 22.5 || h < ({ mall: 10.4, hall: 5.4, home: 5.8 }[roomOf(indoors.on)?.kind ?? 'home'])) ? .5 : 1 // only a few lamps are on at night
    if (room) { S.color.set('#fff7ea'); S.intensity = 1.55 * late; hemi.current.color.set('#ffffff'); hemi.current.groundColor.set('#cdc4ba'); hemi.current.intensity = 1.9 * late; fog.near = 5e3; fog.far = 6e3 }
    // The sky as a mirror: windows, cars and wet roads show it. It is taken again only when the light has changed.
    mirror.current.age += dt; const M = mirror.current, now = h * 3 + g * 6 + murk.value * 2; if (level === 'low') { if (scene.environment) scene.environment = null } else { const real = skies.want(skyOf(h, g)); if (((!M.tex || Math.abs(now - M.at) > .5) && (!M.tex || M.age > 3)) || (skies.moving && M.age > 1)) { skies.step(); M.at = now; M.age = 0; const world = new THREE.Scene(), ball = new THREE.Mesh(ballGeo, real ? skies.mat : dome), floor = new THREE.Mesh(floorGeo, floorMat); floorMat.color.copy(hemi.current.groundColor).multiplyScalar(.55 * (.25 + .75 * light)); floor.position.y = -6; world.add(ball, floor); const next = pmrem.fromScene(world, .02, .1, 700); M.tex?.dispose(); M.tex = next } scene.environment = M.tex!.texture; scene.environmentIntensity = room ? .22 : 1; if (!room) hemi.current.intensity *= .72 }
    // What the effects read, and the low haze of the plainer levels: there it is a part of the ordinary fog.
    stage.dir.copy(dir); stage.glow.copy(S.color).multiplyScalar(S.intensity); stage.sky.copy(dome.uniforms.low.value); stage.grey = g; uLight.uHaze.value.set(level === 'high' || room ? 0 : Math.max(0, hazeOf(h, wet.current, g) - .05) * .0032 / (1 + Math.max(0, camera.position.y) / DEEP), 1 / DEEP, 0, 0)
    rain.current.visible = wet.current > .02 && !room && !open; { const k = open ? 1 - Math.min(1, S.intensity * light / 2.4) * (1 - g * .6) : 0; uLight.uRoom.value.set(open ? .56 + .34 * k : 1, k * .5) } /* the lamps of an open house, as much as the day leaves them to do */ { const a = aboard.on && aboard.at; uDry.value.set(a ? a.x - origin.x : 0, a ? a.z - origin.z : 0, a ? a.turn : 0, a ? aboard.on!.half[1] : -1); uDryX.value = a ? aboard.on!.half[0] + .13 : 0 } rainMat.opacity = wet.current * .42; { const k = Math.min(1, 20 / Math.max(1, camera.position.distanceTo(aim))), c = camera.position; rain.current.position.set(c.x + (aim.x - c.x) * k, Math.max(0, c.y + (aim.y - c.y) * k - 11), c.z + (aim.z - c.z) * k) } // the rain falls right before the viewer, also high up
    gl.toneMappingExposure = 1.06
  })
  return (
    <>
      <mesh ref={domeRef} material={dome} renderOrder={30} frustumCulled={false}><sphereGeometry args={[600, 32, 20]} /></mesh>
      <primitive object={goal} /><hemisphereLight ref={hemi} /><directionalLight ref={sun} castShadow={look !== 'ultra'} shadow-mapSize={[fine, fine]} shadow-bias={-.0008} shadow-normalBias={.11} shadow-radius={1.3} key={look}>
        <orthographicCamera attach="shadow-camera" args={[-46, 46, 46, -46, 1, 190]} />
      </directionalLight>
      <lineSegments ref={rain} geometry={rainGeo} material={rainMat} frustumCulled={false} />
    </>
  )
}
