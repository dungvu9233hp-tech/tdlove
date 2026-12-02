'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useApp } from '@/lib/ctx'
import { MOODS, moodOf, saveMood, type MoodKey, type MoodRow } from '@/lib/love'

// NEW-03: thẻ "Hôm nay thấy thế nào?" ở Trang chủ. Chưa chọn thì hiện 8 cảm xúc; chọn rồi thì hiện của hai người.
export default function MoodCard({ moods }: { moods: MoodRow[] | undefined }) {
  const { me, space, partner } = useApp()
  const mine = moods?.find(m => m.user_id === me.id) ?? null
  const theirs = moods?.find(m => m.user_id !== me.id) ?? null
  const [edit, setEdit] = useState(false); const [pick, setPick] = useState<MoodKey | null>(null)
  const [note, setNote] = useState(''); const [priv, setPriv] = useState(false); const [busy, setBusy] = useState(false)
  if (moods === undefined) return null   // chưa chạy phase28/29.sql
  const choosing = !mine || edit
  const save = async () => {
    if (!pick) return
    setBusy(true); const ok = await saveMood(me.id, space.id, pick, note, priv); setBusy(false)
    if (ok) { setEdit(false); setPick(null); setNote('') }
  }
  const pm = moodOf(theirs?.mood), mm = moodOf(mine?.mood)
  return <div className="k li mood-k">
    <div className="mood-h"><b>{choosing ? 'Hôm nay bạn thấy thế nào?' : 'Tâm trạng hôm nay'}</b><Link href="/mood" className="pill">Lịch</Link></div>
    {!choosing && <div className="mood-pair">
      <button className="mood-me" onClick={() => { setEdit(true); setPick(mine!.mood as MoodKey); setNote(mine!.note ?? ''); setPriv(mine!.is_private) }} aria-label="Đổi tâm trạng của bạn">
        <span className="mood-e" aria-hidden="true">{mm?.e}</span><span><b className="mood-who">Bạn {mine!.is_private ? '🔒' : ''}</b><span className="s">{mm?.l}{mine!.note ? ` · ${mine!.note}` : ''}</span></span>
      </button>
      <div className="mood-them">
        {pm ? <><span className="mood-e" aria-hidden="true">{pm.e}</span><span><b className="mood-who">{partner?.display_name ?? 'Người ấy'}</b><span className="s">{pm.l}{theirs!.note ? ` · ${theirs!.note}` : ''}</span></span></>
          : <span className="s">{partner?.display_name ?? 'Người ấy'} chưa chọn hôm nay</span>}
      </div>
    </div>}
    {choosing && <>
      <div className="mood-grid" role="radiogroup" aria-label="Chọn tâm trạng">
        {MOODS.map(m => <button key={m.k} role="radio" aria-checked={pick === m.k} className={`mood-b${pick === m.k ? ' on' : ''}`} onClick={() => setPick(m.k)}>
          <span aria-hidden="true">{m.e}</span>{m.l}</button>)}
      </div>
      {pick && <>
        <label className="k s"><input value={note} maxLength={80} onChange={e => setNote(e.target.value)} placeholder="Thêm một dòng (không bắt buộc)" aria-label="Ghi chú tâm trạng" /></label>
        <label className="np-row"><span><b className="np-l">🔒 Chỉ mình tôi</b><span className="s">Người ấy sẽ không thấy tâm trạng này</span></span>
          <input type="checkbox" role="switch" className="sw" checked={priv} onChange={e => setPriv(e.target.checked)} /></label>
        <div className="row"><button className="btn" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>{mine && <button className="btn ghost" onClick={() => { setEdit(false); setPick(null) }}>Thôi</button>}</div>
      </>}
    </>}
  </div>
}
