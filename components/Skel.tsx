// UI-06: khung chờ (skeleton) có cùng kích thước với nội dung thật, để bố cục không nhảy khi dữ liệu về.
// Hiệu ứng ánh sáng lướt tự tắt khi máy bật "giảm chuyển động". Người dùng trình đọc màn hình nghe "Đang tải".
export function Skel({ h = 16, w = '100%', r = 12, style }: { h?: number | string; w?: number | string; r?: number; style?: React.CSSProperties }) {
  return <span className="skel" aria-hidden="true" style={{ height: h, width: w, borderRadius: r, ...style }} />
}

// Thẻ giả: một dòng tiêu đề + n dòng phụ
export function SkelCard({ lines = 1, tall }: { lines?: number; tall?: boolean }) {
  return <div className="k skel-card" aria-hidden="true">
    <Skel h={18} w="55%" />
    {Array.from({ length: lines }, (_, i) => <Skel key={i} h={13} w={i % 2 ? '70%' : '85%'} style={{ marginTop: 8 }} />)}
    {tall && <Skel h={120} r={16} style={{ marginTop: 12 }} />}
  </div>
}

export function SkelList({ n = 3, lines = 1, tall, label = 'Đang tải…' }: { n?: number; lines?: number; tall?: boolean; label?: string }) {
  return <div role="status" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
    {Array.from({ length: n }, (_, i) => <SkelCard key={i} lines={lines} tall={tall} />)}
  </div>
}
