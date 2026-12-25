import { useEffect, useRef, type ReactNode } from 'react'

/** The browser's own modal dialog: focus trapping, Escape and backdrop come with it. */
export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
