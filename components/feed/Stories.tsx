'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Avatar from '@/components/Avatar'
import { sb } from '@/lib/supabase'
import { sign } from '@/lib/media'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { BGS, BG_DARK_TEXT, LIMITS, REACTS, ago, checkFile, reactOf, removeFiles, uploadFeedFile, type Story } from '@/lib/feed'
import { ask, toast } from '@/lib/toast'

// Story (tin 24 giờ, phase31.sql). Hàng tin kiểu Facebook ở đầu Bảng tin (và Trang chủ), trình xem toàn màn hình, khung tạo tin.
const SEC_IMG = 5

export function useStories() {
  const { me, space } = useApp()
  const [list, setList] = useState<Story[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({}); const [err, setErr] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await sb.from('stories').select('*, story_views(viewer,seen_at,reaction)').gt('expires_at', new Date().toISOString()).order('created_at')
    if (error) { setErr(true); setList([]); return }
    const l = data as Story[]; setList(l)
    setUrls(await sign(l.flatMap(s => [s.path, s.thumb_path]), 3600))
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!space?.id) return
    const ch = sb.channel(`stories-${space.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'stories', filter: `space_id=eq.${space.id}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'story_views', filter: `space_id=eq.${space.id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space?.id, load])
  const seenAll = (uid: string) => (list ?? []).filter(s => s.author === uid).every(s => s.author === me.id || s.story_views?.some(v => v.viewer === me.id))
  return { list, urls, load, err, seenAll }
}

export function StoryTray({ st, compact, autoOpen }: { st: ReturnType<typeof useStories>; compact?: boolean; autoOpen?: boolean }) {
  const { me, partner } = useApp()
  const [view, setView] = useState<string | null>(null); const [make, setMake] = useState(false)
  // mở từ thông báo "đã thêm tin mới": tự mở tin của người ấy khi đã tải xong
  const auto = useRef(!!autoOpen)
  useEffect(() => { if (auto.current && st.list && partner && st.list.some(s => s.author === partner.id)) { auto.current = false; setView(partner.id) } }, [st.list, partner])
  if (st.err) return null
  const people = [partner, me].filter(Boolean).filter(p => (st.list ?? []).some(s => s.author === p.id))
  const cover = (uid: string) => { const l = (st.list ?? []).filter(s => s.author === uid); return l[l.length - 1] }
  return <>
    <div className={`st-tray${compact ? ' compact' : ''}`} role="list" aria-label="Tin 24 giờ">
      <button role="listitem" className="st-card st-new" onClick={() => setMake(true)} aria-label="Tạo tin mới">
        <span className="st-new-top"><Avatar p={me} size={compact ? 40 : 56} /></span><span className="st-plus" aria-hidden="true">+</span><b>Tạo tin</b>
      </button>
      {st.list === null && <span className="st-card skel" />}
      {people.map(p => { const c = cover(p.id), unseen = !st.seenAll(p.id), src = c.kind === 'text' ? null : st.urls[c.thumb_path ?? ''] ?? (c.kind === 'image' ? st.urls[c.path ?? ''] : null)
        return <button key={p.id} role="listitem" className="st-card" onClick={() => setView(p.id)} aria-label={`Tin của ${p.id === me.id ? 'bạn' : p.display_name}${unseen ? ', chưa xem' : ''}`}
          style={c.kind === 'text' ? { background: BGS[c.bg ?? 'b1'] } : undefined}>
          {src && <img src={src} alt="" />}
          {c.kind === 'text' && <span className="st-txt" style={{ color: BG_DARK_TEXT.has(c.bg ?? '') ? '#4A1D35' : '#fff' }}>{c.body}</span>}
          <span className={`st-ring${unseen ? ' unseen' : ''}`}><Avatar p={p} size={compact ? 30 : 36} /></span>
          <b>{p.id === me.id ? 'Tin của bạn' : p.display_name}</b>
        </button> })}
    </div>
    {view && <StoryViewer st={st} start={view} onClose={() => setView(null)} />}
    {make && <StoryCreator onClose={() => setMake(false)} onDone={() => { setMake(false); st.load() }} />}
  </>
}

export function StoryViewer({ st, start, onClose, archive }: { st: { list: Story[] | null; urls: Record<string, string>; load: () => void }; start: string; onClose: () => void; archive?: boolean }) {
  const { me, partner, space } = useApp()
  const order = archive ? [me.id] : [start, ...[partner?.id, me.id].filter(x => x && x !== start)] as string[]
  const groups = order.map(uid => (st.list ?? []).filter(s => s.author === uid)).filter(g => g.length)
  const [gi, setGi] = useState(0)
  const g = groups[gi] ?? []
  // bắt đầu ở tin đầu tiên chưa xem của người đó
  const [si, setSi] = useState(() => { const f = g.findIndex(s => s.author !== me.id && !s.story_views?.some(v => v.viewer === me.id)); return archive ? g.length - 1 : f < 0 ? 0 : f })
  const s = g[si]
  const [prog, setProg] = useState(0); const [paused, setPaused] = useState(false); const [reply, setReply] = useState(''); const [sent, setSent] = useState<string | null>(null)
  const vid = useRef<HTMLVideoElement>(null), raf = useRef(0), t0 = useRef(0), acc = useRef(0), down = useRef<{ x: number; y: number; t: number } | null>(null)
  const author = s?.author === me.id ? me : partner
  const total = s?.kind === 'video' ? Math.max(1, s.duration ?? 15) : SEC_IMG

  const next = useCallback(() => { if (si < g.length - 1) setSi(si + 1); else if (gi < groups.length - 1) { setGi(gi + 1); setSi(0) } else onClose() }, [si, g.length, gi, groups.length, onClose])
  const prev = () => { if (si > 0) setSi(si - 1); else if (gi > 0) { const pg = groups[gi - 1]; setGi(gi - 1); setSi(pg.length - 1) } else setProg(0) }

  // đã xem
  useEffect(() => {
    if (!s || s.author === me.id || archive) return
    if (!s.story_views?.some(v => v.viewer === me.id)) sb.from('story_views').upsert({ story_id: s.id, space_id: space.id }, { onConflict: 'story_id,viewer', ignoreDuplicates: true }).then(() => reloadHome(me.id, true))
  }, [s?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // thanh tiến độ: ảnh/chữ 5 giây; video theo thời lượng thật
  useEffect(() => {
    setProg(0); acc.current = 0; t0.current = performance.now(); setSent(null)
    if (!s) return
    if (s.kind === 'video') return
    const tick = (now: number) => {
      const p = Math.min(1, (acc.current + (paused ? 0 : now - t0.current)) / (total * 1000)); setProg(p)
      if (p >= 1) { next(); return } raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf.current)
  }, [s?.id, paused]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (paused) { acc.current += performance.now() - t0.current } else t0.current = performance.now(); if (vid.current) paused ? vid.current.pause() : vid.current.play().catch(() => { }) }, [paused])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); if (e.key === ' ') { e.preventDefault(); setPaused(p => !p) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  if (!s) return null

  const react = async (k: string) => {
    await sb.from('story_views').upsert({ story_id: s.id, space_id: space.id }, { onConflict: 'story_id,viewer', ignoreDuplicates: true })
    const { error } = await sb.from('story_views').update({ reaction: k }).eq('story_id', s.id).eq('viewer', me.id)
    if (error) { toast.err('Không thả được cảm xúc'); return }
    setSent(reactOf(k)?.e ?? '❤️'); notifyPartner('story-react', reactOf(k)?.e, s.id); try { navigator.vibrate?.(15) } catch { }
  }
  const sendReply = async () => {
    const b = reply.trim(); if (!b) return
    const what = s.kind === 'text' ? `“${(s.body ?? '').slice(0, 60)}”` : s.kind === 'video' ? 'video' : `ảnh${s.body ? ` “${s.body.slice(0, 40)}”` : ''}`
    const { error } = await sb.from('messages').insert({ space_id: space.id, body: `↩️ Trả lời tin ${what} của bạn:\n${b}` })
    if (error) { toast.err('Không gửi được'); return }
    setReply(''); setPaused(false); setSent('💬'); notifyPartner('message', b)
  }
  const del = async () => {
    setPaused(true)
    if (!await ask('Xóa tin này?')) { setPaused(false); return }
    const { error } = await sb.from('stories').delete().eq('id', s.id)
    if (error) { toast.err('Không xóa được'); setPaused(false); return }
    removeFiles([s.path, s.thumb_path]); toast.ok('Đã xóa tin'); st.load(); onClose()
  }
  const views = (s.story_views ?? []).filter(v => v.viewer !== me.id)
  const pd = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button,input,textarea')) return; down.current = { x: e.clientX, y: e.clientY, t: Date.now() }; setTimeout(() => { if (down.current) setPaused(true) }, 220) }
  const pu = (e: React.PointerEvent) => {
    const d = down.current; down.current = null; if (!d) return
    const dy = e.clientY - d.y, held = Date.now() - d.t > 220
    setPaused(false)
    if (dy > 90) { onClose(); return }      // vuốt xuống để đóng
    if (held) return
    const w = (e.currentTarget as HTMLElement).getBoundingClientRect().width
    if (e.clientX < w / 3) prev(); else next()
  }
  return <div className="sv" role="dialog" aria-modal="true" aria-label={`Tin của ${author?.display_name ?? 'người ấy'}`} onPointerDown={pd} onPointerUp={pu} onPointerCancel={() => { down.current = null; setPaused(false) }}>
    <div className="sv-stage" style={s.kind === 'text' ? { background: BGS[s.bg ?? 'b1'] } : undefined}>
      {s.kind === 'image' && s.path && st.urls[s.path] && <img src={st.urls[s.path]} alt={s.body ?? 'Ảnh trong tin'} />}
      {s.kind === 'video' && s.path && st.urls[s.path] && <video key={s.id} ref={vid} src={st.urls[s.path]} poster={s.thumb_path ? st.urls[s.thumb_path] : undefined} autoPlay playsInline
        onTimeUpdate={e => { const v = e.currentTarget; if (v.duration) setProg(v.currentTime / v.duration) }} onEnded={next} />}
      {s.kind === 'text' && <p className="sv-text" style={{ color: BG_DARK_TEXT.has(s.bg ?? '') ? '#4A1D35' : '#fff' }}>{s.body}</p>}
      {s.kind !== 'text' && s.body && <p className="sv-cap">{s.body}</p>}
      {sent && <span className="sv-sent" aria-live="polite">{sent}</span>}
    </div>
    <div className="sv-bars" aria-hidden="true">{g.map((x, i) => <i key={x.id}><b style={{ width: `${i < si ? 100 : i === si ? prog * 100 : 0}%` }} /></i>)}</div>
    <div className="sv-top">
      <Avatar p={author} size={36} /><div className="sv-who"><b>{s.author === me.id ? 'Tin của bạn' : author?.display_name}</b><span>{ago(s.created_at)}{archive && new Date(s.expires_at) < new Date() ? ' · đã hết hạn' : ''}</span></div>
      <button className="sv-btn" onClick={() => setPaused(p => !p)} aria-label={paused ? 'Phát tiếp' : 'Tạm dừng'}>{paused ? '▶' : '❚❚'}</button>
      {s.author === me.id && <button className="sv-btn" onClick={del} aria-label="Xóa tin">🗑️</button>}
      <button className="sv-btn" onClick={onClose} aria-label="Đóng">✕</button>
    </div>
    <div className="sv-bot">
      {s.author === me.id ? <div className="sv-views">{views.length ? views.map(v => <span key={v.viewer}>👁 {partner?.display_name ?? 'Người ấy'} đã xem · {ago(v.seen_at)}{v.reaction ? ` · ${reactOf(v.reaction)?.e}` : ''}</span>) : <span>Chưa có ai xem</span>}</div>
        : <>
          <div className="sv-rx">{REACTS.slice(0, 6).map(r => <button key={r.k} onClick={() => react(r.k)} aria-label={r.l}>{r.e}</button>)}</div>
          <div className="sv-reply"><input value={reply} onChange={e => setReply(e.target.value)} onFocus={() => setPaused(true)} onBlur={() => { if (!reply) setPaused(false) }}
            onKeyDown={e => { if (e.key === 'Enter') sendReply() }} placeholder={`Trả lời ${author?.display_name ?? ''}…`} aria-label="Trả lời tin" maxLength={500} />
            <button onClick={sendReply} disabled={!reply.trim()} aria-label="Gửi trả lời">➤</button></div>
        </>}
    </div>
  </div>
}

export function StoryCreator({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { me, space } = useApp()
  const [mode, setMode] = useState<'pick' | 'text' | 'media'>('pick')
  const [f, setF] = useState<File | null>(null); const [url, setUrl] = useState(''); const [body, setBody] = useState(''); const [bg, setBg] = useState('b1')
  const [busy, setBusy] = useState(false); const [prog, setProg] = useState(0); const inp = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const pick = async (l: FileList | null) => {
    const x = l?.[0]; if (!x) return
    const e = await checkFile(x, LIMITS.storySec); if (e) { toast.err(e); return }
    setF(x); setUrl(URL.createObjectURL(x)); setMode('media')
  }
  const post = async () => {
    if (busy) return
    setBusy(true)
    try {
      let row: any = { space_id: space.id, kind: 'text', body: body.trim(), bg }
      if (mode === 'media' && f) {
        const u = await uploadFeedFile(space.id, me.id, f, setProg)
        row = { space_id: space.id, kind: u.kind, path: u.path, thumb_path: u.thumb_path, duration: u.duration, body: body.trim() || null }
      }
      const { data, error } = await sb.from('stories').insert(row).select('id').single()
      if (error) { removeFiles([row.path, row.thumb_path]); throw error }
      notifyPartner('story', row.body?.slice(0, 60) || undefined, data.id)
      toast.ok('Đã đăng tin, tự ẩn sau 24 giờ'); onDone()
    } catch (e: any) { toast.err('Không đăng được tin: ' + (e?.message ?? e)) } finally { setBusy(false) }
  }
  return <div className="sv sc" role="dialog" aria-modal="true" aria-label="Tạo tin">
    <div className="sv-top"><b className="sc-h">Tạo tin</b><button className="sv-btn" onClick={onClose} disabled={busy} aria-label="Đóng">✕</button></div>
    <input ref={inp} type="file" hidden accept="image/*,video/*" onChange={e => { pick(e.target.files); e.target.value = '' }} />
    {mode === 'pick' && <div className="sc-pick">
      <button className="sc-opt" style={{ background: BGS.b4 }} onClick={() => inp.current?.click()}><span aria-hidden="true">🖼️</span>Ảnh hoặc video<small>Video tối đa {LIMITS.storySec} giây</small></button>
      <button className="sc-opt" style={{ background: BGS.b1 }} onClick={() => setMode('text')}><span aria-hidden="true">Aa</span>Tin chữ</button>
    </div>}
    {mode === 'text' && <div className="sv-stage" style={{ background: BGS[bg] }}>
      <textarea className="sc-text" style={{ color: BG_DARK_TEXT.has(bg) ? '#4A1D35' : '#fff' }} value={body} onChange={e => setBody(e.target.value)} maxLength={300} placeholder="Bắt đầu nhập" autoFocus aria-label="Nội dung tin" />
    </div>}
    {mode === 'media' && f && <div className="sv-stage">
      {f.type.startsWith('video/') ? <video src={url} autoPlay loop muted playsInline /> : <img src={url} alt="" />}
      <input className="sc-cap" value={body} onChange={e => setBody(e.target.value)} maxLength={300} placeholder="Thêm chữ lên tin…" aria-label="Chữ trên tin" />
    </div>}
    {mode !== 'pick' && <div className="sv-bot sc-bot">
      {mode === 'text' && <div className="fd-bgs" role="radiogroup" aria-label="Nền">{Object.entries(BGS).map(([k, v]) => <button key={k} role="radio" aria-checked={bg === k} className={`fd-bg${bg === k ? ' on' : ''}`} style={{ background: v }} onClick={() => setBg(k)} aria-label={`Nền ${k}`} />)}</div>}
      <div className="row"><button className="btn ghost" onClick={() => { setMode('pick'); setF(null); setBody('') }} disabled={busy}>Quay lại</button>
        <button className="btn" onClick={post} disabled={busy || (mode === 'text' && !body.trim())}>{busy ? (prog ? `Đang tải ${prog}%` : 'Đang đăng…') : 'Chia sẻ lên tin'}</button></div>
    </div>}
  </div>
}
