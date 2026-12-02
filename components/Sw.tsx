'use client'
import { useEffect } from 'react'
import { useThemeSync } from '@/lib/theme'

// Đăng ký service worker (cần để cài app, dùng offline cơ bản và nhận thông báo đẩy)
export default function Sw() {
  useThemeSync()   // UI-03: theo dõi sáng/tối của máy
  useEffect(() => { if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(e => console.warn('sw', e)) }, [])
  return null
}
