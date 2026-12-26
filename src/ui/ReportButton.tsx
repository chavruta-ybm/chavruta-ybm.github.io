import { useState } from 'react'
import type { Report, ReportOn } from '../data/store'
import { useApp } from './context'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { t } from './text'

const isAbout = (r: Report, on: ReportOn) =>
  'chavruta' in on ? 'chavruta' in r.on && r.on.chavruta === on.chavruta : 'person' in r.on && r.on.person === on.person

/** Tells the admins that this is wrong. For everyone, not only for whoever it is about. `what`: how it is called. */
export function ReportButton({ on, what, words }: { on: ReportOn; what: string; /** Whether the button says what it is, or is only a symbol. */ words?: boolean }) {
  const { store, session, reports, readOnly, change, notify } = useApp()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  if (!store.reports || !reports || readOnly) return null
  const mine = reports.find((r) => session.status === 'ready' && r.by === session.userId && isAbout(r, on))
  const close = () => { setOpen(false); setProblem('') }

  async function run(action: () => Promise<void>, done?: string) {
    setBusy(true)
    const ok = await change(action)
    setBusy(false)
    if (!ok) return setProblem(t.dismissFailed)
    close()
    setNote('')
    if (done) notify(done)
  }

  return (
    <>
      <button className={words ? 'quiet' : 'quiet symbol'} aria-label={`${t.report}: ${what}`} title={t.report} onClick={() => setOpen(true)}>
        <Icon name="flag" />{words && t.report}
      </button>
      {open && (
        <Dialog title={t.report} onClose={close}>
          <form onSubmit={(e) => {
            e.preventDefault()
            if (mine) return void run(() => store.reports!.close(mine.id))
            if (!note.trim()) return setProblem(t.needNote)
            void run(() => store.reports!.send(on, note.trim()), t.reported)
          }}>
            <p><strong>{what}</strong></p>
            {mine ? <p className="hint">{t.reportWaits} {mine.note}</p> : (
              <>
                <label className="field"><span className="label">{t.reportWhat}</span>
                  <textarea rows={3} maxLength={500} value={note} placeholder={t.reportHint} onChange={(e) => { setNote(e.target.value); setProblem('') }} />
                </label>
                <p className="muted">{t.reportIntro}</p>
              </>
            )}
            {problem && <p className="error" role="alert">{problem}</p>}
            <div className="dialog-actions">
              <button className={mine ? undefined : 'primary'} disabled={busy}><Icon name={mine ? 'close' : 'send'} />{mine ? t.reportBack : t.reportSend}</button>
              <button type="button" onClick={close}>{t.cancel}</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  )
}
