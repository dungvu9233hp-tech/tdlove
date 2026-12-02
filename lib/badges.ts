// NEW-06: tên, biểu tượng, mô tả của huy hiệu. Tiến độ tính ở máy chủ: hàm achievements() trong phase30.sql (cùng id).
export const BADGES: Record<string, { e: string; t: string; d: string }> = {
  d100: { e: '💯', t: '100 ngày', d: 'Bên nhau 100 ngày' },
  d365: { e: '🎂', t: 'Một năm', d: 'Bên nhau tròn 365 ngày' },
  d1000: { e: '👑', t: '1000 ngày', d: 'Bên nhau 1000 ngày' },
  m10: { e: '📷', t: 'Người giữ kỷ niệm', d: 'Lưu 10 khoảnh khắc' },
  m100: { e: '🎞️', t: 'Cuộn phim dài', d: 'Lưu 100 khoảnh khắc' },
  p5: { e: '🧭', t: 'Đôi chân ham đi', d: 'Khoảnh khắc ở 5 nơi khác nhau' },
  p20: { e: '🗺️', t: 'Nhà thám hiểm', d: 'Khoảnh khắc ở 20 nơi khác nhau' },
  caro10: { e: '⭕', t: 'Kỳ thủ caro', d: 'Thắng 10 ván caro' },
  win50: { e: '🏆', t: 'Tay chơi', d: 'Thắng 50 ván trò chơi' },
  q30: { e: '💬', t: 'Hiểu nhau hơn', d: '30 ngày cùng trả lời câu hỏi' },
  streak7: { e: '🔥', t: 'Một tuần không nghỉ', d: 'Chuỗi 7 ngày trả lời câu hỏi' },
  b10: { e: '✅', t: 'Nói là làm', d: 'Cùng làm xong 10 việc' },
  n100: { e: '💗', t: 'Chạm hoài không chán', d: 'Gửi 100 cú chạm "Nhớ em"' },
  l3: { e: '💌', t: 'Người viết thư', d: 'Viết 3 lá thư "Mở khi…"' },
  s10: { e: '🎵', t: 'DJ của tụi mình', d: 'Thêm 10 bài hát chung' },
}
export type Ach = { id: string; have: number; goal: number }
