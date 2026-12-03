'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Head from '@/components/Head'
import Avatar from '@/components/Avatar'
import { SkelList } from '@/components/Skel'
import PostCard from '@/components/feed/PostCard'
import Composer from '@/components/feed/Composer'
import { StoryTray, StoryViewer, useStories } from '@/components/feed/Stories'
import { sb } from '@/lib/supabase'
import { sign } from '@/lib/media'
import { useApp } from '@/lib/ctx'
import { reloadHome } from '@/lib/home'
import { POST_SELECT, ago, removeFiles, signPosts, type Post, type Story } from '@/lib/feed'
import { toast, undoable } from '@/lib/toast'
import '@/components/feed/feed.css'

// Bảng tin của hai đứa (phase31.sql): Story ở trên, ô "Bạn đang nghĩ gì?", rồi bài viết, reel và khoảnh khắc mới xếp theo thời gian.
// Bài mới của người kia đến lúc đang xem thì hiện nút "Có bài mới" (không tự chen vào làm nhảy trang, như Facebook).
type Mo = { id: string; title: string; description: string | null; taken_on: string; place: string | null; author: string | null; created_at: string; media: { thumb_path: string | null; kind: string; sort: number }[] }
type Item = { t: 'post'; p: Post; at: string } | { t: 'moment'; m: Mo; at: string }
const PAGE = 10

export default function Feed() {
  const { me, partner, space } = useApp()
  const st = useStories()
  const [items, setItems] = useState<Item[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({})
  const [err, setErr] = useState(''); const [more, setMore] = useState(true); const [loading, setLoading] = useState(false)
  const [comp, setComp] = useState<null | { edit?: Post; reel?: boolean }>(null); const [fresh, setFresh] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null); const [archive, setArchive] = useState<{ list: Story[]; urls: Record<string, string> } | null>(null)
  const sentinel = useRef<HTMLDivElement>(null), oldest = useRef<string | null>(null)
  const [storyOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(location.search).get('story') === '1')

  const page = useCallback(async (reset: boolean) => {
    setLoading(true)
    const before = reset ? new Date(Date.now() + 60000).toISOString() : oldest.current
    if (!before) { setLoading(false); return }
    const q = await sb.from('posts').select(POST_SELECT).lt('created_at', before).order('created_at', { ascending: false }).limit(PAGE)
    if (q.error) { setErr(/posts/.test(q.error.message) ? 'Bảng tin cần chạy supabase/phase31.sql trước.' : q.error.message); setItems([]); setLoading(false); return }
    const posts = q.data as Post[], end = posts.length < PAGE
    const floor = end ? '1970-01-01T00:00:00Z' : posts[posts.length - 1].created_at
    // khoảnh khắc mới cũng hiện trên Bảng tin, trong cùng khoảng thời gian với trang bài này
    const mq = await sb.from('moments').select('id,title,description,taken_on,place,author,created_at,media(thumb_path,kind,sort)').is('deleted_at', null)
      .lt('created_at', before).gte('created_at', floor).order('created_at', { ascending: false }).limit(PAGE)
    const mos = (mq.data ?? []) as Mo[]
    const add: Item[] = [...posts.map(p => ({ t: 'post' as const, p, at: p.created_at })), ...mos.map(m => ({ t: 'moment' as const, m, at: m.created_at }))].sort((a, b) => a.at < b.at ? 1 : -1)
    const u1 = await signPosts(posts), u2 = await sign(mos.map(m => [...m.media].sort((a, b) => a.sort - b.sort)[0]?.thumb_path), 3600)
    setUrls(u => ({ ...u, ...u1, ...u2 }))
    setItems(a => reset ? add : [...(a ?? []), ...add.filter(x => !(a ?? []).some(y => y.t === x.t && (x.t === 'post' ? (y as any).p?.id === x.p.id : (y as any).m?.id === x.m.id)))])
    oldest.current = end ? null : floor; setMore(!end); setLoading(false)
  }, [])
  useEffect(() => { page(true) }, [page])
  // ?open=<id>: mở thẳng bài (từ thông báo)
  useEffect(() => {
    const q = new URLSearchParams(location.search), o = q.get('open'); if (!o) return
    setOpenId(o); window.history.replaceState(null, '', location.pathname)
    sb.from('posts').select(POST_SELECT).eq('id', o).maybeSingle().then(async r => {
      if (!r.data) return
      const p = r.data as Post, u = await signPosts([p]); setUrls(a => ({ ...a, ...u }))
      setItems(a => a && a.some(x => x.t === 'post' && x.p.id === p.id) ? a : [{ t: 'post', p, at: p.created_at }, ...(a ?? [])])
      setTimeout(() => document.getElementById(`post-${o}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
    })
  }, [])
  // cuộn tới cuối thì nạp tiếp
  useEffect(() => {
    const el = sentinel.current; if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && more && !loading) page(false) }, { rootMargin: '600px' })
    io.observe(el); return () => io.disconnect()
  }, [more, loading, page])
  // realtime: bài mới của người kia → nút "Có bài mới"; cảm xúc/bình luận → cập nhật bài đó
  useEffect(() => {
    const refresh = async (id: string) => {
      const { data } = await sb.from('posts').select(POST_SELECT).eq('id', id).maybeSingle()
      if (data) setItems(a => a && a.map(x => x.t === 'post' && x.p.id === id ? { ...x, p: data as Post } : x))
    }
    const ch = sb.channel(`feed-${space.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts', filter: `space_id=eq.${space.id}` }, (e: any) => { if (e.new.author !== me.id) setFresh(n => n + 1) })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_reactions', filter: `space_id=eq.${space.id}` }, (e: any) => { const id = e.new?.post_id ?? e.old?.post_id; if (id && (e.new?.user_id ?? e.old?.user_id) !== me.id) refresh(id) })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments', filter: `space_id=eq.${space.id}` }, (e: any) => { if (e.new.author !== me.id) refresh(e.new.post_id) })
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, me.id])
  useEffect(() => () => { reloadHome(me.id, true) }, [me.id])   // rời Bảng tin: cập nhật chấm "mới" ở Trang chủ

  const upd = (p: Post) => setItems(a => a && a.map(x => x.t === 'post' && x.p.id === p.id ? { ...x, p } : x))
  const del = (p: Post) => {
    let snap: Item[] = []
    undoable({
      text: 'Đã xóa bài viết',
      hide: () => setItems(a => { snap = a ?? []; return a && a.filter(x => !(x.t === 'post' && x.p.id === p.id)) }),
      restore: () => setItems(a => a && (a.some(x => x.t === 'post' && x.p.id === p.id) ? a : snap.filter(x => (x.t === 'post' && x.p.id === p.id) || a.includes(x)))),
      commit: async () => {
        const { error } = await sb.from('posts').delete().eq('id', p.id)
        if (error) { toast.err('Không xóa được bài'); return false }
        removeFiles(p.post_media.flatMap(m => [m.path, m.thumb_path])); return true
      },
    })
  }
  const openArchive = async () => {
    const { data, error } = await sb.from('stories').select('*, story_views(viewer,seen_at,reaction)').eq('author', me.id).order('created_at', { ascending: false }).limit(60)
    if (error) { toast.err(error.message); return }
    const l = data as Story[]; if (!l.length) { toast.info('Bạn chưa đăng tin nào'); return }
    setArchive({ list: l, urls: await sign(l.flatMap(s => [s.path, s.thumb_path]), 3600) })
  }
  const [arcView, setArcView] = useState<Story | null>(null)

  return <>
    <Head t="Bảng tin"><Link href="/feed/reels" className="pill">🎬 Reels</Link><button className="pill" onClick={openArchive}>Kho tin</button></Head>
    <div className="b fd-b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!err && <StoryTray st={st} autoOpen={storyOpen} />}
      {!err && <div className="k fd-new">
        <Avatar p={me} size={42} />
        <button className="fd-new-in" onClick={() => setComp({})}>{me.display_name ?? 'Bạn'} ơi, bạn đang nghĩ gì?</button>
        <button className="fd-new-ic" onClick={() => setComp({})} aria-label="Đăng ảnh hoặc video">🖼️</button>
        <button className="fd-new-ic" onClick={() => setComp({ reel: true })} aria-label="Tạo reel">🎬</button>
      </div>}
      {fresh > 0 && <button className="fd-fresh" onClick={() => { setFresh(0); page(true); document.querySelector('.fd-b')?.scrollTo({ top: 0, behavior: 'smooth' }) }}>↑ Có {fresh} bài mới của {partner?.display_name ?? 'người ấy'}</button>}
      {items === null && <SkelList n={3} lines={2} tall />}
      {items?.length === 0 && !err && <div className="k pe"><b>Bảng tin còn trống</b><div className="s">Đăng dòng trạng thái đầu tiên, một tấm ảnh, hay một reel cho {partner?.display_name ?? 'người ấy'} xem nhé!</div></div>}
      {items?.map(x => x.t === 'post'
        ? <div key={'p' + x.p.id} id={`post-${x.p.id}`}><PostCard p={x.p} urls={urls} onChange={upd} onEdit={p => setComp({ edit: p })} onDelete={del} openComments={openId === x.p.id} /></div>
        : <Link key={'m' + x.m.id} href={`/moments?open=${x.m.id}`} className="k fd-post fd-mo">
          <div className="fd-h"><Avatar p={x.m.author === me.id ? me : partner} size={42} /><div className="fd-who"><b>{x.m.author === me.id ? me.display_name : partner?.display_name} <span className="fd-feel">đã lưu một khoảnh khắc</span></b><span className="s">{ago(x.m.created_at)} · 📷 Khoảnh khắc</span></div></div>
          {(() => { const c = [...x.m.media].sort((a, b) => a.sort - b.sort)[0]; return c?.thumb_path && urls[c.thumb_path] ? <img className="fd-mo-img" src={urls[c.thumb_path]} alt="" /> : null })()}
          <b className="fd-mo-t">{x.m.title}</b><span className="s">{new Date(x.m.taken_on + 'T00:00:00').toLocaleDateString('vi-VN')}{x.m.place ? ` · ${x.m.place}` : ''}{x.m.media.length > 1 ? ` · ${x.m.media.length} ảnh/video` : ''}</span>
        </Link>)}
      <div ref={sentinel} />
      {loading && items && <SkelList n={1} lines={2} />}
      {items && items.length > 0 && !more && <div className="s" style={{ textAlign: 'center', padding: 12 }}>Hết rồi. Hai đứa đã cùng nhau đi xa thế này rồi đó 💕</div>}
    </div>
    {comp && <Composer edit={comp.edit} reel={comp.reel} onClose={() => setComp(null)} onDone={async p => {
      setComp(null)
      if (comp.edit) upd(p)
      else { const u = await signPosts([p]); setUrls(a => ({ ...a, ...u })); setItems(a => [{ t: 'post', p, at: p.created_at }, ...(a ?? [])]) }
    }} />}
    {archive && !arcView && <div className="ask-bg" onClick={() => setArchive(null)}>
      <div className="ask" role="dialog" aria-modal="true" aria-label="Kho tin" onClick={e => e.stopPropagation()}>
        <div className="more-h"><b>Kho tin của bạn</b><button className="pill" onClick={() => setArchive(null)}>Đóng</button></div>
        <div className="s">Chỉ bạn xem được các tin đã hết 24 giờ.</div>
        <div className="arc-grid">{archive.list.map(s => <button key={s.id} className="st-card" onClick={() => setArcView(s)} style={s.kind === 'text' ? { background: `var(--fill)` } : undefined} aria-label={`Tin ${ago(s.created_at)}`}>
          {s.kind !== 'text' && (s.thumb_path || s.path) && <img src={archive.urls[s.thumb_path ?? s.path!]} alt="" />}
          {s.kind === 'text' && <span className="st-txt">{s.body}</span>}<b>{new Date(s.created_at).toLocaleDateString('vi-VN')}</b></button>)}</div>
      </div>
    </div>}
    {archive && arcView && <StoryViewer archive start={me.id} st={{ list: [arcView], urls: archive.urls, load: () => openArchive() }} onClose={() => setArcView(null)} />}
  </>
}
