'use client'
import { useState } from 'react'
import Lightbox, { type LbItem } from '@/components/Lightbox'
import { sign } from '@/lib/media'
import type { PMedia } from '@/lib/feed'

// Lưới ảnh/video kiểu Facebook: 1 tệp to; 2 tệp chia đôi; 3 tệp = 1 to + 2 nhỏ; 4+ = 2×2, ô cuối hiện "+N".
// Chạm để xem toàn màn hình (ký lại link dài hạn lúc mở, giống Khoảnh khắc).
export default function MediaGrid({ media, urls, caption }: { media: PMedia[]; urls: Record<string, string>; caption?: string }) {
  const [lb, setLb] = useState<{ items: LbItem[]; i: number } | null>(null)
  const list = [...media].sort((a, b) => a.ord - b.ord)
  if (!list.length) return null
  const n = list.length, shown = list.slice(0, n > 4 ? 4 : n)
  const open = async (i: number) => {
    const u = await sign(list.map(m => m.path), 3600, true)
    setLb({ items: list.map(m => ({ kind: m.kind, url: u[m.path] ?? urls[m.path] })), i })
  }
  const one = n === 1 ? list[0] : null
  // một tệp: giữ tỉ lệ thật (giới hạn từ 4:5 dọc tới 16:9 ngang)
  const ratio = one?.width && one?.height ? Math.min(Math.max(one.width / one.height, .8), 1.9) : 1
  return <>
    <div className={`fd-grid g${Math.min(n, 4)}${n === 3 ? ' g3' : ''}`} style={one ? { aspectRatio: String(ratio) } : undefined}>
      {shown.map((m, i) => {
        const src = (n === 1 && m.kind === 'image' ? urls[m.path] : null) ?? (m.thumb_path ? urls[m.thumb_path] : null) ?? urls[m.path]
        return <button key={m.id} className="fd-cell" onClick={() => open(i)} aria-label={`${m.kind === 'video' ? 'Xem video' : 'Xem ảnh'} ${i + 1}/${n}`}>
          {src ? <img src={src} alt="" loading="lazy" /> : <span className="skel" style={{ width: '100%', height: '100%' }} />}
          {m.kind === 'video' && <span className="fd-play" aria-hidden="true">▶{m.duration ? <small>{Math.floor(m.duration / 60)}:{String(Math.round(m.duration % 60)).padStart(2, '0')}</small> : null}</span>}
          {i === 3 && n > 4 && <span className="fd-more" aria-hidden="true">+{n - 4}</span>}
        </button>
      })}
    </div>
    {lb && <Lightbox items={lb.items} start={lb.i} caption={caption} onClose={() => setLb(null)} />}
  </>
}
