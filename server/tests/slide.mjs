// The sheets of a phone (web/src/panels/slide.tsx), pulled by a finger, without a page: python -m pytest runs it.
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'slide-')), src = f => fs.readFileSync(`${web}/src/${f}`, 'utf8')
// The page thinks it is a phone exactly where the style sheet draws one.
const slim = src('net.ts').match(/const slim = matchMedia\('([^']+)'\)/)[1]
for (const f of ['styles.css', 'light/light.css']) { const s = src(f); assert(s.includes(`@media ${slim} {`), `${f} and net.ts agree on what a phone is`); for (const q of s.match(/@media[^{]+/g)) assert(!/\(max-width: 760px\)/.test(q) || q.trim() === `@media ${slim}`, `${f}: "${q.trim()}" forgets phones that lie on their side`) }
assert(!/innerWidth\s*[<>]=?\s*7\d\d|size\.width\s*[<>]=?\s*7\d\d/.test(src('camera/Rig.tsx') + src('find/nav.ts') + src('scene/People.tsx')), 'one place says what a phone is')
/** Something that can be pressed and pulled: only what grab() asks for. */
class Fake extends EventTarget {
  constructor(name, up, more = {}) { super(); this.name = name.split(' '); this.up = up; this.names = new Set(); this.classList = { add: n => this.names.add(n), remove: n => this.names.delete(n), contains: n => this.names.has(n) }; Object.assign(this, { scrollTop: 0, scrollHeight: 900, clientHeight: 200, capture: null }, more) }
  closest(sel) { const want = sel.split(',').map(s => s.trim()); for (let e = this; e; e = e.up) if (want.some(w => e.name.includes(w))) return e; return null }
  setPointerCapture(id) { this.capture = id }
}
try {
  globalThis.document = { documentElement: { clientHeight: 800, style: { setProperty() {} } } }; globalThis.window = globalThis; globalThis.slim = true
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href)
  await build({ input: web + '/src/panels/slide.tsx', output: { file: out + '/s.mjs', format: 'esm' }, logLevel: 'silent', external: [], plugins: [{ name: 'net', resolveId: q => q === '../net' ? '\0net' : /^react/.test(q) ? '\0react' : null, load: q => q === '\0net' ? 'export const small = () => globalThis.slim' : q === '\0react' ? 'const f = () => {}; export const useEffect = f, useLayoutEffect = f, useRef = f, useState = f, jsx = f, jsxs = f' : null }] })
  const { grab } = await import(pathToFileURL(out + '/s.mjs').href)
  const panel = new Fake('.panel'), head = new Fake('header', panel), grip = new Fake('.grip', panel), body = new Fake('.body', panel), button = new Fake('button', head), field = new Fake('input', head), chips = new Fake('p', body)
  let high = 400, log = [], tall = false; const wait = ms => new Promise(r => setTimeout(r, ms))
  const off = grab(panel, { high: () => high, grows: () => !tall, move: h => { high = h; log.push(['move', h]) }, drop: (h, from, v) => log.push(['drop', h, from, v]), tap: () => log.push(['tap']) })
  const send = (type, target, y, more = {}) => { const e = new Event(type, { cancelable: true }); Object.defineProperty(e, 'target', { value: target }); Object.assign(e, { pointerId: 1, button: 0, clientX: more.x ?? 100, clientY: y, touches: more.touches ?? [{ clientX: more.x ?? 100, clientY: y, identifier: 1 }] }, more); panel.dispatchEvent(e); return e.defaultPrevented }
  const last = () => log[log.length - 1]
  // By its head: up, and it follows the finger.
  send('pointerdown', head, 400); send('pointermove', head, 397); assert.equal(log.length, 0, 'a finger that trembles moves nothing'); send('pointermove', head, 390); send('pointermove', head, 300); assert.deepEqual(last(), ['move', 494]); assert(panel.names.has('held') && panel.capture === 1); send('pointerup', head, 300)
  assert.equal(last()[0], 'drop'); assert.equal(last()[1], 494); assert(last()[3] > 0, 'it knows that it was thrown upwards'); assert(!panel.names.has('held'))
  // A pull that began on a button is no press of it; a press without a pull is.
  await wait(70); high = 400; send('pointerdown', button, 400); send('pointermove', button, 440); send('pointermove', button, 480); send('pointerup', button, 480); assert(send('click', button, 480), 'the pull presses nothing'); await wait(70); send('pointerdown', button, 400); send('pointerup', button, 401); assert(!send('click', button, 401))
  log = []; send('pointerdown', head, 400); send('pointerup', head, 400); assert.deepEqual(log, [['tap']], 'a tap on the name'); log = []; send('pointerdown', field, 400); send('pointermove', field, 300); send('pointerup', field, 300); assert.equal(log.length, 0, 'a field keeps its finger')
  await wait(70); high = 400; send('pointerdown', head, 300); send('pointermove', head, 620); assert.deepEqual(last(), ['move', 86], 'a pull that comes in one step counts in full'); send('pointerup', head, 620); assert.equal(last()[0], 'drop')
  // By its content: that scrolls by itself, and moves the sheet only where it cannot.
  high = 400; log = []; body.scrollTop = 60; send('touchstart', body, 400); assert(!send('touchmove', body, 450) && !send('touchmove', body, 480), 'further down in a list a pull scrolls the list'); send('touchend', body, 480); assert.equal(log.length, 0)
  body.scrollTop = 0; send('touchstart', body, 400); assert(!send('touchmove', body, 380) && !send('touchmove', body, 300), 'a push upwards scrolls'); send('touchend', body, 300); assert.equal(log.length, 0)
  send('touchstart', body, 400); assert(send('touchmove', body, 410)); assert(send('touchmove', body, 460), 'at the top a pull takes the sheet along'); assert.deepEqual(last(), ['move', 346]); send('touchend', body, 460); assert.equal(last()[0], 'drop')
  log = []; high = 400; body.scrollHeight = 180; send('touchstart', body, 400); assert(send('touchmove', body, 380), 'a short page makes the sheet bigger'); send('touchend', body, 380); tall = true; log = []; send('touchstart', body, 400); assert(!send('touchmove', body, 380)); send('touchend', body, 380); assert.equal(log.length, 0, 'and not bigger than big')
  send('touchstart', chips, 400); assert(!send('touchmove', chips, 404, { x: 160 }) && !send('touchmove', chips, 440, { x: 170 }), 'sideways belongs to the row of buttons'); send('touchend', chips, 440); assert.equal(log.length, 0)
  // Two fingers, a wide screen, and an end.
  send('touchstart', body, 400); send('touchstart', body, 400, { touches: [{}, {}] }); assert(!send('touchmove', body, 460)); globalThis.slim = false; send('pointerdown', head, 400); send('pointermove', head, 300); send('pointerup', head, 300); assert.equal(log.length, 0, 'at the side of a wide screen nothing moves'); globalThis.slim = true; off(); send('pointerdown', head, 400); send('pointermove', head, 300); assert.equal(log.length, 0)
  console.log('ok')
} finally { fs.rmSync(out, { recursive: true, force: true }) }
