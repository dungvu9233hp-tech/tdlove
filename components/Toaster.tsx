'use client'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { uiStore, dismiss, answer, type ToastItem } from '@/lib/toast'
import './toaster.css'

function Toast({ t }: { t: ToastItem }) {
  // Tự ẩn sau t.ms; giữ ngón tay/chuột trên thông báo thì tạm dừng đếm
  const left = useRef(t.ms), started = useRef(Date.now()), timer = useRef<any>(null)
  const run = () => { started.current = Date.now(); timer.current = setTimeout(() => dismiss(t.id), left.current) }
  const pause = () => { clearTimeout(timer.current); left.current -= Date.now() - started.current }
  useEffect(() => { run(); return () => clearTimeout(timer.current) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const icon = t.kind === 'ok' ? '✓' : t.kind === 'err' ? '!' : '♥'
  return <div className={`tst tst-${t.kind}`} role={t.kind === 'err' ? 'alert' : 'status'} onPointerEnter={pause} onPointerLeave={run}>
    <span className="tst-i" aria-hidden="true">{icon}</span>
    <span className="tst-t">{t.text}</span>
    {t.undo && <button className="tst-u" onClick={() => { t.undo!(); dismiss(t.id) }}>{t.undoLabel}</button>}
    <button className="tst-x" aria-label="Đóng thông báo" onClick={() => dismiss(t.id)}>×</button>
  </div>
}

export default function Toaster() {
  const s = useSyncExternalStore(uiStore.sub, uiStore.get, uiStore.get)
  const okBtn = useRef<HTMLButtonElement>(null), cancelBtn = useRef<HTMLButtonElement>(null)
  const a = s.ask
  useEffect(() => {
    if (!a) return
    // Nút được chọn sẵn là nút an toàn: với thao tác xóa thì là "Thôi"
    ;(a.danger ? cancelBtn : okBtn).current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') answer(false) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [a])
  return <>
    <div className="tst-wrap" aria-live="polite">{s.toasts.map(t => <Toast key={t.id} t={t} />)}</div>
    {a && <div className="ask-bg" onClick={() => answer(false)}>
      <div className="ask" role="alertdialog" aria-modal="true" aria-labelledby={`ask-${a.id}`} onClick={e => e.stopPropagation()}>
        <span className="ask-grip" aria-hidden="true" />
        {a.title && <b className="ask-h">{a.title}</b>}
        <p id={`ask-${a.id}`} className="ask-t">{a.text}</p>
        <div className="ask-a">
          <button ref={cancelBtn} className="btn ghost" onClick={() => answer(false)}>{a.cancelLabel}</button>
          <button ref={okBtn} className={`btn${a.danger ? ' danger' : ''}`} onClick={() => answer(true)}>{a.okLabel}</button>
        </div>
      </div>
    </div>}
  </>
}
