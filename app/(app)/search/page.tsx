'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Head from '@/components/Head'
import { SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'

// UX-08: tìm một lần trong Khoảnh khắc, Nhật ký, tin nhắn, Kế hoạch, Quán muốn thử, Cùng nhau làm.
// Gõ có dấu hay không dấu đều được (search_all trong phase30.sql). Nhật ký riêng tư của người kia không bao giờ hiện (RLS).
type R = { kind: string; id: string; title: string; sub: string; day: string | null }
const K: Record<string, { l: string; e: string; href: (r: R) => string }> = {
  moment: { l: 'Khoảnh khắc', e: '📷', href: r => `/moments?open=${r.id}` },
  diary: { l: 'Nhật ký', e: '📓', href: r => `/diary?month=${(r.day ?? '').slice(0, 7)}` },
  message: { l: 'Tin nhắn', e: '💬', href: () => '/chat' },
  plan: { l: 'Kế hoạch', e: '🗓️', href: r => `/plan/${r.id}` },
  place: { l: 'Quán muốn thử', e: '🍜', href: () => '/plan/wishlist' },
  bucket: { l: 'Cùng nhau làm', e: '✅', href: () => '/bucket' },
}
const dmy = (s: string | null) => s ? s.split('-').reverse().join('/') : ''

export default function Search() {
  const [q, setQ] = useState(''); const [res, setRes] = useState<R[] | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const seq = useRef(0)
  useEffect(() => {
    const t = q.trim(); if (t.length < 2) { setRes(null); return }
    const n = ++seq.current; setBusy(true)
    const h = setTimeout(async () => {
      const r = await sb.rpc('search_all', { q: t, lim: 8 })
      if (n !== seq.current) return
      setBusy(false)
      if (r.error) { setErr(/search_all/.test(r.error.message) ? 'Tìm kiếm cần chạy supabase/phase30.sql trước.' : r.error.message); return }
      setErr(''); setRes(r.data as R[])
    }, 300)
    return () => clearTimeout(h)
  }, [q])
  const groups = Object.keys(K).map(k => [k, (res ?? []).filter(r => r.kind === k)] as const).filter(([, l]) => l.length)
  return <>
    <Head t="Tìm kiếm" />
    <div className="b">
      <label className="k search-box"><span aria-hidden="true">🔎</span><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm khoảnh khắc, nhật ký, tin nhắn, quán…" aria-label="Tìm kiếm" enterKeyHint="search" />{q && <button className="tst-x" onClick={() => setQ('')} aria-label="Xóa ô tìm">×</button>}</label>
      {err && <div className="k pe s">{err}</div>}
      {q.trim().length < 2 && <div className="s" style={{ textAlign: 'center' }}>Gõ ít nhất 2 chữ. Không cần gõ dấu: "ho tay" vẫn ra "Hồ Tây".</div>}
      {busy && !res && <SkelList n={2} />}
      {res && !groups.length && !busy && <div className="k s">Không tìm thấy "{q.trim()}".</div>}
      <div aria-live="polite">{groups.map(([k, l]) => <section key={k} className="k lst" aria-label={K[k].l}>
        <b className="wait-h">{K[k].e} {K[k].l}</b>
        {l.map(r => <Link key={r.id} href={K[k].href(r)} className="rowl"><div><b className="clamp1">{r.title}</b><div className="s">{[r.sub, dmy(r.day)].filter(Boolean).join(' · ')}</div></div></Link>)}
      </section>)}</div>
    </div>
  </>
}
