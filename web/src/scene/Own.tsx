import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import type { Group } from 'three'
import { useStore } from '../net'
import { useNow } from '../play/now'
import { wheel } from './drive'
import type { SmallInside } from './inside/small'
import type { Small } from './road'
import { indoors } from './rooms'

/** The vehicle that he has hired, while it stands somewhere and waits for him. */
export function Waiting() {
  const r = useNow(s => s.life.ride), l = useStore(s => s.layout), level = useStore(s => s.level), on = useStore(s => s.walk && !!s.self && !s.replay), [body, setBody] = useState<SmallInside | null>(null), root = useRef<Group>(null!), kind = r?.kind, tone = r?.tone
  useEffect(() => { if (!l || !kind || !on) return; let gone = false, b: SmallInside | null = null; void import('./inside/small').then(m => { if (!gone) setBody(b = new m.SmallInside(l, { seat: { kind: kind as Small, id: '', part: 0 } }, level, tone)) }); return () => { gone = true; setBody(null); b?.dispose() } }, [l, kind, tone, level, on])
  useFrame(({ camera }) => {
    if (!body || !root.current) return; const q = useNow.getState().life.ride; root.current.visible = !!q && !wheel.on && !indoors.on && Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < 300; if (!q || !root.current.visible) return
    body.update(0, 0, { x: q.x, z: q.z, y: .07, turn: q.turn, pitch: 0, roll: kind === 'scooter' ? .09 : 0, moving: 0 })
  })
  return body ? <group ref={root}><primitive object={body.group} /></group> : null
}
