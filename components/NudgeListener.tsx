'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { reloadHome } from '@/lib/home'
import { sendNudge } from '@/lib/love'
import { toast } from '@/lib/toast'

// NEW-01: người kia chạm vào tim → máy này rung theo nhịp tim và tim bay lên từ dưới màn hình.
// Nghe realtime trên bảng nudges (phase28.sql). Máy bật "giảm chuyển động" thì chỉ hiện thông báo nổi.
const HEARTS = Array.from({ length: 14 }, (_, i) => i)

export default function NudgeListener() {
  const { me, space, partner } = useApp()
  const [burst, setBurst] = useState(0)
  useEffect(() => {
    if (!space?.id) return
    const ch = sb.channel(`nudge-${space.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'nudges', filter: `space_id=eq.${space.id}` }, (p: any) => {
        if (p.new?.sender === me.id) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (!reduced) setBurst(Date.now())
        try { navigator.vibrate?.([90, 120, 90, 420, 90, 120, 90]) } catch { }
        toast(`${partner?.display_name ?? 'Người ấy'} vừa chạm vào tim bạn 💗`, { kind: 'ok', undoLabel: 'Chạm lại', undo: () => { sendNudge(me.id) }, ms: 6000 })
        reloadHome(me.id, true)
      }).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space?.id, me.id, partner?.display_name])
  useEffect(() => { if (!burst) return; const t = setTimeout(() => setBurst(0), 3200); return () => clearTimeout(t) }, [burst])
  if (!burst) return null
  return <div className="nudge-fx" aria-hidden="true" key={burst}>
    {HEARTS.map(i => <i key={i} style={{ left: `${6 + (i * 37) % 88}%`, animationDelay: `${(i % 7) * 0.13}s`, fontSize: 18 + (i * 11) % 22 }}>♥</i>)}
  </div>
}
