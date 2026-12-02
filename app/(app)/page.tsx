'use client'
import Link from 'next/link'
import { sb } from '@/lib/supabase'
import { useHome } from '@/lib/home'
import { SkelCard } from '@/components/Skel'
import { useApp } from '@/lib/ctx'
import Head, { Heart } from '@/components/Head'
import Avatar from '@/components/Avatar'
import LoveHeart from '@/components/LoveHeart'
import Mascot from '@/components/Mascot'
import { NotifBell } from '@/components/Notifs'
import { daysTogether, ok, MILESTONES, nextMonthAnniv, nextYearlyDate } from '@/lib/util'
import { startDateError, todayStr } from '@/lib/profile'
import { toast } from '@/lib/toast'

const DAY = 864e5
const midnight = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t }

export default function Home() {
  const { me, space, partner, reload } = useApp()
  // UX-01: một lời gọi home_summary, có bộ nhớ đệm trong máy (lib/home.ts)
  const { data: h } = useHome(me.id)
  const unread = h?.unread ?? 0, plan = h?.plan ?? null, latest = h?.latest ?? null, specials = h?.specials ?? []
  const memo = h?.memo ?? [], cap = { ready: h?.cap_ready ?? 0, wait: h?.cap_wait ?? 0 }, fun = h?.clips ?? 0, gm = h?.games ?? 0
  const day = space.start_date ? daysTogether(space.start_date) : null
  // Mốc/kỷ niệm gần nhất (kể cả hôm nay): mốc ngày, kỷ niệm tháng/năm và ngày đặc biệt tự đặt
  const next = (() => {
    const t0 = midnight(), c: { t: string; n: number }[] = []
    if (space.start_date && day) {
      const m = MILESTONES.find(m => m >= day); if (m) c.push({ t: `Ngày thứ ${m}`, n: m - day })
      const ma = nextMonthAnniv(space.start_date)
      if (ma) c.push({ t: ma.months % 12 ? `Kỷ niệm ${ma.months} tháng` : `Kỷ niệm ${ma.months / 12} năm`, n: Math.round((+ma.date - +t0) / DAY) })
    }
    for (const s of specials) {
      const [y, mo, d] = s.on_date.split('-').map(Number)
      const dt = s.yearly ? nextYearlyDate(s.on_date) : new Date(y, mo - 1, d)
      const n = Math.round((+dt - +t0) / DAY); if (n >= 0) c.push({ t: s.name, n })
    }
    return c.sort((a, b) => a.n - b.n)[0] ?? null
  })()
  const expired = !!space.invite_expires && new Date(space.invite_expires).getTime() < Date.now()
  const renew = async () => { const { error } = await sb.rpc('renew_invite'); if (error) toast(error.message); else reload() }
  const setDate = async (v: string) => { const bad = startDateError(v); if (bad) { toast(bad); return }; if (await ok(sb.from('spaces').update({ start_date: v }).eq('id', space.id), 'Không lưu được ngày bắt đầu')) reload() }

  return <>
    <Head t="tdlove"><NotifBell /><Link href="/settings" className="pill">Cài đặt</Link></Head>
    <div className="b stagger">
      <Link href="/level" className="lh-link" aria-label={`${day ? `${day} ngày bên nhau. ` : ''}Mở khu cấp độ của hai đứa`}>
        <LoveHeart days={day} />
      </Link>
      <Mascot uid={me.id} name={me.display_name || 'bạn'} partnerName={partner?.display_name} days={day}
        unread={unread} capsuleReady={cap.ready} clips={fun} games={gm} next={next} plan={plan ? { id: plan.id, name: plan.name } : null}
        memo={memo[0] ? { href: memo[0].kind === 'diary' ? `/diary?month=${memo[0].day.slice(0, 7)}` : `/moments?open=${memo[0].id}`, title: memo[0].title, year: memo[0].day.slice(0, 4) } : null} />
      {partner && <div className="couple">
        <div className="couple-row"><Avatar p={me} size={52} on /><Heart size={22} /><Avatar p={partner} size={52} /></div>
        <div className="couple-names">{me.display_name}<i>{'&'}</i>{partner.display_name}</div></div>}
      {!partner && <div className="k pe"><b>Mời người ấy vào Space</b>{expired ? <div className="s">Mã mời đã hết hạn.</div> : <><div className="s">Mã mời: <span style={{ fontSize: 22, userSelect: 'all' }}>{space.invite_code}</span></div><div className="s">Dùng một lần, hết hạn sau 24 giờ</div></>}<button className="pill" style={{ marginTop: 8 }} onClick={renew}>Tạo mã mới</button></div>}
      {!space.start_date && <label className="k li"><b>Hai đứa bắt đầu yêu từ ngày nào?</b><input type="date" min="1950-01-01" max={todayStr()} onChange={e => e.target.value && setDate(e.target.value)} /></label>}
      {!h && <><SkelCard lines={1} /><SkelCard lines={1} /><SkelCard lines={4} /></>}
      {next && <Link href="/special" className="k pk hero-k"><div><b>{next.n === 0 ? `Hôm nay: ${next.t} 🎉` : `Sắp tới: ${next.t}`}</b><div className="s">{next.n === 0 ? 'Chúc mừng hai đứa!' : `Còn ${next.n} ngày nữa`}</div></div>{next.n > 0 && <div className="big" aria-hidden="true"><span className="num">{next.n}</span><span>ngày</span></div>}</Link>}
      {latest && <Link href={`/moments?open=${latest.id}`} className="k hero-k"><div><b>Moment mới nhất: {latest.title}</b><div className="s">{new Date(latest.taken_on + 'T00:00:00').toLocaleDateString('vi-VN')}{latest.place ? ` · ${latest.place}` : ''}</div></div></Link>}
      {plan && <Link href={`/plan/${plan.id}`} className="k pe hero-k"><div><b>Sắp đi: {plan.name}</b><div className="s">{plan.start_date ? new Date(plan.start_date).toLocaleDateString('vi-VN') : 'Chưa chọn ngày'}</div></div></Link>}
      {memo.length > 0 && <div className="k li"><b>Ngày này năm trước</b>{memo.map(m => <Link key={m.kind + m.id} href={m.kind === 'diary' ? `/diary?month=${m.day.slice(0, 7)}` : `/moments?open=${m.id}`} className="s" style={{ display: 'block' }}>{m.kind === 'diary' ? (m.is_private ? '🔒' : '📓') : '📷'} {m.day.slice(0, 4)}: {m.title}</Link>)}{memo.some(m => m.kind === 'moment') && <Link href="/moments?memories=1" className="pill on" style={{ marginTop: 8 }}>▶ Xem lại ảnh</Link>}</div>}
      <div className="k lst">
        <Link href="/diary" className="rowl"><div><b>Nhật ký</b><div className="s">Viết cho nhau</div></div></Link>
        <Link href="/special" className="rowl"><div><b>Ngày đặc biệt</b><div className="s">Mốc kỷ niệm</div></div></Link>
        <Link href="/capsule" className="rowl"><div><b>Hộp thời gian</b><div className="s">{cap.ready ? `${cap.ready} hộp mở được rồi, vào xem nhé!` : cap.wait ? `${cap.wait} hộp đang chờ ngày mở` : 'Viết thư, hẹn ngày mở'}</div></div>{cap.ready > 0 && <i className="pulse" aria-hidden="true" />}</Link>
        <Link href="/fun" className="rowl"><div><b>Giải trí</b><div className="s">{fun ? `${fun} clip mới từ ${partner?.display_name ?? 'người ấy'}, xem nhé!` : 'Clip TikTok hai đứa gửi nhau'}</div></div>{fun > 0 && <i className="pulse" aria-hidden="true" />}</Link>
        <Link href="/games" className="rowl"><div><b>Trò chơi</b><div className="s">{gm ? `${gm} ván đang chờ bạn, vào chơi nhé!` : 'Caro, phá thuyền, bài, vẽ và đoán…'}</div></div>{gm > 0 && <i className="pulse" aria-hidden="true" />}</Link>
        <Link href="/chat" className="rowl"><div><b>{unread ? `${unread} tin mới` : 'Không có tin mới'}</b><div className="s">Từ {partner?.display_name ?? 'người ấy'}</div></div>{unread > 0 && <i className="pulse" aria-hidden="true" />}</Link>
        <Link href="/moments" className="rowl"><div><b>Khoảnh khắc</b><div className="s">Lưu thêm một kỷ niệm</div></div></Link>
        <Link href="/photobooth" className="rowl"><div><b>Photobooth</b><div className="s">Chọn frame, ghép ảnh, lưu mẫu để dùng lại</div></div></Link>
        <Link href="/photobooth/gallery" className="rowl"><div><b>Góc Photobooth</b><div className="s">Đăng thành phẩm và mẫu, thả tim, bình luận</div></div></Link>
      </div>
    </div>
  </>
}
