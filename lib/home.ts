'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { sb } from '@/lib/supabase'
import { todayStr } from '@/lib/profile'

// UX-01: dữ liệu Trang chủ lấy bằng MỘT lời gọi home_summary (phase27.sql).
// Kết quả lần trước được giữ trong máy (theo từng tài khoản) để mở app là thấy số liệu ngay, rồi làm mới ở nền.
// Chưa chạy phase27.sql thì tự quay về cách cũ (các truy vấn riêng lẻ), app vẫn chạy.
// Một kho dùng chung: Trang chủ và thanh điều hướng (chấm đỏ có số) cùng đọc, chỉ gọi máy chủ một lần.
export type Memo = { kind: 'diary' | 'moment'; id: string; title: string; day: string; author: string | null; is_private: boolean }
export type HomeData = {
  unread: number
  plan: { id: string; name: string; start_date: string | null } | null
  latest: { id: string; title: string; taken_on: string; place: string | null } | null
  specials: { name: string; on_date: string; yearly: boolean }[]
  memo: Memo[]
  cap_ready: number; cap_wait: number; clips: number; games: number
  // giai đoạn 3 (phase29.sql); thiếu khi chưa chạy SQL
  daily?: { todo: boolean; partner_done: boolean; streak: number }
  daily_todo?: number; nudge_me?: number; nudge_partner?: number; bucket_left?: number
  moods?: { user_id: string; mood: string; note: string | null; is_private: boolean }[]
  feed_new?: number; story_new?: number   // phase31.sql
  // phase32.sql
  real?: { day: string; started: boolean; at: string | null; open: boolean; ends: string | null; mine: boolean; partner: boolean }
  real_todo?: number; match_new?: number
  pet?: { name: string; full: number; joy: number } | null
  pin?: { id: string; author: string; kind: 'doodle' | 'note'; path: string | null; body: string | null; color: string | null; hearted_at: string | null; created_at: string } | null
}

const KEY = (uid: string) => `tdlove:home:${uid}`
const read = (uid: string): HomeData | null => {
  try { const v = localStorage.getItem(KEY(uid)); return v ? JSON.parse(v) : null } catch { return null }
}
const write = (uid: string, d: HomeData) => { try { localStorage.setItem(KEY(uid), JSON.stringify(d)) } catch { /* bộ nhớ đầy/chặn: bỏ qua */ } }

async function legacy(uid: string, today: string): Promise<HomeData> {
  const now = Date.now()
  const [u, p, l, s, m, c, f, g] = await Promise.all([
    sb.from('messages').select('id', { count: 'exact', head: true }).neq('sender', uid).is('seen_at', null),
    sb.from('plans').select('id,name,start_date').in('status', ['Ý tưởng', 'Đã chốt']).gte('end_date', today).order('start_date').limit(1),
    sb.from('moments').select('id,title,taken_on,place').is('deleted_at', null).order('taken_on', { ascending: false }).order('created_at', { ascending: false }).limit(1),
    sb.from('special_dates').select('name,on_date,yearly'),
    sb.rpc('on_this_day', { d: today }),
    sb.from('capsules').select('author,unlock_at,opened_at'),
    sb.from('clips').select('id', { count: 'exact', head: true }).neq('sender', uid).is('seen_at', null),
    sb.from('games').select('waiting').eq('status', 'playing'),
  ])
  const caps = (c.data ?? []) as any[]
  return {
    unread: u.count ?? 0,
    plan: (p.data?.[0] as any) ?? null,
    latest: (l.data?.[0] as any) ?? null,
    specials: (s.data ?? []) as any,
    memo: ((m.data ?? []) as Memo[]).filter(x => !x.is_private || x.author === uid),
    cap_ready: caps.filter(x => x.author !== uid && !x.opened_at && +new Date(x.unlock_at) <= now).length,
    cap_wait: caps.filter(x => +new Date(x.unlock_at) > now).length,
    clips: f.count ?? 0,
    games: ((g.data ?? []) as any[]).filter(x => (x.waiting ?? []).includes(uid)).length,
  }
}

// ---- kho dùng chung ----
let cur: { uid: string; data: HomeData | null } = { uid: '', data: null }
const subs = new Set<() => void>()
let inflight: Promise<void> | null = null, lastAt = 0
const set = (uid: string, data: HomeData | null) => { cur = { uid, data }; subs.forEach(f => f()) }

export async function reloadHome(uid: string, force = false) {
  if (inflight) return inflight
  if (!force && Date.now() - lastAt < 2000) return
  inflight = (async () => {
    const today = todayStr()
    const r = await sb.rpc('home_summary', { d: today })
    if (r.error && r.error.code !== 'PGRST202') console.warn('home_summary', r.error.message)   // PGRST202 = chưa có hàm
    const d: HomeData = !r.error && r.data ? r.data as HomeData : await legacy(uid, today)
    lastAt = Date.now(); set(uid, d); write(uid, d)
  })().catch(e => console.warn('home', e)).finally(() => { inflight = null })
  return inflight
}

// Sửa số đếm ngay trên máy (ví dụ vừa đọc hết tin) mà không cần gọi lại máy chủ
export function patchHome(p: Partial<HomeData>) { if (cur.data) { const d = { ...cur.data, ...p }; set(cur.uid, d); write(cur.uid, d) } }

export function useHome(uid: string) {
  if (cur.uid !== uid && typeof window !== 'undefined') cur = { uid, data: read(uid) }
  const data = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => cur.uid === uid ? cur.data : null, () => null)
  useEffect(() => { reloadHome(uid) }, [uid])
  // quay lại app thì làm mới (tin mới, clip mới…)
  useEffect(() => {
    const v = () => { if (document.visibilityState === 'visible') reloadHome(uid) }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v)
  }, [uid])
  return { data, reload: () => reloadHome(uid, true) }
}
