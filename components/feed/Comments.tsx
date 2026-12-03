'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Avatar from '@/components/Avatar'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { ago, type PComment, type Post } from '@/lib/feed'
import { ask, toast } from '@/lib/toast'

// Bình luận của một bài (một cấp trả lời). Nghe realtime để bình luận của người kia hiện ngay.
export default function Comments({ post, onCount, autoFocus }: { post: Post; onCount: (n: number) => void; autoFocus?: boolean }) {
  const { me, partner } = useApp()
  const [list, setList] = useState<PComment[] | null>(null); const [t, setT] = useState(''); const [reply, setReply] = useState<PComment | null>(null); const [busy, setBusy] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const who = (id: string) => id === me.id ? me : partner
  const load = useCallback(async () => {
    const { data, error } = await sb.from('post_comments').select('*').eq('post_id', post.id).order('created_at')
    if (!error) { setList(data as PComment[]); onCount(data.length) }
  }, [post.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const ch = sb.channel(`pc-${post.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments', filter: `post_id=eq.${post.id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [post.id, load])
  useEffect(() => { if (autoFocus) input.current?.focus() }, [autoFocus])

  const send = async () => {
    const b = t.trim(); if (!b || busy) return
    setBusy(true)
    const { data, error } = await sb.from('post_comments').insert({ post_id: post.id, space_id: post.space_id, body: b, parent_id: reply ? (reply.parent_id ?? reply.id) : null }).select().single()
    setBusy(false)
    if (error) { toast.err('Không gửi được bình luận: ' + error.message); return }
    setList(a => { const n = [...(a ?? []), data as PComment]; onCount(n.length); return n }); setT(''); setReply(null)
    notifyPartner('post-comment', b.slice(0, 80), post.id)
  }
  const del = async (c: PComment) => {
    if (!await ask('Xóa bình luận này?')) return
    const { error } = await sb.from('post_comments').delete().eq('id', c.id)
    if (error) { toast.err('Không xóa được'); return }
    setList(a => { const n = (a ?? []).filter(x => x.id !== c.id && x.parent_id !== c.id); onCount(n.length); return n })
  }
  const top = (list ?? []).filter(c => !c.parent_id)
  const Row = ({ c }: { c: PComment }) => <div className={`fc${c.parent_id ? ' rep' : ''}`}>
    <Avatar p={who(c.author)} size={c.parent_id ? 28 : 34} />
    <div className="fc-main">
      <div className="fc-bub"><b>{who(c.author)?.display_name ?? 'Người ấy'}</b><p>{c.body}</p></div>
      <div className="fc-meta s"><span>{ago(c.created_at)}</span>
        <button className="linkish" onClick={() => { setReply(c); input.current?.focus() }}>Trả lời</button>
        {(c.author === me.id || post.author === me.id) && <button className="linkish" onClick={() => del(c)}>Xóa</button>}</div>
    </div>
  </div>
  return <div className="fc-wrap">
    {list === null && <span className="s">Đang tải bình luận…</span>}
    {top.map(c => <div key={c.id}><Row c={c} />{(list ?? []).filter(r => r.parent_id === c.id).map(r => <Row key={r.id} c={r} />)}</div>)}
    {reply && <div className="s fc-replying">Đang trả lời {who(reply.author)?.display_name} · <button className="linkish" onClick={() => setReply(null)}>Thôi</button></div>}
    <div className="fc-new">
      <Avatar p={me} size={32} />
      <textarea ref={input} rows={1} value={t} maxLength={1000} onChange={e => setT(e.target.value)} placeholder={reply ? 'Viết câu trả lời…' : 'Viết bình luận…'} aria-label="Viết bình luận"
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send() } }} />
      <button className="fc-send" onClick={send} disabled={!t.trim() || busy} aria-label="Gửi bình luận">➤</button>
    </div>
  </div>
}
