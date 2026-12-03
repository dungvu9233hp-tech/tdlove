'use client'
import { useEffect, useRef, useState } from 'react'
import { REACTS, reactOf, type ReactKey } from '@/lib/feed'

// Nút "Thích" kiểu Facebook: chạm = Thích (chạm lần nữa = bỏ); nhấn giữ (hoặc rê chuột) = bảng 7 cảm xúc.
// Bàn phím: Enter = Thích, mũi tên lên = mở bảng cảm xúc.
export default function ReactButton({ value, onPick, compact }: { value: ReactKey | null; onPick: (k: ReactKey | null) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const t = useRef<any>(null), long = useRef(false), hover = useRef<any>(null)
  const cur = reactOf(value)
  useEffect(() => () => { clearTimeout(t.current); clearTimeout(hover.current) }, [])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const c = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.rx-wrap')) setOpen(false) }
    window.addEventListener('keydown', k); window.addEventListener('pointerdown', c)
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('pointerdown', c) }
  }, [open])
  const pick = (k: ReactKey | null) => { setOpen(false); try { navigator.vibrate?.(12) } catch { } ; onPick(k) }
  return <span className="rx-wrap"
    onPointerEnter={e => { if (e.pointerType === 'mouse') { clearTimeout(hover.current); hover.current = setTimeout(() => setOpen(true), 450) } }}
    onPointerLeave={e => { if (e.pointerType === 'mouse') { clearTimeout(hover.current); hover.current = setTimeout(() => setOpen(false), 350) } }}>
    {open && <span className="rx-pick" role="menu" aria-label="Chọn cảm xúc">
      {REACTS.map((r, i) => <button key={r.k} role="menuitemradio" aria-checked={value === r.k} className={`rx-e${value === r.k ? ' on' : ''}`} style={{ animationDelay: `${i * 25}ms` }}
        onClick={() => pick(value === r.k ? null : r.k)} aria-label={r.l} title={r.l}>{r.e}</button>)}
    </span>}
    <button className={`fd-act${cur ? ' on' : ''}`} data-rx={cur?.k} aria-pressed={!!cur} aria-haspopup="menu"
      aria-label={cur ? `Đã ${cur.l.toLowerCase()}. Chạm để bỏ, nhấn giữ để đổi cảm xúc` : 'Thích. Nhấn giữ để chọn cảm xúc khác'}
      onPointerDown={() => { long.current = false; clearTimeout(t.current); t.current = setTimeout(() => { long.current = true; setOpen(true); try { navigator.vibrate?.(15) } catch { } }, 420) }}
      onPointerUp={() => clearTimeout(t.current)} onPointerLeave={() => clearTimeout(t.current)} onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) } }}
      onClick={() => { if (long.current) { long.current = false; return } pick(cur ? null : 'like') }}>
      <span aria-hidden="true" className="fd-act-i">{cur ? cur.e : '👍'}</span>{!compact && <span>{cur ? cur.l : 'Thích'}</span>}
    </button>
  </span>
}

// Dòng tóm tắt: "❤️😆 2"
export function ReactSummary({ list, onClick }: { list: { kind: string }[]; onClick?: () => void }) {
  if (!list.length) return null
  const kinds = Array.from(new Set(list.map(r => r.kind))).slice(0, 3)
  return <button className="rx-sum" onClick={onClick} aria-label={`${list.length} cảm xúc`}>
    <span className="rx-sum-e" aria-hidden="true">{kinds.map(k => <i key={k}>{reactOf(k)?.e}</i>)}</span>{list.length}
  </button>
}
