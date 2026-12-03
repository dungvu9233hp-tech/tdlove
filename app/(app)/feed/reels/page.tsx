'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Avatar from '@/components/Avatar'
import Comments from '@/components/feed/Comments'
import Composer from '@/components/feed/Composer'
import ReactButton from '@/components/feed/ReactButton'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { POST_SELECT, ago, markSeen, myReaction, reactOf, setReaction, signPosts, type Post, type ReactKey } from '@/lib/feed'
import { toast } from '@/lib/toast'
import '@/components/feed/feed.css'

// Reels: video dọc cuộn từng cái một (scroll-snap). Video đang hiện tự phát, lướt đi thì dừng.
// Nhấn đúp để thả tim, nút bên phải: cảm xúc, bình luận, gửi vào Chat, bật/tắt tiếng.
export default function Reels() {
  const { me, partner, space } = useApp(); const r = useRouter()
  const [list, setList] = useState<Post[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({}); const [err, setErr] = useState('')
  const [muted, setMuted] = useState(true); const [cur, setCur] = useState(0); const [cm, setCm] = useState<Post | null>(null); const [comp, setComp] = useState(false)
  const [burst, setBurst] = useState<string | null>(null); const [more, setMore] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null), vids = useRef<Record<string, HTMLVideoElement | null>>({}), taps = useRef<{ t: number; id: string }>({ t: 0, id: '' })

  const load = useCallback(async (before?: string) => {
    const q = await sb.from('posts').select(POST_SELECT).eq('kind', 'reel').lt('created_at', before ?? new Date(Date.now() + 60000).toISOString()).order('created_at', { ascending: false }).limit(8)
    if (q.error) { setErr(/posts/.test(q.error.message) ? 'Reels cần chạy supabase/phase31.sql trước.' : q.error.message); setList([]); return }
    const l = q.data as Post[], u = await signPosts(l)
    setUrls(a => ({ ...a, ...u })); setList(a => before ? [...(a ?? []), ...l.filter(x => !(a ?? []).some(y => y.id === x.id))] : l)
    return l
  }, [])
  useEffect(() => {
    load().then(l => {
      const o = new URLSearchParams(location.search).get('open'); if (!o || !l) return
      const i = l.findIndex(x => x.id === o)
      if (i > 0) setTimeout(() => box.current?.children[i]?.scrollIntoView({ block: 'start' }), 100)
      else if (i < 0) sb.from('posts').select(POST_SELECT).eq('id', o).maybeSingle().then(async x => { if (x.data) { const p = x.data as Post, u = await signPosts([p]); setUrls(a => ({ ...a, ...u })); setList(a => [p, ...(a ?? [])]) } })
    })
  }, [load])
  // reel nào hiện trên 60% màn hình thì phát, còn lại dừng
  useEffect(() => {
    const el = box.current; if (!el || !list?.length) return
    const io = new IntersectionObserver(es => es.forEach(e => {
      const i = Number((e.target as HTMLElement).dataset.i), p = list[i], v = p && vids.current[p.id]
      if (e.isIntersecting) { setCur(i); v?.play().catch(() => { }); if (p) setTimeout(() => markSeen(p, me.id), 1500); if (i >= list.length - 2) load(list[list.length - 1].created_at) }
      else if (v) { v.pause(); v.currentTime = 0 }
    }), { root: el, threshold: .6 })
    Array.from(el.children).forEach(c => io.observe(c)); return () => io.disconnect()
  }, [list, me.id, load])
  useEffect(() => { Object.values(vids.current).forEach(v => { if (v) v.muted = muted }) }, [muted])

  const upd = (p: Post) => setList(a => a && a.map(x => x.id === p.id ? p : x))
  const react = async (p: Post, k: ReactKey | null) => {
    const prev = p.post_reactions
    upd({ ...p, post_reactions: k ? [...prev.filter(x => x.user_id !== me.id), { user_id: me.id, kind: k }] : prev.filter(x => x.user_id !== me.id) })
    if (!await setReaction(p, me.id, k)) { upd({ ...p, post_reactions: prev }); toast.err('Không thả được cảm xúc'); return }
    if (k && !prev.some(x => x.user_id === me.id) && p.author !== me.id) notifyPartner('post-react', reactOf(k)?.e, p.id)
  }
  const tap = (p: Post) => {
    const now = Date.now()
    if (taps.current.id === p.id && now - taps.current.t < 300) {    // nhấn đúp: thả tim
      taps.current = { t: 0, id: '' }; setBurst(p.id); setTimeout(() => setBurst(null), 800)
      if (myReaction(p, me.id) !== 'love') react(p, 'love'); return
    }
    taps.current = { t: now, id: p.id }
    setTimeout(() => { if (taps.current.t === now) { const v = vids.current[p.id]; if (v) v.paused ? v.play().catch(() => { }) : v.pause() } }, 300)
  }
  const toChat = async (p: Post) => {
    const { error } = await sb.from('messages').insert({ space_id: space.id, body: `🎬 Nhắc lại reel: “${(p.body || 'reel không chú thích').slice(0, 100)}”` })
    if (error) toast.err('Không gửi được'); else { toast.ok('Đã gửi vào Chat'); notifyPartner('message', p.body.slice(0, 80) || 'Reel') }
  }
  const del = async (p: Post) => {
    setMore(null)
    const { error } = await sb.from('posts').delete().eq('id', p.id)
    if (error) { toast.err('Không xóa được'); return }
    sb.storage.from('media').remove(p.post_media.flatMap(m => [m.path, m.thumb_path]).filter(Boolean) as string[]).then(() => { })
    setList(a => a && a.filter(x => x.id !== p.id)); toast.ok('Đã xóa reel')
  }

  return <div className="rl-page">
    <div className="rl-top"><button className="sv-btn" onClick={() => r.push('/feed')} aria-label="Về Bảng tin">‹</button><b>Reels</b>
      <button className="sv-btn" onClick={() => setMuted(m => !m)} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}>{muted ? '🔇' : '🔊'}</button>
      <button className="sv-btn" onClick={() => setComp(true)} aria-label="Tạo reel">＋</button></div>
    {err && <div className="rl-empty"><b>Chưa dùng được</b><span>{err}</span></div>}
    {list?.length === 0 && !err && <div className="rl-empty"><span style={{ fontSize: 52 }}>🎬</span><b>Chưa có reel nào</b><span>Quay một video dọc ngắn (tối đa 90 giây) cho {partner?.display_name ?? 'người ấy'} xem nhé!</span><button className="btn" onClick={() => setComp(true)}>Tạo reel đầu tiên</button></div>}
    <div className="rl" ref={box}>
      {list?.map((p, i) => { const m = p.post_media[0], a = p.author === me.id ? me : partner, mine = myReaction(p, me.id), n = p.post_comments[0]?.count ?? 0
        const near = Math.abs(i - cur) <= 1
        return <section key={p.id} className="rl-it" data-i={i} aria-label={`Reel của ${a?.display_name}`}>
          {m && near && urls[m.path] ? <video ref={v => { vids.current[p.id] = v }} src={urls[m.path]} poster={m.thumb_path ? urls[m.thumb_path] : undefined} loop playsInline muted={muted} preload="metadata" onClick={() => tap(p)} />
            : m?.thumb_path && urls[m.thumb_path] ? <img src={urls[m.thumb_path]} alt="" /> : <span className="skel" />}
          {burst === p.id && <span className="rl-burst" aria-hidden="true">❤️</span>}
          <div className="rl-side">
            <span className="rl-av"><Avatar p={a} size={44} /></span>
            <span className="rl-b"><ReactButton value={mine} onPick={k => react(p, k)} compact /><small>{p.post_reactions.length || ''}</small></span>
            <span className="rl-b"><button className="fd-act" onClick={() => setCm(p)} aria-label={`Bình luận (${n})`}><span className="fd-act-i" aria-hidden="true">💬</span></button><small>{n || ''}</small></span>
            <span className="rl-b"><button className="fd-act" onClick={() => toChat(p)} aria-label="Gửi vào Chat"><span className="fd-act-i" aria-hidden="true">↗️</span></button></span>
            {p.author === me.id && <span className="rl-b"><button className="fd-act" onClick={() => setMore(more === p.id ? null : p.id)} aria-label="Tùy chọn"><span className="fd-act-i" aria-hidden="true">⋯</span></button>
              {more === p.id && <span className="fd-menu rl-menu" role="menu"><button role="menuitem" onClick={() => del(p)}>🗑️ Xóa reel</button></span>}</span>}
          </div>
          <div className="rl-cap"><b>{a?.display_name}</b> <span>· {ago(p.created_at)}{p.author === me.id && p.post_views.some(v => v.user_id !== me.id) ? ` · ${partner?.display_name ?? 'Người ấy'} đã xem` : ''}</span>
            {p.body && <p>{p.body}</p>}{p.feeling && <span>đang cảm thấy {p.feeling}</span>}</div>
        </section> })}
    </div>
    {cm && <div className="ask-bg" onClick={() => setCm(null)}>
      <div className="ask rl-cm" role="dialog" aria-modal="true" aria-label="Bình luận" onClick={e => e.stopPropagation()}>
        <div className="more-h"><b>Bình luận</b><button className="pill" onClick={() => setCm(null)}>Đóng</button></div>
        <Comments post={cm} autoFocus onCount={c => upd({ ...cm, post_comments: [{ count: c }] })} />
      </div>
    </div>}
    {comp && <Composer reel onClose={() => setComp(false)} onDone={async p => { setComp(false); if (p.kind !== 'reel') { toast.info('Đã đăng lên Bảng tin (không phải reel)'); return } const u = await signPosts([p]); setUrls(a => ({ ...a, ...u })); setList(a => [p, ...(a ?? [])]); box.current?.scrollTo({ top: 0 }) }} />}
  </div>
}
