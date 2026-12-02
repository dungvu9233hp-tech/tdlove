'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Head from '@/components/Head'
import { SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { ok } from '@/lib/util'
import { notifyPartner } from '@/lib/push'
import { BGROUP, BUCKET_IDEAS } from '@/lib/love'
import { toast, undoable } from '@/lib/toast'

// NEW-05: danh sách "Cùng nhau làm" (bucket list) chung của hai người (bảng bucket_items, phase29.sql).
// Thả tim việc mình muốn; việc cả hai cùng thích được đẩy lên đầu. Xong thì lưu thành Khoảnh khắc, cộng điểm chung.
type Item = { id: string; title: string; grp: string; due: string | null; note: string | null; hearts: string[]; plan_id: string | null; moment_id: string | null; done_at: string | null; created_by: string; created_at: string }

export default function Bucket() {
  const { me, space, partner } = useApp(); const r = useRouter()
  const pn = partner?.display_name ?? 'người ấy'
  const [list, setList] = useState<Item[] | null>(null); const [err, setErr] = useState('')
  const [title, setTitle] = useState(''); const [grp, setGrp] = useState('khac'); const [flt, setFlt] = useState<string>('all')
  const [ideas, setIdeas] = useState(false); const [busy, setBusy] = useState('')
  const load = useCallback(async () => {
    const q = await sb.from('bucket_items').select('*').order('created_at', { ascending: false })
    if (q.error) { setErr(/bucket_items/.test(q.error.message) ? 'Tính năng này cần chạy supabase/phase29.sql trước.' : q.error.message); setList([]); return }
    setList(q.data as Item[])
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const ch = sb.channel(`bucket-${space.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'bucket_items', filter: `space_id=eq.${space.id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, load])

  const both = (i: Item) => i.hearts.length >= 2
  const sorted = useMemo(() => (list ?? []).filter(i => flt === 'all' || (flt === 'done' ? !!i.done_at : !i.done_at && i.grp === flt))
    .sort((a, b) => (+!!a.done_at - +!!b.done_at) || (+both(b) - +both(a)) || (b.hearts.length - a.hearts.length) || (b.created_at > a.created_at ? 1 : -1)), [list, flt])
  const done = (list ?? []).filter(i => i.done_at).length, total = list?.length ?? 0
  const have = new Set((list ?? []).map(i => i.title.trim().toLowerCase()))

  const add = async (t: string, g: string) => {
    const v = t.trim(); if (!v) return
    if (have.has(v.toLowerCase())) { toast.info('Việc này có trong danh sách rồi'); return }
    const q = await sb.from('bucket_items').insert({ space_id: space.id, title: v.slice(0, 80), grp: g }).select('*').single()
    if (q.error) { toast.err('Không thêm được: ' + q.error.message); return }
    setList(a => [q.data as Item, ...(a ?? [])]); setTitle('')
    notifyPartner('bucket', v.slice(0, 80))
  }
  const heart = async (i: Item) => {
    const q = await sb.rpc('bucket_heart', { p_id: i.id })
    if (q.error) { toast.err(q.error.message); return }
    setList(a => a && a.map(x => x.id === i.id ? { ...x, hearts: q.data as string[] } : x))
    if ((q.data as string[]).length >= 2) toast.ok('Cả hai cùng muốn làm việc này 💞')
  }
  const markDone = async (i: Item) => {
    const at = i.done_at ? null : new Date().toISOString()
    if (!await ok(sb.from('bucket_items').update({ done_at: at }).eq('id', i.id), 'Không cập nhật được')) return
    setList(a => a && a.map(x => x.id === i.id ? { ...x, done_at: at } : x))
    if (at) toast.ok(`Đã cùng làm "${i.title}" 🎉 +điểm chung`, { undoLabel: 'Lưu khoảnh khắc', undo: () => r.push(`/moments?new=1&bucket=${i.id}&title=${encodeURIComponent(i.title)}`), ms: 7000 })
  }
  const toPlan = async (i: Item) => {
    if (i.plan_id) { r.push(`/plan/${i.plan_id}`); return }
    setBusy(i.id)
    const q = await sb.from('plans').insert({ space_id: space.id, name: i.title }).select('id').single()
    setBusy('')
    if (q.error) { toast.err('Không tạo được kế hoạch: ' + q.error.message); return }
    await sb.from('bucket_items').update({ plan_id: q.data.id }).eq('id', i.id)
    r.push(`/plan/${q.data.id}`)
  }
  const del = (i: Item) => {
    let snap: Item[] = []
    undoable({
      text: `Đã xóa "${i.title}"`,
      hide: () => setList(a => { snap = a ?? []; return a && a.filter(x => x.id !== i.id) }),
      restore: () => setList(a => a && (a.some(x => x.id === i.id) ? a : snap.filter(x => x.id === i.id || a.some(y => y.id === x.id)))),
      commit: () => ok(sb.from('bucket_items').delete().eq('id', i.id), 'Không xóa được'),
    })
  }

  return <>
    <Head t="Cùng nhau làm" />
    <div className="b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!err && <div className="k pk bk-prog">
        <div><b>Đã cùng làm {done}/{total}</b><div className="s">{total ? 'Mỗi việc xong +20 điểm chung ở khu cấp độ' : 'Thêm những việc hai đứa muốn làm cùng nhau'}</div></div>
        <div className="bar" aria-hidden="true"><i style={{ width: `${total ? Math.round(done / total * 100) : 0}%` }} /></div>
      </div>}
      {!err && <form className="k" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={e => { e.preventDefault(); add(title, grp) }}>
        <label className="k s"><input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} placeholder="Ví dụ: Ngắm bình minh ở biển" aria-label="Việc muốn làm cùng nhau" /></label>
        <div className="seg" role="radiogroup" aria-label="Nhóm">{Object.entries(BGROUP).map(([k, g]) =>
          <button type="button" key={k} role="radio" aria-checked={grp === k} className={`pill${grp === k ? ' on' : ''}`} onClick={() => setGrp(k)}>{g.e} {g.l}</button>)}</div>
        <div className="row"><button className="btn" disabled={!title.trim()}>Thêm vào danh sách</button></div>
        <button type="button" className="linkish" onClick={() => setIdeas(v => !v)} aria-expanded={ideas}>{ideas ? 'Ẩn gợi ý' : 'Chưa nghĩ ra? Xem 40 gợi ý'}</button>
        {ideas && <div className="bk-ideas">{BUCKET_IDEAS.filter(([t]) => !have.has(t.toLowerCase())).map(([t, g]) =>
          <button type="button" key={t} className="chip" onClick={() => add(t, g)}>{BGROUP[g].e} {t}</button>)}</div>}
      </form>}
      {total > 0 && <div className="seg" role="radiogroup" aria-label="Lọc">
        {[['all', 'Tất cả'], ...Object.entries(BGROUP).map(([k, g]) => [k, `${g.e} ${g.l}`]), ['done', '✓ Đã làm']].map(([k, l]) =>
          <button key={k} role="radio" aria-checked={flt === k} className={`pill${flt === k ? ' on' : ''}`} onClick={() => setFlt(k)}>{l}</button>)}
      </div>}
      {list === null && <SkelList n={3} />}
      {sorted.map(i => {
        const mine = i.hearts.includes(me.id), theirs = i.hearts.some(h => h !== me.id)
        return <div key={i.id} className={`k bk-it${i.done_at ? ' done' : ''}${both(i) ? ' both' : ''}`}>
          <div className="bk-top">
            <button className={`bk-check${i.done_at ? ' on' : ''}`} onClick={() => markDone(i)} aria-pressed={!!i.done_at} aria-label={i.done_at ? `Bỏ đánh dấu đã làm "${i.title}"` : `Đánh dấu đã cùng làm "${i.title}"`}>{i.done_at ? '✓' : ''}</button>
            <div className="bk-t"><b>{i.title}</b><span className="s">{BGROUP[i.grp]?.e} {BGROUP[i.grp]?.l}{both(i) ? ' · 💞 cả hai cùng muốn' : theirs && !mine ? ` · ${pn} muốn làm` : ''}{i.done_at ? ` · xong ${new Date(i.done_at).toLocaleDateString('vi-VN')}` : ''}</span></div>
            <button className={`bk-heart${mine ? ' on' : ''}`} onClick={() => heart(i)} aria-pressed={mine} aria-label={mine ? 'Bỏ thích' : 'Mình cũng muốn làm'}>{mine ? '♥' : '♡'}{i.hearts.length > 0 && <small>{i.hearts.length}</small>}</button>
          </div>
          <div className="bk-act">
            {!i.done_at && <button className="pill" onClick={() => toPlan(i)} disabled={busy === i.id}>{i.plan_id ? 'Mở kế hoạch' : 'Lên kế hoạch'}</button>}
            {i.done_at && (i.moment_id ? <Link className="pill" href={`/moments?open=${i.moment_id}`}>Xem khoảnh khắc</Link>
              : <Link className="pill" href={`/moments?new=1&bucket=${i.id}&title=${encodeURIComponent(i.title)}`}>+ Lưu khoảnh khắc</Link>)}
            <button className="pill" onClick={() => del(i)}>Xóa</button>
          </div>
        </div>
      })}
      {list && total > 0 && sorted.length === 0 && <div className="k s">Không có việc nào trong nhóm này.</div>}
    </div>
  </>
}
