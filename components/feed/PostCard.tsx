'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Avatar from '@/components/Avatar'
import MediaGrid from './MediaGrid'
import Comments from './Comments'
import ReactButton, { ReactSummary } from './ReactButton'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { BGS, BG_DARK_TEXT, ago, markSeen, myReaction, reactOf, setReaction, type Post, type ReactKey } from '@/lib/feed'
import { toast } from '@/lib/toast'

// Một bài trên Bảng tin: tác giả, thời gian, cảm xúc, chữ (dài thì "Xem thêm"), lưới ảnh, tóm tắt cảm xúc, nút Thích / Bình luận / Gửi.
export default function PostCard({ p, urls, onChange, onEdit, onDelete, openComments }: {
  p: Post; urls: Record<string, string>; onChange: (p: Post) => void; onEdit: (p: Post) => void; onDelete: (p: Post) => void; openComments?: boolean
}) {
  const { me, partner } = useApp()
  const author = p.author === me.id ? me : partner, other = partner?.display_name ?? 'Người ấy'
  const [more, setMore] = useState(false); const [cm, setCm] = useState(!!openComments); const [menu, setMenu] = useState(false); const [who, setWho] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const mine = myReaction(p, me.id), count = p.post_comments[0]?.count ?? 0
  // Thấy bài trên màn hình 1 giây thì tính là đã xem
  useEffect(() => {
    if (p.author === me.id || p.post_views.some(v => v.user_id === me.id) || !ref.current) return
    let t: any; const io = new IntersectionObserver(([e]) => { clearTimeout(t); if (e.isIntersecting) t = setTimeout(() => markSeen(p, me.id), 1000) }, { threshold: .5 })
    io.observe(ref.current); return () => { io.disconnect(); clearTimeout(t) }
  }, [p, me.id])
  useEffect(() => { if (openComments) setCm(true) }, [openComments])

  const react = async (k: ReactKey | null) => {
    const prev = p.post_reactions
    const next = k ? [...prev.filter(r => r.user_id !== me.id), { user_id: me.id, kind: k }] : prev.filter(r => r.user_id !== me.id)
    onChange({ ...p, post_reactions: next })
    if (!await setReaction(p, me.id, k)) { onChange({ ...p, post_reactions: prev }); toast.err('Không thả được cảm xúc'); return }
    if (k && !prev.some(r => r.user_id === me.id) && p.author !== me.id) notifyPartner('post-react', reactOf(k)?.e, p.id)
  }
  const toChat = async () => {
    const snippet = (p.body || (p.kind === 'reel' ? 'một reel' : 'một bài có ảnh')).slice(0, 120)
    const { error } = await sb.from('messages').insert({ space_id: p.space_id, body: `📰 Nhắc lại bài trên Bảng tin: “${snippet}”` })
    if (error) toast.err('Không gửi được'); else { toast.ok(`Đã gửi vào Chat cho ${other}`); notifyPartner('message', snippet) }
  }
  const textOnly = !!p.bg && !p.post_media.length && p.body.length <= 150
  const long = !textOnly && p.body.length > 300
  const seen = p.author === me.id && p.post_views.some(v => v.user_id !== me.id)
  return <article ref={ref} className="k fd-post" aria-label={`Bài của ${author?.display_name ?? 'người ấy'}`}>
    <header className="fd-h">
      <Avatar p={author} size={42} />
      <div className="fd-who">
        <b>{author?.display_name ?? 'Người ấy'}{p.feeling && <span className="fd-feel"> đang cảm thấy {p.feeling}</span>}{p.place && <span className="fd-feel"> tại 📍{p.place}</span>}</b>
        <span className="s">{ago(p.created_at)}{p.edited_at ? ' · đã sửa' : ''}{p.kind === 'reel' ? ' · 🎬 Reels' : ''}{seen ? ` · ${other} đã xem` : ''}</span>
      </div>
      {p.author === me.id && <span className="fd-menu-w">
        <button className="fd-dots" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Tùy chọn bài viết">⋯</button>
        {menu && <span className="fd-menu" role="menu">
          <button role="menuitem" onClick={() => { setMenu(false); onEdit(p) }}>✏️ Sửa bài</button>
          <button role="menuitem" onClick={() => { setMenu(false); onDelete(p) }}>🗑️ Xóa bài</button>
        </span>}
      </span>}
    </header>
    {textOnly ? <div className="fd-bgtext" style={{ background: BGS[p.bg!], color: BG_DARK_TEXT.has(p.bg!) ? '#4A1D35' : '#fff' }}><p>{p.body}</p></div>
      : p.body && <p className={`fd-body${long && !more ? ' clamp' : ''}`}>{p.body}</p>}
    {long && <button className="linkish fd-seemore" onClick={() => setMore(m => !m)}>{more ? 'Ẩn bớt' : 'Xem thêm'}</button>}
    {p.kind === 'reel' && p.post_media[0] ? <Link href={`/feed/reels?open=${p.id}`} className="fd-reel" aria-label="Xem reel">
      {p.post_media[0].thumb_path && urls[p.post_media[0].thumb_path] ? <img src={urls[p.post_media[0].thumb_path]} alt="" /> : <span className="skel" />}
      <span className="fd-play big" aria-hidden="true">▶</span><span className="fd-reel-tag">🎬 Reels</span></Link>
      : <MediaGrid media={p.post_media} urls={urls} caption={p.body.slice(0, 60)} />}
    {(p.post_reactions.length > 0 || count > 0) && <div className="fd-stats">
      <ReactSummary list={p.post_reactions} onClick={() => setWho(w => !w)} />
      {count > 0 && <button className="linkish fd-cc" onClick={() => setCm(c => !c)}>{count} bình luận</button>}
    </div>}
    {who && <div className="s fd-who-list">{p.post_reactions.map(r => <span key={r.user_id}>{reactOf(r.kind)?.e} {r.user_id === me.id ? 'Bạn' : other}</span>)}</div>}
    <div className="fd-acts">
      <ReactButton value={mine} onPick={react} />
      <button className="fd-act" onClick={() => setCm(c => !c)} aria-expanded={cm}><span aria-hidden="true" className="fd-act-i">💬</span>Bình luận</button>
      <button className="fd-act" onClick={toChat}><span aria-hidden="true" className="fd-act-i">↗️</span>Gửi</button>
    </div>
    {cm && <Comments post={p} autoFocus={!openComments} onCount={n => { if (n !== count) onChange({ ...p, post_comments: [{ count: n }] }) }} />}
  </article>
}
