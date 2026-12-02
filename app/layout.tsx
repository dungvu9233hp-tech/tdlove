import type { Metadata, Viewport } from 'next'
// UI-02: font tự host (gói @fontsource), không gọi Google Fonts. Mất mạng vẫn đúng font; chỉ nạp các độ đậm đang dùng.
import '@fontsource/quicksand/500.css'
import '@fontsource/quicksand/600.css'
import '@fontsource/quicksand/700.css'
import '@fontsource/mali/600.css'
import '@fontsource/mali/700.css'
import './tokens.css'
import './globals.css'
import './skin.css'
import './dark.css'
import './wide.css'
import Sw from '@/components/Sw'
import Toaster from '@/components/Toaster'
import { THEME_BOOT, THEME_COLORS } from '@/lib/theme'
export const metadata: Metadata = { title: 'tdlove', description: 'Góc nhỏ của hai đứa mình', manifest: '/manifest.webmanifest', robots: { index: false, follow: false }, icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' } }
export const viewport: Viewport = { themeColor: THEME_COLORS.light, width: 'device-width', initialScale: 1 }

export default function Root({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning: data-theme do THEME_BOOT đặt trước khi React chạy
  return <html lang="vi" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
    <body>{children}<Toaster /><Sw /></body>
  </html>
}
