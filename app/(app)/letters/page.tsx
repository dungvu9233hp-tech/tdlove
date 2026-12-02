'use client'
import { useCallback, useEffect, useState } from 'react'
import Head from '@/components/Head'
import { SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { useDraft } from '@/lib/draft'
import { notifyPartner } from '@/lib/push'
import { ok } from '@/lib/util'
import { toast, undoable } from '@/lib/toast'

// NEW-07: thư "Mở khi…": viết sẵn cho người ấy, họ tự mở khi đúng lúc (khi buồn, khi nhớ…). Mở thì người viết được báo.
// Bảng letters (phase30.sql). Khác Hộp thời gian: không hẹn ngày, mở lúc nào cũng được.
const WHEN: Record<string, { l: string; e: string }> = {
  buon: { l: 'Mở khi buồn', e: '🌧️' }, nho: { l: 'Mở khi nhớ', e: '🥺' }, gian: { l: 'Mở khi giận nhau', e: '😤' }, metmoi: { l: 'Mở khi mệt mỏi', e: '😮‍💨' },
  matngu: { l: 'Mở khi mất ngủ', e: '🌙' }, vui: { l: 'Mở khi đang vui', e: '🌈' }, canlucmanh: { l: 'Mở khi cần động lực', e: '💪' }, xa: { l: 'Mở khi xa nhau', e: '✈️' },
}
type L = { id: string; author: string; open_when: string; body: string; opened_at: string | null; created_at: string }

export default function Letters() {
  const { me, space, partner } = useApp()
  const pn = partner?.display_name ?? 'người ấy'
  const [list, setList] = useState<L[] | null>(null); const [err, setErr] = useState('')
  const [tab, setTab] = useState<'in' | 'out'>('in'); const [open, setOpen] = useState<L | null>(null)
  const [w, setW] = useState('buon'); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false)
  const draft = useDraft(`${me.id}:letter`, body, setBody, '')
  const load = useCallback(async () => {
    const r = await sb.from('letters').select('*').order('created_at', { ascending: false })
    if (r.error) { setErr(/letters/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase30.sql trước.' : r.error.message); setList([]); return }
    setList(r.data as L[])
  }, [])
  useEffect(() => { load() }, [load])
  const inbox = (list ?? []).filter(l => l.author !== me.id), outbox = (list ?? []).filter(l => l.author === me.id)

  const write = async () => {
    const b = body.trim(); if (!b || busy) return
    setBusy(true)
    const r = await sb.from('letters').insert({ space_id: space.id, open_when: w, body: b }).select('*').single()
    setBusy(false)
    if (r.error) { toast.err('Không gửi được thư: ' + r.error.message); return }
    setList(a => [r.data as L, ...(a ?? [])]); setBody(''); draft.clear()
    notifyPartner('letter', WHEN[w].l); toast.ok(`Đã gửi thư "${WHEN[w].l}" cho ${pn} 💌`)
  }
  const read = async (l: L) => {
    setOpen(l)
    if (l.author !== me.id && !l.opened_at) {
      const r = await sb.rpc('open_letter', { p_id: l.id })
      if (!r.error && r.data) { notifyPartner('letter-open', WHEN[l.open_when]?.l); setList(a => a && a.map(x => x.id === l.id ? { ...x, opened_at: new Date().toISOString() } : x)) }
    }
  }
  const del = (l: L) => {
    let snap: L[] = []
    undoable({ text: 'Đã xóa thư', hide: () => setList(a => { snap = a ?? []; return a && a.filter(x => x.id !== l.id) }),
      restore: () => setList(a => a && (a.some(x => x.id === l.id) ? a : snap.filter(x => x.id === l.id || a.some(y => y.id === x.id)))),
      commit: () => ok(sb.from('letters').delete().eq('id', l.id), 'Không xóa được thư') })
  }

  return <>
    <Head t="Thư Mở khi…" />
    <div className="b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'in'} className={`pill${tab === 'in' ? ' on' : ''}`} onClick={() => setTab('in')}>Thư {pn} viết cho bạn ({inbox.length})</button>
        <button role="tab" aria-selected={tab === 'out'} className={`pill${tab === 'out' ? ' on' : ''}`} onClick={() => setTab('out')}>Bạn viết ({outbox.length})</button>
      </div>
      {list === null && <SkelList n={2} />}
      {tab === 'in' && list && <>
        {inbox.length === 0 && <div className="k pe"><b>Chưa có thư nào</b><div className="s">Khi {pn} viết thư "Mở khi…", phong bì sẽ nằm ở đây. Mở lúc nào cũng được, nhưng đúng lúc thì sẽ ý nghĩa hơn 💌</div></div>}
        <div className="env-grid">{inbox.map(l => <button key={l.id} className={`env${l.opened_at ? ' opened' : ''}`} onClick={() => read(l)} aria-label={`${WHEN[l.open_when]?.l}${l.opened_at ? ', đã mở' : ', chưa mở'}`}>
          <span className="env-flap" aria-hidden="true" /><span className="env-e" aria-hidden="true">{WHEN[l.open_when]?.e}</span><b>{WHEN[l.open_when]?.l}</b>{!l.opened_at && <span className="env-seal" aria-hidden="true">♥</span>}</button>)}</div>
      </>}
      {tab === 'out' && <>
        <div className="k pk" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <b>Viết một lá thư cho {pn}</b>
          <div className="seg" role="radiogroup" aria-label="Mở khi">{Object.entries(WHEN).map(([k, v]) => <button key={k} role="radio" aria-checked={w === k} className={`pill${w === k ? ' on' : ''}`} onClick={() => setW(k)}>{v.e} {v.l.replace('Mở khi ', '')}</button>)}</div>
          {draft.restored && <div className="s draft-note">Đã mở lại bản nháp chưa gửi. <button type="button" className="linkish" onClick={draft.discard}>Bỏ nháp</button></div>}
          <label className="k"><textarea rows={6} maxLength={3000} value={body} onChange={e => setBody(e.target.value)} placeholder={`Viết cho ${pn} của lúc ${WHEN[w].l.replace('Mở khi ', '').toLowerCase()}…`} aria-label="Nội dung thư" /></label>
          <button className="btn" onClick={write} disabled={busy || !body.trim()}>{busy ? 'Đang gửi…' : `Gửi thư "${WHEN[w].l}"`}</button>
        </div>
        {outbox.map(l => <div key={l.id} className="k" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 28 }} aria-hidden="true">{WHEN[l.open_when]?.e}</span>
          <div style={{ flex: 1, minWidth: 0 }}><b>{WHEN[l.open_when]?.l}</b><div className="s">{l.opened_at ? `${pn} đã mở ${new Date(l.opened_at).toLocaleDateString('vi-VN')} 💞` : `${pn} chưa mở`}</div></div>
          <button className="pill" onClick={() => setOpen(l)}>Xem</button><button className="pill" onClick={() => del(l)}>Xóa</button></div>)}
      </>}
      {open && <div className="ask-bg" onClick={() => setOpen(null)}>
        <div className="ask letter-paper" role="dialog" aria-modal="true" aria-label={WHEN[open.open_when]?.l} onClick={e => e.stopPropagation()}>
          <span className="ask-grip" aria-hidden="true" />
          <b className="ask-h">{WHEN[open.open_when]?.e} {WHEN[open.open_when]?.l}</b>
          <p className="letter-body">{open.body}</p>
          <div className="s" style={{ textAlign: 'right' }}>— {open.author === me.id ? 'Bạn' : pn}, {new Date(open.created_at).toLocaleDateString('vi-VN')}</div>
          <button className="btn ghost" onClick={() => setOpen(null)}>Đóng</button>
        </div>
      </div>}
    </div>
  </>
}
