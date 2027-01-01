import { Component, useEffect, useState, type ReactNode } from 'react'
import { leave } from '../arrive'
import { openLight, works } from '../view'
import { Made } from './ui'

// The city needs WebGL 2. Where a browser has none, or loses it on the way, visitors read why, and never see an empty page.
/** What to do where a browser could show 3D but does not. */
export const SWITCH_ON = 'Already in a current Chrome, Edge, Firefox or Safari? Then 3D may be switched off: turn on “graphics acceleration” or “hardware acceleration” in the settings of the browser, and start it again.'

function Message({ lost }: { lost: boolean }) {
  const [copied, setCopied] = useState(false); useEffect(leave, [])
  const copy = async () => { try { await navigator.clipboard.writeText('https://unscriptia.com/'); setCopied(true) } catch { setCopied(false) } }
  return <main className="no3d" role="alert"><div>
    <h1>Unscriptia</h1>
    <h2>{lost ? 'The 3D picture stopped' : 'This browser cannot show 3D'}</h2>
    {lost ? <p>The graphics part of this device was needed elsewhere or took too long. The city itself goes on. Load the page again to come back.</p>
      : <p>Unscriptia is a live 3D Mumbai, and it needs a browser with WebGL 2. Please open it in a current Chrome, Edge, Firefox or Safari on a phone or computer.</p>}
    {!lost && <p>{SWITCH_ON}</p>}
    <p>The light version shows the same living city as a flat map, and works on every device.</p>
    <img src="/share.jpg" width="1200" height="630" alt="A railway station in the 3D Mumbai of Unscriptia at sunset, with two local trains and people on the square" />
    <p className="row"><button className="main" onClick={() => location.reload()}>{lost ? 'Load the city again' : 'Try again'}</button><button className="soft" onClick={openLight}>Open the light version</button>{!lost && <button className="soft" onClick={copy}>{copied ? 'Address copied' : 'Copy the address'}</button>}</p>
    <Made />
  </div></main>
}
class Catch extends Component<{ children: ReactNode; failed: () => void }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error('The 3D view stopped:', e); this.props.failed() }
  render() { return this.state.bad ? null : this.props.children }
}
/** Shows its children where 3D works, and says what to do where it does not. */
export function Needs3d({ children }: { children: ReactNode }) {
  const [state, set] = useState<'fine' | 'none' | 'lost'>(() => (works() ? 'fine' : 'none'))
  useEffect(() => {
    if (state === 'none') return
    // A lost picture often comes back by itself, for example after the laptop wakes up. Only if it does not, the message shows.
    let timer = 0; const ours = (e: Event) => (e.target as HTMLElement).closest?.('.world')
    const lost = (e: Event) => { if (!ours(e)) return; e.preventDefault(); clearTimeout(timer); timer = window.setTimeout(() => set('lost'), 4000) }, back = (e: Event) => { if (!ours(e)) return; clearTimeout(timer); set('fine') }
    addEventListener('webglcontextlost', lost, true); addEventListener('webglcontextrestored', back, true)
    return () => { clearTimeout(timer); removeEventListener('webglcontextlost', lost, true); removeEventListener('webglcontextrestored', back, true) }
  }, [state === 'none'])
  return state === 'none' ? <Message lost={false} /> : <><Catch failed={() => set(works() ? 'lost' : 'none')}>{children}</Catch>{state === 'lost' && <Message lost />}</>
}
