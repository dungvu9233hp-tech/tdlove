'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Head from '@/components/Head'
import { SkelCard } from '@/components/Skel'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { CARDS, COST, DECKS, TIME, type Card, type DeckKey } from '@/lib/swipe'
import { ask, toast } from '@/lib/toast'
import './swipe.css'

// Quẹt cùng chọn (phase32.sql): mỗi người quẹt riêng; lượt quẹt của người kia là bí mật.
// Thẻ nào cả hai cùng thích → "Hai đứa cùng muốn!" → lên kế hoạch hoặc thêm vào Cùng nhau làm.
type Sw = { deck: string; card: string; liked: boolean }
type Match = { deck: string; card: string; title: string; seen_by: string[]; plan_id: string | null; bucket_id: string | null; created_at: string }
type Custom = { id: string; deck: DeckKey; title: string; note: string | null; author: string }
type Full = Card & { custom?: boolean }

// trộn thẻ theo một hạt giống cố định trong ngày, để mở lại trang không bị đổi thứ tự lung tung
function seeded<T>(a: T[], seed: string) {
  let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 }
  const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[o[i], o[j]] = [o[j], o[i]] } return o
}

export default function Swipe() {
  const { me, space, partner } = useApp(); const r = useRouter()
  const pn = partner?.display_name ?? 'người ấy'
  const [deck, setDeck] = useState<DeckKey | 'matches'>('date')
  const [mine, setMine] = useState<Sw[] | null>(null); const [matches, setMatches] = useState<Match[]>([]); const [custom, setCustom] = useState<Custom[]>([])
  const [err, setErr] = useState(''); const [cost, setCost] = useState(3); const [last, setLast] = useState<Full | null>(null)
  const [show, setShow] = useState<Match[]>([]); const [adding, setAdding] = useState(false); const [newT, setNewT] = useState('')
  const [drag, setDrag] = useState({ x: 0, y: 0, on: false }); const [fly, setFly] = useState<0 | 1 | -1>(0)
  const start = useRef<{ x: number; y: number } | null>(null), busy = useRef(false)

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([sb.from('swipes').select('deck,card,liked'), sb.from('swipe_matches').select('*').order('created_at', { ascending: false }), sb.from('swipe_cards').select('*').order('created_at')])
    if (a.error) { setErr(/swipes/.test(a.error.message) ? 'Tính năng này cần chạy supabase/phase32.sql trước.' : a.error.message); setMine([]); return }
    setMine(a.data as Sw[]); setMatches((b.data ?? []) as Match[]); setCustom((c.data ?? []) as Custom[])
    const unseen = ((b.data ?? []) as Match[]).filter(m => !m.seen_by.includes(me.id))
    if (unseen.length) setShow(s => [...s, ...unseen.filter(u => !s.some(x => x.deck === u.deck && x.card === u.card))])
  }, [me.id])
  useEffect(() => { load(); if (new URLSearchParams(location.search).get('matches') === '1') setDeck('matches') }, [load])
  useEffect(() => {
    const ch = sb.channel(`swm-${space.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'swipe_matches', filter: `space_id=eq.${space.id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space.id, load])

  const pool: Full[] = useMemo(() => {
    if (deck === 'matches' || !mine) return []
    const done = new Set(mine.filter(s => s.deck === deck).map(s => s.card)), matched = new Set(matches.filter(m => m.deck === deck).map(m => m.card))
    const cs: Full[] = custom.filter(c => c.deck === deck).map(c => ({ id: `c:${c.id}`, t: c.title, e: '✨', n: c.note ?? `${c.author === me.id ? 'Bạn' : pn} thêm`, c: 0, w: 'n', custom: true }))
    const base = seeded(CARDS[deck].filter(c => c.c <= cost), `${me.id}${deck}${new Date().toDateString()}`)
    return [...cs, ...base].filter(c => !done.has(c.id) && !matched.has(c.id))
  }, [deck, mine, matches, custom, cost, me.id, pn])
  const top = pool[0]

  const act = async (liked: boolean) => {
    if (!top || busy.current || deck === 'matches') return
    busy.current = true; setFly(liked ? 1 : -1); try { navigator.vibrate?.(liked ? 18 : 8) } catch { }
    const card = top
    await new Promise(res => setTimeout(res, 230))
    const { data, error } = await sb.rpc('swipe', { p_deck: deck, p_card: card.id, p_title: `${card.e} ${card.t}`, p_liked: liked })
    setFly(0); setDrag({ x: 0, y: 0, on: false }); busy.current = false
    if (error) { toast.err(error.message); return }
    setMine(m => [...(m ?? []).filter(s => !(s.deck === deck && s.card === card.id)), { deck, card: card.id, liked }]); setLast(card)
    if (data?.match && !data.already) {
      const m: Match = { deck, card: card.id, title: `${card.e} ${card.t}`, seen_by: [me.id], plan_id: null, bucket_id: null, created_at: new Date().toISOString() }
      setMatches(a => [m, ...a]); setShow(s => [...s, m]); notifyPartner('match', `${card.e} ${card.t}`); reloadHome(me.id, true)
    }
  }
  const undo = async () => {
    if (!last || deck === 'matches') return
    const { data, error } = await sb.rpc('unswipe', { p_deck: deck, p_card: last.id })
    if (error || !data) { toast.info('Thẻ này đã thành match rồi, không quay lại được'); setLast(null); return }
    setMine(m => (m ?? []).filter(s => !(s.deck === deck && s.card === last.id))); setLast(null)
  }
  const reset = async () => {
    if (deck === 'matches' || !await ask(`Quẹt lại bộ "${DECKS[deck].l}" từ đầu? Các thẻ đã match vẫn giữ nguyên.`, { danger: false, ok: 'Quẹt lại' })) return
    const { error } = await sb.rpc('swipe_reset', { p_deck: deck }); if (error) { toast.err(error.message); return }
    setMine(m => (m ?? []).filter(s => s.deck !== deck || matches.some(x => x.deck === deck && x.card === s.card)))
  }
  const addCard = async () => {
    const t = newT.trim(); if (!t || deck === 'matches') return
    const { data, error } = await sb.from('swipe_cards').insert({ space_id: space.id, deck, title: t.slice(0, 80) }).select('*').single()
    if (error) { toast.err(error.message); return }
    setCustom(c => [...c, data as Custom]); setNewT(''); setAdding(false); toast.ok(`Đã thêm thẻ, ${pn} cũng sẽ thấy thẻ này`)
  }
  // màn "Hai đứa cùng muốn!"
  const cur = show[0]
  const closeMatch = async () => { if (cur) await sb.rpc('match_seen', { p_deck: cur.deck, p_card: cur.card }); setShow(s => s.slice(1)); reloadHome(me.id, true) }
  const toPlan = async (m: Match) => {
    if (m.plan_id) { r.push(`/plan/${m.plan_id}`); return }
    const { data, error } = await sb.from('plans').insert({ space_id: space.id, name: m.title.replace(/^\S+\s/, '') }).select('id').single()
    if (error) { toast.err('Không tạo được kế hoạch: ' + error.message); return }
    await sb.from('swipe_matches').update({ plan_id: data.id }).eq('deck', m.deck).eq('card', m.card)
    await sb.rpc('match_seen', { p_deck: m.deck, p_card: m.card }); r.push(`/plan/${data.id}`)
  }
  const toBucket = async (m: Match) => {
    if (m.bucket_id) { r.push('/bucket'); return }
    const grp = m.deck === 'food' ? 'anuong' : m.deck === 'trip' ? 'dulich' : 'trainghiem'
    const { data, error } = await sb.from('bucket_items').insert({ space_id: space.id, title: m.title.replace(/^\S+\s/, '').slice(0, 80), grp }).select('id').single()
    if (error) { toast.err('Không thêm được: ' + error.message); return }
    await sb.from('swipe_matches').update({ bucket_id: data.id }).eq('deck', m.deck).eq('card', m.card)
    setMatches(a => a.map(x => x.deck === m.deck && x.card === m.card ? { ...x, bucket_id: data.id } : x)); toast.ok('Đã thêm vào "Cùng nhau làm"')
  }
  const delMatch = async (m: Match) => {
    if (!await ask(`Bỏ "${m.title}" khỏi danh sách match?`)) return
    const { error } = await sb.from('swipe_matches').delete().eq('deck', m.deck).eq('card', m.card)
    if (!error) setMatches(a => a.filter(x => !(x.deck === m.deck && x.card === m.card)))
  }

  // kéo thẻ
  const pd = (e: React.PointerEvent) => { if (busy.current) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; setDrag({ x: 0, y: 0, on: true }) }
  const pm = (e: React.PointerEvent) => { const s = start.current; if (!s) return; setDrag({ x: e.clientX - s.x, y: (e.clientY - s.y) * .4, on: true }) }
  const pu = () => { if (!start.current) return; start.current = null; if (drag.x > 100) act(true); else if (drag.x < -100) act(false); else setDrag({ x: 0, y: 0, on: false }) }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea')) return; if (e.key === 'ArrowRight') act(true); if (e.key === 'ArrowLeft') act(false) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  const dx = fly ? fly * 600 : drag.x, like = Math.max(0, Math.min(1, dx / 100)), nope = Math.max(0, Math.min(1, -dx / 100))
  const matchCount = matches.length

  return <>
    <Head t="Quẹt cùng chọn" />
    <div className="b sw-b">
      {err && <div className="k pe"><b>Chưa dùng được</b><div className="s">{err}</div></div>}
      <div className="seg sw-tabs" role="tablist">
        {(Object.keys(DECKS) as DeckKey[]).map(k => <button key={k} role="tab" aria-selected={deck === k} className={`pill${deck === k ? ' on' : ''}`} onClick={() => { setDeck(k); setLast(null) }}>{DECKS[k].e} {DECKS[k].l}</button>)}
        <button role="tab" aria-selected={deck === 'matches'} className={`pill${deck === 'matches' ? ' on' : ''}`} onClick={() => setDeck('matches')}>💞 Đã match{matchCount ? ` (${matchCount})` : ''}</button>
      </div>
      {deck !== 'matches' && <>
        <div className="s sw-hint">{DECKS[deck].hint}. Phải: thích, trái: bỏ qua. {pn} chỉ biết khi cả hai cùng thích 💞</div>
        {(deck === 'date' || deck === 'trip') && <div className="seg sw-cost" role="radiogroup" aria-label="Chi phí">
          {[[3, 'Mọi mức giá'], [1, 'Rẻ/miễn phí'], [2, 'Tới mức vừa']].map(([v, l]) => <button key={v} role="radio" aria-checked={cost === v} className={`pill${cost === v ? ' on' : ''}`} onClick={() => setCost(v as number)}>{l}</button>)}</div>}
        {mine === null && !err && <SkelCard tall lines={2} />}
        {mine && <div className="sw-stack" aria-live="polite">
          {pool.slice(0, 3).reverse().map((c, i, arr) => { const isTop = i === arr.length - 1, depth = arr.length - 1 - i
            return <div key={c.id} className={`sw-card${isTop ? ' top' : ''}`} role={isTop ? 'group' : undefined} aria-label={isTop ? `${c.t}. Mũi tên phải: thích, trái: bỏ qua` : undefined}
              style={isTop ? { transform: `translate(${dx}px,${drag.y}px) rotate(${dx / 18}deg)`, transition: drag.on && !fly ? 'none' : undefined } : { transform: `translateY(${depth * 10}px) scale(${1 - depth * .04})` }}
              onPointerDown={isTop ? pd : undefined} onPointerMove={isTop ? pm : undefined} onPointerUp={isTop ? pu : undefined} onPointerCancel={isTop ? pu : undefined}>
              <span className="sw-e" aria-hidden="true">{c.e}</span>
              <b className="sw-t">{c.t}</b>
              {c.n && <span className="sw-n">{c.n}</span>}
              {!c.custom && deck !== 'movie' && <span className="sw-tags"><i>{COST[c.c]}</i><i>{TIME[c.w]}</i></span>}
              {c.custom && <span className="sw-tags"><i>Thẻ tự thêm</i></span>}
              {isTop && <><span className="sw-stamp like" style={{ opacity: like }}>THÍCH</span><span className="sw-stamp nope" style={{ opacity: nope }}>BỎ QUA</span></>}
            </div> })}
          {!top && <div className="sw-empty k pe"><span style={{ fontSize: 46 }} aria-hidden="true">🎉</span><b>Hết thẻ bộ "{DECKS[deck].l}" rồi!</b>
            <span className="s">Chờ {pn} quẹt xong nhé, trùng ý nào sẽ báo ngay. Hoặc thêm thẻ của riêng hai đứa.</span>
            <button className="btn ghost" onClick={reset}>↺ Quẹt lại từ đầu</button></div>}
        </div>}
        {top && <div className="sw-btns">
          <button className="sw-btn undo" onClick={undo} disabled={!last} aria-label="Quay lại thẻ vừa rồi">↶</button>
          <button className="sw-btn nope" onClick={() => act(false)} aria-label="Bỏ qua">✕</button>
          <button className="sw-btn like" onClick={() => act(true)} aria-label="Thích">♥</button>
          <button className="sw-btn add" onClick={() => setAdding(a => !a)} aria-label="Thêm thẻ của riêng hai đứa" aria-expanded={adding}>＋</button>
        </div>}
        {(adding || !top) && mine && <form className="k" style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); addCard() }}>
          <label className="k s" style={{ flex: 1 }}><input value={newT} maxLength={80} onChange={e => setNewT(e.target.value)} placeholder={`Thêm thẻ vào bộ "${DECKS[deck].l}"…`} aria-label="Tên thẻ mới" /></label>
          <button className="btn" disabled={!newT.trim()}>Thêm</button></form>}
      </>}
      {deck === 'matches' && <>
        {matches.length === 0 && <div className="k pe"><b>Chưa có match nào</b><div className="s">Quẹt vài bộ thẻ đi, khi cả hai cùng thích một thẻ thì nó sẽ hiện ở đây.</div></div>}
        {matches.map(m => <div key={m.deck + m.card} className="k sw-m">
          <div className="sw-m-h"><b>{m.title}</b><span className="s">{DECKS[m.deck as DeckKey]?.l} · {new Date(m.created_at).toLocaleDateString('vi-VN')}</span></div>
          <div className="seg">
            <button className="pill" onClick={() => toPlan(m)}>{m.plan_id ? '📅 Mở kế hoạch' : '📅 Lên kế hoạch'}</button>
            {m.bucket_id ? <Link className="pill" href="/bucket">✅ Trong Cùng nhau làm</Link> : <button className="pill" onClick={() => toBucket(m)}>✅ Thêm vào Cùng nhau làm</button>}
            <button className="pill" onClick={() => delMatch(m)}>Bỏ</button>
          </div>
        </div>)}
      </>}
    </div>
    {cur && <div className="sw-match" role="dialog" aria-modal="true" aria-labelledby="sw-mt">
      <div className="sw-hearts" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 96}%`, animationDelay: `${(i % 8) * .12}s` }}>{i % 3 ? '💗' : '💞'}</i>)}</div>
      <b id="sw-mt" className="sw-match-h">Hai đứa cùng muốn!</b>
      <span className="sw-match-e" aria-hidden="true">{cur.title.split(' ')[0]}</span>
      <b className="sw-match-t">{cur.title.replace(/^\S+\s/, '')}</b>
      <span className="s">Bạn và {pn} đều quẹt phải thẻ này 💞</span>
      <div className="sw-match-a">
        <button className="btn" onClick={() => toPlan(cur)}>📅 Lên kế hoạch luôn</button>
        <button className="btn ghost" onClick={async () => { await toBucket(cur); closeMatch() }}>✅ Thêm vào Cùng nhau làm</button>
        <button className="pill" onClick={closeMatch}>Quẹt tiếp</button>
      </div>
    </div>}
  </>
}
