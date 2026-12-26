// All looks side by side without a server: node .cache/sheet-c.mjs <set>
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright-core')
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage(), errs = []
p.on('pageerror', e => errs.push(String(e).slice(0, 500))); p.on('console', m => ['error', 'warning'].includes(m.type()) && errs.push(m.text().slice(0, 900)))
await p.route('**/blank-c', r => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' })); await p.goto('http://localhost:5184/blank-c')
const base = { height: 1, build: 1, skin: '#a8714b', hair: 'short', hairColor: '#1c1512', beard: 'none', eyes: '#3a2a20', eyeSize: 1, nose: 1, face: 1, brow: .05, cheeks: false, freckles: false, glasses: false, top: 'shirt', topColor: '#2f7f94', accent: '#e8ae3c', bottomColor: '#2f4a74', bottom: 'trousers', shoes: '#3c2a20', hat: 'none', extra: 'none' }
const H = ['short', 'sidepart', 'bob', 'long', 'wavy', 'bun', 'topknot', 'ponytail', 'braids', 'curly', 'afro', 'bald'], sk = ['#a8714b', '#7a4a2e', '#c98f62', '#e0b088']
const sets = {
  one: { cols: 4, rows: 2, zoom: 'face', list: [[{}, 0], [{}, .7], [{}, 1.57], [{}, 0, 'talk'], [{ hair: 'long', top: 'dress', skin: sk[2] }, 0], [{ hair: 'sidepart', beard: 'full', skin: sk[1], nose: 1.4 }, .5], [{ hair: 'bun', hairColor: '#c9c4bb', top: 'saree', glasses: true }, .4], [{ beard: 'moustache', skin: sk[3], hair: 'curly' }, .3, 'blink']] },
  hair: { cols: 6, rows: 4, zoom: 'head', list: H.flatMap((h, i) => [[{ hair: h, skin: sk[i % 4], top: i > 1 && i < 9 ? 'dress' : 'shirt', eyeSize: .85 + i * .03, nose: .7 + i * .06, face: .92 + i * .016 }, .45]]).concat(H.map((h, i) => [{ hair: h, skin: sk[i % 4], hairColor: i % 3 ? '#1c1512' : '#5a3a22' }, i % 2 ? 2.5 : 1.57])) },
  hats: { cols: 6, rows: 4, zoom: 'head', list: ['straw', 'bowler', 'bucket', 'beanie', 'beret', 'flatcap', 'topi', 'headscarf', 'turban', 'chef'].flatMap((h, i) => [[{ hat: h, hair: H[i], beard: i === 8 ? 'full' : 'none' }, .5], [{ hat: h, hair: H[(i + 5) % 12] }, 1.9]]).concat([[{ hat: 'topi', hair: 'afro' }, .5], [{ hat: 'straw', hair: 'curly' }, .5], [{ hat: 'headscarf', hair: 'long' }, .5], [{ beard: 'stubble' }, .5]]) },
  body: { cols: 6, rows: 2, zoom: 'body', list: [[{ extra: 'backpack', top: 'sweater' }, 0], [{ extra: 'backpack' }, .7], [{ extra: 'backpack' }, 2.6], [{ topColor: '#c8432f' }, .3], [{ top: 'kurta' }, .3], [{ top: 'saree', bottom: 'skirt', hair: 'bun' }, .4], [{ top: 'vest' }, .3], [{ top: 'jacket' }, .4], [{ top: 'overalls' }, .4], [{ top: 'poncho', bottom: 'shorts' }, .3], [{ top: 'dress', bottom: 'skirt', hair: 'braids', extra: 'backpack' }, .3], [{ top: 'coat', extra: 'satchel', topColor: '#f3e8d2' }, .3]] },
  pose: { cols: 6, rows: 2, zoom: 'body', list: [[{ extra: 'backpack' }, .7, 'walk'], [{ hair: 'long', top: 'dress' }, 1.57, 'walk'], [{ top: 'kurta', beard: 'full' }, 2.4, 'walk'], [{ hair: 'braids', top: 'vest' }, .3, 'walk'], [{ top: 'jacket' }, .6, 'sit'], [{ top: 'saree', hair: 'bun' }, .6, 'sit'], [{ extra: 'apron', hat: 'chef' }, 1.57, 'sit'], [{ extra: 'scarf' }, .5, 'sit'], [{ extra: 'basket' }, .5], [{ extra: 'flower', top: 'dress' }, .2], [{ extra: 'bowtie', build: 1.18 }, .2], [{ extra: 'backpack', build: .86 }, .2, 'sit']] },
}
for (const name of process.argv.slice(2)) {
  const set = sets[name], tris = await p.evaluate(async ([set, base]) => {
    const src = await (await fetch('/src/scene/character.ts')).text(), THREE = await import(src.match(/from "([^"]*deps\/three\.js[^"]*)"/)[1]), { Figure } = await import('/src/scene/character.ts')
    document.body.innerHTML = ''; const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(1500, 1000); gl.shadowMap.enabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(gl.domElement); gl.setScissorTest(true)
    const w = 1500 / set.cols, h = 1000 / set.rows, out = []
    set.list.forEach(([l, turn, pose], i) => {
      const s = new THREE.Scene(); s.background = new THREE.Color('#b9c4c8'); s.add(new THREE.HemisphereLight('#e5eef0', '#b08c66', 1.5)); const d = new THREE.DirectionalLight('#ffe6c0', 2.6); d.position.set(2.5, 4, 4); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -1.2, right: 1.2, top: 2, bottom: -1 }); d.shadow.normalBias = .02; s.add(d)
      const f = new Figure({ ...base, ...l }, { speed: 1.3, stride: 1, bounce: 1, sway: 1, arms: 1, lean: 0, phase: 0 }); if (pose === 'blink') f.blink = -.01
      const o = { kind: pose === 'walk' ? 'walk' : pose === 'talk' ? 'talk' : 'idle', pose: pose === 'sit' ? 'sit' : null, anim: null, speaking: pose === 'talk', mood: 'calm', walked: .35, speed: pose === 'walk' ? 1.3 : 0, t: .13, dt: .001, phase: 0 }; f.update(o); f.root.rotation.y = turn; s.add(f.root); out.push(Object.values(l).join('/') + ' ' + f.mesh.geometry.attributes.position.count / 3)
      const [y, r] = set.zoom === 'face' ? [1.565, .37] : set.zoom === 'head' ? [1.53, .56] : [.88, 1.95], c = new THREE.PerspectiveCamera(20, w / h, .1, 50); c.position.set(0, y + .03, r / 2 / Math.tan(Math.PI / 18)); c.lookAt(0, y, 0)
      const x = i % set.cols * w, yy = 1000 - (Math.floor(i / set.cols) + 1) * h; gl.setViewport(x, yy, w, h); gl.setScissor(x, yy, w, h); gl.render(s, c)
    }); return out
  }, [set, base]).catch(e => String(e))
  await p.screenshot({ path: `.cache/look2/c-${name}.png` }); console.log(name, tris)
}
console.log(errs); await b.close()
