'use client'
import { useEffect, useState } from 'react'

// UI-03: chế độ Sáng / Tối / Tự động (theo máy). Lưu trong máy (localStorage) vì mỗi điện thoại một sở thích.
// Đoạn THEME_BOOT chạy trong <head> TRƯỚC khi vẽ trang nên không bị chớp trắng khi mở app ban đêm.
export type ThemePref = 'light' | 'dark' | 'auto'
const KEY = 'tdlove:theme'
export const THEME_COLORS = { light: '#FFF2F7', dark: '#1E0E17' }

export const THEME_BOOT = `(function(){try{var p=localStorage.getItem('${KEY}')||'auto';var d=p==='dark'||(p==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}})()`

const resolve = (p: ThemePref) => p === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : p

function apply(p: ThemePref) {
  const t = resolve(p)
  document.documentElement.dataset.theme = t
  // UI-11: thanh trạng thái (theme-color) cùng màu nền đang dùng
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', THEME_COLORS[t]))
}

export const getTheme = (): ThemePref => { try { return (localStorage.getItem(KEY) as ThemePref) || 'auto' } catch { return 'auto' } }

export function setTheme(p: ThemePref) {
  try { localStorage.setItem(KEY, p) } catch { }
  apply(p); window.dispatchEvent(new Event('tdlove-theme'))
}

// Gắn một lần (ThemeSync): theo dõi máy đổi sáng/tối khi đang ở chế độ Tự động
export function useThemeSync() {
  useEffect(() => {
    apply(getTheme())
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const h = () => { if (getTheme() === 'auto') apply('auto') }
    mq.addEventListener('change', h); return () => mq.removeEventListener('change', h)
  }, [])
}

export function useTheme(): [ThemePref, (p: ThemePref) => void] {
  const [p, setP] = useState<ThemePref>('auto')
  useEffect(() => {
    setP(getTheme())
    const h = () => setP(getTheme())
    window.addEventListener('tdlove-theme', h); return () => window.removeEventListener('tdlove-theme', h)
  }, [])
  return [p, setTheme]
}
