'use client'
import { useEffect, useRef, useState } from 'react'
import { sb } from '@/lib/supabase'
import { sign, uploadBlob } from '@/lib/media'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { reloadHome, patchHome, type HomeData } from '@/lib/home'
import { toast } from '@/lib/toast'
import './pinboard.css'

// Bảng ghim (phase32.sql): một nét vẽ tay hoặc một mẩu giấy nhắn ghim ở Trang chủ, người kia mở app là thấy ngay (kiểu widget Locket).
// Ghim mới đè lên ghim cũ. Người kia thả ♥ được một lần.
type Pin = NonNullable<HomeData['pin']>
const INKS = ['#C93C77', '#4A1D35', '#2F6FD6', '#2F8A5B', '#F2A04E', '#8B5CF6']
const PAPERS = ['#FFF3A8', '#FFD3E3', '#D7F0FF', '#DDF3E6', '#F3E8FF']
const ago = (s: string) => { const m = Math.round((Date.now() - +new Date(s)) / 6e4); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước` }

function Composer({ onClose }: { onClose: () => void }) {
  const { me, space } = useApp()
  const [mode, setMode] = useState<'doodle' | 'note'>('doodle'); const [ink, setInk] = useState(INKS[0]); const [paper, setPaper] = useState(PAPERS[0])
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [dirty, setDirty] = useState(false)
  const cv = useRef<HTMLCanvasElement>(null), strokes = useRef<{ c: string; w: number; p: [number, number][] }[]>([]), cur = useRef<{ c: string; w: number; p: [number, number][] } | null>(null)
  const S = 600
  const redraw = () => {
    const c = cv.current; if (!c) return; const g = c.getContext('2d')!
    g.fillStyle = '#FFFDF7'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round'
    for (const s of [...strokes.current, ...(cur.current ? [cur.current] : [])]) {
      g.strokeStyle = s.c; g.lineWidth = s.w; g.beginPath()
      s.p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (s.p.length === 1) g.lineTo(s.p[0][0] + .1, s.p[0][1]); g.stroke()
    }
  }
  useEffect(() => { if (mode === 'doodle') redraw() }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const pt = (e: React.PointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [(e.clientX - r.left) * S / r.width, (e.clientY - r.top) * S / r.height] }
  const down = (e: React.PointerEvent) => { cv.current!.setPointerCapture(e.pointerId); cur.current = { c: ink, w: 9, p: [pt(e)] }; redraw() }
  const move = (e: React.PointerEvent) => { if (!cur.current) return; cur.current.p.push(pt(e)); redraw() }
  const up = () => { if (cur.current) { strokes.current.push(cur.current); cur.current = null; setDirty(true); redraw() } }
  const undo = () => { strokes.current.pop(); setDirty(strokes.current.length > 0); redraw() }

  const send = async () => {
    if (busy) return
    setBusy(true)
    try {
      let row: any
      if (mode === 'doodle') {
        if (!strokes.current.length) { toast('Vẽ gì đó trước đã nhé'); return }
        const b: Blob = await new Promise(r => cv.current!.toBlob(x => r(x!), 'image/png'))
        const path = `${space.id}/${me.id}/pins/${Date.now().toString(36)}.png`
        await uploadBlob(path, b, 'image/png')
        row = { space_id: space.id, kind: 'doodle', path, color: ink }
      } else {
        if (!text.trim()) { toast('Viết một dòng trước đã nhé'); return }
        row = { space_id: space.id, kind: 'note', body: text.trim(), color: paper }
      }
      const { error } = await sb.from('pins').insert(row)
      if (error) { if (row.path) sb.storage.from('media').remove([row.path]); throw error }
      notifyPartner('pin', mode === 'note' ? text.trim().slice(0, 80) : '')
      toast.ok('Đã ghim lên Trang chủ của hai đứa 📌'); reloadHome(me.id, true); onClose()
    } catch (e: any) { toast.err('Không ghim được: ' + (e?.message ?? e)) } finally { setBusy(false) }
  }

  return <div className="ask-bg" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="ask pin-comp" role="dialog" aria-modal="true" aria-label="Ghim lên Trang chủ">
      <div className="more-h"><b>📌 Ghim lên Trang chủ</b><button className="pill" onClick={onClose} aria-label="Đóng">✕</button></div>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={mode === 'doodle'} className={`pill${mode === 'doodle' ? ' on' : ''}`} onClick={() => setMode('doodle')}>✏️ Vẽ tay</button>
        <button role="tab" aria-selected={mode === 'note'} className={`pill${mode === 'note' ? ' on' : ''}`} onClick={() => setMode('note')}>📝 Giấy nhắn</button>
      </div>
      {mode === 'doodle' ? <>
        <canvas ref={cv} width={S} height={S} className="pin-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Khung vẽ" role="img" />
        <div className="pin-tools">
          {INKS.map(c => <button key={c} className={`pin-dot${ink === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setInk(c)} aria-label={`Màu ${c}`} aria-pressed={ink === c} />)}
          <button className="pill" onClick={undo} disabled={!dirty}>↶ Hoàn tác</button>
        </div>
      </> : <>
        <textarea className="pin-note-in" style={{ background: paper }} value={text} maxLength={200} rows={4} onChange={e => setText(e.target.value)} placeholder="Ăn trưa chưa đó? 🍱" aria-label="Lời nhắn" autoFocus />
        <div className="pin-tools">{PAPERS.map(c => <button key={c} className={`pin-dot${paper === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setPaper(c)} aria-label="Màu giấy" aria-pressed={paper === c} />)}<span className="s">{text.length}/200</span></div>
      </>}
      <button className="btn" onClick={send} disabled={busy}>{busy ? 'Đang ghim…' : 'Ghim'}</button>
    </div>
  </div>
}

export default function PinBoard({ pin }: { pin: Pin | null | undefined }) {
  const { me, space, partner } = useApp()
  const pn = partner?.display_name ?? 'Người ấy'
  const [url, setUrl] = useState<string | null>(null); const [open, setOpen] = useState(false); const [pop, setPop] = useState(false)
  useEffect(() => { let ok = true; if (pin?.kind === 'doodle' && pin.path) sign([pin.path], 3600).then(u => ok && setUrl(u[pin.path!] ?? null)); else setUrl(null); return () => { ok = false } }, [pin?.path, pin?.kind])
  useEffect(() => {
    const ch = sb.channel(`pins-${space.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'pins', filter: `space_id=eq.${space.id}` }, () => reloadHome(me.id, true)).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, me.id])
  if (pin === undefined) return null   // chưa chạy phase32.sql
  const mine = pin?.author === me.id
  const heart = async () => {
    if (!pin || mine || pin.hearted_at) return
    setPop(true); setTimeout(() => setPop(false), 700)
    patchHome({ pin: { ...pin, hearted_at: new Date().toISOString() } })
    const { error } = await sb.rpc('pin_heart', { p_id: pin.id }); if (error) toast.err(error.message)
  }
  return <section className="k pin-k" aria-label="Bảng ghim">
    <div className="mood-h"><b>📌 Bảng ghim</b><button className="pill on" onClick={() => setOpen(true)}>+ Ghim lại</button></div>
    {!pin && <button className="pin-empty" onClick={() => setOpen(true)}>Vẽ một nét hay viết một dòng, {pn} mở app là thấy ngay ở đây ✏️</button>}
    {pin && <div className="pin-wrap">
      <div className={`pin-card ${pin.kind}`} style={pin.kind === 'note' ? { background: pin.color ?? PAPERS[0] } : undefined} onDoubleClick={heart}>
        <i className="pin-tack" aria-hidden="true" />
        {pin.kind === 'doodle' ? (url ? <img src={url} alt={`Nét vẽ của ${mine ? 'bạn' : pn}`} /> : <span className="pin-load" />) : <p>{pin.body}</p>}
        {pop && <i className="pin-pop" aria-hidden="true">♥</i>}
      </div>
      <div className="pin-meta">
        <span className="s">{mine ? 'Bạn' : pn} ghim · {ago(pin.created_at)}</span>
        {mine ? <span className="s">{pin.hearted_at ? `${pn} đã thả ♥` : `Chờ ${pn} xem`}</span>
          : <button className={`pill${pin.hearted_at ? ' on' : ''}`} onClick={heart} disabled={!!pin.hearted_at} aria-pressed={!!pin.hearted_at} aria-label={pin.hearted_at ? 'Đã thả tim' : 'Thả tim'}>{pin.hearted_at ? '♥ Đã thả tim' : '♡ Thả tim'}</button>}
      </div>
    </div>}
    {open && <Composer onClose={() => setOpen(false)} />}
  </section>
}
