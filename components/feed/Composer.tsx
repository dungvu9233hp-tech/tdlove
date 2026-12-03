'use client'
import { useEffect, useRef, useState } from 'react'
import Avatar from '@/components/Avatar'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { useDraft } from '@/lib/draft'
import { notifyPartner } from '@/lib/push'
import { BGS, BG_DARK_TEXT, FEELINGS, LIMITS, POST_SELECT, checkFile, removeFiles, uploadFeedFile, type Post } from '@/lib/feed'
import { toast } from '@/lib/toast'

type Pick = { f: File; url: string; video: boolean }

// Tạo/sửa bài. Bài chỉ có chữ ngắn (≤150 ký tự) chọn được nền màu. Một video dọc thì đăng được thành Reel.
// Sửa bài: chỉ sửa chữ, nền, cảm xúc, nơi chốn (ảnh/video giữ nguyên, như Facebook khi sửa nhanh).
export default function Composer({ edit, reel: reelStart, onClose, onDone }: { edit?: Post | null; reel?: boolean; onClose: () => void; onDone: (p: Post) => void }) {
  const { me, space, partner } = useApp()
  const [body, setBody] = useState(edit?.body ?? ''); const [bg, setBg] = useState<string | null>(edit?.bg ?? null)
  const [feeling, setFeeling] = useState<string | null>(edit?.feeling ?? null); const [place, setPlace] = useState(edit?.place ?? '')
  const [files, setFiles] = useState<Pick[]>([]); const [reel, setReel] = useState(!!reelStart)
  const [panel, setPanel] = useState<'' | 'feel' | 'place'>(''); const [busy, setBusy] = useState(false); const [prog, setProg] = useState(0)
  const draft = useDraft(edit ? null : `${me.id}:post`, body, setBody, '')
  const fileIn = useRef<HTMLInputElement>(null)
  useEffect(() => () => files.forEach(x => URL.revokeObjectURL(x.url)), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (reelStart) setTimeout(() => fileIn.current?.click(), 200) }, [reelStart])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [busy, onClose])

  const canBg = !files.length && body.length <= 150 && !edit?.post_media.length
  const oneVideo = files.length === 1 && files[0].video
  const add = async (list: FileList | null) => {
    if (!list) return
    const room = (reel ? 1 : LIMITS.postFiles) - files.length, picked = Array.from(list).slice(0, Math.max(room, 0)), errs: string[] = [], ok: Pick[] = []
    if (list.length > room) errs.push(reel ? 'Reel chỉ có một video' : `Tối đa ${LIMITS.postFiles} ảnh/video mỗi bài`)
    for (const f of picked) {
      if (reel && !f.type.startsWith('video/')) { errs.push(`${f.name}: Reel cần một video`); continue }
      const e = await checkFile(f, reel ? LIMITS.reelSec : LIMITS.postVideoSec); if (e) { errs.push(e); continue }
      ok.push({ f, url: URL.createObjectURL(f), video: f.type.startsWith('video/') })
    }
    if (errs.length) toast.err(errs.join('\n'))
    if (ok.length) { setFiles(a => [...a, ...ok]); setBg(null) }
  }
  const drop = (i: number) => setFiles(a => { URL.revokeObjectURL(a[i].url); return a.filter((_, k) => k !== i) })

  const submit = async () => {
    if (busy) return
    const text = body.trim()
    if (!edit && !text && !files.length) { toast.err('Viết gì đó hoặc chọn ảnh/video nhé'); return }
    if (reel && !oneVideo) { toast.err('Reel cần đúng một video'); return }
    if (reel) { const e = await checkFile(files[0].f, LIMITS.reelSec); if (e) { toast.err(e); return } }   // bật Reel sau khi chọn video dài
    setBusy(true)
    try {
      if (edit) {
        const { data, error } = await sb.from('posts').update({ body: text, bg: canBg ? bg : null, feeling, place: place.trim() || null, edited_at: new Date().toISOString() }).eq('id', edit.id).select(POST_SELECT).single()
        if (error) throw error
        onDone(data as Post); return
      }
      // tải tệp trước, đăng bài sau: mạng chập chờn thì bài không bị "mồ côi" thiếu ảnh
      const up = [] as Awaited<ReturnType<typeof uploadFeedFile>>[]
      for (let i = 0; i < files.length; i++) up.push(await uploadFeedFile(space.id, me.id, files[i].f, p => setProg(Math.round((i * 100 + p) / files.length))))
      const { data: post, error } = await sb.from('posts').insert({ space_id: space.id, kind: reel ? 'reel' : 'post', body: text, bg: canBg ? bg : null, feeling, place: place.trim() || null }).select('id').single()
      if (error) { removeFiles(up.flatMap(u => [u.path, u.thumb_path])); throw error }
      if (up.length) {
        const { error: e2 } = await sb.from('post_media').insert(up.map((u, i) => ({ post_id: post.id, space_id: space.id, ord: i, ...u })))
        if (e2) { await sb.from('posts').delete().eq('id', post.id); removeFiles(up.flatMap(u => [u.path, u.thumb_path])); throw e2 }
      }
      const { data } = await sb.from('posts').select(POST_SELECT).eq('id', post.id).single()
      draft.clear()
      notifyPartner(reel ? 'reel' : 'post', text.slice(0, 80) || undefined, post.id)
      toast.ok(reel ? 'Đã đăng reel 🎬' : 'Đã đăng lên Bảng tin')
      onDone(data as Post)
    } catch (e: any) { toast.err('Không đăng được: ' + (e?.message ?? e)) }
    finally { setBusy(false); setProg(0) }
  }

  const style = canBg && bg ? { background: BGS[bg], color: BG_DARK_TEXT.has(bg) ? '#4A1D35' : '#fff' } : undefined
  return <div className="ask-bg" onClick={() => { if (!busy) onClose() }}>
    <div className="ask fd-comp" role="dialog" aria-modal="true" aria-label={edit ? 'Sửa bài viết' : reel ? 'Tạo reel' : 'Tạo bài viết'} onClick={e => e.stopPropagation()}>
      <div className="more-h"><button className="pill" onClick={onClose} disabled={busy}>Hủy</button><b>{edit ? 'Sửa bài viết' : reel ? 'Tạo reel' : 'Tạo bài viết'}</b>
        <button className="btn fd-post-btn" onClick={submit} disabled={busy || (!edit && !body.trim() && !files.length)}>{busy ? (prog ? `${prog}%` : '…') : edit ? 'Lưu' : 'Đăng'}</button></div>
      <div className="fd-h"><Avatar p={me} size={42} /><div className="fd-who"><b>{me.display_name}{feeling && <span className="fd-feel"> đang cảm thấy {feeling}</span>}{place.trim() && <span className="fd-feel"> tại 📍{place.trim()}</span>}</b>
        <span className="s">Chỉ bạn và {partner?.display_name ?? 'người ấy'} thấy</span></div></div>
      {draft.restored && <div className="s draft-note">Đã mở lại bản nháp. <button type="button" className="linkish" onClick={draft.discard}>Bỏ nháp</button></div>}
      <textarea className={`fd-text${style ? ' on-bg' : ''}`} style={style} rows={style ? 5 : 4} maxLength={5000} value={body} onChange={e => setBody(e.target.value)}
        placeholder={reel ? 'Viết chú thích cho reel…' : `${me.display_name ?? 'Bạn'} ơi, bạn đang nghĩ gì?`} aria-label="Nội dung bài viết" autoFocus={!reelStart} />
      {canBg && !reel && <div className="fd-bgs" role="radiogroup" aria-label="Nền màu">
        <button role="radio" aria-checked={!bg} className={`fd-bg none${!bg ? ' on' : ''}`} onClick={() => setBg(null)} aria-label="Không nền">Aa</button>
        {Object.entries(BGS).map(([k, v]) => <button key={k} role="radio" aria-checked={bg === k} className={`fd-bg${bg === k ? ' on' : ''}`} style={{ background: v }} onClick={() => setBg(k)} aria-label={`Nền ${k}`} />)}
      </div>}
      {files.length > 0 && <div className="fd-picks">{files.map((x, i) => <div key={x.url} className="fd-pick">
        {x.video ? <video src={x.url} muted playsInline preload="metadata" /> : <img src={x.url} alt="" />}
        {x.video && <span className="fd-play" aria-hidden="true">▶</span>}
        <button onClick={() => drop(i)} aria-label="Bỏ tệp này" disabled={busy}>×</button></div>)}</div>}
      {busy && prog > 0 && <div className="bar" aria-label={`Đang tải ${prog}%`}><i style={{ width: `${prog}%` }} /></div>}
      {panel === 'feel' && <div className="seg">{FEELINGS.map(f => <button key={f} className={`pill${feeling === f ? ' on' : ''}`} onClick={() => { setFeeling(feeling === f ? null : f); setPanel('') }}>{f}</button>)}</div>}
      {panel === 'place' && <label className="k s"><input value={place} maxLength={120} onChange={e => setPlace(e.target.value)} placeholder="Đang ở đâu?" aria-label="Nơi chốn" autoFocus /></label>}
      {!edit && <div className="fd-tools">
        <input ref={fileIn} type="file" hidden multiple={!reel} accept={reel ? 'video/*' : 'image/*,video/*'} onChange={e => { add(e.target.files); e.target.value = '' }} />
        <button className="pill" onClick={() => fileIn.current?.click()} disabled={busy}>🖼️ {reel ? 'Chọn video' : 'Ảnh/Video'}</button>
        <button className={`pill${panel === 'feel' ? ' on' : ''}`} onClick={() => setPanel(panel === 'feel' ? '' : 'feel')}>😊 Cảm xúc</button>
        <button className={`pill${panel === 'place' ? ' on' : ''}`} onClick={() => setPanel(panel === 'place' ? '' : 'place')}>📍 Nơi chốn</button>
        {(oneVideo || reel) && <label className="np-row fd-reel-sw"><span><b className="np-l">🎬 Đăng dạng Reel</b><span className="s">Video dọc ≤ {LIMITS.reelSec} giây, xem kiểu cuộn dọc</span></span>
          <input type="checkbox" role="switch" className="sw" checked={reel} onChange={e => setReel(e.target.checked)} disabled={busy || (!oneVideo && !reel)} /></label>}
      </div>}
      {edit && <div className="fd-tools">
        <button className={`pill${panel === 'feel' ? ' on' : ''}`} onClick={() => setPanel(panel === 'feel' ? '' : 'feel')}>😊 Cảm xúc</button>
        <button className={`pill${panel === 'place' ? ' on' : ''}`} onClick={() => setPanel(panel === 'place' ? '' : 'place')}>📍 Nơi chốn</button>
      </div>}
    </div>
  </div>
}
