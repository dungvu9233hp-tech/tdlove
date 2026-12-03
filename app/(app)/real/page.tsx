'use client'
import { useCallback, useEffect, useState } from 'react'
import Head from '@/components/Head'
import { SkelCard } from '@/components/Skel'
import RealCamera, { type Shot } from '@/components/RealCamera'
import { sb } from '@/lib/supabase'
import { sign, uploadBlob } from '@/lib/media'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { ask, toast } from '@/lib/toast'
import '@/components/feed/feed.css'
import './real.css'

// "2 phút thật" (kiểu BeReal, phase32.sql): mỗi ngày một giờ ngẫu nhiên, cả hai cùng nhận thông báo và có 2 phút để chụp.
// Chỉ thấy ảnh của người kia sau khi mình đã đăng (khóa ở cơ sở dữ liệu, cả tệp ảnh).
type St = { day: string; started: boolean; at: string | null; open: boolean; ends: string | null; mine: boolean; partner: boolean }
type RP = { day: string; user_id: string; back_path: string; front_path: string | null; caption: string | null; late_sec: number; created_at: string }

const lateText = (s: number) => s <= 0 ? 'Đúng giờ ⚡' : s < 3600 ? `Trễ ${Math.ceil(s / 60)} phút` : `Trễ ${Math.round(s / 3600)} giờ`
const hhmm = (s: string) => new Date(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

function Pair({ p, urls, label }: { p: RP; urls: Record<string, string>; label: string }) {
  const [swap, setSwap] = useState(false)
  const big = swap && p.front_path ? p.front_path : p.back_path, small = swap ? p.back_path : p.front_path
  return <figure className="rl2">
    <div className="rl2-img" style={{ backgroundImage: urls[big] ? `url(${urls[big]})` : undefined }}>
      <span className="rl2-fill" role="img" aria-label={`Ảnh 2 phút thật của ${label}`} />
      {small && urls[small] && <button className="rl2-mini" style={{ backgroundImage: `url(${urls[small]})` }} onClick={() => setSwap(s => !s)} aria-label="Đổi ảnh lớn và ảnh nhỏ" />}
    </div>
    <figcaption><b>{label}</b><span className="s rl2-t">{hhmm(p.created_at)} · {lateText(p.late_sec)}</span>{p.caption && <span className="rl2-cap">{p.caption}</span>}</figcaption>
  </figure>
}

export default function Real() {
  const { me, space, partner } = useApp()
  const pn = partner?.display_name ?? 'Người ấy'
  const [st, setSt] = useState<St | null>(null); const [err, setErr] = useState(''); const [posts, setPosts] = useState<RP[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({})
  const [cam, setCam] = useState(false); const [shot, setShot] = useState<Shot | null>(null); const [cap, setCap] = useState(''); const [busy, setBusy] = useState(false); const [now, setNow] = useState(Date.now())
  const load = useCallback(async () => {
    const s = await sb.rpc('real_status')
    if (s.error) { setErr(/real_status/.test(s.error.message) ? 'Tính năng này cần chạy supabase/phase32.sql trước.' : s.error.message); setPosts([]); return }
    setSt(s.data as St)
    const p = await sb.from('real_posts').select('*').order('day', { ascending: false }).order('created_at').limit(60)
    const l = (p.data ?? []) as RP[]; setPosts(l); setUrls(await sign(l.flatMap(x => [x.back_path, x.front_path]), 3600))
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const ch = sb.channel(`real-${space.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'real_posts', filter: `space_id=eq.${space.id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, load])
  const preview = shot ? { back: URL.createObjectURL(shot.back), front: shot.front ? URL.createObjectURL(shot.front) : null } : null
  useEffect(() => () => { if (preview) { URL.revokeObjectURL(preview.back); if (preview.front) URL.revokeObjectURL(preview.front) } }, [shot]) // eslint-disable-line react-hooks/exhaustive-deps

  const post = async () => {
    if (!shot || busy) return
    setBusy(true)
    try {
      const base = `${space.id}/${me.id}/real/${st?.day ?? 'x'}-${Date.now().toString(36)}`
      await uploadBlob(`${base}-b.jpg`, shot.back, 'image/jpeg', () => { })
      if (shot.front) await uploadBlob(`${base}-f.jpg`, shot.front, 'image/jpeg', () => { })
      const { error } = await sb.from('real_posts').insert({ space_id: space.id, back_path: `${base}-b.jpg`, front_path: shot.front ? `${base}-f.jpg` : null, caption: cap.trim() || null })
      if (error) { sb.storage.from('media').remove([`${base}-b.jpg`, `${base}-f.jpg`]); throw error }
      notifyPartner('real-post'); toast.ok(st?.partner ? `Đã đăng! Xem ${pn} đang làm gì nè 👀` : `Đã đăng! Chờ ${pn} đăng nhé`)
      setShot(null); setCap(''); reloadHome(me.id, true); load()
    } catch (e: any) { toast.err('Không đăng được: ' + (e?.message ?? e)) } finally { setBusy(false) }
  }
  const retake = async () => {
    const mine = posts?.find(p => p.day === st?.day && p.user_id === me.id); if (!mine) return
    if (!await ask('Xóa ảnh hôm nay để chụp lại? Giờ đăng mới sẽ tính trễ theo lúc chụp lại.', { ok: 'Chụp lại' })) return
    const { error } = await sb.from('real_posts').delete().eq('day', mine.day).eq('user_id', me.id)
    if (error) { toast.err('Không xóa được'); return }
    sb.storage.from('media').remove([mine.back_path, mine.front_path].filter(Boolean) as string[]); load(); setCam(true)
  }

  const left = st?.ends ? Math.max(0, Math.ceil((new Date(st.ends).getTime() - now) / 1000)) : 0
  const today = (posts ?? []).filter(p => p.day === st?.day), past = Array.from(new Set((posts ?? []).filter(p => p.day !== st?.day).map(p => p.day)))
  const who = (uid: string) => uid === me.id ? 'Bạn' : pn
  return <>
    <Head t="2 phút thật" />
    <div className="b real-b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      {!st && !err && <SkelCard tall lines={2} />}
      {st && !st.started && <div className="k li real-wait"><span className="real-clock" aria-hidden="true">⏰</span><b>Hôm nay chưa tới giờ</b>
        <span className="s">Mỗi ngày vào một giờ bất kỳ (9:00–21:30), cả hai cùng nhận thông báo và có <b>2 phút</b> để chụp bạn đang làm gì. Không ai biết trước giờ nào!</span></div>}
      {st && st.started && !st.mine && !shot && <div className={`k real-now${st.open ? ' open' : ''}`}>
        <b className="real-big">{st.open ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '⏰'}</b>
        <b>{st.open ? 'Đến giờ 2 phút thật!' : `Đã tới giờ lúc ${hhmm(st.at!)}`}</b>
        <span className="s">{st.open ? 'Chụp ngay bạn đang làm gì, không cần đẹp, cần thật 😄' : 'Vẫn đăng được, chỉ là sẽ ghi "trễ" thôi.'}</span>
        {st.partner && <span className="real-locked">🔒 {pn} đăng rồi. Đăng của bạn để xem {pn} đang làm gì!</span>}
        <button className="btn" onClick={() => setCam(true)}>📸 Chụp ngay</button>
      </div>}
      {shot && preview && <div className="k real-prev">
        <div className="rl2-img" style={{ backgroundImage: `url(${preview.back})` }} role="img" aria-label="Ảnh vừa chụp">{preview.front && <span className="rl2-mini" style={{ backgroundImage: `url(${preview.front})` }} />}</div>
        <label className="k s"><input value={cap} maxLength={200} onChange={e => setCap(e.target.value)} placeholder="Thêm một dòng (không bắt buộc)" aria-label="Chú thích" /></label>
        <div className="row"><button className="btn ghost" onClick={() => { setShot(null); setCam(true) }} disabled={busy}>Chụp lại</button><button className="btn" onClick={post} disabled={busy}>{busy ? 'Đang đăng…' : 'Đăng'}</button></div>
      </div>}
      {st?.mine && today.length > 0 && <section className="real-today" aria-label="Hôm nay">
        <div className="mood-h"><b>Hôm nay</b><button className="linkish" onClick={retake}>Chụp lại</button></div>
        <div className={today.length > 1 ? 'real-row' : ''}>{today.map(p => <Pair key={p.user_id} p={p} urls={urls} label={who(p.user_id)} />)}</div>
        {!st.partner && <div className="k s real-pending">⏳ {pn} chưa đăng. Nhấn giữ trái tim ở Trang chủ để nhắc khéo nhé!</div>}
      </section>}
      {past.length > 0 && <h2 className="daily-h">Những ngày trước</h2>}
      {past.map(d => <section key={d} className="real-day"><b className="s">{d.split('-').reverse().join('/')}</b>
        <div className="real-row">{(posts ?? []).filter(p => p.day === d).map(p => <Pair key={p.user_id} p={p} urls={urls} label={who(p.user_id)} />)}</div></section>)}
      {posts && posts.length === 0 && st && !err && <div className="s" style={{ textAlign: 'center' }}>Ảnh 2 phút thật của hai đứa sẽ được giữ lại ở đây, thành một cuốn nhật ký "đời thật" mỗi ngày.</div>}
    </div>
    {cam && <RealCamera onClose={() => setCam(false)} onShot={s => { setCam(false); setShot(s) }} />}
  </>
}
