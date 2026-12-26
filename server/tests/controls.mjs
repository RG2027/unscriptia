// The camera controls with a real mouse, while the page keeps changing as it does in use.
// node server/tests/controls.mjs <url> <street|person|tour|quality|phone>
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core')
const [url, state] = process.argv.slice(2), phone = state === 'phone'
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } })
let bad = 0; const check = (name, ok, info) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', state, '-', name, info) }
p.on('pageerror', e => check('page error', false, String(e).slice(0, 200)))
await p.goto(url); await p.waitForFunction(() => window.town?.get().ready, null, { timeout: 40000 }); await p.waitForTimeout(1200)
const cam = () => p.evaluate(() => { const c = town.camera, d = c.getWorldDirection(c.position.clone()), s = town.get(), t = town.scene.__r3f.root.getState().controls.target; return { x: c.position.x, y: c.position.y, z: c.position.z, tx: t.x, tz: t.z, far: c.position.distanceTo(t), yaw: Math.atan2(d.x, d.z), pitch: d.y, sel: s.sel, follow: s.follow, tour: !!s.director } })
const turned = (a, c) => Math.abs(Math.atan2(Math.sin(c.yaw - a.yaw), Math.cos(c.yaw - a.yaw))) * 57.3, moved = (a, c) => Math.hypot(a.tx - c.tx, a.tz - c.tz), X = phone ? 195 : 560, Y = phone ? 300 : 330
let n = 0; const change = () => p.evaluate(v => town.set({ viewers: v }), ++n) // the page redraws in the middle of every drag
const drag = async (button, dx, dy) => { await p.mouse.move(X, Y); await p.mouse.down({ button }); for (let i = 1; i <= 12; i++) { await p.mouse.move(X + dx * i / 12, Y + dy * i / 12); if (i % 4 === 2) await change() } await p.mouse.up({ button }) }
const step = async f => { const a = await cam(); await f(); await p.waitForTimeout(700); return [a, await cam()] }
const wheel = async d => { await p.mouse.move(X, Y); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, d); await change() } }
const set = async round => {
  let [a, c] = await step(() => drag('right', 160, 30)); check(round + 'right drag turns', turned(a, c) > 12, turned(a, c).toFixed(0) + ' degrees');
  [a, c] = await step(() => p.keyboard.down('Shift').then(() => drag('left', -160, 0)).then(() => p.keyboard.up('Shift'))); check(round + 'shift + drag turns', turned(a, c) > 12, turned(a, c).toFixed(0) + ' degrees');
  [a, c] = await step(() => wheel(-120)); check(round + 'wheel zooms in', c.far < a.far * .92, `${a.far.toFixed(1)} > ${c.far.toFixed(1)}`);
  [a, c] = await step(() => wheel(120)); check(round + 'wheel zooms out', c.far > a.far * 1.08, `${a.far.toFixed(1)} > ${c.far.toFixed(1)}`);
  [a, c] = await step(() => drag('middle', 0, a.far > 60 ? -60 : 60)); check(round + 'middle drag zooms', Math.abs(c.far / a.far - 1) > .08, `${a.far.toFixed(1)} > ${c.far.toFixed(1)}`)
  const far = c.far;
  [a, c] = await step(() => drag('left', 180, 50)); check(round + 'left drag moves', moved(a, c) > far * .08, moved(a, c).toFixed(1) + ' m')
  check(round + 'and frees the camera', !c.follow, 'follow ' + c.follow); [a, c] = await step(async () => { }); check(round + 'then it stays there', moved(a, c) < .2 + c.far * .01 && turned(a, c) < 2, moved(a, c).toFixed(2) + ' m')
}
const person = async () => { await p.evaluate(() => { const a = [...town.world.agents.values()].find(a => town.seen.has(a.id) && a.act.kind !== 'sleep'); town.set({ sel: a.id, follow: true }) }); await p.waitForTimeout(3500) }
if (state === 'street') { await set('first '); await set('again ')
  let [a, c] = await step(async () => { await p.mouse.move(X, Y); await p.mouse.down(); await p.mouse.move(X + 60, Y); await p.evaluate(() => dispatchEvent(new Event('blur'))) }); [a, c] = await step(() => p.mouse.move(X + 200, Y + 60)); check('lets go when the window loses focus', moved(a, c) < .4, moved(a, c).toFixed(2) + ' m'); await p.mouse.up(); await set('after focus ') }
if (state === 'person') { await person(); await set('') ; await person(); const [a, c] = await step(() => wheel(-120)); check('zooming keeps following', c.follow, 'follow ' + c.follow) }
if (state === 'tour') for (const [k, f] of [['left', () => drag('left', 180, 50)], ['right', () => drag('right', 160, 30)], ['wheel', () => wheel(-120)]]) { await p.getByRole('button', { name: 'Show me around' }).click(); await p.waitForTimeout(2500); const [a, c] = await step(f); check(k + ' stops the tour', !c.tour, 'and moves'); check(k + ' steers at once', moved(a, c) > .5 || turned(a, c) > 5 || c.far < a.far * .95, `${moved(a, c).toFixed(1)} m, ${turned(a, c).toFixed(0)} degrees, ${a.far.toFixed(1)} > ${c.far.toFixed(1)}`); if (k === 'left') await set('') }
if (state === 'quality') { for (const q of ['Low', 'High', 'Medium']) { await p.getByRole('button', { name: 'Settings' }).click(); await p.getByRole('button', { name: new RegExp('^' + q) }).click(); await p.keyboard.press('Escape'); await p.waitForTimeout(700); if (q !== 'High') await set(q + ' '); } await p.locator('.stops .at').click(); await p.locator('.route button', { hasText: 'Juhu' }).click(); await p.waitForTimeout(400); const [a, c] = await step(() => drag('left', 120, 0)); check('a drag stops the flight', Math.abs(c.tx) < 460, 'at ' + c.tx.toFixed(0)); await set('Juhu ') }
if (phone) { const s = await p.context().newCDPSession(p), touch = (type, ...q) => s.send('Input.dispatchTouchEvent', { type, touchPoints: q.map(([x, y], id) => ({ x, y, id })) })
  const swipe = async at => { await touch('touchStart', ...at(0)); for (let i = 1; i <= 12; i++) { await touch('touchMove', ...at(i / 12)); if (i % 4 === 2) await change() } await touch('touchEnd') }
  for (const round of ['first ', 'again ', 'person ']) { if (round === 'person ') await person(); let [a, c] = await step(() => swipe(k => [[X - 30 - 70 * k, Y], [X + 30 + 70 * k, Y]])); check(round + 'two fingers apart zoom in', c.far < a.far * .92, `${a.far.toFixed(1)} > ${c.far.toFixed(1)}`);
    [a, c] = await step(() => swipe(k => [[X - 40 + 90 * k, Y], [X + 40 + 90 * k, Y]])); check(round + 'two fingers turn', turned(a, c) > 8, turned(a, c).toFixed(0) + ' degrees'); [a, c] = await step(() => swipe(k => [[X + 110 * k, Y + 40 * k]])); check(round + 'one finger moves', moved(a, c) > a.far * .04 && !c.follow, moved(a, c).toFixed(1) + ' m') } }
console.log(state, bad ? bad + ' FAILED' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0)
