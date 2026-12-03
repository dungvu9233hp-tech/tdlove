'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { useApp } from '@/lib/ctx'
import { reloadHome } from '@/lib/home'
import { TOUCHES, sendNudge, type TouchKind } from '@/lib/love'
import { toast } from '@/lib/toast'

// NEW-01: người kia chạm vào tim → máy này rung theo nhịp tim và tim bay lên từ dưới màn hình.
// Nghe realtime trên bảng nudges (phase28.sql). Máy bật "giảm chuyển động" thì chỉ hiện thông báo nổi.
const HEARTS = Array.from({ length: 14 }, (_, i) => i)

export default function NudgeListener() {
  const { me, space, partner } = useApp()
  const [burst, setBurst] = useState(0); const [kind, setKind] = useState<TouchKind>('nho')
  useEffect(() => {
    if (!space?.id) return
    const ch = sb.channel(`nudge-${space.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'nudges', filter: `space_id=eq.${space.id}` }, (p: any) => {
        if (p.new?.sender === me.id) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const k: TouchKind = (p.new?.kind in TOUCHES ? p.new.kind : 'nho'), t = TOUCHES[k]
        setKind(k); if (!reduced) setBurst(Date.now())
        try { navigator.vibrate?.([...t.v]) } catch { }
        toast(`${partner?.display_name ?? 'Người ấy'} ${t.toast}`, { kind: 'ok', undoLabel: k === 'nho' ? 'Chạm lại' : `${t.e} Đáp lại`, undo: () => { sendNudge(me.id, k) }, ms: 6000 })
        reloadHome(me.id, true)
      }).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [space?.id, me.id, partner?.display_name])
  useEffect(() => { if (!burst) return; const t = setTimeout(() => setBurst(0), 3200); return () => clearTimeout(t) }, [burst])
  if (!burst) return null
  return <div className="nudge-fx" aria-hidden="true" key={burst}>
    {HEARTS.map(i => <i key={i} style={{ left: `${6 + (i * 37) % 88}%`, animationDelay: `${(i % 7) * 0.13}s`, fontSize: (kind === 'nho' ? 18 : 26) + (i * 11) % 22 }}>{kind === 'nho' ? '♥' : TOUCHES[kind].e}</i>)}
  </div>
}
