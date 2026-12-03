'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Head from '@/components/Head'
import { SkelCard } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { toast } from '@/lib/toast'
import { petMood } from '@/lib/pet'
import type { MascotAct, MascotHandle } from '@/lib/mascot3d'
import './pet.css'

// Thú cưng chung (phase32.sql): một bé Shiba hai đứa cùng nuôi. No và vui giảm dần theo giờ.
// Thức ăn kiếm từ việc làm cùng nhau trong ngày (trả lời câu hỏi, 2 phút thật, đăng bài/khoảnh khắc).
// Cả hai cùng làm một việc trong 10 phút: "cùng chăm", hiệu quả x1,4 và điểm gấp đôi.
type Log = { user_id: string; action: Act; cocare: boolean; created_at: string }
type Pet = { name: string; full: number; joy: number; xp: number; level: number; food: number; next_play: string | null; next_bath: string | null; log: Log[] }
type Act = 'feed' | 'play' | 'pat' | 'bath'

const ACTS: Record<Act, { e: string; l: string; done: string; anim: MascotAct }> = {
  feed: { e: '🍖', l: 'Cho ăn', done: 'cho ăn', anim: 'sniff' },
  play: { e: '🎾', l: 'Chơi ném bóng', done: 'chơi ném bóng', anim: 'spin' },
  pat: { e: '🤲', l: 'Xoa đầu', done: 'xoa đầu', anim: 'wag' },
  bath: { e: '🛁', l: 'Tắm', done: 'tắm cho', anim: 'shake' },
}
const lvlXp = (l: number) => 40 * (l - 1) * (l - 1)
const ago = (s: string) => { const m = Math.round((Date.now() - +new Date(s)) / 6e4); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước` }
const wait = (s: string | null, now: number) => { const t = s ? +new Date(s) - now : 0; return t > 0 ? (t < 3.6e6 ? `${Math.ceil(t / 6e4)} phút` : `${Math.ceil(t / 3.6e6)} giờ`) : '' }

function Bar({ v, l, e, c }: { v: number; l: string; e: string; c: string }) {
  const p = Math.round(Math.max(0, Math.min(100, v)))
  return <div className="pet-bar"><span aria-hidden="true">{e}</span><b>{l}</b>
    <span className="pet-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={l}><i style={{ width: `${p}%`, background: c }} /></span><span className="pet-n">{p}</span></div>
}

export default function PetPage() {
  const { me, space, partner } = useApp()
  const pn = partner?.display_name ?? 'Người ấy'
  const [p, setP] = useState<Pet | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState<Act | null>(null)
  const [now, setNow] = useState(Date.now()); const [fx, setFx] = useState<{ id: number; e: string }[]>([]); const [naming, setNaming] = useState(false); const [nm, setNm] = useState('')
  const cv = useRef<HTMLCanvasElement>(null), h = useRef<MascotHandle | null>(null); const [three, setThree] = useState<'wait' | 'ok' | 'bad'>('wait')

  const load = useCallback(async () => {
    const r = await sb.rpc('pet_status')
    if (r.error) { setErr(/pet_status/.test(r.error.message) ? 'Tính năng này cần chạy supabase/phase32.sql trước.' : r.error.message); return }
    setP(r.data as Pet)
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const ch = sb.channel(`pet-${space.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pet_log', filter: `space_id=eq.${space.id}` }, (e: any) => {
      if (e.new.user_id === me.id) return
      h.current?.act(ACTS[e.new.action as Act]?.anim ?? 'wag'); load()
    }).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, me.id, load])
  useEffect(() => {
    const c = cv.current; if (!c) return
    let dead = false
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    import('@/lib/mascot3d').then(m => m.mountMascot(c, { calm })).then(hd => { if (dead) { hd.dispose(); return } h.current = hd; setThree('ok') })
      .catch(() => { if (!dead) setThree('bad') })
    return () => { dead = true; h.current?.dispose(); h.current = null }
  }, [])

  const burst = (e: string) => { const id = Date.now() + Math.random(); setFx(f => [...f, { id, e }]); setTimeout(() => setFx(f => f.filter(x => x.id !== id)), 1400) }
  const act = async (a: Act) => {
    if (busy) return
    setBusy(a); h.current?.act(ACTS[a].anim); burst(ACTS[a].e)
    const r = await sb.rpc('pet_act', { p_action: a }); setBusy(null)
    if (r.error) { toast(r.error.message.replace(/^.*?: /, '')); return }
    const d = r.data as Pet & { cocare?: boolean; skipped?: boolean }
    setP(d)
    if (d.skipped) return
    try { navigator.vibrate?.(a === 'pat' ? 20 : [20, 30, 40]) } catch { }
    if (d.cocare) { burst('✨'); toast.ok(`Cùng chăm với ${pn}! Hiệu quả gấp rưỡi ✨`) }
    else if (a !== 'pat') notifyPartner('pet', `Vừa ${ACTS[a].done} ${d.name}. Vào ${ACTS[a].done.split(' ')[0]} cùng trong 10 phút để được thưởng gấp đôi!`)
    reloadHome(me.id, true)
  }
  const rename = async () => {
    const v = nm.replace(/\s+/g, ' ').trim(); if (!v) return
    const r = await sb.rpc('pet_rename', { p_name: v }); if (r.error) { toast.err(r.error.message); return }
    setNaming(false); load()
  }

  const mood = p ? petMood(p.full, p.joy) : null
  const lv = p ? { a: lvlXp(p.level), b: lvlXp(p.level + 1) } : null
  const playWait = p ? wait(p.next_play, now) : '', bathWait = p ? wait(p.next_bath, now) : ''
  const who = (u: string) => u === me.id ? 'Bạn' : pn
  return <>
    <Head t={p?.name ?? 'Thú cưng'} />
    <div className="b pet-b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      <div className="k pet-stage">
        <div className="pet-cv">
          <canvas ref={cv} className={three === 'ok' ? 'on' : ''} onClick={() => p && act('pat')} aria-hidden="true" />
          {three === 'bad' && <span className="pet-emoji" aria-hidden="true">🐕</span>}
          {fx.map(f => <i key={f.id} className="pet-fx" aria-hidden="true" style={{ left: `${35 + (f.id % 30)}%` }}>{f.e}</i>)}
        </div>
        {!p && !err && <SkelCard lines={2} />}
        {p && <>
          <div className="pet-name">
            {naming ? <form onSubmit={e => { e.preventDefault(); rename() }} className="row"><input autoFocus value={nm} maxLength={20} onChange={e => setNm(e.target.value)} aria-label="Tên mới" /><button className="pill on">Lưu</button><button type="button" className="pill" onClick={() => setNaming(false)}>Hủy</button></form>
              : <><b>{p.name}</b><span className="pet-lv">Cấp {p.level}</span><button className="linkish" onClick={() => { setNm(p.name); setNaming(true) }} aria-label="Đổi tên">✏️</button></>}
          </div>
          <div className="s pet-mood">{mood!.e} {mood!.t}</div>
          <Bar v={p.full} l="No" e="🍖" c="#F2A04E" />
          <Bar v={p.joy} l="Vui" e="💛" c="var(--rose, #F07AA6)" />
          <div className="pet-xp"><span className="pet-track" role="progressbar" aria-label="Kinh nghiệm" aria-valuemin={lv!.a} aria-valuemax={lv!.b} aria-valuenow={p.xp}><i style={{ width: `${Math.round(100 * (p.xp - lv!.a) / Math.max(1, lv!.b - lv!.a))}%` }} /></span><span className="s">{p.xp - lv!.a}/{lv!.b - lv!.a} điểm lên cấp {p.level + 1}</span></div>
        </>}
      </div>
      {p && <div className="pet-acts">
        <button className="pet-act" onClick={() => act('feed')} disabled={!!busy || p.food <= 0 || p.full >= 98}>
          <span aria-hidden="true">🍖</span><b>Cho ăn</b><small>{p.food > 0 ? `Còn ${p.food} phần hôm nay` : 'Hết thức ăn'}</small></button>
        <button className="pet-act" onClick={() => act('play')} disabled={!!busy || !!playWait || p.full < 10}>
          <span aria-hidden="true">🎾</span><b>Chơi</b><small>{playWait ? `Nghỉ ${playWait}` : p.full < 10 ? 'Đói quá, cho ăn đã' : '+ vui nhiều'}</small></button>
        <button className="pet-act" onClick={() => act('pat')} disabled={busy === 'pat'}>
          <span aria-hidden="true">🤲</span><b>Xoa đầu</b><small>+ vui một chút</small></button>
        <button className="pet-act" onClick={() => act('bath')} disabled={!!busy || !!bathWait}>
          <span aria-hidden="true">🛁</span><b>Tắm</b><small>{bathWait ? `Sạch rồi, ${bathWait} nữa` : '12 giờ một lần'}</small></button>
      </div>}
      {p && p.food <= 0 && <div className="k li s pet-hint"><b>Kiếm thêm thức ăn</b> Mỗi ngày được 2 phần. Trả lời <a href="/daily">câu hỏi hôm nay</a> (+1), đăng <a href="/real">2 phút thật</a> (+1), đăng bài hoặc khoảnh khắc (+1, tối đa +2).</div>}
      {p && p.food > 0 && <div className="s pet-tip">💡 Hai đứa cùng làm một việc trong vòng 10 phút là <strong>cùng chăm</strong>: hiệu quả gấp rưỡi, điểm gấp đôi.</div>}
      {p && p.log.length > 0 && <section className="k lst" aria-label="Nhật ký chăm sóc"><b>Nhật ký chăm sóc</b>
        {p.log.map((l, i) => <div key={i} className="pet-log"><span aria-hidden="true">{ACTS[l.action]?.e}</span><span><b>{who(l.user_id)}</b> {ACTS[l.action]?.done} {p.name}{l.cocare && <span className="pet-co"> ✨ cùng chăm</span>}</span><span className="s">{ago(l.created_at)}</span></div>)}
      </section>}
    </div>
  </>
}
