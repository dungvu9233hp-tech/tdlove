// Edge Function `real`: báo "2 phút thật" (phase32.sql). pg_cron gọi mỗi 5 phút (xem README.md cùng thư mục).
// real_due() giao giờ ngẫu nhiên hôm nay cho mọi Space và trả về các Space vừa tới giờ mà chưa báo (đánh dấu luôn, gọi lại không báo trùng).
// Chỉ nhận khóa service_role, giống hàm anniversary.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!serviceKey || bearer !== serviceKey) return json({ error: 'forbidden' }, 403)
  const admin = createClient(url, serviceKey)
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)

  const { data: due, error } = await admin.rpc('real_due')
  if (error) return json({ error: error.message }, 500)
  let sent = 0
  const day = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)
  for (const r of due ?? []) {
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,user_id').eq('space_id', r.space_id)
    const allow = new Map<string, boolean>()
    for (const id of new Set((subs ?? []).map(s => s.user_id))) {
      const { data, error } = await admin.rpc('notif_allowed', { uid: id, grp: 'love' }); allow.set(id, error ? true : data !== false)
    }
    const body = JSON.stringify({ kind: 'real', title: '⏰ 2 phút thật!', body: 'Chụp ngay bạn đang làm gì nào, người ấy cũng đang chụp đó', url: '/real', tag: `real-${day}` })
    for (const s of subs ?? []) {
      if (!allow.get(s.user_id)) continue
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 600, urgency: 'high' }); sent++ }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint); else console.error('real', e?.statusCode) }
    }
  }
  return json({ spaces: (due ?? []).length, sent })
})
