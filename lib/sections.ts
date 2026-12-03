// Danh mục mọi khu chức năng của app, dùng chung cho tab "Thêm" (UI-05) và lưới lối tắt ở Trang chủ (UI-04).
// Thêm khu mới: thêm một dòng ở đây là nó hiện ở cả hai chỗ. `badge` là khóa số đếm trong HomeData (lib/home.ts).
import type { HomeData } from '@/lib/home'

export type Section = { href: string; label: string; icon: string; tint: string; hint: string; badge?: keyof HomeData; home?: boolean }

export const SECTIONS: Section[] = [
  { href: '/feed', label: 'Bảng tin', icon: '📰', tint: 'li', hint: 'Bài viết, tin 24 giờ, reels', badge: 'feed_new', home: true },
  { href: '/real', label: '2 phút thật', icon: '⏰', tint: 'pe', hint: 'Mỗi ngày một giờ bất ngờ, cùng chụp', badge: 'real_todo', home: true },
  { href: '/swipe', label: 'Quẹt cùng chọn', icon: '💞', tint: 'pk', hint: 'Quẹt ý tưởng hẹn hò, trùng là match', badge: 'match_new', home: true },
  { href: '/pet', label: 'Thú cưng', icon: '🐕', tint: 'li', hint: 'Cùng nuôi một bé Shiba', home: true },
  { href: '/daily', label: 'Câu hỏi', icon: '💬', tint: 'pk', hint: 'Mỗi ngày một câu', badge: 'daily_todo', home: true },
  { href: '/bucket', label: 'Cùng làm', icon: '✅', tint: 'pe', hint: 'Danh sách việc muốn làm cùng nhau', home: true },
  { href: '/diary', label: 'Nhật ký', icon: '📓', tint: 'li', hint: 'Viết cho nhau', home: true },
  { href: '/plan', label: 'Kế hoạch', icon: '🗓️', tint: 'pe', hint: 'Chuyến đi, buổi hẹn', home: true },
  { href: '/games', label: 'Trò chơi', icon: '🎲', tint: 'li', hint: 'Caro, phá thuyền, bài, vẽ và đoán…', badge: 'games', home: true },
  { href: '/fun', label: 'Giải trí', icon: '🎬', tint: 'pk', hint: 'Clip TikTok gửi nhau', badge: 'clips', home: true },
  { href: '/capsule', label: 'Hộp thời gian', icon: '💌', tint: 'pe', hint: 'Viết thư, hẹn ngày mở', badge: 'cap_ready', home: true },
  { href: '/photobooth', label: 'Photobooth', icon: '📸', tint: 'pk', hint: 'Ghép ảnh với frame, sticker', home: true },
  { href: '/special', label: 'Ngày đặc biệt', icon: '🎉', tint: 'pk', hint: 'Mốc kỷ niệm' },
  { href: '/mood', label: 'Tâm trạng', icon: '🌤️', tint: 'li', hint: 'Lịch cảm xúc của hai đứa' },
  { href: '/photobooth/gallery', label: 'Góc Photobooth', icon: '🖼️', tint: 'li', hint: 'Thành phẩm và mẫu đã đăng' },
  { href: '/plan/wishlist', label: 'Quán muốn thử', icon: '🍜', tint: 'pe', hint: 'Đánh giá, ảnh quán' },
  { href: '/plan/wheel', label: 'Quay món', icon: '🎡', tint: 'pk', hint: 'Hôm nay ăn gì?' },
  { href: '/level', label: 'Cấp độ', icon: '👑', tint: 'pe', hint: 'Nhân vật, điểm, cửa hàng' },
  { href: '/feed/reels', label: 'Reels', icon: '🎬', tint: 'pk', hint: 'Video dọc ngắn của hai đứa' },
  { href: '/calendar', label: 'Lịch chung', icon: '📅', tint: 'pk', hint: 'Kế hoạch, kỷ niệm, ngày mở hộp' },
  { href: '/letters', label: 'Thư Mở khi…', icon: '💌', tint: 'pe', hint: 'Thư viết sẵn cho lúc buồn, lúc nhớ' },
  { href: '/songs', label: 'Nhạc', icon: '🎵', tint: 'li', hint: 'Bài hát của hai đứa' },
  { href: '/wrapped', label: 'Tổng kết', icon: '✨', tint: 'pk', hint: 'Nhìn lại tháng này, năm nay' },
  { href: '/badges', label: 'Huy hiệu', icon: '🏅', tint: 'pe', hint: 'Thành tích của hai đứa' },
  { href: '/search', label: 'Tìm kiếm', icon: '🔎', tint: 'li', hint: 'Tìm khắp app' },
  { href: '/settings', label: 'Cài đặt', icon: '⚙️', tint: 'li', hint: 'Hồ sơ, thông báo, giao diện' },
]

export const badgeOf = (s: Section, h: HomeData | null): number => {
  if (!s.badge || !h) return 0
  const v = h[s.badge]; return typeof v === 'number' ? v : 0
}
