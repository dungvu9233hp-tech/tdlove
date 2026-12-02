'use client'
import { useEffect, useRef, useState } from 'react'

// UX-04: lưu nháp tự động vào máy (localStorage), tách theo tài khoản. Đóng app giữa chừng, mở lại vẫn còn chữ.
// key = null thì tắt (ví dụ đang sửa bài cũ mà không muốn nháp).
// Dùng: const d = useDraft(`${me.id}:chat`, t, setT, '')  →  gửi xong gọi d.clear(); d.restored = vừa khôi phục nháp.
export function useDraft<T>(key: string | null, value: T, set: (v: T) => void, empty: T) {
  const k = key ? `tdlove:draft:${key}` : null
  const [restored, setRestored] = useState(false)
  const loaded = useRef(false)
  const isEmpty = (v: T) => JSON.stringify(v) === JSON.stringify(empty)

  useEffect(() => {
    loaded.current = false
    if (!k) return
    try {
      const raw = localStorage.getItem(k)
      if (raw) { const v = JSON.parse(raw) as T; if (!isEmpty(v)) { set(v); setRestored(true) } }
    } catch { /* nháp hỏng: bỏ qua */ }
    loaded.current = true
  }, [k]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!k || !loaded.current) return
    const t = setTimeout(() => {
      try { if (isEmpty(value)) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(value)) } catch { /* đầy bộ nhớ */ }
    }, 400)
    return () => clearTimeout(t)
  }, [k, value]) // eslint-disable-line react-hooks/exhaustive-deps

  const clear = () => { if (k) try { localStorage.removeItem(k) } catch { } ; setRestored(false) }
  const discard = () => { clear(); set(empty) }
  return { restored, clear, discard }
}
