// Edge Function `push`: gửi thông báo đẩy đến máy người kia khi có tin nhắn mới, cuộc gọi đến (CHAT-04, CALL-05)
// các tương tác ở mục Giải trí: thả cảm xúc, bình luận, rủ xem cùng (phase14), lời rủ/đến lượt ở khu Trò chơi (phase24)
// và khoảnh khắc mới, bình luận, trả lời bình luận ở mục Khoảnh khắc (phase25), bài và bình luận ở Góc Photobooth (v2).
// Bảng tin/Story/Reels (phase31, nhóm 'feed'). v2: chạm "Nhớ em", câu hỏi mỗi ngày, tâm trạng, Cùng nhau làm (phase28/29). v2 (UX-10): trước khi gửi, hỏi notif_allowed() xem người nhận có tắt nhóm này hoặc đang trong giờ yên tĩnh không (phase27.sql).
// Gọi từ app bằng supabase.functions.invoke('push', { body: { kind, text, clip } }), kind là một trong KINDS bên dưới.
// `clip` là uuid của clip / ván chơi / khoảnh khắc, dùng để mở đúng chỗ khi bấm vào thông báo.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const KINDS = ['message', 'call', 'clip-react', 'clip-comment', 'together', 'game', 'moment', 'moment-comment', 'moment-reply', 'pb-post', 'pb-comment', 'nudge', 'daily', 'mood', 'bucket', 'letter', 'letter-open', 'song', 'post', 'reel', 'post-comment', 'post-react', 'story', 'story-react', 'match', 'real-post', 'pin', 'pet']
// Nhóm để người nhận bật/tắt trong Cài đặt > Thông báo
const GROUP: Record<string, string> = {
  message: 'chat', call: 'call', 'clip-react': 'fun', 'clip-comment': 'fun', together: 'fun', game: 'games',
  moment: 'moments', 'moment-comment': 'moments', 'moment-reply': 'moments', 'pb-post': 'photobooth', 'pb-comment': 'photobooth',
  nudge: 'love', daily: 'love', mood: 'love', bucket: 'love', letter: 'love', 'letter-open': 'love', song: 'fun',
  post: 'feed', reel: 'feed', 'post-comment': 'feed', 'post-react': 'feed', story: 'feed', 'story-react': 'feed',
  match: 'love', 'real-post': 'love', pin: 'love', pet: 'love',
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    // Xác thực người gọi bằng JWT của chính họ, rồi đọc hồ sơ qua RLS để biết họ thuộc Space nào
    const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: { user: u } } = await user.auth.getUser()
    if (!u) return reply({ error: 'unauthorized' }, 401)
    const { data: me } = await user.from('profiles').select('space_id,display_name').eq('id', u.id).maybeSingle()
    if (!me?.space_id) return reply({ error: 'no space' }, 403)
    const { kind, text, clip } = await req.json()
    if (!KINDS.includes(kind)) return reply({ error: 'bad kind' }, 400)

    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,user_id').eq('space_id', me.space_id).neq('user_id', u.id)
    const title = me.display_name ?? 'Người ấy', t = String(text ?? '').slice(0, 100)
    const cid = typeof clip === 'string' && UUID.test(clip) ? clip : null
    const msgs: Record<string, { body: string; url: string; tag: string }> = {
      call: { body: 'Đang gọi cho bạn…', url: '/chat', tag: 'call' },
      message: { body: String(text ?? 'Tin nhắn mới').slice(0, 120), url: '/chat', tag: 'msg' },
      'clip-react': { body: `Đã thả ${t || 'cảm xúc'} vào clip`, url: '/fun', tag: 'clip-react' },
      'clip-comment': { body: t ? `Bình luận clip: ${t}` : 'Có bình luận mới ở một clip', url: '/fun', tag: 'clip-comment' },
      together: { body: 'Rủ bạn xem clip cùng nhau, vào ngay nhé!', url: cid ? `/fun?together=${cid}` : '/fun', tag: 'together' },
      game: { body: t || 'Đến lượt bạn trong ván trò chơi, vào chơi nhé!', url: cid ? `/games/${cid}` : '/games', tag: cid ? `game-${cid}` : 'game' },
      moment: { body: t ? `Đã đăng khoảnh khắc mới: ${t}` : 'Đã đăng một khoảnh khắc mới', url: cid ? `/moments?open=${cid}` : '/moments', tag: cid ? `moment-${cid}` : 'moment' },
      'moment-comment': { body: t ? `Bình luận: ${t}` : 'Có bình luận mới ở một khoảnh khắc', url: cid ? `/moments?open=${cid}` : '/moments', tag: cid ? `mcm-${cid}` : 'mcm' },
      'moment-reply': { body: t ? `Trả lời bình luận: ${t}` : 'Có người trả lời bình luận của bạn', url: cid ? `/moments?open=${cid}` : '/moments', tag: cid ? `mcm-${cid}` : 'mcm' },
      'pb-post': { body: t ? `Đăng lên Góc Photobooth: ${t}` : 'Có bài mới ở Góc Photobooth', url: cid ? `/photobooth/gallery?open=${cid}` : '/photobooth/gallery', tag: cid ? `pb-${cid}` : 'pb' },
      // t là số lần chạm gộp ("3") hoặc câu của kiểu chạm ("Đã ôm bạn 🤗", phase32)
      nudge: { body: t ? (/^\d+$/.test(t) ? `Đã chạm vào tim bạn ${t} lần 💗` : t) : 'Vừa chạm vào tim bạn 💗', url: '/', tag: 'nudge' },
      match: { body: t ? `Hai đứa cùng muốn: ${t}! 💞` : 'Hai đứa vừa match một ý tưởng! 💞', url: '/swipe?matches=1', tag: 'match' },
      'real-post': { body: 'Đã đăng 2 phút thật. Đăng của bạn để xem nhé! 📸', url: '/real', tag: 'real-post' },
      pin: { body: t ? `Ghim lên Trang chủ của bạn: ${t} 📌` : 'Ghim một nét vẽ lên Trang chủ của bạn 📌', url: '/', tag: 'pin' },
      pet: { body: t || 'Vừa chăm thú cưng của hai đứa 🐶', url: '/pet', tag: 'pet' },
      daily: { body: 'Đã trả lời câu hỏi hôm nay. Trả lời luôn để xem câu của người ta nhé!', url: '/daily', tag: 'daily' },
      mood: { body: t ? `Hôm nay ${t}. Hỏi thăm một câu nhé?` : 'Vừa cập nhật tâm trạng', url: '/chat', tag: 'mood' },
      bucket: { body: t ? `Thêm vào "Cùng nhau làm": ${t}` : 'Có việc mới trong "Cùng nhau làm"', url: '/bucket', tag: 'bucket' },
      letter: { body: t ? `Đã viết cho bạn một lá thư "${t}" 💌` : 'Đã viết cho bạn một lá thư 💌', url: '/letters', tag: 'letter' },
      'letter-open': { body: t ? `Đã mở lá thư "${t}" của bạn 💞` : 'Đã mở một lá thư của bạn 💞', url: '/letters', tag: 'letter-open' },
      song: { body: t ? `Thêm bài hát chung: ${t} 🎵` : 'Có bài hát mới cho hai đứa 🎵', url: '/songs', tag: 'song' },
      post: { body: t ? `Đăng lên Bảng tin: ${t}` : 'Có bài mới trên Bảng tin', url: cid ? `/feed?open=${cid}` : '/feed', tag: cid ? `post-${cid}` : 'post' },
      reel: { body: t ? `Đăng reel mới: ${t} 🎬` : 'Có reel mới 🎬', url: cid ? `/feed/reels?open=${cid}` : '/feed/reels', tag: cid ? `reel-${cid}` : 'reel' },
      'post-comment': { body: t ? `Bình luận: ${t}` : 'Có bình luận mới trên Bảng tin', url: cid ? `/feed?open=${cid}` : '/feed', tag: cid ? `pc-${cid}` : 'pc' },
      'post-react': { body: t ? `Đã bày tỏ ${t} về bài của bạn` : 'Đã bày tỏ cảm xúc về bài của bạn', url: cid ? `/feed?open=${cid}` : '/feed', tag: cid ? `pr-${cid}` : 'pr' },
      story: { body: t ? `Đã thêm tin: ${t}` : 'Đã thêm tin mới, xem trước khi hết 24 giờ nhé', url: '/feed?story=1', tag: 'story' },
      'story-react': { body: t ? `Đã bày tỏ ${t} về tin của bạn` : 'Đã bày tỏ cảm xúc về tin của bạn', url: '/feed', tag: 'story-react' },
      'pb-comment': { body: t ? `Bình luận ở Góc Photobooth: ${t}` : 'Có bình luận mới ở Góc Photobooth', url: cid ? `/photobooth/gallery?open=${cid}` : '/photobooth/gallery', tag: cid ? `pbc-${cid}` : 'pbc' },
    }
    const payload = JSON.stringify({ kind, title, ...msgs[kind] })
    // UX-10: hỏi một lần cho mỗi người nhận; chưa chạy phase27.sql (hàm không có) thì cứ gửi như cũ
    const allow = new Map<string, boolean>()
    for (const id of new Set((subs ?? []).map(s => s.user_id))) {
      const { data, error } = await admin.rpc('notif_allowed', { uid: id, grp: GROUP[kind] })
      allow.set(id, error ? true : data !== false)
    }
    let sent = 0, skipped = 0
    for (const s of subs ?? []) {
      if (!allow.get(s.user_id)) { skipped++; continue }
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: kind === 'call' ? 30 : kind === 'together' ? 600 : 3600, urgency: 'high' })
        sent++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint) // máy đã gỡ đăng ký
        else console.error('push', e?.statusCode, e?.body)
      }
    }
    return reply({ sent, skipped })
  } catch (e) { console.error(e); return reply({ error: 'server' }, 500) }
})
