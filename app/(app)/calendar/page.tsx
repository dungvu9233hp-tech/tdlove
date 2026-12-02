'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Head from '@/components/Head'
import { SkelCard } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { MILESTONES } from '@/lib/util'
import { toast } from '@/lib/toast'

// NEW-09: lịch chung gộp Kế hoạch, Ngày đặc biệt, kỷ niệm yêu nhau (tháng/năm, mốc ngày), ngày mở Hộp thời gian
// và hạn của việc "Cùng nhau làm". Xuất tệp .ics để thêm vào lịch của điện thoại (Google Calendar, Lịch iPhone).
type Ev = { day: string; e: string; t: string; href?: string; yearly?: boolean; end?: string }
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function Calendar() {
  const { space } = useApp()
  const now = new Date(), [ym, setYm] = useState(ymd(now).slice(0, 7))
  const [src, setSrc] = useState<{ plans: any[]; specials: any[]; caps: any[]; bucket: any[] } | null>(null)
  const [sel, setSel] = useState<string>(ymd(now))
  useEffect(() => {
    Promise.all([
      sb.from('plans').select('id,name,start_date,end_date,status').neq('status', 'Hủy').not('start_date', 'is', null),
      sb.from('special_dates').select('name,on_date,yearly'),
      sb.from('capsules').select('id,unlock_at,opened_at'),
      sb.from('bucket_items').select('id,title,due,done_at').not('due', 'is', null),
    ]).then(([p, s, c, b]) => setSrc({ plans: p.data ?? [], specials: s.data ?? [], caps: c.data ?? [], bucket: b.error ? [] : b.data ?? [] }))
  }, [])

  // Mọi sự kiện trong khoảng [from, to]; ngày lặp lại hằng năm/tháng được trải ra từng ngày cụ thể
  const evs = (from: Date, to: Date): Ev[] => {
    if (!src) return []
    const o: Ev[] = [], inR = (d: Date) => d >= from && d <= to
    for (const p of src.plans) {
      if (!p.start_date) continue
      const a = parse(p.start_date), z = parse(p.end_date ?? p.start_date)
      for (let d = new Date(Math.max(+a, +from)); d <= z && d <= to; d.setDate(d.getDate() + 1)) o.push({ day: ymd(d), e: '🗓️', t: p.name, href: `/plan/${p.id}`, end: p.end_date ?? p.start_date })
    }
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
      for (const s of src.specials) {
        if (!s.on_date) continue
        const [sy, m, d] = s.on_date.split('-').map(Number)
        const dt = s.yearly ? new Date(y, m - 1, Math.min(d, new Date(y, m, 0).getDate())) : (sy === y ? new Date(sy, m - 1, d) : null)
        if (dt && inR(dt)) o.push({ day: ymd(dt), e: '🎉', t: s.name, href: '/special', yearly: s.yearly })
      }
    }
    if (space.start_date) {
      const st = parse(space.start_date)
      for (let k = 1; k < 12 * 80; k++) {   // kỷ niệm tháng/năm (ngày 29–31 kẹp về cuối tháng)
        const y = st.getFullYear() + Math.floor((st.getMonth() + k) / 12), m = (st.getMonth() + k) % 12
        const dt = new Date(y, m, Math.min(st.getDate(), new Date(y, m + 1, 0).getDate()))
        if (dt > to) break
        if (inR(dt)) o.push({ day: ymd(dt), e: k % 12 ? '💕' : '💍', t: k % 12 ? `Kỷ niệm ${k} tháng` : `Kỷ niệm ${k / 12} năm`, href: '/special', yearly: k % 12 === 0 })
      }
      for (const n of MILESTONES) { const dt = new Date(st); dt.setDate(dt.getDate() + n - 1); if (inR(dt)) o.push({ day: ymd(dt), e: '💯', t: `Ngày thứ ${n} bên nhau`, href: '/special' }) }
    }
    for (const c of src.caps) { const dt = new Date(c.unlock_at); if (inR(dt)) o.push({ day: ymd(dt), e: '💌', t: c.opened_at ? 'Hộp thời gian (đã mở)' : 'Hộp thời gian mở được', href: '/capsule' }) }
    for (const b of src.bucket) { if (!b.due) continue; const dt = parse(b.due); if (inR(dt)) o.push({ day: ymd(dt), e: b.done_at ? '✅' : '⏳', t: b.title, href: '/bucket' }) }
    return o
  }
  const [y, m] = ym.split('-').map(Number)
  const month = useMemo(() => evs(new Date(y, m - 1, 1), new Date(y, m, 0, 23, 59)), [src, ym]) // eslint-disable-line react-hooks/exhaustive-deps
  const byDay = useMemo(() => { const o: Record<string, Ev[]> = {}; for (const e of month) (o[e.day] ??= []).push(e); return o }, [month])
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${pad(i + 1)}`)]
  const move = (k: number) => { const d = new Date(y, m - 1 + k, 1); setYm(ymd(d).slice(0, 7)) }

  // Tệp .ics (RFC 5545): sự kiện cả ngày trong 12 tháng tới; ngày lặp hằng năm thì dùng RRULE
  const exportIcs = () => {
    const from = new Date(); from.setHours(0, 0, 0, 0); const to = new Date(from); to.setFullYear(to.getFullYear() + 1)
    const list = evs(from, to), seen = new Set<string>(), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tdlove//Lich chung//VI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:tdlove']
    const esc = (s: string) => s.replace(/[\\;,]/g, c => '\\' + c).replace(/\n/g, '\\n')
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
    for (const e of list) {
      const key = e.yearly ? `${e.t}|${e.day.slice(5)}` : e.end ? `${e.t}|${e.end}` : `${e.t}|${e.day}`   // kế hoạch nhiều ngày chỉ ghi một sự kiện
      if (seen.has(key)) continue; seen.add(key)
      const start = e.end ? list.find(x => x.t === e.t && x.end === e.end)!.day : e.day
      const endD = parse(e.end ?? e.day); endD.setDate(endD.getDate() + 1)
      lines.push('BEGIN:VEVENT', `UID:${encodeURIComponent(key)}@tdlove`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${ymd(endD).replace(/-/g, '')}`,
        `SUMMARY:${esc(`${e.e} ${e.t}`)}`, ...(e.yearly ? ['RRULE:FREQ=YEARLY'] : []), 'BEGIN:VALARM', 'TRIGGER:-PT15H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.t)}`, 'END:VALARM', 'END:VEVENT')
    }
    lines.push('END:VCALENDAR')
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tdlove-lich-chung.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    toast.ok(`Đã xuất ${seen.size} sự kiện. Mở tệp để thêm vào lịch điện thoại.`)
  }
  const today = ymd(new Date())
  return <>
    <Head t="Lịch chung" />
    <div className="b">
      {!src && <SkelCard lines={6} />}
      {src && <section className="k mood-cal" aria-label={`Lịch tháng ${m}/${y}`}>
        <div className="mood-h"><button className="pill" onClick={() => move(-1)} aria-label="Tháng trước">‹</button><b>Tháng {m}/{y}</b><button className="pill" onClick={() => move(1)} aria-label="Tháng sau">›</button></div>
        <div className="mc-grid">
          {WD.map(w => <span key={w} className="mc-wd s" aria-hidden="true">{w}</span>)}
          {cells.map((d, i) => d === null ? <span key={'e' + i} /> : <button key={d} className={`mc-day${d === today ? ' today' : ''}${sel === d ? ' sel' : ''}`} onClick={() => setSel(d)}
            aria-label={`Ngày ${+d.slice(8)}${byDay[d] ? `: ${byDay[d].map(e => e.t).join(', ')}` : ''}`}>
            <span className="mc-n">{+d.slice(8)}</span><span className="mc-e" aria-hidden="true">{(byDay[d] ?? []).slice(0, 2).map(e => e.e).join('')}{(byDay[d]?.length ?? 0) > 2 ? '+' : ''}</span></button>)}
        </div>
      </section>}
      {src && <div className="k li"><b>{sel === today ? 'Hôm nay' : `Ngày ${+sel.slice(8)}/${+sel.slice(5, 7)}`}</b>
        {(byDay[sel] ?? []).length === 0 && <div className="s">Không có gì. Rảnh thì hẹn hò thôi! 💕</div>}
        {(byDay[sel] ?? []).map((e, i) => e.href ? <Link key={i} href={e.href} className="s" style={{ display: 'block', padding: '6px 0' }}>{e.e} {e.t}</Link> : <div key={i} className="s">{e.e} {e.t}</div>)}
      </div>}
      {src && <button className="btn ghost" onClick={exportIcs}>📅 Thêm vào lịch điện thoại (.ics)</button>}
      <div className="s" style={{ textAlign: 'center' }}>🗓️ Kế hoạch · 🎉 Ngày đặc biệt · 💕 Kỷ niệm · 💯 Mốc ngày · 💌 Hộp thời gian · ⏳ Hạn việc cùng làm</div>
    </div>
  </>
}
