import { get, set, toast } from './net'
import { soundOut } from './sound'

/** Records the 3D view for ten seconds, in this browser only. Nothing is uploaded. */
export function recordClip(seconds = 10) {
  const canvas = document.querySelector('canvas')
  if (get().recording || !canvas) return
  // MP4 first: it plays on every phone.
  const loud = get().sound && !!soundOut, type = (loud ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/webm;codecs=vp9,opus', 'video/webm'] : ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm']).find(t => window.MediaRecorder?.isTypeSupported(t))
  if (!type || !canvas.captureStream) return toast('This browser cannot record clips.')
  const stream = canvas.captureStream(30); if (loud) soundOut!.stream.getAudioTracks().forEach(t => stream.addTrack(t))
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9_000_000 }), parts: Blob[] = []
  rec.ondataavailable = e => parts.push(e.data)
  rec.onstop = () => {
    stream.getVideoTracks().forEach(t => t.stop()); set({ recording: false })
    const kind = rec.mimeType || type, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: kind })); a.download = `unscriptia-${Date.now()}.${kind.includes('mp4') ? 'mp4' : 'webm'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Clip saved to your downloads.')
  }
  rec.start(); set({ recording: true }); setTimeout(() => rec.state !== 'inactive' && rec.stop(), seconds * 1000)
}
