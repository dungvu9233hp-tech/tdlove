'use client'
import { useEffect, useMemo, useState } from 'react'
import Head from '@/components/Head'
import MoodCard from '@/components/MoodCard'
import { SkelCard } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { useHome } from '@/lib/home'
import { MOODS, moodOf, vnDay } from '@/lib/love'

// NEW-03: lịch tâm trạng theo tháng, mỗi ô ngày có cảm xúc của hai người đặt cạnh nhau.
// Tâm trạng "Chỉ mình tôi" của người kia không bao giờ về tới máy này (RLS, phase28.sql).
type Row = { user_id: string; day: string; mood: string; note: string | null; is_private: boolean }
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const pad = (n: number) => String(n).padStart(2, '0')

export default function MoodPage() {
  const { me, partner } = useApp(); const { data: h } = useHome(me.id)
  const today = vnDay()
  const [ym, setYm] = useState(today.slice(0, 7))
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  useEffect(() => {
    setRows(null)
    const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate()
    sb.from('moods').select('user_id,day,mood,note,is_private').gte('day', `${ym}-01`).lte('day', `${ym}-${pad(last)}`).then(r => {
      if (r.error) { setErr(/moods/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase28.sql trước.' : r.error.message); setRows([]); return }
      setRows(r.data as Row[])
    })
  }, [ym, h?.moods])   // vừa đổi tâm trạng hôm nay thì vẽ lại
  const by = useMemo(() => { const o: Record<string, { me?: Row; them?: Row }> = {}; for (const r of rows ?? []) { const x = o[r.day] ??= {}; if (r.user_id === me.id) x.me = r; else x.them = r } return o }, [rows, me.id])
  const [y, m] = ym.split('-').map(Number)
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${pad(i + 1)}`)]
  const move = (k: number) => { const d = new Date(y, m - 1 + k, 1); setYm(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); setSel(null) }
  const count = (uid: 'me' | 'them') => { const c: Record<string, number> = {}; for (const v of Object.values(by)) { const r = v[uid]; if (r) c[r.mood] = (c[r.mood] ?? 0) + 1 } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3) }
  const s = sel ? by[sel] : null
  return <>
    <Head t="Tâm trạng" />
    <div className="b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!err && <MoodCard moods={h?.moods} />}
      {!err && <section className="k mood-cal" aria-label={`Lịch tâm trạng tháng ${m}/${y}`}>
        <div className="mood-h"><button className="pill" onClick={() => move(-1)} aria-label="Tháng trước">‹</button><b>Tháng {m}/{y}</b>
          <button className="pill" onClick={() => move(1)} disabled={ym >= today.slice(0, 7)} aria-label="Tháng sau">›</button></div>
        <div className="mc-grid" role="grid">
          {WD.map(w => <span key={w} className="mc-wd s" role="columnheader">{w}</span>)}
          {rows === null ? <div style={{ gridColumn: '1 / -1' }}><SkelCard lines={4} /></div> : cells.map((d, i) => d === null ? <span key={'e' + i} /> : (() => {
            const v = by[d], a = moodOf(v?.me?.mood), b = moodOf(v?.them?.mood)
            return <button key={d} role="gridcell" className={`mc-day${d === today ? ' today' : ''}${sel === d ? ' sel' : ''}`} onClick={() => setSel(sel === d ? null : d)}
              aria-label={`Ngày ${+d.slice(8)}: bạn ${a?.l ?? 'chưa chọn'}, ${partner?.display_name ?? 'người ấy'} ${b?.l ?? 'chưa chọn'}`}>
              <span className="mc-n">{+d.slice(8)}</span><span className="mc-e" aria-hidden="true">{a?.e ?? '·'}{b?.e ?? '·'}</span></button>
          })())}
        </div>
        <div className="s">Mỗi ô: trái là bạn, phải là {partner?.display_name ?? 'người ấy'}. Chạm vào một ngày để xem ghi chú.</div>
      </section>}
      {s && sel && <div className="k li"><b>Ngày {+sel.slice(8)}/{m}</b>
        {[['Bạn', s.me], [partner?.display_name ?? 'Người ấy', s.them]].map(([who, r]: any) => <div key={who} className="s" style={{ marginTop: 6 }}>
          <b className="mood-who">{who}:</b> {r ? `${moodOf(r.mood)?.e} ${moodOf(r.mood)?.l}${r.is_private ? ' 🔒' : ''}${r.note ? ` · ${r.note}` : ''}` : 'chưa chọn'}</div>)}
      </div>}
      {rows && rows.length > 0 && <div className="k pe"><b>Tháng này nhiều nhất</b>
        {([['Bạn', 'me'], [partner?.display_name ?? 'Người ấy', 'them']] as const).map(([who, k]) => <div key={k} className="s" style={{ marginTop: 6 }}>
          <b className="mood-who">{who}:</b> {count(k).map(([mk, n]) => `${moodOf(mk)?.e} ${n}`).join('  ') || 'chưa có'}</div>)}
      </div>}
      <div className="s" style={{ textAlign: 'center' }}>{MOODS.map(x => `${x.e} ${x.l}`).join(' · ')}</div>
    </div>
  </>
}
