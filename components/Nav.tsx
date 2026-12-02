'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useApp } from '@/lib/ctx'
import { useHome } from '@/lib/home'
import { SECTIONS, badgeOf } from '@/lib/sections'

// UI-05: 4 tab chính + tab "Thêm" mở bảng lưới mọi khu chức năng. Mọi khu tới được trong ≤ 2 lần chạm.
// Chấm đỏ có số: tin chưa đọc trên tab Chat, tổng việc đang chờ (clip, ván, hộp mở được…) trên tab Thêm.
const T: [string, string, string][] = [
  ['/', 'Trang chủ', '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>'],
  ['/moments', 'Khoảnh khắc', '<rect x="3" y="5" width="18" height="14" rx="4"/><circle cx="12" cy="12" r="3.5"/>'],
  ['/chat', 'Chat', '<path d="M4 6a3 3 0 013-3h10a3 3 0 013 3v7a3 3 0 01-3 3h-5l-5 4v-4a3 3 0 01-3-3z"/>'],
  ['/map', 'Bản đồ', '<path d="M12 21s-6-5.6-6-10a6 6 0 0112 0c0 4.4-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>'],
]
const MORE_SVG = '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/>'
const Icon = ({ svg }: { svg: string }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
const Badge = ({ n }: { n: number }) => n > 0 ? <span className="nav-badge" aria-hidden="true">{n > 99 ? '99+' : n}</span> : null

export function MoreGrid({ onPick }: { onPick?: () => void }) {
  const { me } = useApp(); const { data: h } = useHome(me.id)
  return <div className="more-grid">
    {SECTIONS.map(s => { const n = badgeOf(s, h); return <Link key={s.href} href={s.href} className={`more-it ${s.tint}`} onClick={onPick} aria-label={`${s.label}${n ? `, ${n} mới` : ''}`}>
      <span className="more-ic" aria-hidden="true">{s.icon}</span><span className="more-l">{s.label}</span><Badge n={n} />
    </Link> })}
  </div>
}

export default function Nav() {
  const path = usePathname()
  const { me } = useApp(); const { data: h } = useHome(me.id)
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open])
  const on = (href: string) => href === '/' ? path === '/' : path.startsWith(href)
  const tab = T.findIndex(([href]) => on(href))
  const idx = open ? 4 : tab >= 0 ? tab : SECTIONS.some(s => on(s.href)) ? 4 : -1
  const unread = h?.unread ?? 0
  const pending = SECTIONS.reduce((a, s) => a + badgeOf(s, h), 0)
  return <>
    {open && <div className="more-bg" onClick={() => setOpen(false)}>
      <div className="more" role="dialog" aria-modal="true" aria-label="Tất cả chức năng" onClick={e => e.stopPropagation()}>
        <span className="ask-grip" aria-hidden="true" />
        <div className="more-h"><b>Tất cả chức năng</b><button className="pill" onClick={() => setOpen(false)}>Đóng</button></div>
        <MoreGrid onPick={() => setOpen(false)} />
      </div>
    </div>}
    <nav className="nav">
      {/* Viên nền trượt mượt tới tab đang mở; ở trang không thuộc tab nào thì ẩn đi */}
      <span className="nav-ind" aria-hidden="true" style={{ ['--i' as any]: Math.max(idx, 0), opacity: idx < 0 ? 0 : 1 }} />
      {T.map(([href, label, svg]) => (
        <Link key={href} href={href} className={on(href) && !open ? 'a' : ''} aria-label={href === '/chat' && unread ? `${label}, ${unread} tin chưa đọc` : undefined}>
          <span className="nav-ic"><Icon svg={svg} />{href === '/chat' && <Badge n={unread} />}</span>{label}
        </Link>))}
      <button type="button" className={idx === 4 ? 'a' : ''} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label={pending ? `Thêm, ${pending} việc đang chờ` : 'Thêm'}>
        <span className="nav-ic"><Icon svg={MORE_SVG} /><Badge n={pending} /></span>Thêm
      </button>
    </nav>
  </>
}
