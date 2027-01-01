import { useEffect, useMemo, useRef, useState } from 'react'
import { set, useStore } from '../net'
import { chance, type Self } from '../me'
import { HOUSES } from '../play/houses'
import { exam, useExam, useNow } from '../play/now'
import { about, DEGREES, EXAM, isTalk, passed, score, TALK, UNIVERSITY } from '../play/school'
import { rs } from '../rupees'
import { portrait } from '../scene/portrait'
import { Icon, Sheet } from './ui'

const NAMES = ['Mrs Deshpande', 'Mr Fernandes', 'Mrs Iyer', 'Mr Qureshi', 'Mrs Kamble', 'Mr Shetty', 'Mrs Batliwala', 'Mr Pawar'], HELLO = ['"Please sit down. Tell me first:"', '"Good. The next one:"', '"And what about this?"', '"Let us see:"', '"The last question:"']
/** Who asks: always the same person for a place and a trade, and in the great houses the owner himself for the two highest posts. */
function asks(what: string, at: string): { name: string; look: Self['look']; gait: Self['gait'] } {
  const house = HOUSES.find(q => q.name === at); if (house && /manager|director/.test(what)) return { name: house.owner, look: house.look, gait: { speed: 1.2, phase: 1 } as Self['gait'] }
  let n = 7; for (const c of what + at) n = (n * 31 + c.charCodeAt(0)) % 9973; const k = n % NAMES.length, her = NAMES[k].startsWith('Mrs'); let s = n + 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 40; i++) { const who = chance(NAMES[k], r); if ((who.look.form === 'woman') === her && !['overalls', 'sweater'].includes(who.look.top)) return { ...who, name: NAMES[k] } } return { ...chance(NAMES[k], r), name: NAMES[k] }
}
function Face({ look, gait }: { look: Self['look']; gait: Self['gait'] }) {
  const [src, setSrc] = useState(''), key = JSON.stringify(look); useEffect(() => { let gone = false; void portrait(look as never, gait).then(c => { if (c && !gone) setSrc(c.toDataURL('image/jpeg', .88)) }); return () => { gone = true } }, [key])
  return <i className="face">{src && <img src={src} alt="" />}</i>
}
/** An interview or an exam: one question after the other, and at the end what came of it. */
export function ExamSheet() {
  const p = useExam(s => s.p), [shown, setShown] = useState(0), n = p?.said.length ?? 0, talk = !!p && isTalk(p), who = useMemo(() => p && talk ? asks(about(p), p.at) : null, [p?.what, p?.at])
  useEffect(() => () => exam.close(), []); useEffect(() => { if (!p) set({ dialog: null }) }, [!p]); if (!p) return null
  const k = about(p), over = shown >= p.list.length, q = p.list[shown], answered = n > shown, d = DEGREES[k], title = talk ? `Interview: ${k}` : d.name
  if (over) { const ok = passed(p), say = `${score(p)} of ${p.list.length} right`
    return <Sheet title={title}>{who && <div className="asks"><Face look={who.look} gait={who.gait} /><p><b>{who.name}</b>{p.at && <small>{p.at}</small>}{ok ? '"Welcome. You can begin at once."' : '"Thank you for coming. Read a little, and try it again."'}</p></div>}
      <p className="outcome"><Icon n={ok ? 'badge' : 'again'} s={22} /> <b>{say}. {ok ? talk ? 'You have the job.' : 'You have passed.' : `${talk ? TALK.right : EXAM.right} were needed.`}</b></p>{ok && !talk && <Certificate d={k} save />}
      {!ok && <p className="hint">You can come again after {(talk ? TALK.again : EXAM.again) / 60} minutes of play. {talk ? 'It costs nothing.' : `The exam costs ${rs(d.fee)} each time.`}</p>}<div className="row"><button className="main" autoFocus onClick={() => set({ dialog: null })}>{ok && talk ? 'To work' : 'Good'}</button></div></Sheet> }
  return <Sheet title={title}>{who ? <div className="asks"><Face look={who.look} gait={who.gait} /><p><b>{who.name}</b>{p.at && <small>{p.at}</small>}{HELLO[Math.min(shown, HELLO.length - 1)]}</p></div> : <p className="hint">{UNIVERSITY}. {EXAM.right} of {EXAM.ask} answers have to be right, and nobody is in a hurry.</p>}
    <div className="steps" role="img" aria-label={`Question ${shown + 1} of ${p.list.length}`}>{p.list.map((x, i) => <i key={i} className={i < n ? p.said[i] === x.right ? 'yes' : 'no' : i === shown ? 'now' : ''} />)}</div>
    <h3 className="question" id="question">{q.ask}</h3><div className="answers" role="group" aria-labelledby="question">{q.say.map((s, i) => <button key={shown + s} className={answered ? i === q.right ? 'yes' : p.said[shown] === i ? 'no' : '' : ''} disabled={answered} onClick={() => exam.say(i)}><kbd>{'ABC'[i]}</kbd><span>{s}</span>{answered && i === q.right && <Icon n="badge" s={18} />}</button>)}</div>
    <div className="row" aria-live="polite">{answered ? <><button className="main" autoFocus onClick={() => setShown(shown + 1)}>{shown + 1 < p.list.length ? 'Next question' : 'See the result'}</button><p className="hint">{p.said[shown] === q.right ? 'Right.' : 'Not quite: the right one is marked.'}</p></> : <p className="hint">Question {shown + 1} of {p.list.length}</p>}</div></Sheet>
}
const W = 1000, H = 700
/** The certificate of a degree, drawn with his photograph in the gown. It says that it belongs to a game. */
export function Certificate({ d, save }: { d: string; save?: boolean }) {
  const self = useStore(s => s.self), ref = useRef<HTMLCanvasElement>(null), q = DEGREES[d], day = useNow(s => [...s.life.lines].reverse().find(l => l.text.startsWith(q.name + ': passed'))?.day ?? s.life.day)
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g || !self) return; let gone = false
    const draw = (face: HTMLCanvasElement | null) => {
      const serif = '"Young Serif", Georgia, serif', sans = '"Figtree Variable", sans-serif'; g.fillStyle = '#fdf6e6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#2f7f74'; g.lineWidth = 10; g.strokeRect(22, 22, W - 44, H - 44); g.lineWidth = 2; g.strokeStyle = '#c99a3a'; g.strokeRect(38, 38, W - 76, H - 76)
      for (const [x, y] of [[38, 38], [W - 38, 38], [38, H - 38], [W - 38, H - 38]]) { g.fillStyle = '#c99a3a'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill() }
      g.textAlign = 'center'; g.fillStyle = '#2b2f45'; const line = (t: string, y: number, font: string, size: number, color = '#2b2f45', most = 560) => { g.fillStyle = color; let s = size; do g.font = `${s}px ${font}`; while (g.measureText(t).width > most && --s > 14); g.fillText(t, 635, y) }
      line(UNIVERSITY, 132, serif, 42); line('certifies that', 196, sans, 24, '#6a6a78'); line(self.name, 268, serif, 58, '#2f7f74'); line('has passed the exam and is now', 324, sans, 24, '#6a6a78'); line(q.name, 388, serif, 44); line(q.short, 432, sans, 26, '#6a6a78'); line(`Day ${day}`, 540, sans, 25); g.strokeStyle = '#b9ad90'; g.beginPath(); g.moveTo(535, 556); g.lineTo(735, 556); g.stroke(); line('The Seven Islands', 586, sans, 19, '#6a6a78'); line('A certificate of a game. Not a real degree.', 636, sans, 19, '#8a5a3c')
      g.save(); g.beginPath(); g.roundRect(76, 120, 260, 330, 18); g.clip(); g.fillStyle = '#a9cfcb'; g.fillRect(76, 120, 260, 330); if (face) { const k = Math.max(260 / face.width, 330 / face.height); g.drawImage(face, 206 - face.width * k / 2, 285 - face.height * k / 2, face.width * k, face.height * k) } g.restore()
      g.fillStyle = '#c8432f'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(206, 540); g.lineTo(206 + s * 42, 630); g.lineTo(206 + s * 16, 622); g.lineTo(206, 640); g.fill() } g.fillStyle = '#c99a3a'; g.beginPath(); for (let i = 0; i < 40; i++) { const r = i % 2 ? 44 : 50, a = i / 40 * Math.PI * 2; g.lineTo(206 + Math.cos(a) * r, 530 + Math.sin(a) * r) } g.fill(); g.fillStyle = '#fdf6e6'; g.font = `22px ${serif}`; g.fillText(q.short, 206, 538)
    }
    draw(null); void portrait({ ...self.look, hat: self.look.hat === 'turban' || self.look.hat === 'headscarf' ? self.look.hat : 'mortarboard', hatColor: self.look.hat === 'turban' || self.look.hat === 'headscarf' ? self.look.hatColor : '#22232a', top: 'coat', topColor: '#22232a', accent: '#f3e8d2', extra: 'scarf', extraColor: '#c8432f' } as never, self.gait).then(f => { if (!gone) draw(f) }); return () => { gone = true }
  }, [d, self, day])
  const out = () => ref.current!.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'unscriptia-degree.png'; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 9000) }, 'image/png')
  return <><canvas ref={ref} width={W} height={H} className="citycard" role="img" aria-label={`${q.name} of ${self?.name}. A certificate of a game.`} />{save && <div className="row"><button className="soft" onClick={out}><Icon n="badge" s={17} /> Save the picture</button></div>}</>
}
