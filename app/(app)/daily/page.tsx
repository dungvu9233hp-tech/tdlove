'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Head from '@/components/Head'
import { SkelCard, SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { useDraft } from '@/lib/draft'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { QGROUP, type Daily } from '@/lib/love'
import { toast } from '@/lib/toast'

// NEW-02: mỗi ngày một câu hỏi cho hai người. Câu trả lời của người kia bị khóa ở máy chủ cho tới khi mình trả lời
// (daily_today / answer_daily trong phase29.sql). Chuỗi ngày tính khi cả hai cùng trả lời; được "đóng băng" 1 ngày mỗi tuần.
type Past = { day: string; grp: string; body: string; mine: string; partner: string | null }
const dmy = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}` }

export default function DailyPage() {
  const { me, partner } = useApp()
  const pn = partner?.display_name ?? 'Người ấy'
  const [q, setQ] = useState<Daily | null>(null); const [err, setErr] = useState('')
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [editing, setEditing] = useState(false)
  const [past, setPast] = useState<Past[] | null>(null); const [more, setMore] = useState(true)
  const draft = useDraft(`${me.id}:daily`, text, setText, '')
  const load = useCallback(async () => {
    const r = await sb.rpc('daily_today')
    if (r.error) { setErr(/daily_today/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase29.sql trước.' : r.error.message); return }
    setQ(r.data as Daily)
  }, [])
  const loadPast = useCallback(async (before?: string) => {
    const r = await sb.rpc('daily_history', { p_before: before ?? null, p_limit: 20 })
    if (r.error) { setPast(p => p ?? []); return }
    const rows = (r.data as Past[]).filter(x => !q || x.day !== q.day)
    setPast(p => before ? [...(p ?? []), ...rows] : rows); setMore((r.data as Past[]).length === 20)
  }, [q])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (q) loadPast() }, [q?.day]) // eslint-disable-line react-hooks/exhaustive-deps
  // người kia trả lời lúc mình đang mở trang: làm mới khi quay lại app
  useEffect(() => {
    const v = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v)
  }, [load])

  const send = async () => {
    const b = text.trim(); if (!b || busy) return
    setBusy(true)
    const r = await sb.rpc('answer_daily', { p_body: b })
    setBusy(false)
    if (r.error) { toast.err(r.error.message); return }
    const d = r.data as Daily; setQ(d); setEditing(false); draft.clear(); setText('')
    if (d.first) notifyPartner('daily')
    toast.ok(d.partner ? 'Đã trả lời. Xem câu của người ấy nè!' : 'Đã trả lời. Chờ người ấy trả lời nhé!')
    reloadHome(me.id, true)
  }
  const g = q ? QGROUP[q.grp] : null
  const answering = q && (!q.mine || editing)

  return <>
    <Head t="Câu hỏi mỗi ngày" />
    <div className="b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!q && !err && <SkelCard lines={3} />}
      {q && <>
        <div className="daily-stats">
          <div className="k pk daily-stat"><span className="num">{q.streak}</span><span className="s">ngày liên tiếp 🔥</span></div>
          <div className="k pe daily-stat"><span className="num">{q.days}</span><span className="s">ngày cùng trả lời</span></div>
        </div>
        <section className="k li daily-q" aria-labelledby="dq">
          <span className="s daily-tag">{g?.e} {g?.l} · {dmy(q.day)}</span>
          <h2 id="dq" className="daily-body">{q.body}</h2>
          {answering && <>
            {draft.restored && <div className="s draft-note">Đã mở lại bản nháp chưa gửi. <button type="button" className="linkish" onClick={draft.discard}>Bỏ nháp</button></div>}
            <label className="k"><textarea rows={4} maxLength={500} value={text} onChange={e => setText(e.target.value)} placeholder="Viết câu trả lời của bạn…" aria-label="Câu trả lời" /></label>
            <div className="row"><button className="btn" onClick={send} disabled={busy || !text.trim()}>{busy ? 'Đang gửi…' : q.mine ? 'Lưu câu trả lời' : 'Trả lời'}</button>
              {editing && <button className="btn ghost" onClick={() => { setEditing(false); setText('') }}>Thôi</button>}</div>
            {!q.mine && <div className="s">{q.partner_done ? `${pn} đã trả lời rồi. Trả lời xong là xem được ngay!` : `Trả lời xong bạn sẽ xem được câu của ${pn} khi người ấy trả lời.`}</div>}
          </>}
          {q.mine && !editing && <div className="daily-ans">
            <div className="daily-a me"><b className="mood-who">Bạn</b><p>{q.mine}</p><button className="linkish" onClick={() => { setText(q.mine ?? ''); setEditing(true) }}>Sửa</button></div>
            <div className="daily-a them"><b className="mood-who">{pn}</b>{q.partner ? <p>{q.partner}</p> : <p className="s">Chưa trả lời. Nhấn giữ trái tim ở Trang chủ để nhắc khéo người ấy nhé 💗</p>}</div>
          </div>}
        </section>
        <h2 className="daily-h">Sổ câu hỏi</h2>
        {past === null && <SkelList n={2} lines={2} />}
        {past?.length === 0 && <div className="k s">Các câu hỏi đã trả lời sẽ được lưu ở đây.</div>}
        {past?.map(p => <details key={p.day} className="k daily-past">
          <summary><span className="s">{QGROUP[p.grp]?.e} {dmy(p.day)}</span><b>{p.body}</b></summary>
          <div className="daily-ans"><div className="daily-a me"><b className="mood-who">Bạn</b><p>{p.mine}</p></div>
            <div className="daily-a them"><b className="mood-who">{pn}</b>{p.partner ? <p>{p.partner}</p> : <p className="s">Không trả lời ngày này</p>}</div></div>
        </details>)}
        {past && past.length > 0 && more && <button className="pill" style={{ alignSelf: 'center' }} onClick={() => loadPast(past[past.length - 1].day)}>Xem thêm</button>}
      </>}
    </div>
  </>
}
