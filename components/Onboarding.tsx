'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { ok } from '@/lib/util'
import { startDateError, todayStr } from '@/lib/profile'

// UX-09: làm quen lần đầu, 3 bước: ngày bắt đầu yêu, chọn nhân vật, bật thông báo + thêm ra màn hình chính.
// Chỉ hiện khi còn thiếu ngày bắt đầu hoặc chưa chọn nhân vật; xong hoặc "Bỏ qua" thì không hiện lại ở máy này.
const KEY = (uid: string) => `tdlove:onboard:${uid}`

export default function Onboarding() {
  const { me, space, partner, reload } = useApp()
  const [step, setStep] = useState<number | null>(null); const [hasChar, setHasChar] = useState(true)
  const [date, setDate] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  useEffect(() => {
    try { if (localStorage.getItem(KEY(me.id))) return } catch { return }
    sb.from('level_chars').select('user_id').eq('user_id', me.id).maybeSingle().then(r => {
      const char = !!r.data || !!r.error   // lỗi (chưa có bảng) thì coi như không cần bước này
      setHasChar(char)
      if (space.start_date && char) { try { localStorage.setItem(KEY(me.id), '1') } catch { } ; return }
      setStep(space.start_date ? 1 : 0)
    })
  }, [me.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (step === null) return null
  const finish = () => { try { localStorage.setItem(KEY(me.id), '1') } catch { } ; setStep(null) }
  const next = () => setStep(s => { let n = (s ?? 0) + 1; if (n === 1 && hasChar) n = 2; return n > 2 ? (finish(), null) : n })
  const saveDate = async () => {
    const bad = startDateError(date); if (bad) { setErr(bad); return }
    setBusy(true); const good = await ok(sb.from('spaces').update({ start_date: date }).eq('id', space.id), 'Không lưu được ngày'); setBusy(false)
    if (good) { reload(); setErr(''); next() }
  }
  const pick = async (sex: 'f' | 'm') => {
    setBusy(true); const { error } = await sb.rpc('pick_char', { p_sex: sex }); setBusy(false)
    if (error) { setErr(error.message); return }
    setErr(''); setHasChar(true); next()
  }
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone)
  return <div className="ask-bg ob-bg">
    <div className="ask ob" role="dialog" aria-modal="true" aria-labelledby="ob-h">
      <div className="ob-dots" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className={i === step ? 'on' : ''} />)}</div>
      {step === 0 && <>
        <b id="ob-h" className="ask-h">Chào {me.display_name || 'bạn'}! 💕</b>
        <p className="ask-t">Hai đứa bắt đầu yêu từ ngày nào? Trái tim ở Trang chủ sẽ đếm số ngày bên nhau từ đây.</p>
        <label className="k"><input type="date" min="1950-01-01" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} aria-label="Ngày bắt đầu yêu" /></label>
      </>}
      {step === 1 && <>
        <b id="ob-h" className="ask-h">Chọn nhân vật của bạn</b>
        <p className="ask-t">Hai nhân vật 3D nắm tay nhau ở khu cấp độ. {partner ? `${partner.display_name} sẽ nhận nhân vật còn lại.` : 'Người ấy sẽ nhận nhân vật còn lại.'}</p>
        <div className="row"><button className="btn ghost ob-pick" onClick={() => pick('f')} disabled={busy}>👧 Nữ (bên trái)</button><button className="btn ghost ob-pick" onClick={() => pick('m')} disabled={busy}>👦 Nam (bên phải)</button></div>
      </>}
      {step === 2 && <>
        <b id="ob-h" className="ask-h">Để không lỡ tin của người ấy</b>
        {ios && !standalone && <p className="ask-t">Trên iPhone: bấm nút <b className="ob-i">Chia sẻ</b> ở Safari → <b className="ob-i">Thêm vào MH chính</b>, rồi mở tdlove từ màn hình chính. Có vậy mới nhận được thông báo.</p>}
        <p className="ask-t">Bật thông báo để biết khi có tin nhắn, cuộc gọi, câu hỏi mỗi ngày… Bạn chọn được nhóm nào muốn nhận trong Cài đặt.</p>
        <Link href="/settings" className="btn" onClick={finish}>Mở Cài đặt thông báo</Link>
        <p className="ask-t s">Mẹo: nhấn giữ trái tim ở Trang chủ để gửi một cú chạm "Nhớ em" 💗</p>
      </>}
      {err && <div className="s" role="alert">{err}</div>}
      <div className="ask-a">
        <button className="btn ghost" onClick={finish}>Bỏ qua</button>
        {step === 0 && <button className="btn" onClick={saveDate} disabled={!date || busy}>{busy ? 'Đang lưu…' : 'Tiếp'}</button>}
        {step === 1 && <button className="btn" onClick={next}>Để sau</button>}
        {step === 2 && <button className="btn" onClick={finish}>Xong</button>}
      </div>
    </div>
  </div>
}
