'use client'
import { useEffect, useState } from 'react'
import Head from '@/components/Head'
import { SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { BADGES, type Ach } from '@/lib/badges'

// NEW-06: huy hiệu thành tích, tính lại mỗi lần mở từ dữ liệu thật (achievements() trong phase30.sql).
export default function Badges() {
  const [list, setList] = useState<Ach[] | null>(null); const [err, setErr] = useState('')
  useEffect(() => {
    sb.rpc('achievements').then(r => { if (r.error) { setErr(/achievements/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase30.sql trước.' : r.error.message); setList([]) } else setList(r.data as Ach[]) })
  }, [])
  const got = (list ?? []).filter(a => a.have >= a.goal)
  const sorted = (list ?? []).slice().sort((a, b) => +(b.have >= b.goal) - +(a.have >= a.goal) || b.have / b.goal - a.have / a.goal)
  return <>
    <Head t="Huy hiệu" />
    {/* tabIndex: vùng cuộn không có nút nào vẫn cuộn được bằng bàn phím (UI-10) */}
    <div className="b" tabIndex={0} aria-label="Danh sách huy hiệu">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {list === null && <SkelList n={3} />}
      {list && !err && <div className="k pk"><b>Đã mở {got.length}/{list.length} huy hiệu</b><div className="s">Huy hiệu tự mở khi hai đứa làm đủ; không cần làm gì thêm.</div></div>}
      <div className="badge-grid">
        {sorted.map(a => { const b = BADGES[a.id]; if (!b) return null; const done = a.have >= a.goal, pct = Math.min(100, Math.round(a.have / a.goal * 100))
          return <div key={a.id} className={`k badge${done ? ' got' : ''}`} aria-label={`${b.t}: ${b.d}. ${done ? 'Đã mở' : `${Math.min(a.have, a.goal)}/${a.goal}`}`}>
            <span className="badge-e" aria-hidden="true">{b.e}</span><b>{b.t}</b><span className="s">{b.d}</span>
            {done ? <span className="badge-ok">Đã mở ✓</span> : <><div className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div><span className="s">{Math.min(a.have, a.goal)}/{a.goal}</span></>}
          </div> })}
      </div>
    </div>
  </>
}
