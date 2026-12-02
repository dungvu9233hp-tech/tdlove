'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Head from '@/components/Head'
import { useApp } from '@/lib/ctx'
import { hasTikTok, sendClip } from '@/lib/clips'
import { putShared, readSharedFiles } from '@/lib/shared'
import { safeUrl } from '@/lib/util'
import { toast } from '@/lib/toast'
import { SkelCard } from '@/components/Skel'

// UX-02: đích của bảng Chia sẻ trên điện thoại (Android, máy tính; iPhone chưa hỗ trợ share_target cho web app).
// Link TikTok → gửi clip; ảnh/video → Chat hoặc Khoảnh khắc; link Google Maps → Quán muốn thử; chữ khác → Chat.
const isMaps = (s: string) => /https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.)/i.test(s)

export default function Share() {
  const { partner } = useApp(); const r = useRouter()
  const pn = partner?.display_name ?? 'người ấy'
  const [q, setQ] = useState<{ title: string; text: string; url: string; nofiles: boolean } | null>(null)
  const [files, setFiles] = useState<File[]>([]); const [busy, setBusy] = useState(false); const [note, setNote] = useState('')
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    setQ({ title: p.get('title') ?? '', text: p.get('text') ?? '', url: p.get('url') ?? '', nofiles: p.get('nofiles') === '1' })
    readSharedFiles(Number(p.get('files') ?? 0)).then(setFiles).catch(() => setFiles([]))
  }, [])
  if (!q) return <><Head t="Chia sẻ" /><div className="b"><SkelCard lines={2} /></div></>

  const all = [q.title, q.text, q.url].filter(Boolean).join('\n').trim()
  const link = safeUrl(q.url || q.text) ?? ''
  const tiktok = hasTikTok(all), maps = !tiktok && isMaps(all)
  const imgs = files.filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'))
  // Tên quán: Google Maps chia sẻ dạng "Tên quán\nhttps://maps.app.goo.gl/…"
  const placeName = (q.title || q.text.split('\n')[0] || '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 80)

  const toChat = () => { putShared(imgs); r.push(imgs.length ? '/chat?shared=1' : `/chat?text=${encodeURIComponent(all)}`) }
  const toMoment = () => { putShared(imgs); r.push('/moments?shared=1') }
  const toWish = () => r.push(`/plan/wishlist?name=${encodeURIComponent(placeName)}`)
  const clip = async () => {
    setBusy(true); const res = await sendClip(all, note.trim() || undefined); setBusy(false)
    if (res.ok) { toast.ok(res.message); r.replace('/fun') } else toast.err(res.message)
  }

  return <>
    <Head t="Chia sẻ" />
    <div className="b">
      {imgs.length > 0 && <div className="k pk" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>{imgs.length} ảnh/video vừa chia sẻ</b>
        <div className="share-thumbs">{imgs.slice(0, 8).map((f, i) => f.type.startsWith('image/')
          ? <img key={i} src={URL.createObjectURL(f)} alt="" /> : <span key={i} className="share-vid" aria-label="Video">🎬</span>)}</div>
        <button className="btn" onClick={toMoment}>Lưu thành Khoảnh khắc</button>
        <button className="btn ghost" onClick={toChat}>Gửi cho {pn} qua Chat</button>
      </div>}
      {tiktok && <div className="k pk" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Gửi clip TikTok cho {pn}</b>
        <label className="k s"><input value={note} onChange={e => setNote(e.target.value)} maxLength={140} placeholder="Nhắn kèm (không bắt buộc)" aria-label="Lời nhắn kèm" /></label>
        <button className="btn" onClick={clip} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi clip'}</button>
      </div>}
      {maps && <div className="k pe" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Thêm vào Quán muốn thử</b><div className="s">{placeName || 'Quán từ Google Maps'}</div>
        <button className="btn" onClick={toWish}>Thêm quán</button>
      </div>}
      {!imgs.length && all && <div className="k" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>{tiktok || maps ? 'Hoặc gửi nguyên văn qua Chat' : `Gửi cho ${pn} qua Chat`}</b>
        <div className="s share-text">{all.slice(0, 300)}</div>
        {link && !tiktok && <a className="s" href={link} target="_blank" rel="noreferrer">Mở link</a>}
        <button className={tiktok || maps ? 'btn ghost' : 'btn'} onClick={toChat}>Mở Chat để gửi</button>
      </div>}
      {q.nofiles && !imgs.length && <div className="k s">App vừa mở lần đầu nên chưa nhận được ảnh. Hãy chia sẻ lại một lần nữa nhé.</div>}
      {!imgs.length && !all && !q.nofiles && <div className="k pe"><b>Không có gì để chia sẻ</b><div className="s">Mở ảnh, link TikTok hoặc Google Maps rồi chọn tdlove trong bảng Chia sẻ.</div></div>}
    </div>
  </>
}
