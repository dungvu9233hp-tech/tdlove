'use client'
import { useEffect, useState } from 'react'
import { useApp } from '@/lib/ctx'

// UI-09: trang trí theo dịp. Đúng ngày thì một lượt hạt rơi (10 giây, một lần mỗi ngày) và một dòng chúc ở Trang chủ.
// Tắt ở Cài đặt > Giao diện. Máy bật "giảm chuyển động" thì không có hạt rơi, chỉ còn dòng chúc.
const KEY = 'tdlove:season'
// Mùng 1 Tết Nguyên Đán (âm lịch) các năm tới; tính 3 ngày Tết
const TET = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11']
export type Occasion = { k: string; e: string[]; t: string }

export function occasionOf(d: Date, start?: string | null): Occasion | null {
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ymd = `${d.getFullYear()}-${md}`
  if (start && start.slice(5) === md && start.slice(0, 4) !== String(d.getFullYear())) return { k: 'anniv', e: ['💍', '💖', '✨'], t: `Kỷ niệm ${d.getFullYear() - +start.slice(0, 4)} năm yêu nhau 💍` }
  for (const t of TET) { const a = new Date(t + 'T00:00:00'), n = Math.round((+new Date(ymd + 'T00:00:00') - +a) / 864e5); if (n >= 0 && n < 3) return { k: 'tet', e: ['🧧', '🌸', '🏮'], t: `Mùng ${n + 1} Tết, chúc hai đứa năm mới thật thương nhau 🧧` } }
  if (md === '02-14') return { k: 'val', e: ['💘', '🌹', '💌'], t: 'Valentine vui vẻ nha 💘' }
  if (md === '03-08' || md === '10-20') return { k: 'women', e: ['🌷', '🌸', '💐'], t: md === '03-08' ? 'Chúc mừng ngày 8/3 🌷' : 'Chúc mừng ngày Phụ nữ Việt Nam 20/10 💐' }
  if (md === '12-24' || md === '12-25') return { k: 'xmas', e: ['❄️', '🎄', '⭐'], t: 'Giáng sinh an lành 🎄' }
  if (md === '01-01') return { k: 'ny', e: ['🎆', '✨', '🎉'], t: 'Chúc mừng năm mới 🎆' }
  return null
}
export const seasonOn = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export const setSeasonOn = (v: boolean) => { try { localStorage.setItem(KEY, v ? 'on' : 'off') } catch { } }

export default function Season() {
  const { space } = useApp()
  const [o, setO] = useState<Occasion | null>(null)
  useEffect(() => {
    if (!seasonOn() || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const oc = occasionOf(new Date(), space.start_date); if (!oc) return
    const day = new Date().toDateString()
    try { if (localStorage.getItem(KEY + ':shown') === day) return; localStorage.setItem(KEY + ':shown', day) } catch { }
    setO(oc); const t = setTimeout(() => setO(null), 10000); return () => clearTimeout(t)
  }, [space.start_date])
  if (!o) return null
  return <div className="season" aria-hidden="true">{Array.from({ length: 18 }, (_, i) =>
    <i key={i} style={{ left: `${(i * 53) % 96}%`, fontSize: 16 + (i * 7) % 18, animationDuration: `${5 + (i % 5)}s`, animationDelay: `${(i % 6) * .7}s` }}>{o.e[i % o.e.length]}</i>)}</div>
}
