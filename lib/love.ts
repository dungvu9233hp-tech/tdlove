'use client'
import { sb } from '@/lib/supabase'
import { notifyPartner } from '@/lib/push'
import { reloadHome } from '@/lib/home'
import { toast } from '@/lib/toast'

// Giai đoạn 3 (phase28/29.sql): chạm "Nhớ em", tâm trạng, câu hỏi mỗi ngày, "Cùng nhau làm".

// ---- NEW-03: tâm trạng ----
export const MOODS = [
  { k: 'vui', e: '😄', l: 'Vui', say: 'đang vui' },
  { k: 'yeu', e: '🥰', l: 'Yêu đời', say: 'đang yêu đời' },
  { k: 'binhthuong', e: '🙂', l: 'Bình thường', say: 'thấy bình thường' },
  { k: 'nho', e: '🥺', l: 'Nhớ', say: 'đang nhớ bạn' },
  { k: 'met', e: '😮‍💨', l: 'Mệt', say: 'đang mệt' },
  { k: 'cangthang', e: '😣', l: 'Căng thẳng', say: 'đang căng thẳng' },
  { k: 'buon', e: '😢', l: 'Buồn', say: 'đang buồn' },
  { k: 'gian', e: '😤', l: 'Giận', say: 'đang giận' },
] as const
export type MoodKey = typeof MOODS[number]['k']
export const moodOf = (k?: string | null) => MOODS.find(m => m.k === k) ?? null
// Tâm trạng cần được hỏi thăm: Shiba gợi ý, và người kia nhận thông báo
export const BAD_MOODS: string[] = ['met', 'cangthang', 'buon', 'gian']
export type MoodRow = { user_id: string; mood: string; note: string | null; is_private: boolean }

export const vnDay = (d = new Date()) => new Date(d.getTime() + 7 * 36e5).toISOString().slice(0, 10)   // ngày theo giờ Việt Nam

export async function saveMood(uid: string, spaceId: string, mood: MoodKey, note: string, priv: boolean): Promise<boolean> {
  const { error } = await sb.from('moods').upsert({ user_id: uid, space_id: spaceId, day: vnDay(), mood, note: note.trim() || null, is_private: priv, updated_at: new Date().toISOString() })
  if (error) { toast.err('Không lưu được tâm trạng: ' + error.message); return false }
  const m = moodOf(mood)!
  if (!priv && BAD_MOODS.includes(mood)) notifyPartner('mood', m.say)   // chỉ báo khi cần được hỏi thăm, và không báo tâm trạng riêng tư
  reloadHome(uid, true)
  return true
}

// ---- NEW-01: chạm "Nhớ em" ----
let lastTap = 0
export async function sendNudge(uid: string): Promise<{ me: number; partner: number } | null> {
  if (Date.now() - lastTap < 800) return null   // nhấn liên tục quá nhanh
  lastTap = Date.now()
  const { data, error } = await sb.rpc('send_nudge')
  if (error) { toast.err(error.message.includes('send_nudge') ? 'Chưa bật được tính năng chạm (chưa chạy phase28.sql)' : error.message); return null }
  if (data?.push) notifyPartner('nudge', data.pending > 1 ? String(data.pending) : '')
  try { navigator.vibrate?.([30, 40, 60]) } catch { }
  reloadHome(uid, true)
  return { me: data.me, partner: data.partner }
}

// ---- NEW-02: câu hỏi mỗi ngày ----
export const QGROUP: Record<string, { l: string; e: string }> = {
  vui: { l: 'Vui vẻ', e: '🎈' }, kyniem: { l: 'Kỷ niệm', e: '📷' }, tuonglai: { l: 'Tương lai', e: '🌱' }, sausac: { l: 'Sâu sắc', e: '🌙' },
}
export type Daily = { day: string; qid: number; grp: string; body: string; mine: string | null; partner: string | null; partner_done: boolean; streak: number; days: number; first?: boolean }

// ---- NEW-05: Cùng nhau làm ----
export const BGROUP: Record<string, { l: string; e: string }> = {
  anuong: { l: 'Ăn uống', e: '🍜' }, dulich: { l: 'Du lịch', e: '🧳' }, trainghiem: { l: 'Trải nghiệm', e: '🎟️' }, hoc: { l: 'Học', e: '📚' }, khac: { l: 'Khác', e: '✨' },
}
// Gợi ý sẵn để bấm thêm nhanh (tự viết cho tdlove)
export const BUCKET_IDEAS: [string, string][] = [
  ['Ngắm bình minh ở biển', 'dulich'], ['Đi Đà Lạt mùa hoa dã quỳ', 'dulich'], ['Cắm trại một đêm', 'trainghiem'], ['Đi phượt bằng xe máy', 'dulich'],
  ['Ngủ một đêm ở homestay giữa núi', 'dulich'], ['Đi tàu hỏa đường dài', 'dulich'], ['Leo một ngọn núi', 'trainghiem'], ['Đi biển ngắm sao', 'dulich'],
  ['Thử 10 quán phở khác nhau', 'anuong'], ['Tự làm bánh sinh nhật cho nhau', 'anuong'], ['Học nấu một món ở quê người ấy', 'anuong'], ['Ăn buffet hải sản thật no', 'anuong'],
  ['Đi chợ đêm ăn vặt', 'anuong'], ['Pha cà phê phin cho nhau', 'anuong'], ['Thử một quán omakase', 'anuong'], ['Làm picnic ở công viên', 'anuong'],
  ['Học một điệu nhảy đôi', 'hoc'], ['Học bơi cùng nhau', 'hoc'], ['Cùng đọc một cuốn sách rồi kể nhau nghe', 'hoc'], ['Học vài câu một ngôn ngữ mới', 'hoc'],
  ['Học chụp ảnh film', 'hoc'], ['Học làm gốm', 'hoc'], ['Cùng trồng một chậu cây', 'trainghiem'], ['Xem pháo hoa giao thừa', 'trainghiem'],
  ['Đi xem một buổi hòa nhạc', 'trainghiem'], ['Chụp ảnh photobooth ngoài tiệm', 'trainghiem'], ['Đi chơi công viên giải trí', 'trainghiem'], ['Thả đèn hoa đăng', 'trainghiem'],
  ['Đạp xe quanh hồ lúc sáng sớm', 'trainghiem'], ['Xem phim ở rạp ghế đôi', 'trainghiem'], ['Viết thư tay cho nhau', 'khac'], ['Làm một cuốn album ảnh in', 'khac'],
  ['Đi tình nguyện một ngày', 'khac'], ['Nuôi một bé thú cưng', 'khac'], ['Mặc đồ đôi đi chơi', 'khac'], ['Chụp ảnh cùng nhau ở 10 tỉnh thành', 'dulich'],
  ['Một ngày không dùng điện thoại', 'trainghiem'], ['Hát karaoke tới khuya', 'trainghiem'], ['Tập thể dục buổi sáng 7 ngày liền', 'khac'], ['Ngắm hoàng hôn trên sân thượng', 'trainghiem'],
]
