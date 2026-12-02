'use client'
import { useState } from 'react'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { toast } from '@/lib/toast'

// NEW-10: trạng thái "Đang…" (ngủ, làm, học, đi đường, ăn, tập, rảnh). Tự hết hạn; đặt qua set_status() (phase30.sql).
export const STATUS: Record<string, { e: string; l: string; h: number }> = {
  ngu: { e: '😴', l: 'Đang ngủ', h: 8 }, lam: { e: '💼', l: 'Đang làm việc', h: 4 }, hoc: { e: '📚', l: 'Đang học', h: 3 },
  diduong: { e: '🛵', l: 'Đang đi đường', h: 1 }, an: { e: '🍜', l: 'Đang ăn', h: 1 }, tap: { e: '🏃', l: 'Đang tập', h: 1.5 }, ranh: { e: '☕', l: 'Rảnh nè', h: 2 },
}
export const liveStatus = (p: any) => p?.status && p?.status_until && new Date(p.status_until).getTime() > Date.now() ? STATUS[p.status] ?? null : null

// Dòng nhỏ dưới tên ở đầu Chat: trạng thái người kia + nút đặt trạng thái của mình
export default function StatusBar() {
  const { me, partner, reload } = useApp()
  const [open, setOpen] = useState(false); const mine = liveStatus(me), theirs = liveStatus(partner)
  const set = async (k: string | null) => {
    setOpen(false)
    const { error } = await sb.rpc('set_status', { p_status: k, p_hours: k ? STATUS[k].h : null })
    if (error) { toast.err(/set_status/.test(error.message) ? 'Trạng thái cần chạy supabase/phase30.sql trước.' : error.message); return }
    reload(); if (k) toast.ok(`${STATUS[k].e} ${STATUS[k].l} trong ${STATUS[k].h} giờ`)
  }
  return <div className="st-bar">
    <span className="s">{theirs ? `${theirs.e} ${partner?.display_name ?? 'Người ấy'} ${theirs.l.toLowerCase()}` : ' '}</span>
    <button className="pill st-me" onClick={() => setOpen(o => !o)} aria-expanded={open}>{mine ? `${mine.e} ${mine.l}` : 'Bạn đang…?'}</button>
    {open && <div className="st-menu" role="menu">
      {Object.entries(STATUS).map(([k, v]) => <button key={k} role="menuitem" className={`pill${me.status === k && mine ? ' on' : ''}`} onClick={() => set(k)}>{v.e} {v.l}</button>)}
      {mine && <button role="menuitem" className="pill" onClick={() => set(null)}>✕ Bỏ trạng thái</button>}
    </div>}
  </div>
}
