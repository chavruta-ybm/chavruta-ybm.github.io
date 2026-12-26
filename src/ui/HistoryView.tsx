import { Fragment, useEffect, useRef, useState } from 'react'
import type { AdminTools, Change, Member } from '../data/store'
import { fullName } from '../domain/search'
import type { Chavruta, Person } from '../domain/types'
import { useApp } from './context'
import { detailsText, whenText } from './period'
import { Icon } from './Icon'
import { t } from './text'

const FIRST = 100
const MORE = 1000 // a loaded list is over a thousand changes, shown as one
const BATCH = 6
const time = new Intl.DateTimeFormat('he', { timeStyle: 'short' })
const day = new Intl.DateTimeFormat('he', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** "היום", "אתמול", or the date. */
export function dayText(at: string, now = new Date()): string {
  const date = new Date(at)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  return date.toDateString() === now.toDateString() ? t.today : date.toDateString() === yesterday.toDateString() ? t.yesterday : day.format(date)
}

/** Changes made in one go share their time to the microsecond. Many of those become one entry. */
export function inBatches(changes: Change[]): Change[][] {
  const groups: Change[][] = []
  for (const c of changes) {
    const last = groups.at(-1)
    if (last && last[0]!.at === c.at && last[0]!.by === c.by) last.push(c)
    else groups.push([c])
  }
  return groups.flatMap((g) => (g.length >= BATCH ? [g] : g.map((c) => [c])))
}

/** Admins only: what changed, who did it, and a way back. */
export function HistoryView({ admin }: { admin: AdminTools }) {
  const app = useApp()
  const { data, graph, session, setSeenChange } = app
  const myAccount = session.status === 'ready' ? session.userId : null
  const [all, setAll] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const seenBefore = useRef(app.seenChange).current // as it was on opening the page, to mark what is new since
  const seenNow = useRef(app.seenChange ?? 0)
  const [limit, setLimit] = useState(FIRST)
  const [changes, setChanges] = useState<Change[] | null>(null)
  const [failed, setFailed] = useState(false)

  // `data` is replaced after every change, so the list follows it.
  useEffect(() => {
    let current = true
    admin.history(limit, all ? null : myAccount).then(
      (found) => {
        if (!current) return
        setChanges(found)
        setFailed(false)
        const newest = found[0]?.id ?? 0
        if (newest > seenNow.current) setSeenChange((seenNow.current = newest))
      },
      (e) => { console.error(e); if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [admin, limit, data, all, myAccount])

  // Only for the names: without them the accounts are shown by email.
  useEffect(() => void admin.members().then(setMembers, console.error), [admin])
  const who = (by: string | null) => {
    if (!by) return t.unknownMember
    const member = members.find((m) => m.email === by)
    const person = member?.personId ? graph.people.get(member.personId) : undefined
    const name = person ? fullName(person) : member?.name
    return name ? `${name} · ${by}` : by
  }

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
      ? detailsText(row)
      : [t.pairOf(nameOf(row.personA), nameOf(row.personB)), whenText(row), row.topic, row.sameShiur && t.asEquals, row.unverified && t.unverified].filter(Boolean).join(' · ')

  async function undo(c: Change) {
    await app.change(() => admin.undo(c.id), t.undoFailed)
  }
  async function undoFrom(c: Change) {
    if (!(await app.confirm(t.confirmUndoFrom(c.by ?? t.unknownMember), t.undoFromYes))) return
    let result = { undone: 0, skipped: 0 }
    if (await app.change(async () => { result = await admin.undoFrom(c.id) }, t.undoFailed)) app.notify(t.undoneCount(result.undone, result.skipped))
  }

  const summary = (group: Change[]) =>
    (['added', 'changed', 'deleted'] as const).flatMap((action) => {
      const rows = group.filter((c) => c.action === action)
      const people = rows.filter((c) => 'firstName' in (c.after ?? c.before)!).length
      const parts = [people && t.peopleN(people), rows.length - people && t.chavrutotN(rows.length - people)].filter(Boolean)
      return parts.length ? [`${t.actions[action]} ${parts.join(', ')}`] : []
    }).join(' · ')

  const shown = (changes ?? []).filter((c) => !c.before || !c.after || describe(c.before) !== describe(c.after))
  const groups = inBatches(shown)
  const stamp = (c: Change) => (
    <p className="muted">
      {time.format(new Date(c.at))} · <bdi>{who(c.by)}</bdi>
      {seenBefore !== null && c.id > seenBefore && c.by !== (session.status === 'ready' ? session.email : null) && <span className="new">{t.isNew}</span>}
    </p>
  )
  const together = (group: Change[]) => (
    <>
      {stamp(group[0]!)}
      <p><strong>{t.together(group.length)}</strong> {summary(group)}</p>
      {group[0]!.by && !app.readOnly && <div className="actions"><button className="quiet" onClick={() => void undoFrom(group.at(-1)!)}><Icon name="undo" />{t.undoBatch}</button></div>}
    </>
  )
  const single = (c: Change) => (
    <>
      {stamp(c)}
      <p><strong>{t.actions[c.action]}</strong> {describe((c.after ?? c.before)!)}</p>
      {c.before && c.after && <p className="muted">{t.wasBefore} {describe(c.before)}</p>}
      {!app.readOnly && <div className="actions">
        <button onClick={() => void undo(c)} aria-label={`${t.undo}: ${describe((c.after ?? c.before)!)}`}><Icon name="undo" />{t.undo}</button>
        {c.by && <button className="quiet" onClick={() => void undoFrom(c)}><Icon name="undo" />{t.undoFrom}</button>}
      </div>}
    </>
  )

  return (
    <section className="page narrow">
      <h2>{t.history}</h2>
      <p className="muted">{t.historyIntro}</p>
      <label className="field"><span className="label">{t.whose}</span>
        <select value={all ? 'all' : 'others'} onChange={(e) => { setAll(e.target.value === 'all'); setLimit(FIRST) }}>
          <option value="others">{t.others}</option>
          <option value="all">{t.everybodys}</option>
        </select>
      </label>
      {failed && <p className="error" role="alert">{t.historyFailed}</p>}
      {!changes && !failed && <p className="muted">{t.loading}</p>}
      {changes && shown.length === 0 && <p className="muted">{t.noHistory}</p>}
      <ol className="changes">
        {groups.map((group, i) => (
          <Fragment key={group[0]!.id}>
            {(i === 0 || dayText(groups[i - 1]![0]!.at) !== dayText(group[0]!.at)) && <li className="day"><h3>{dayText(group[0]!.at)}</h3></li>}
            <li>{group.length > 1 ? together(group) : single(group[0]!)}</li>
          </Fragment>
        ))}
      </ol>
      {changes && changes.length === limit && <div className="actions"><button onClick={() => setLimit(limit + MORE)}>{t.older}</button></div>}
    </section>
  )
}
