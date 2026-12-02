'use client'
import { useCallback, useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { todayStr } from '@/lib/profile'

// UX-01: dữ liệu Trang chủ lấy bằng MỘT lời gọi home_summary (phase27.sql).
// Kết quả lần trước được giữ trong máy (theo từng tài khoản) để mở app là thấy số liệu ngay, rồi làm mới ở nền.
// Chưa chạy phase27.sql thì tự quay về cách cũ (các truy vấn riêng lẻ), app vẫn chạy.
export type Memo = { kind: 'diary' | 'moment'; id: string; title: string; day: string; author: string | null; is_private: boolean }
export type HomeData = {
  unread: number
  plan: { id: string; name: string; start_date: string | null } | null
  latest: { id: string; title: string; taken_on: string; place: string | null } | null
  specials: { name: string; on_date: string; yearly: boolean }[]
  memo: Memo[]
  cap_ready: number; cap_wait: number; clips: number; games: number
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

export function useHome(uid: string) {
  const [data, setData] = useState<HomeData | null>(() => typeof window === 'undefined' ? null : read(uid))
  const [fresh, setFresh] = useState(false)
  const load = useCallback(async () => {
    const today = todayStr()
    const r = await sb.rpc('home_summary', { d: today })
    const d: HomeData = !r.error && r.data ? r.data as HomeData : await legacy(uid, today)
    if (r.error && r.error.code !== 'PGRST202') console.warn('home_summary', r.error.message)   // PGRST202 = chưa có hàm
    setData(d); setFresh(true); write(uid, d)
  }, [uid])
  useEffect(() => { load() }, [load])
  // quay lại app thì làm mới (tin mới, clip mới…)
  useEffect(() => {
    const v = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v)
  }, [load])
  return { data, fresh, reload: load }
}
