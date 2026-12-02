'use client'
import { useEffect, useRef, useState } from 'react'

// NEW-08: thư tay: viết/vẽ bằng ngón tay trên tờ giấy có dòng kẻ, gửi qua Chat dưới dạng ảnh có phong bì.
// Ảnh xuất ra 1080×1350 (giấy + nét), không lưu nét vẽ ở đâu khác.
export const LETTER_MARK = '💌 Thư tay'
const W = 1080, H = 1350, LINE = 72
const INKS = ['#4A1D35', '#C93C77', '#2B5DA8', '#2F8A5B']
type Pt = [number, number]; type Stroke = { c: string; w: number; pts: Pt[] }

function paper(g: CanvasRenderingContext2D) {
  g.fillStyle = '#FFFBF2'; g.fillRect(0, 0, W, H)
  g.strokeStyle = 'rgba(201,60,119,.22)'; g.lineWidth = 2
  for (let y = 180; y < H - 60; y += LINE) { g.beginPath(); g.moveTo(70, y); g.lineTo(W - 70, y); g.stroke() }
  g.strokeStyle = 'rgba(201,60,119,.35)'; g.beginPath(); g.moveTo(130, 60); g.lineTo(130, H - 60); g.stroke()
}
function draw(g: CanvasRenderingContext2D, s: Stroke) {
  g.strokeStyle = s.c; g.lineWidth = s.w; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); s.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y))
  if (s.pts.length === 1) g.lineTo(s.pts[0][0] + .1, s.pts[0][1])
  g.stroke()
}

export default function HandLetter({ to, onSend, onClose }: { to: string; onSend: (f: File) => Promise<void>; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([]); const [ink, setInk] = useState(INKS[0]); const [size, setSize] = useState(7); const [busy, setBusy] = useState(false)
  const cur = useRef<Stroke | null>(null)
  const redraw = (list: Stroke[]) => { const g = cv.current?.getContext('2d'); if (!g) return; paper(g); list.forEach(s => draw(g, s)) }
  useEffect(() => { redraw(strokes) }, [strokes])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const at = (e: React.PointerEvent): Pt => { const r = cv.current!.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height] }
  const down = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); cur.current = { c: ink, w: size * (e.pressure && e.pointerType === 'pen' ? .6 + e.pressure : 1), pts: [at(e)] }; draw(cv.current!.getContext('2d')!, cur.current) }
  const move = (e: React.PointerEvent) => { const s = cur.current; if (!s) return; s.pts.push(at(e)); const g = cv.current!.getContext('2d')!; draw(g, { ...s, pts: s.pts.slice(-2) }) }
  const up = () => { if (cur.current) { const s = cur.current; cur.current = null; setStrokes(a => [...a, s]) } }
  const send = async () => {
    if (!strokes.length) return
    setBusy(true)
    const blob: Blob = await new Promise(r => cv.current!.toBlob(b => r(b!), 'image/jpeg', .9))
    await onSend(new File([blob], 'thu-tay.jpg', { type: 'image/jpeg' }))
    setBusy(false)
  }
  return <div className="ask-bg" onClick={onClose}>
    <div className="ask hl" role="dialog" aria-modal="true" aria-label={`Viết thư tay cho ${to}`} onClick={e => e.stopPropagation()}>
      <div className="more-h"><b>✍️ Thư tay cho {to}</b><button className="pill" onClick={onClose}>Đóng</button></div>
      <canvas ref={cv} width={W} height={H} className="hl-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Tờ giấy để viết bằng ngón tay" />
      <div className="hl-tools">
        {INKS.map(c => <button key={c} className={`hl-ink${ink === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setInk(c)} aria-label={`Màu mực ${c}`} aria-pressed={ink === c} />)}
        <button className={`pill${size === 4 ? ' on' : ''}`} onClick={() => setSize(4)} aria-pressed={size === 4}>Mảnh</button>
        <button className={`pill${size === 7 ? ' on' : ''}`} onClick={() => setSize(7)} aria-pressed={size === 7}>Vừa</button>
        <button className={`pill${size === 12 ? ' on' : ''}`} onClick={() => setSize(12)} aria-pressed={size === 12}>Đậm</button>
        <button className="pill" onClick={() => setStrokes(a => a.slice(0, -1))} disabled={!strokes.length}>↶ Hoàn tác</button>
        <button className="pill" onClick={() => setStrokes([])} disabled={!strokes.length}>Xóa hết</button>
      </div>
      <button className="btn" onClick={send} disabled={busy || !strokes.length}>{busy ? 'Đang gửi…' : 'Bỏ vào phong bì và gửi 💌'}</button>
    </div>
  </div>
}

// Tin nhắn thư tay trong Chat: phong bì, chạm để mở ra xem ảnh
export function LetterBubble({ url, mine }: { url?: string; mine: boolean }) {
  const [open, setOpen] = useState(false)
  if (!open) return <button className="hl-env" onClick={() => setOpen(true)} aria-label="Mở thư tay"><span aria-hidden="true">💌</span><b>{mine ? 'Thư tay bạn gửi' : 'Bạn có một lá thư tay'}</b><span className="s">Chạm để mở</span></button>
  return url ? <a href={url} target="_blank" rel="noreferrer"><img className="hl-img" src={url} alt="Thư tay" /></a> : <span className="s">Đang tải thư…</span>
}
