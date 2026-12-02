// UX-02: dự phòng khi service worker chưa chạy (lần đầu mở app): nhận nội dung chia sẻ ở máy chủ,
// giữ lại chữ/link rồi chuyển sang /share. Tệp ảnh/video chỉ đi được qua service worker.
export async function POST(req: Request) {
  const q = new URLSearchParams()
  try {
    const f = await req.formData()
    for (const k of ['title', 'text', 'url']) { const v = f.get(k); if (typeof v === 'string' && v) q.set(k, v.slice(0, 2000)) }
    if (f.getAll('files').some(x => typeof x !== 'string')) q.set('nofiles', '1')
  } catch { /* không đọc được: mở /share trống */ }
  return Response.redirect(new URL('/share?' + q.toString(), req.url), 303)
}
