'use client'
import Link from 'next/link'
import { sb } from '@/lib/supabase'
import { useHome } from '@/lib/home'
import { SkelCard } from '@/components/Skel'
import { SECTIONS, badgeOf } from '@/lib/sections'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import MoodCard from '@/components/MoodCard'
import { StoryTray, useStories } from '@/components/feed/Stories'
import '@/components/feed/feed.css'
import { liveStatus } from '@/components/Status'
import { occasionOf, seasonOn } from '@/components/Season'
import { BAD_MOODS, moodOf, sendNudge, TOUCHES, type TouchKind } from '@/lib/love'
import PinBoard from '@/components/PinBoard'
import { petMood } from '@/lib/pet'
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
  const pn = partner?.display_name ?? 'người ấy'
  const r = useRouter()
  // NEW-01: nhấn giữ trái tim 0,6 giây để chạm "Nhớ em"; chạm nhẹ vẫn mở khu cấp độ như cũ
  const [holding, setHolding] = useState(false); const holdT = useRef<any>(null), held = useRef(false)
  const holdStart = () => { held.current = false; setHolding(true); holdT.current = setTimeout(async () => { held.current = true; setHolding(false); await sendNudge(me.id) }, 600) }
  const holdEnd = () => { clearTimeout(holdT.current); setHolding(false) }
  const myMood = h?.moods?.find(m => m.user_id === me.id) ?? null, theirMood = h?.moods?.find(m => m.user_id !== me.id) ?? null
  const daily = h?.daily
  // UX-03: lối tắt "Chạm Nhớ em" trên icon app mở /?nudge=1
  useEffect(() => {
    if (new URLSearchParams(location.search).get('nudge') !== '1') return
    window.history.replaceState(null, '', '/'); sendNudge(me.id).then(r => { if (r) toast.ok(`Đã chạm vào tim ${pn} 💗`) })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = [
    unread > 0 && { href: '/chat', icon: '💬', t: `${unread} tin nhắn mới`, s: `Từ ${pn}` },
    daily?.todo && { href: '/daily', icon: '💭', t: 'Câu hỏi hôm nay', s: daily.partner_done ? `${pn} trả lời rồi, trả lời để xem nhé!` : 'Trả lời trước để người ấy tò mò nào' },
    cap.ready > 0 && { href: '/capsule', icon: '💌', t: `${cap.ready} hộp thời gian mở được`, s: 'Tới ngày mở rồi, vào xem nhé!' },
    gm > 0 && { href: '/games', icon: '🎲', t: `${gm} ván đang chờ bạn`, s: `${pn} đã đi nước rồi đó` },
    fun > 0 && { href: '/fun', icon: '🎬', t: `${fun} clip mới`, s: `${pn} gửi cho bạn` },
    (h?.real_todo ?? 0) > 0 && { href: '/real', icon: '⏰', t: h?.real?.open ? 'Đến giờ 2 phút thật!' : 'Chưa đăng 2 phút thật hôm nay', s: h?.real?.partner ? `${pn} đăng rồi, đăng của bạn để xem nhé` : 'Chụp ngay bạn đang làm gì' },
    (h?.match_new ?? 0) > 0 && { href: '/swipe?matches=1', icon: '💞', t: `${h!.match_new} ý tưởng hai đứa cùng thích`, s: 'Quẹt trúng nhau rồi, lên kế hoạch thôi!' },
    h?.pet && petMood(h.pet.full, h.pet.joy).hungry && { href: '/pet', icon: '🐕', t: `${h.pet.name} ${petMood(h.pet.full, h.pet.joy).t.toLowerCase()}`, s: 'Vào cho ăn hoặc chơi cùng một chút nhé' },
    (h?.feed_new ?? 0) > 0 && { href: '/feed', icon: '📰', t: `${h!.feed_new} bài mới trên Bảng tin`, s: `${pn} vừa đăng, vào thả cảm xúc nào` },
  ].filter(Boolean) as { href: string; icon: string; t: string; s: string }[]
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
    <Head t="tdlove"><Link href="/search" className="pill" aria-label="Tìm kiếm">🔎</Link><NotifBell /><Link href="/settings" className="pill">Cài đặt</Link></Head>
    <div className="b stagger">
      <Link href="/level" className={`lh-link${holding ? ' holding' : ''}`} aria-label={`${day ? `${day} ngày bên nhau. ` : ''}Chạm để mở khu cấp độ, nhấn giữ để gửi một cú chạm cho ${pn}`}
        onPointerDown={holdStart} onPointerUp={holdEnd} onPointerLeave={holdEnd} onPointerCancel={holdEnd} onContextMenu={e => e.preventDefault()}
        onClick={e => { if (held.current) { e.preventDefault(); held.current = false } }}>
        <LoveHeart days={day} />
      </Link>
      <Mascot uid={me.id} name={me.display_name || 'bạn'} partnerName={partner?.display_name} days={day}
        partnerMood={theirMood && moodOf(theirMood.mood) ? { say: moodOf(theirMood.mood)!.say, bad: BAD_MOODS.includes(theirMood.mood) } : null}
        pet={h?.pet ?? null} realTodo={(h?.real_todo ?? 0) > 0 ? { open: !!h?.real?.open, partner: !!h?.real?.partner } : null} matchNew={h?.match_new ?? 0}
        dailyTodo={!!daily?.todo} dailyPartnerDone={!!daily?.partner_done} streak={daily?.streak ?? 0}
        unread={unread} capsuleReady={cap.ready} clips={fun} games={gm} next={next} plan={plan ? { id: plan.id, name: plan.name } : null}
        memo={memo[0] ? { href: memo[0].kind === 'diary' ? `/diary?month=${memo[0].day.slice(0, 7)}` : `/moments?open=${memo[0].id}`, title: memo[0].title, year: memo[0].day.slice(0, 4) } : null} />
      {partner && <div className="couple">
        <div className="couple-row">
          <span className="av-wrap"><Avatar p={me} size={52} on />{moodOf(myMood?.mood) && <span className="av-mood" aria-label={`Bạn: ${moodOf(myMood?.mood)!.l}`}>{moodOf(myMood?.mood)!.e}</span>}</span>
          <Heart size={22} />
          <span className="av-wrap"><Avatar p={partner} size={52} />{moodOf(theirMood?.mood) && <span className="av-mood" aria-label={`${pn}: ${moodOf(theirMood?.mood)!.l}`}>{moodOf(theirMood?.mood)!.e}</span>}</span></div>
        <div className="couple-names">{me.display_name}<i>{'&'}</i>{partner.display_name}</div>{liveStatus(partner) && <div className="s">{liveStatus(partner)!.e} {partner.display_name} {liveStatus(partner)!.l.toLowerCase()}</div>}</div>}
      {partner && h?.nudge_me !== undefined && <div className="s nudge-count">{(h.nudge_me ?? 0) + (h.nudge_partner ?? 0) > 0 ? `Hôm nay: bạn chạm ${h.nudge_me} · ${pn} chạm ${h.nudge_partner} 💗` : 'Nhấn giữ trái tim để chạm vào tim người ấy 💗'}</div>}
      {partner && h?.pin !== undefined && <div className="touch-row" role="group" aria-label={`Gửi một cú chạm cho ${pn}`}>
        {(['om', 'hon', 'veo', 'cu'] as TouchKind[]).map(k => <button key={k} className="touch-b" onClick={async () => { if (await sendNudge(me.id, k)) toast.ok(`Đã ${TOUCHES[k].l.toLowerCase()} ${pn} ${TOUCHES[k].e}`) }} aria-label={`${TOUCHES[k].l} ${pn}`}><span aria-hidden="true">{TOUCHES[k].e}</span>{TOUCHES[k].l}</button>)}
      </div>}
      {!partner && <div className="k pe"><b>Mời người ấy vào Space</b>{expired ? <div className="s">Mã mời đã hết hạn.</div> : <><div className="s">Mã mời: <span style={{ fontSize: 22, userSelect: 'all' }}>{space.invite_code}</span></div><div className="s">Dùng một lần, hết hạn sau 24 giờ</div></>}<button className="pill" style={{ marginTop: 8 }} onClick={renew}>Tạo mã mới</button></div>}
      {!space.start_date && <label className="k li"><b>Hai đứa bắt đầu yêu từ ngày nào?</b><input type="date" min="1950-01-01" max={todayStr()} onChange={e => e.target.value && setDate(e.target.value)} /></label>}
      {seasonOn() && occasionOf(new Date(), space.start_date) && <div className="k pk season-tag"><b>{occasionOf(new Date(), space.start_date)!.t}</b></div>}
      {!h && <><SkelCard lines={2} /><SkelCard lines={1} /><SkelCard lines={3} /></>}
      {partner && <HomeStories />}
      {/* UI-04: mọi việc đang chờ mình gom vào một thẻ, chỉ hiện khi có việc */}
      {waiting.length > 0 && <div className="k pk lst wait-k" role="region" aria-label="Đang chờ bạn">
        <b className="wait-h">Đang chờ bạn</b>
        {waiting.map(w => <Link key={w.href} href={w.href} className="rowl"><span className="wait-ic" aria-hidden="true">{w.icon}</span><div><b>{w.t}</b><div className="s">{w.s}</div></div><i className="pulse" aria-hidden="true" /></Link>)}
      </div>}
      {partner && h && <PinBoard pin={h.pin} />}
      {partner && <MoodCard moods={h?.moods} />}
      {next && <Link href="/special" className="k pk hero-k"><div><b>{next.n === 0 ? `Hôm nay: ${next.t} 🎉` : `Sắp tới: ${next.t}`}</b><div className="s">{next.n === 0 ? 'Chúc mừng hai đứa!' : `Còn ${next.n} ngày nữa`}</div></div>{next.n > 0 && <div className="big" aria-hidden="true"><span className="num">{next.n}</span><span>ngày</span></div>}</Link>}
      {plan && <Link href={`/plan/${plan.id}`} className="k pe hero-k"><div><b>Sắp đi: {plan.name}</b><div className="s">{plan.start_date ? new Date(plan.start_date).toLocaleDateString('vi-VN') : 'Chưa chọn ngày'}</div></div></Link>}
      {memo.length > 0 && <div className="k li"><b>Ngày này năm trước</b>{memo.map(m => <Link key={m.kind + m.id} href={m.kind === 'diary' ? `/diary?month=${m.day.slice(0, 7)}` : `/moments?open=${m.id}`} className="s" style={{ display: 'block', padding: '4px 0' }}>{m.kind === 'diary' ? (m.is_private ? '🔒' : '📓') : '📷'} {m.day.slice(0, 4)}: {m.title}</Link>)}{memo.some(m => m.kind === 'moment') && <Link href="/moments?memories=1" className="pill on" style={{ marginTop: 8 }}>▶ Xem lại ảnh</Link>}</div>}
      {latest && <Link href={`/moments?open=${latest.id}`} className="k hero-k"><div><b>Moment mới nhất: {latest.title}</b><div className="s">{new Date(latest.taken_on + 'T00:00:00').toLocaleDateString('vi-VN')}{latest.place ? ` · ${latest.place}` : ''}</div></div></Link>}
      {/* UI-04: lưới lối tắt thay cho danh sách dài; đủ mọi khu nằm ở tab "Thêm" */}
      <section className="k home-grid" aria-label="Góc của hai đứa">
        <div className="home-grid-h"><b>Góc của hai đứa</b><Link href="/moments" className="pill">+ Lưu khoảnh khắc</Link></div>
        <div className="more-grid">
          {SECTIONS.filter(x => x.home).map(x => { const n = badgeOf(x, h); return <Link key={x.href} href={x.href} className={`more-it ${x.tint}`} aria-label={`${x.label}${n ? `, ${n} mới` : ''}`}>
            <span className="more-ic" aria-hidden="true">{x.icon}</span><span className="more-l">{x.label}</span>{n > 0 && <span className="nav-badge" aria-hidden="true">{n}</span>}</Link> })}
        </div>
      </section>
    </div>
  </>
}

// Hàng tin 24 giờ thu gọn ở Trang chủ (phase31.sql); chưa chạy SQL thì ẩn
function HomeStories() {
  const st = useStories()
  if (st.err) return null
  return <div className="home-stories"><StoryTray st={st} compact /><Link href="/feed" className="pill">📰 Bảng tin</Link></div>
}
