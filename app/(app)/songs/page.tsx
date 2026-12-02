'use client'
import { useCallback, useEffect, useState } from 'react'
import Head from '@/components/Head'
import { SkelList } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { ok, safeUrl } from '@/lib/util'
import { vnDay } from '@/lib/love'
import { toast, undoable } from '@/lib/toast'

// NEW-11: nhạc của hai đứa. Chỉ lưu link YouTube/Spotify, phát bằng trình nhúng chính thức (không tải/lưu tệp nhạc).
// "Bài hôm nay": ghim một bài cho ngày hôm nay, hiện trên đầu trang của cả hai.
type Song = { id: string; added_by: string; url: string; title: string | null; note: string | null; pinned_on: string | null; created_at: string }

function embedOf(u: string): string | null {
  try {
    const x = new URL(u)
    if (/(^|\.)youtube\.com$/.test(x.hostname)) { const id = x.searchParams.get('v') ?? x.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1]; return id ? `https://www.youtube-nocookie.com/embed/${id}` : null }
    if (x.hostname === 'youtu.be') { const id = x.pathname.slice(1).split('/')[0]; return id ? `https://www.youtube-nocookie.com/embed/${id}` : null }
    if (x.hostname === 'open.spotify.com') { const m = x.pathname.match(/\/(?:intl-[a-z]+\/)?(track|album|playlist|episode)\/([A-Za-z0-9]+)/); return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null }
  } catch { }
  return null
}
const SOURCE_OK = (u: string) => /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be|open\.spotify\.com)\//i.test(u)

export default function Songs() {
  const { me, space, partner } = useApp()
  const [list, setList] = useState<Song[] | null>(null); const [err, setErr] = useState('')
  const [url, setUrl] = useState(''); const [title, setTitle] = useState(''); const [note, setNote] = useState(''); const [play, setPlay] = useState<string | null>(null)
  const load = useCallback(async () => {
    const r = await sb.from('songs').select('*').order('created_at', { ascending: false })
    if (r.error) { setErr(/songs/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase30.sql trước.' : r.error.message); setList([]); return }
    setList(r.data as Song[])
  }, [])
  useEffect(() => { load() }, [load])
  const today = vnDay(), pinned = list?.find(s => s.pinned_on === today) ?? null

  const add = async () => {
    const u = safeUrl(url) ?? ''
    if (!SOURCE_OK(u) || !embedOf(u)) { toast.err('Dán link bài hát trên YouTube hoặc Spotify nhé'); return }
    const r = await sb.from('songs').insert({ space_id: space.id, url: u, title: title.trim() || null, note: note.trim() || null }).select('*').single()
    if (r.error) { toast.err('Không thêm được: ' + r.error.message); return }
    setList(a => [r.data as Song, ...(a ?? [])]); setUrl(''); setTitle(''); setNote('')
    notifyPartner('song', title.trim() || undefined)
  }
  const pin = async (s: Song) => {
    // bỏ ghim bài cũ của hôm nay rồi ghim bài này
    if (pinned && pinned.id !== s.id) await sb.from('songs').update({ pinned_on: null }).eq('id', pinned.id)
    const v = s.pinned_on === today ? null : today
    if (await ok(sb.from('songs').update({ pinned_on: v }).eq('id', s.id), 'Không ghim được')) { load(); if (v) toast.ok('Đã ghim làm "Bài hôm nay" 🎵') }
  }
  const del = (s: Song) => { let snap: Song[] = []
    undoable({ text: 'Đã xóa bài hát', hide: () => setList(a => { snap = a ?? []; return a && a.filter(x => x.id !== s.id) }),
      restore: () => setList(a => a && (a.some(x => x.id === s.id) ? a : snap.filter(x => x.id === s.id || a.some(y => y.id === x.id)))),
      commit: () => ok(sb.from('songs').delete().eq('id', s.id), 'Không xóa được') }) }
  const name = (s: Song) => s.title || (s.url.includes('spotify') ? 'Bài trên Spotify' : 'Bài trên YouTube')
  const Player = ({ s }: { s: Song }) => { const e = embedOf(s.url); return e ? <iframe className={`song-frame${s.url.includes('spotify') ? ' sp' : ''}`} src={e} title={name(s)} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /> : null }

  return <>
    <Head t="Nhạc của hai đứa" />
    <div className="b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {pinned && <div className="k pk" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><b>🎵 Bài hôm nay: {name(pinned)}</b>{pinned.note && <div className="s">{pinned.note}</div>}<Player s={pinned} /></div>}
      {!err && <form className="k" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={e => { e.preventDefault(); add() }}>
        <b>Thêm một bài</b>
        <label className="k s"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="Link YouTube hoặc Spotify" inputMode="url" aria-label="Link bài hát" /></label>
        <label className="k s"><input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} placeholder="Tên bài (không bắt buộc)" aria-label="Tên bài" /></label>
        <label className="k s"><input value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Vì sao bài này? (không bắt buộc)" aria-label="Ghi chú" /></label>
        <button className="btn" disabled={!url.trim()}>Thêm bài</button>
      </form>}
      {list === null && <SkelList n={2} />}
      {list?.map(s => <div key={s.id} className="k song" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 26 }} aria-hidden="true">{s.url.includes('spotify') ? '🟢' : '▶️'}</span>
          <div style={{ flex: 1, minWidth: 0 }}><b>{name(s)}</b><div className="s">{s.added_by === me.id ? 'Bạn' : partner?.display_name ?? 'Người ấy'} thêm{s.note ? ` · ${s.note}` : ''}</div></div>
        </div>
        {play === s.id && <Player s={s} />}
        <div className="seg"><button className="pill" onClick={() => setPlay(play === s.id ? null : s.id)}>{play === s.id ? 'Ẩn' : 'Nghe'}</button>
          <button className={`pill${s.pinned_on === today ? ' on' : ''}`} onClick={() => pin(s)}>{s.pinned_on === today ? '📌 Bài hôm nay' : 'Ghim hôm nay'}</button>
          <button className="pill" onClick={() => del(s)}>Xóa</button></div>
      </div>)}
      {list?.length === 0 && !err && <div className="k s">Chưa có bài nào. Bài hát đầu tiên hai đứa nghe cùng nhau là bài gì?</div>}
    </div>
  </>
}
