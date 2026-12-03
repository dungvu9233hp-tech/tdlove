'use client'
import { useEffect, useRef, useState } from 'react'

// "2 phút thật": chụp camera SAU rồi tự đổi sang camera TRƯỚC chụp tiếp (trình duyệt điện thoại không mở được hai camera cùng lúc).
// Máy không có camera / từ chối quyền thì chọn hai ảnh bằng hộp chọn tệp (có gợi ý mở camera).
export type Shot = { back: Blob; front: Blob | null }
const MAX = 1440

async function grab(v: HTMLVideoElement, mirror: boolean): Promise<Blob> {
  const s = Math.min(1, MAX / Math.max(v.videoWidth, v.videoHeight))
  const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s)
  const g = c.getContext('2d')!
  if (mirror) { g.translate(c.width, 0); g.scale(-1, 1) }
  g.drawImage(v, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', .86))
}
async function shrink(f: File): Promise<Blob> {
  const img = await createImageBitmap(f); const s = Math.min(1, MAX / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', .86))
}

export default function RealCamera({ onShot, onClose }: { onShot: (s: Shot) => void; onClose: () => void }) {
  const vid = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null)
  const [face, setFace] = useState<'environment' | 'user'>('environment'); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [flash, setFlash] = useState(false)
  const [backBlob, setBackBlob] = useState<Blob | null>(null)
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null }
  const open = async (f: 'environment' | 'user') => {
    stop()
    if (!navigator.mediaDevices?.getUserMedia) { setErr('Trình duyệt này không mở được camera'); return false }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: f, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      stream.current = s; if (vid.current) { vid.current.srcObject = s; await vid.current.play().catch(() => { }) }
      setFace(f); return true
    } catch (e: any) { setErr(e?.name === 'NotAllowedError' ? 'Bạn chưa cho phép dùng camera. Bật quyền camera cho tdlove rồi thử lại, hoặc chọn ảnh bên dưới.' : 'Không mở được camera'); return false }
  }
  useEffect(() => { open('environment'); return stop }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { stop(); onClose() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])

  const shoot = async () => {
    const v = vid.current; if (!v || busy || !v.videoWidth) return
    setBusy(true); setFlash(true); setTimeout(() => setFlash(false), 180)
    const back = await grab(v, false)
    // đổi sang camera trước, chờ chút cho máy cân sáng rồi chụp tiếp
    const ok = await open('user')
    if (!ok) { stop(); onShot({ back, front: null }); return }
    await new Promise(r => setTimeout(r, 900))
    const front = vid.current && vid.current.videoWidth ? await grab(vid.current, true) : null
    setFlash(true); setTimeout(() => setFlash(false), 180)
    stop(); onShot({ back, front })
  }
  const pickBack = async (f?: File) => { if (f) setBackBlob(await shrink(f)) }
  const pickFront = async (f?: File) => { if (f && backBlob) onShot({ back: backBlob, front: await shrink(f) }) }

  return <div className="sv rc" role="dialog" aria-modal="true" aria-label="Chụp 2 phút thật">
    <div className="sv-top"><b className="sc-h">⏰ 2 phút thật</b><button className="sv-btn" onClick={() => { stop(); onClose() }} aria-label="Đóng">✕</button></div>
    {!err && <div className="rc-view">
      <video ref={vid} playsInline muted className={face === 'user' ? 'mirror' : ''} />
      {flash && <span className="rc-flash" aria-hidden="true" />}
      {busy && <span className="rc-msg">{face === 'user' ? 'Cười lên nào! 😄' : 'Đang chụp…'}</span>}
    </div>}
    {err && <div className="rc-fallback">
      <p>{err}</p>
      <label className="btn">{backBlob ? '✓ Đã chọn ảnh khung cảnh' : '1. Chụp khung cảnh (camera sau)'}<input type="file" accept="image/*" capture="environment" hidden onChange={e => pickBack(e.target.files?.[0])} /></label>
      <label className={`btn${backBlob ? '' : ' ghost'}`} aria-disabled={!backBlob}>2. Chụp mặt bạn (camera trước)<input type="file" accept="image/*" capture="user" hidden disabled={!backBlob} onChange={e => pickFront(e.target.files?.[0])} /></label>
      {backBlob && <button className="pill" onClick={() => onShot({ back: backBlob, front: null })}>Đăng chỉ ảnh khung cảnh</button>}
    </div>}
    {!err && <div className="sv-bot rc-bot">
      <button className="rc-shutter" onClick={shoot} disabled={busy} aria-label="Chụp (camera sau rồi camera trước)" />
      <span className="rc-tip">Chụp một lần: máy chụp khung cảnh rồi tự quay sang chụp bạn</span>
    </div>}
  </div>
}
