'use client'
import { sb } from '@/lib/supabase'
import { MAX_VIDEO, MB, probeVideo, processImage, sign, uploadBlob } from '@/lib/media'

// Bảng tin, Story, Reels (phase31.sql). Tệp nằm trong bucket media: <space>/<user>/feed/<tên>.
export const REACTS = [
  { k: 'like', e: '👍', l: 'Thích', c: '#2F6FD6' },
  { k: 'love', e: '❤️', l: 'Yêu thích', c: '#E0245E' },
  { k: 'care', e: '🥰', l: 'Thương thương', c: '#E8A317' },
  { k: 'haha', e: '😆', l: 'Haha', c: '#E8A317' },
  { k: 'wow', e: '😮', l: 'Wow', c: '#E8A317' },
  { k: 'sad', e: '😢', l: 'Buồn', c: '#E8A317' },
  { k: 'angry', e: '😡', l: 'Phẫn nộ', c: '#E4572E' },
] as const
export type ReactKey = typeof REACTS[number]['k']
export const reactOf = (k?: string | null) => REACTS.find(r => r.k === k) ?? null

// Nền màu cho bài/tin chỉ có chữ (giống Facebook)
export const BGS: Record<string, string> = {
  b1: 'linear-gradient(135deg,#FF8FB8,#C93C77)', b2: 'linear-gradient(135deg,#FFB86B,#FF6B8B)', b3: 'linear-gradient(135deg,#B892FF,#6E5BD8)',
  b4: 'linear-gradient(135deg,#5EC6E8,#3767D6)', b5: 'linear-gradient(135deg,#6FD39C,#2F8A5B)', b6: 'linear-gradient(135deg,#4A1D35,#8A2B5A)',
  b7: 'radial-gradient(circle at 30% 20%,#FFF3B0,#FFB3C7)', b8: 'linear-gradient(160deg,#1E0E17,#3A1B2B 60%,#C93C77)',
}
export const BG_DARK_TEXT = new Set(['b7'])   // nền sáng thì chữ màu mực

export const FEELINGS = ['hạnh phúc', 'được yêu', 'nhớ người ấy', 'hào hứng', 'biết ơn', 'thư giãn', 'mệt mỏi', 'buồn', 'đói bụng', 'tự hào', 'lười biếng', 'phấn khích']

export const LIMITS = { postFiles: 10, postVideoSec: 180, reelSec: 90, storySec: 30 }

export type PMedia = { id: string; post_id: string; kind: 'image' | 'video'; path: string; thumb_path: string | null; width: number | null; height: number | null; duration: number | null; ord: number }
export type Post = {
  id: string; space_id: string; author: string; kind: 'post' | 'reel'; body: string; bg: string | null; feeling: string | null; place: string | null
  created_at: string; edited_at: string | null
  post_media: PMedia[]; post_reactions: { user_id: string; kind: ReactKey }[]; post_comments: { count: number }[]; post_views: { user_id: string; seen_at: string }[]
}
export type PComment = { id: string; post_id: string; author: string; parent_id: string | null; body: string; created_at: string }
export type Story = { id: string; author: string; kind: 'image' | 'video' | 'text'; path: string | null; thumb_path: string | null; body: string | null; bg: string | null; duration: number | null; created_at: string; expires_at: string; story_views?: { viewer: string; seen_at: string; reaction: string | null }[] }

export const POST_SELECT = '*, post_media(*), post_reactions(user_id,kind), post_comments(count), post_views(user_id,seen_at)'

export function ago(s: string) {
  const d = (Date.now() - new Date(s).getTime()) / 1000
  if (d < 60) return 'Vừa xong'
  if (d < 3600) return `${Math.floor(d / 60)} phút`
  if (d < 86400) return `${Math.floor(d / 3600)} giờ`
  if (d < 7 * 86400) return `${Math.floor(d / 86400)} ngày`
  return new Date(s).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric', year: new Date(s).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

const rand = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export type Uploaded = { kind: 'image' | 'video'; path: string; thumb_path: string | null; width: number; height: number; duration: number | null }

// Kiểm tra trước khi tải: video quá dài/quá nặng thì báo lỗi bằng tiếng Việt
export async function checkFile(f: File, maxSec: number): Promise<string | null> {
  if (f.type.startsWith('image/')) return f.size > 20 * 1048576 ? `${f.name}: ảnh quá nặng (tối đa 20 MB)` : null
  if (!f.type.startsWith('video/')) return `${f.name}: chỉ nhận ảnh hoặc video`
  if (f.size > MAX_VIDEO) return `${f.name}: video ${MB(f.size)}, tối đa ${MB(MAX_VIDEO)}`
  try { const v = await probeVideo(f); if (v.duration > maxSec + 0.5) return `${f.name}: video dài ${Math.round(v.duration)} giây, tối đa ${maxSec} giây` } catch (e: any) { return `${f.name}: ${e.message}` }
  return null
}

// Tải một tệp lên: ảnh được nén (1600px + ảnh nhỏ 480px), video giữ nguyên + ảnh bìa
export async function uploadFeedFile(spaceId: string, uid: string, f: File, onP: (p: number) => void = () => { }): Promise<Uploaded> {
  const base = `${spaceId}/${uid}/feed/${rand()}`
  if (f.type.startsWith('image/')) {
    const im = await processImage(f)
    await uploadBlob(`${base}.jpg`, im.full, 'image/jpeg', p => onP(p * .8))
    await uploadBlob(`${base}_t.jpg`, im.thumb, 'image/jpeg', () => { })
    onP(100)
    return { kind: 'image', path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, width: im.width, height: im.height, duration: null }
  }
  const v = await probeVideo(f)
  const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'mp4'
  await uploadBlob(`${base}.${ext}`, f, f.type || 'video/mp4', p => onP(p * .95))
  let thumb: string | null = null
  if (v.poster) { await uploadBlob(`${base}_t.jpg`, v.poster, 'image/jpeg', () => { }); thumb = `${base}_t.jpg` }
  onP(100)
  return { kind: 'video', path: `${base}.${ext}`, thumb_path: thumb, width: v.width, height: v.height, duration: Math.round(v.duration * 10) / 10 }
}

// Xóa tệp khi bài/tin không đăng được hoặc bị xóa (lỗi thì bỏ qua, chỉ tốn chỗ)
export const removeFiles = (paths: (string | null | undefined)[]) => { const p = paths.filter(Boolean) as string[]; if (p.length) sb.storage.from('media').remove(p).then(() => { }) }

// Link ký cho mọi tệp của một danh sách bài (1 giờ)
export const signPosts = (posts: Post[]) => sign(posts.flatMap(p => p.post_media.flatMap(m => [m.path, m.thumb_path])), 3600)

export const myReaction = (p: Post, uid: string) => p.post_reactions.find(r => r.user_id === uid)?.kind ?? null

export async function setReaction(p: Post, uid: string, k: ReactKey | null): Promise<boolean> {
  const cur = myReaction(p, uid)
  if (k === null) { const { error } = await sb.from('post_reactions').delete().eq('post_id', p.id).eq('user_id', uid); return !error }
  if (cur) { const { error } = await sb.from('post_reactions').update({ kind: k }).eq('post_id', p.id).eq('user_id', uid); return !error }
  const { error } = await sb.from('post_reactions').insert({ post_id: p.id, space_id: p.space_id, kind: k }); return !error
}

export async function markSeen(p: Post, uid: string) {
  if (p.author === uid || p.post_views.some(v => v.user_id === uid)) return
  p.post_views.push({ user_id: uid, seen_at: new Date().toISOString() })
  await sb.from('post_views').upsert({ post_id: p.id, space_id: p.space_id }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
}
