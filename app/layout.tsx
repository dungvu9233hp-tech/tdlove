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
import Sw from '@/components/Sw'
import Toaster from '@/components/Toaster'
export const metadata: Metadata = { title: 'tdlove', description: 'Góc nhỏ của hai đứa mình', manifest: '/manifest.webmanifest', robots: { index: false, follow: false }, icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' } }
export const viewport: Viewport = { themeColor: '#FFF2F7', width: 'device-width', initialScale: 1 }

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="vi">
    <body>{children}<Toaster /><Sw /></body>
  </html>
}
