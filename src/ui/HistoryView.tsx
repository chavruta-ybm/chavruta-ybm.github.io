import { useEffect, useState } from 'react'
import type { AdminTools, Change } from '../data/store'
import { fullName } from '../domain/search'
import type { Chavruta, Person } from '../domain/types'
import { useApp } from './context'
import { whenText } from './period'
import { t } from './text'

const PAGE = 100
const time = new Intl.DateTimeFormat('he', { dateStyle: 'short', timeStyle: 'short' })

/** Admins only: what changed, who did it, and a way back. */
export function HistoryView({ admin }: { admin: AdminTools }) {
  const app = useApp()
  const { data, graph } = app
  const [limit, setLimit] = useState(PAGE)
  const [changes, setChanges] = useState<Change[] | null>(null)
  const [failed, setFailed] = useState(false)

  // `data` is replaced after every change, so the list follows it.
  useEffect(() => {
    let current = true
    admin.history(limit).then(
      (found) => { if (current) { setChanges(found); setFailed(false) } },
      (e) => { console.error(e); if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [admin, limit, data])

  // Someone deleted since is still named in the history itself.
  const names = new Map<string, string>()
  for (const c of changes ?? [])
    for (const row of [c.before, c.after]) if (row && 'firstName' in row && !names.has(row.id)) names.set(row.id, fullName(row))
  const nameOf = (id: string) => {
    const person = graph.people.get(id)
    return person ? fullName(person) : (names.get(id) ?? t.someoneDeleted)
  }
  const describe = (row: Person | Chavruta) =>
    'firstName' in row
      ? [fullName(row), row.machzor && t.machzorN(row.machzor)].filter(Boolean).join(' · ')
      : [t.pairOf(nameOf(row.personA), nameOf(row.personB)), whenText(row), row.topic, row.sameShiur && t.sameShiurShort].filter(Boolean).join(' · ')

  async function undo(c: Change) {
    await app.change(() => admin.undo(c.id), t.undoFailed)
  }
  async function undoFrom(c: Change) {
    if (!(await app.confirm(t.confirmUndoFrom(c.by ?? t.unknownMember), t.undoFromYes))) return
    let result = { undone: 0, skipped: 0 }
    if (await app.change(async () => { result = await admin.undoFrom(c.id) }, t.undoFailed)) app.notify(t.undoneCount(result.undone, result.skipped))
  }

  const shown = (changes ?? []).filter((c) => !c.before || !c.after || describe(c.before) !== describe(c.after))
  return (
    <section className="page narrow">
      <h2>{t.history}</h2>
      <p className="muted">{t.historyIntro}</p>
      {failed && <p className="error" role="alert">{t.historyFailed}</p>}
      {!changes && !failed && <p className="muted">{t.loading}</p>}
      {changes && shown.length === 0 && <p className="muted">{t.noHistory}</p>}
      <ol className="changes">
        {shown.map((c) => (
          <li key={c.id}>
            <p className="muted">{time.format(new Date(c.at))} · <bdi>{c.by ?? t.unknownMember}</bdi></p>
            <p><strong>{t.actions[c.action]}</strong> {describe((c.after ?? c.before)!)}</p>
            {c.before && c.after && <p className="muted">{t.wasBefore} {describe(c.before)}</p>}
            <div className="actions">
              <button onClick={() => void undo(c)} aria-label={`${t.undo}: ${describe((c.after ?? c.before)!)}`}>{t.undo}</button>
              {c.by && <button className="quiet" onClick={() => void undoFrom(c)}>{t.undoFrom}</button>}
            </div>
          </li>
        ))}
      </ol>
      {changes && changes.length === limit && <div className="actions"><button onClick={() => setLimit(limit + PAGE)}>{t.older}</button></div>}
    </section>
  )
}
