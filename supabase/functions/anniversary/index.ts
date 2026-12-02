// Edge Function `anniversary`: nhắc ngày đặc biệt (ANNIV-04) và nhắc lại kỷ niệm "ngày này năm trước" (DIARY-02).
// Hộp thời gian (CAPSULE-04): hộp đã tới ngày mở thì báo người nhận một lần (cột capsules.notified_at, cần phase12.sql).
// Chạy mỗi sáng bằng pg_cron (xem README.md cùng thư mục). Cần đã chạy supabase/phase7.sql (hàm on_this_day).
// Ngày đặc biệt: nhắc vào ngày đó, trước 1 ngày và trước 7 ngày (ngày đặc biệt tự thêm, kỷ niệm tháng/năm, các mốc 100/200/365... ngày).
// Kỷ niệm: nhắc trong ngày, gồm nhật ký và Moment của đúng ngày này các năm trước.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const MS = [100, 200, 300, 365, 400, 500, 600, 700, 730, 800, 900, 1000, 1500, 2000]
const ymd = (d: Date) => d.toISOString().slice(0, 10)   // dùng UTC trên "ngày lịch" đã quy đổi sang giờ Việt Nam
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5)
const REMIND = [0, 1, 7]                                  // ANNIV-04: nhắc đúng ngày, trước 1 ngày và trước 7 ngày
const lastDom = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
// Ngày lặp hằng năm; 29/02 ở năm không nhuận được nhắc vào 28/02
const sameYearly = (on: string, d: Date) => {
  const m = +on.slice(5, 7), dd = +on.slice(8, 10)
  return d.getUTCMonth() + 1 === m && d.getUTCDate() === Math.min(dd, lastDom(d))
}
const MAX_LINES = 3                                       // tối đa số dòng kỷ niệm hiện trong một thông báo

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  // T8: anon key cũng là JWT hợp lệ và nằm sẵn trong mã trình duyệt, nên kiểm tra JWT của nền tảng là chưa đủ.
  // Chỉ chấp nhận gọi bằng service_role (pg_cron trong README đã gửi khóa này).
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!serviceKey || bearer !== serviceKey) return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } })
  const admin = createClient(url, serviceKey)
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  const vn = new Date(Date.now() + 7 * 36e5)                // giờ Việt Nam (UTC+7)
  const today = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()))

  // DIARY-02: kỷ niệm của ngày hôm nay, gom theo Space (service_role bỏ qua RLS nên tự lọc theo space_id)
  const memos = new Map<string, { kind: string; title: string; day: string }[]>()
  const { data: mm, error: mErr } = await admin.rpc('on_this_day', { d: ymd(today) })
  if (mErr) console.error('on_this_day', mErr.message)   // chưa chạy phase7.sql thì chỉ bỏ qua phần kỷ niệm, vẫn nhắc ngày đặc biệt
  for (const r of mm ?? []) { if (r.is_private) continue   // DIARY-04: không bao giờ đẩy nội dung bài riêng tư sang máy người kia
  const a = memos.get(r.space_id) ?? []; a.push(r); memos.set(r.space_id, a) }

  const { data: spaces } = await admin.from('spaces').select('id,start_date')
  let sent = 0
  const push = async (subs: { endpoint: string; p256dh: string; auth: string }[], payload: Record<string, unknown>) => {
    const body = JSON.stringify(payload)
    for (const s of subs) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 6 * 3600 }); sent++ }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint); else console.error('anniv', e?.statusCode) }
    }
  }

  for (const sp of spaces ?? []) {
    const { data: all } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,user_id').eq('space_id', sp.id)
    // UX-10 (phase27.sql): bỏ người đã tắt nhóm "Nhắc kỷ niệm" hoặc đang trong giờ yên tĩnh; chưa có hàm thì gửi như cũ
    const ok = new Map<string, boolean>()
    for (const id of new Set((all ?? []).map(s => s.user_id))) {
      const { data, error } = await admin.rpc('notif_allowed', { uid: id, grp: 'anniv' }); ok.set(id, error ? true : data !== false)
    }
    const subs = (all ?? []).filter(s => ok.get(s.user_id))
    if (!subs.length) continue
    const { data: sd } = await admin.from('special_dates').select('name,on_date,yearly').eq('space_id', sp.id)
    const notes: string[] = []
    for (const off of REMIND) {
      const day = addDays(today, off), key = ymd(day), when = off === 0 ? 'Hôm nay' : off === 1 ? 'Ngày mai' : `Còn ${off} ngày nữa`
      for (const s of sd ?? []) if (s.yearly ? sameYearly(s.on_date, day) : s.on_date === key) notes.push(`${when}: ${s.name}`)
      if (sp.start_date) {
        const start = new Date(sp.start_date + 'T00:00:00Z')
        const n = Math.round((+day - +start) / 864e5) + 1
        if (MS.includes(n)) notes.push(`${when}: ngày thứ ${n} bên nhau`)
        // Kỷ niệm tháng/năm: bắt đầu yêu ngày 29-31 thì kẹp về ngày cuối tháng (T3)
        const dom = Math.min(start.getUTCDate(), lastDom(day))
        const months = (day.getUTCFullYear() - start.getUTCFullYear()) * 12 + day.getUTCMonth() - start.getUTCMonth()
        if (months > 0 && day.getUTCDate() === dom) notes.push(`${when}: kỷ niệm ${months % 12 ? `${months} tháng` : `${months / 12} năm`} yêu nhau`)
      }
    }
    if (notes.length) await push(subs, { kind: 'anniv', title: 'tdlove', body: notes.join('\n'), url: '/special', tag: 'anniv' })

    // CAPSULE-04: hộp đã tới ngày mở và chưa báo. Gom theo người viết, chỉ báo cho người kia (không báo người viết).
    const { data: caps, error: cErr } = await admin.from('capsules').select('id,author').eq('space_id', sp.id).is('notified_at', null).lte('unlock_at', new Date().toISOString())
    if (cErr) console.error('capsules', cErr.message)   // chưa chạy phase12.sql thì bỏ qua phần hộp thời gian
    const byAuthor = new Map<string, string[]>()
    for (const k of caps ?? []) byAuthor.set(k.author, [...(byAuthor.get(k.author) ?? []), k.id])
    for (const [author, ids] of byAuthor) {
      const to = subs.filter(s => s.user_id !== author)
      if (to.length) await push(to, { kind: 'capsule', title: 'Hộp thời gian', body: ids.length > 1 ? `Có ${ids.length} hộp thời gian mở được rồi. Vào xem nhé!` : 'Có một hộp thời gian mở được rồi. Vào xem nhé!', url: '/capsule', tag: 'capsule' })
      await admin.from('capsules').update({ notified_at: new Date().toISOString() }).in('id', ids)
    }

    // DIARY-02: một thông báo riêng cho kỷ niệm, mở thẳng Trang chủ (nơi có mục "Ngày này năm trước")
    const mem = memos.get(sp.id) ?? []
    if (mem.length) {
      const lines = mem.slice(0, MAX_LINES).map(m => `${today.getUTCFullYear() - +m.day.slice(0, 4)} năm trước: ${m.kind === 'diary' ? '📓' : '📷'} ${m.title}`)
      if (mem.length > MAX_LINES) lines.push(`và ${mem.length - MAX_LINES} kỷ niệm khác`)
      await push(subs, { kind: 'memory', title: 'Ngày này năm trước', body: lines.join('\n'), url: '/', tag: 'memory' })
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } })
})
