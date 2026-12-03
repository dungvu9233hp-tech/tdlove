'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { toast } from '@/lib/toast'

// UX-10: bật/tắt thông báo đẩy theo nhóm và đặt giờ yên tĩnh (bảng notif_prefs, phase27.sql).
// Cuộc gọi luôn đổ chuông, kể cả trong giờ yên tĩnh. Thông báo trong app (chuông, thẻ nổi) không bị ảnh hưởng.
const GROUPS: [string, string, string][] = [
  ['chat', 'Tin nhắn', 'Tin nhắn mới trong Chat'],
  ['moments', 'Khoảnh khắc', 'Khoảnh khắc mới, bình luận, trả lời'],
  ['feed', 'Bảng tin', 'Bài mới, reel, tin 24 giờ, bình luận, cảm xúc'],
  ['love', 'Gắn kết', 'Chạm "Nhớ em", câu hỏi mỗi ngày, tâm trạng'],
  ['games', 'Trò chơi', 'Lời rủ chơi, đến lượt bạn'],
  ['fun', 'Giải trí', 'Cảm xúc, bình luận clip, rủ xem cùng'],
  ['photobooth', 'Photobooth', 'Bài mới và bình luận ở Góc Photobooth'],
  ['anniv', 'Nhắc kỷ niệm', 'Ngày đặc biệt, hộp thời gian mở được, ngày này năm trước'],
]
type P = { off: string[]; quiet_from: string | null; quiet_to: string | null }

export default function NotifSettings() {
  const [p, setP] = useState<P | null>(null); const [missing, setMissing] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => {
    sb.from('notif_prefs').select('off,quiet_from,quiet_to').maybeSingle().then(r => {
      if (r.error) { setMissing(true); return }   // chưa chạy phase27.sql
      setP(r.data ? { off: r.data.off ?? [], quiet_from: r.data.quiet_from?.slice(0, 5) ?? null, quiet_to: r.data.quiet_to?.slice(0, 5) ?? null } : { off: [], quiet_from: null, quiet_to: null })
    })
  }, [])
  const save = async (n: P) => {
    const prev = p; setP(n); setBusy(true)
    const { data: { user } } = await sb.auth.getUser()
    const { error } = await sb.from('notif_prefs').upsert({ user_id: user!.id, ...n, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) { setP(prev); toast.err('Không lưu được cài đặt thông báo: ' + error.message) }
  }
  if (missing) return null
  if (!p) return null
  const quiet = !!p.quiet_from
  return <div className="k" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <b>Nhận thông báo đẩy về</b>
    <div className="s">Tắt nhóm nào thì điện thoại không rung báo nhóm đó nữa; trong app vẫn thấy ở chuông 🔔. Cuộc gọi luôn được báo.</div>
    <div className="np-list">
      {GROUPS.map(([g, label, hint]) => {
        const on = !p.off.includes(g)
        return <label key={g} className="np-row">
          <span><b className="np-l">{label}</b><span className="s">{hint}</span></span>
          <input type="checkbox" role="switch" className="sw" checked={on} disabled={busy}
            onChange={() => save({ ...p, off: on ? [...p.off, g] : p.off.filter(x => x !== g) })} aria-label={`Thông báo ${label}`} />
        </label>
      })}
    </div>
    <label className="np-row">
      <span><b className="np-l">Giờ yên tĩnh</b><span className="s">Không rung báo trong khoảng giờ này (trừ cuộc gọi)</span></span>
      <input type="checkbox" role="switch" className="sw" checked={quiet} disabled={busy}
        onChange={() => save(quiet ? { ...p, quiet_from: null, quiet_to: null } : { ...p, quiet_from: '22:30', quiet_to: '07:00' })} aria-label="Giờ yên tĩnh" />
    </label>
    {quiet && <div className="row" style={{ gap: 10 }}>
      <label className="s">Từ <input type="time" value={p.quiet_from ?? ''} onChange={e => e.target.value && save({ ...p, quiet_from: e.target.value })} /></label>
      <label className="s">Đến <input type="time" value={p.quiet_to ?? ''} onChange={e => e.target.value && save({ ...p, quiet_to: e.target.value })} /></label>
    </div>}
  </div>
}
