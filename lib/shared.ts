'use client'
// UX-02: chuyển tệp nhận từ bảng Chia sẻ của điện thoại (trang /share) sang Chat hoặc form Khoảnh khắc.
// Service worker cất tệp vào Cache `tdlove-share` (public/sw.js); trang /share đọc ra rồi gửi qua biến này.
let pending: File[] = []
export const putShared = (f: File[]) => { pending = f }
export const takeShared = (): File[] => { const f = pending; pending = []; return f }

export async function readSharedFiles(n: number): Promise<File[]> {
  if (!n || !('caches' in window)) return []
  const c = await caches.open('tdlove-share'), out: File[] = []
  for (let i = 0; i < n; i++) {
    const r = await c.match(`/__shared/${i}`); if (!r) continue
    const name = decodeURIComponent(r.headers.get('x-name') ?? `tep-${i}`)
    out.push(new File([await r.blob()], name, { type: r.headers.get('content-type') ?? '' }))
  }
  await caches.delete('tdlove-share')
  return out
}
