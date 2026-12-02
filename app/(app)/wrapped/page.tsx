'use client'
import { useEffect, useMemo, useState } from 'react'
import Head from '@/components/Head'
import { SkelCard } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { moodOf, vnDay } from '@/lib/love'
import { toast } from '@/lib/toast'

// NEW-04: Tổng kết tháng/năm dạng thẻ "stories": chạm phải để qua thẻ, chạm trái để quay lại.
// Số liệu từ wrapped_stats(from, to) (phase30.sql), chỉ đếm thứ mình được xem. Thẻ cuối lưu thành ảnh 1080×1920.
type W = {
  messages: number; messages_me: number; photos_chat: number; voice: number; top_hour: number | null; busiest_day: string | null
  moments: number; moment_media: number; top_moment: { id: string; title: string; hearts: number } | null; places: string[]
  top_food: { name: string; n: number } | null; games: number; games_won_me: number; games_won_partner: number
  nudges: number; top_mood_me: string | null; top_mood_partner: string | null; bucket_done: number; diary: number
}
type Card = { k: string; big?: string; t: string; lines: string[]; e: string }
const pad = (n: number) => String(n).padStart(2, '0')
const dmy = (s: string) => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}` }

function periods() {
  const t = vnDay(), [y, m] = t.split('-').map(Number)
  const last = (yy: number, mm: number) => new Date(yy, mm, 0).getDate()
  const pm = m === 1 ? [y - 1, 12] : [y, m - 1]
  return [
    { k: 'this', l: `Tháng ${m}`, from: `${y}-${pad(m)}-01`, to: t, name: `Tháng ${m}/${y}` },
    { k: 'prev', l: `Tháng ${pm[1]}`, from: `${pm[0]}-${pad(pm[1])}-01`, to: `${pm[0]}-${pad(pm[1])}-${last(pm[0], pm[1])}`, name: `Tháng ${pm[1]}/${pm[0]}` },
    { k: 'year', l: `Năm ${y}`, from: `${y}-01-01`, to: t, name: `Năm ${y}` },
  ]
}

export default function Wrapped() {
  const { me, partner } = useApp()
  const pn = partner?.display_name ?? 'Người ấy', mn = me.display_name ?? 'Bạn'
  const ps = useMemo(periods, [])
  const [pk, setPk] = useState(() => { const d = Number(vnDay().slice(8)); return d <= 7 ? 'prev' : 'this' })   // đầu tháng thì xem tháng trước
  const p = ps.find(x => x.k === pk)!
  const [w, setW] = useState<W | null>(null); const [err, setErr] = useState(''); const [i, setI] = useState(0)
  useEffect(() => {
    setW(null); setI(0)
    sb.rpc('wrapped_stats', { p_from: p.from, p_to: p.to }).then(r => { if (r.error) setErr(/wrapped_stats/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase30.sql trước.' : r.error.message); else setW(r.data as W) })
  }, [p.from, p.to])

  const cards: Card[] = !w ? [] : [
    { k: 'intro', e: '💞', t: `${p.name} của ${mn} & ${pn}`, lines: ['Cùng nhìn lại một chút nhé', 'Chạm bên phải để xem tiếp →'] },
    { k: 'chat', e: '💬', big: w.messages.toLocaleString('vi-VN'), t: 'tin nhắn gửi cho nhau', lines: [
      `${mn} gửi ${w.messages_me.toLocaleString('vi-VN')}, ${pn} gửi ${(w.messages - w.messages_me).toLocaleString('vi-VN')}`,
      w.top_hour !== null ? `Hay nhắn nhất lúc ${w.top_hour}h${w.top_hour >= 22 || w.top_hour < 5 ? ' (cú đêm quá nha 🦉)' : ''}` : '',
      w.busiest_day ? `Ngày rôm rả nhất: ${dmy(w.busiest_day)}` : '', w.voice ? `${w.voice} tin nhắn thoại 🎙️` : ''].filter(Boolean) },
    { k: 'moments', e: '📷', big: String(w.moments), t: 'khoảnh khắc đã lưu', lines: [
      w.moment_media ? `${w.moment_media} ảnh/video, cộng ${w.photos_chat} ảnh trong Chat` : `${w.photos_chat} ảnh gửi qua Chat`,
      w.top_moment && w.top_moment.hearts > 0 ? `Được thả tim nhiều nhất: "${w.top_moment.title}" (${w.top_moment.hearts} ♥)` : ''].filter(Boolean) },
    ...(w.places.length ? [{ k: 'places', e: '🗺️', big: String(w.places.length), t: 'nơi đã cùng đến', lines: [w.places.slice(0, 6).join(' · ') + (w.places.length > 6 ? '…' : '')] }] : []),
    ...(w.top_food ? [{ k: 'food', e: '🎡', t: 'Món vòng quay chọn nhiều nhất', big: w.top_food.name, lines: [`${w.top_food.n} lần trúng. Chắc là định mệnh rồi 🍜`] }] : []),
    ...(w.games ? [{ k: 'games', e: '🎲', big: String(w.games), t: 'ván trò chơi', lines: [`${mn} thắng ${w.games_won_me} · ${pn} thắng ${w.games_won_partner}`, w.games_won_me > w.games_won_partner ? `${mn} đang dẫn trước!` : w.games_won_me < w.games_won_partner ? `${pn} đang dẫn trước!` : 'Hòa nhau, đẹp đôi ghê'] }] : []),
    { k: 'love', e: '💗', big: String(w.nudges), t: 'cú chạm "Nhớ em"', lines: [w.bucket_done ? `Cùng làm xong ${w.bucket_done} việc trong danh sách` : 'Thêm vài việc vào "Cùng nhau làm" cho kỳ sau nhé', w.diary ? `${w.diary} trang nhật ký` : ''].filter(Boolean) },
    ...(w.top_mood_me || w.top_mood_partner ? [{ k: 'mood', e: '🌤️', t: 'Tâm trạng nhiều nhất', lines: [`${mn}: ${moodOf(w.top_mood_me)?.e ?? '–'} ${moodOf(w.top_mood_me)?.l ?? 'chưa ghi'}`, `${pn}: ${moodOf(w.top_mood_partner)?.e ?? '–'} ${moodOf(w.top_mood_partner)?.l ?? 'chưa ghi'}`] }] : []),
    { k: 'end', e: '✨', t: `Cảm ơn vì đã cùng nhau qua ${p.name.toLowerCase()}`, lines: ['Lưu ảnh tổng kết để khoe nhau nhé'] },
  ]
  const c = cards[i]
  const go = (d: number) => setI(x => Math.max(0, Math.min(cards.length - 1, x + d)))
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  const save = async () => {
    if (!w) return
    try {
      await document.fonts?.ready
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920
      const g = cv.getContext('2d')!
      const bg = g.createLinearGradient(0, 0, 1080, 1920); bg.addColorStop(0, '#FFE3EE'); bg.addColorStop(1, '#F3E8FF'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1920)
      g.fillStyle = '#4A1D35'; g.textAlign = 'center'
      g.font = '700 84px Mali, sans-serif'; g.fillText(p.name, 540, 220)
      g.font = '600 46px Quicksand, sans-serif'; g.fillStyle = '#8A4E6C'; g.fillText(`${mn} & ${pn}`, 540, 300)
      const rows: [string, string][] = [['💬', `${w.messages.toLocaleString('vi-VN')} tin nhắn`], ['📷', `${w.moments} khoảnh khắc`], ['🗺️', `${w.places.length} nơi đã đến`],
        ['💗', `${w.nudges} cú chạm`], ['🎲', `${w.games} ván · ${w.games_won_me}–${w.games_won_partner}`], ['✅', `${w.bucket_done} việc cùng làm`]]
      if (w.top_food) rows.push(['🍜', `Món ruột: ${w.top_food.name}`])
      rows.forEach(([e, t], k) => {
        const y = 470 + k * 175
        g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); (g as any).roundRect ? (g as any).roundRect(120, y - 95, 840, 140, 40) : g.rect(120, y - 95, 840, 140); g.fill()
        g.fillStyle = '#4A1D35'; g.textAlign = 'left'; g.font = '64px sans-serif'; g.fillText(e, 170, y); g.font = '700 50px Quicksand, sans-serif'; g.fillText(t.slice(0, 26), 270, y - 4)
      })
      g.textAlign = 'center'; g.fillStyle = '#C93C77'; g.font = '700 44px Mali, sans-serif'; g.fillText('tdlove · góc nhỏ của hai đứa', 540, 1830)
      const blob: Blob = await new Promise(r => cv.toBlob(b => r(b!), 'image/png'))
      const file = new File([blob], `tdlove-tong-ket-${p.from.slice(0, 7)}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: p.name }).catch(() => { }); return }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      toast.ok('Đã lưu ảnh tổng kết')
    } catch (e: any) { toast.err('Không tạo được ảnh: ' + (e?.message ?? '')) }
  }

  return <>
    <Head t="Tổng kết" />
    <div className="b">
      <div className="seg" role="radiogroup" aria-label="Khoảng thời gian">{ps.map(x => <button key={x.k} role="radio" aria-checked={pk === x.k} className={`pill${pk === x.k ? ' on' : ''}`} onClick={() => setPk(x.k)}>{x.l}</button>)}</div>
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!w && !err && <SkelCard tall lines={2} />}
      {c && <section className={`wr wr-${c.k}`} aria-roledescription="trình chiếu" aria-label={`Thẻ ${i + 1}/${cards.length}`}>
        <div className="wr-dots" aria-hidden="true">{cards.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>
        <div className="wr-body" aria-live="polite">
          <span className="wr-e" aria-hidden="true">{c.e}</span>
          {c.big && <span className="wr-big">{c.big}</span>}
          <b className="wr-t">{c.t}</b>
          {c.lines.map((l, k) => <p key={k} className="wr-l">{l}</p>)}
          {c.k === 'end' && <button className="btn" onClick={save}>📥 Lưu ảnh tổng kết</button>}
        </div>
        <button className="wr-nav prev" onClick={() => go(-1)} disabled={i === 0} aria-label="Thẻ trước" />
        <button className="wr-nav next" onClick={() => go(1)} disabled={i === cards.length - 1} aria-label="Thẻ sau" />
      </section>}
    </div>
  </>
}
