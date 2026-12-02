'use client'
// UI-07: thông báo nổi (Toast) và hộp xác nhận dạng bảng trượt (Sheet), thay cho alert()/confirm() của trình duyệt.
// Gọi được ở bất cứ đâu (kể cả ngoài component): toast('Đã lưu'), toast.err('Lỗi…'), await ask('Xóa?').
// <Toaster /> gắn một lần ở app/layout.tsx đọc kho này bằng useSyncExternalStore.

export type ToastKind = 'ok' | 'err' | 'info'
export type ToastItem = { id: number; text: string; kind: ToastKind; undo?: () => void; undoLabel: string; ms: number }
export type AskItem = { id: number; text: string; title?: string; okLabel: string; cancelLabel: string; danger: boolean; resolve: (v: boolean) => void }
type State = { toasts: ToastItem[]; ask: AskItem | null }

let state: State = { toasts: [], ask: null }
const queue: AskItem[] = []
const subs = new Set<() => void>()
let seq = 0
const emit = (next: State) => { state = next; subs.forEach(f => f()) }

export const uiStore = {
  get: () => state,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
}

// Đoán loại thông báo từ câu chữ, để các chỗ alert() cũ không phải sửa từng câu
const guess = (t: string): ToastKind => /^(không|lỗi|chưa|sai|hết|bạn cần|vui lòng|thiếu|quá)/i.test(t.trim()) || /lỗi|thất bại|không được|không thể/i.test(t) ? 'err' : 'info'

type ToastOpts = { kind?: ToastKind; undo?: () => void; undoLabel?: string; ms?: number }

export function dismiss(id: number) { emit({ ...state, toasts: state.toasts.filter(t => t.id !== id) }) }

function push(text: string, o: ToastOpts = {}): number {
  const id = ++seq
  const kind = o.kind ?? guess(text)
  // Lỗi và thông báo có Hoàn tác ở lại lâu hơn để kịp đọc/bấm
  const ms = o.ms ?? (o.undo ? 5000 : kind === 'err' ? 6000 : 3200)
  const item: ToastItem = { id, text: String(text), kind, undo: o.undo, undoLabel: o.undoLabel ?? 'Hoàn tác', ms }
  emit({ ...state, toasts: [...state.toasts.slice(-2), item] })   // tối đa 3 thông báo cùng lúc
  return id
}

export const toast = Object.assign(push, {
  ok: (t: string, o: Omit<ToastOpts, 'kind'> = {}) => push(t, { ...o, kind: 'ok' }),
  err: (t: string, o: Omit<ToastOpts, 'kind'> = {}) => push(t, { ...o, kind: 'err' }),
  info: (t: string, o: Omit<ToastOpts, 'kind'> = {}) => push(t, { ...o, kind: 'info' }),
})

type AskOpts = { title?: string; ok?: string; cancel?: string; danger?: boolean }

// Hộp xác nhận: trả về true nếu bấm nút đồng ý. Nhiều câu hỏi cùng lúc thì xếp hàng lần lượt.
export function ask(text: string, o: AskOpts = {}): Promise<boolean> {
  return new Promise(resolve => {
    const danger = o.danger ?? /xóa|gỡ|bỏ|đăng xuất|kết thúc|tắt/i.test(text)
    const item: AskItem = { id: ++seq, text, title: o.title, okLabel: o.ok ?? (danger ? 'Đồng ý' : 'OK'), cancelLabel: o.cancel ?? 'Thôi', danger, resolve }
    if (state.ask) queue.push(item); else emit({ ...state, ask: item })
  })
}

export function answer(v: boolean) {
  const cur = state.ask; if (!cur) return
  cur.resolve(v)
  emit({ ...state, ask: queue.shift() ?? null })
}

// UX-06: xóa có Hoàn tác cho dữ liệu không có thùng rác. Ẩn ngay khỏi giao diện, đợi 5 giây rồi mới xóa thật;
// bấm Hoàn tác trong lúc đó thì hiện lại, không gọi máy chủ. Xóa thật mà lỗi thì cũng hiện lại.
export function undoable(o: { text: string; hide: () => void; restore: () => void; commit: () => Promise<boolean> }) {
  o.hide()
  let state: 'wait' | 'undone' | 'done' = 'wait'
  const t = setTimeout(async () => {
    if (state !== 'wait') return
    state = 'done'
    if (!await o.commit()) o.restore()
  }, 5200)
  toast.ok(o.text, { ms: 5000, undo: () => { if (state !== 'wait') return; state = 'undone'; clearTimeout(t); o.restore() } })
}
