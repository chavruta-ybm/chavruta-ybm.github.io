import { useId, useState, type FormEvent } from 'react'
import { canDelete, ConflictError, editsNow, isReadOnlyError } from '../data/store'
import { chavrutaProblem, orderedPair, rowsFor, type Years } from '../domain/graph'
import { currentHebrewYear, formatYears, gematria, hebrewYear, parseNumeral } from '../domain/hebrew'
import { fullName, sameName, similarName } from '../domain/search'
import { SEDARIM, type Person, type Seder, type Snapshot } from '../domain/types'
import { useApp, type AppState, type ChavrutaDraft } from './context'
import { Dialog } from './Dialog'
import { ageText, detailsText } from './period'
import { PersonPicker } from './PersonPicker'
import { go, to } from './router'
import { Icon } from './Icon'
import { t } from './text'

/** Saves, and returns what to tell the user if it did not work. */
export async function save(app: AppState, rows: Partial<Snapshot>): Promise<string | null> {
  let problem = t.saveFailed
  const ok = await app.change(() => app.store.save(rows).catch((e: unknown) => {
    if (e instanceof ConflictError) problem = t.conflict
    if (isReadOnlyError(e)) problem = t.readOnly
    throw e
  }))
  return ok ? null : problem
}

export const tidy = (p: Person): Person => ({ ...p, firstName: p.firstName.trim(), lastName: p.lastName.trim() })

/** Takes letters or digits, and turns into letters on leaving the field. */
function MachzorField({ value, onChange }: { value: number | null; onChange(value: number | null): void }) {
  const [text, setText] = useState(value === null ? '' : gematria(value))
  return (
    <label className="field"><span className="label">{t.machzor} <span className="muted">({t.optional})</span></span>
      <input value={text} maxLength={10} autoComplete="off" placeholder={t.machzorHint}
        onChange={(e) => {
          const typed = e.target.value
          const number = parseNumeral(typed)
          // The browser shows this and holds the form back until it is fixed.
          e.target.setCustomValidity(typed.trim() && number === null ? t.badMachzor : '')
          setText(typed)
          onChange(number)
        }}
        onBlur={() => { if (value !== null) setText(gematria(value)) }} />
    </label>
  )
}

const MOST_SIMILAR = 4

/** People already here whom a new person may be, by a name that is alike. */
const similarTo = (person: Person, people: Person[]) => people.filter((p) => p.id !== person.id && similarName(p, person)).slice(0, MOST_SIMILAR)

/** Asks before adding a new person who may be here already. True to go on. */
export async function reallyNew(app: AppState, fresh: Person[]): Promise<boolean> {
  for (const person of fresh) {
    const similar = similarTo(person, app.data.people)
    if (similar.length && !(await app.confirm(t.confirmNew(detailsText(person), similar.map(detailsText)), t.newYes))) return false
  }
  return true
}

/** `onPick` for a new person: whoever is already here can be chosen instead. */
function PersonFields({ person, onChange, onPick }: { person: Person; onChange(p: Person): void; onPick?(id: string): void }) {
  const { data } = useApp()
  const similar = onPick ? similarTo(person, data.people) : []
  const twin = !onPick && data.people.find((p) => p.id !== person.id && sameName(p, person.firstName, person.lastName))
  return (
    <>
      <div className="pair">
        <label className="field"><span className="label">{t.firstName}</span>
          <input value={person.firstName} maxLength={60} onChange={(e) => onChange({ ...person, firstName: e.target.value })} />
        </label>
        <label className="field"><span className="label">{t.lastName}</span>
          <input value={person.lastName} maxLength={60} onChange={(e) => onChange({ ...person, lastName: e.target.value })} />
        </label>
      </div>
      <div className="pair">
        <MachzorField value={person.machzor} onChange={(machzor) => onChange({ ...person, machzor })} />
        <label className="check"><input type="checkbox" checked={person.isRabbi}
          onChange={(e) => onChange({ ...person, isRabbi: e.target.checked })} /> {t.rabbi}</label>
      </div>
      {twin && <p className="hint">{t.sameName([fullName(twin), twin.machzor && t.machzorN(twin.machzor)].filter(Boolean).join(', '))}</p>}
      {similar.length > 0 && (
        <div className="hint similar" role="status">
          <p>{t.similar}</p>
          {similar.map((p) => <button type="button" key={p.id} onClick={() => onPick!(p.id)}>{t.itIs(detailsText(p))}</button>)}
        </div>
      )}
    </>
  )
}

/** One side of a chavruta: someone from the tree, or a new person typed in place. */
export type Side = { id: string | null; fresh: Person | null }

export function SideField({ label, side, onChange }: { label: string; side: Side; onChange(s: Side): void }) {
  if (!side.fresh)
    return (
      <PersonPicker label={label} value={side.id} onChange={(id) => onChange({ id, fresh: null })}
        onCreate={(typed) => {
          const [firstName = '', ...rest] = typed.split(/\s+/)
          const fresh = { id: crypto.randomUUID(), firstName, lastName: rest.join(' '), isRabbi: false, machzor: null, createdBy: null }
          onChange({ id: null, fresh })
        }} />
    )
  return (
    <fieldset>
      <legend>{label}: {t.newPerson}</legend>
      <PersonFields person={side.fresh} onChange={(fresh) => onChange({ id: null, fresh })} onPick={(id) => onChange({ id, fresh: null })} />
      <button type="button" className="quiet" onClick={() => onChange({ id: null, fresh: null })}>{t.change}</button>
    </fieldset>
  )
}

/** A few options side by side, one chosen. */
function Choice<T extends string | null>({ label, value, options, onChange }: {
  label: string; value: T; options: (readonly [T, string])[]; onChange(value: T): void
}) {
  const name = useId()
  return (
    <div className="field" role="radiogroup" aria-label={label}>
      <span className="label">{label}</span>
      <div className="choice">
        {options.map(([option, text]) => (
          <label key={text}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

/** The sedarim, as many as they learned in. "Not given" is none of them. */
function SederChoice({ value, onChange }: { value: Seder[]; onChange(value: Seder[]): void }) {
  const option = (text: string, checked: boolean, toggle: () => void) => (
    <label key={text}><input type="checkbox" checked={checked} onChange={toggle} /><span>{text}</span></label>
  )
  return (
    <div className="field" role="group" aria-label={t.seder}>
      <span className="label">{t.seder} <span className="muted">({t.several})</span></span>
      <div className="choice">
        {SEDARIM.map((s) => option(t.sederNames[s], value.includes(s), () => onChange(value.includes(s) ? value.filter((v) => v !== s) : [...value, s])))}
        {option(t.noSeder, value.length === 0, () => onChange([]))}
      </div>
    </div>
  )
}

export function ChavrutaForm({ draft, onClose }: { draft: ChavrutaDraft; onClose(): void }) {
  const app = useApp()
  const { data, graph, session } = app
  const thisYear = currentHebrewYear()
  const existing = 'existing' in draft ? draft.existing : null

  const [a, setA] = useState<Side>({ id: existing ? existing.personA : 'withPerson' in draft ? draft.withPerson : null, fresh: null })
  const [b, setB] = useState<Side>({ id: existing?.personB ?? null, fresh: null })
  const [stretches, setStretches] = useState<Years[]>([{ from: existing?.fromYear ?? thisYear, to: existing?.toYear ?? thisYear }])
  const [unknown, setUnknown] = useState(existing !== null && existing.fromYear === null)
  const [sedarim, setSedarim] = useState<Seder[]>(existing?.seder ? [existing.seder] : [])
  const [sameShiur, setSameShiur] = useState<boolean | null>(null) // null: not touched, keep what the pair has
  const [topic, setTopic] = useState(existing?.topic ?? '')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const years = Array.from({ length: 80 }, (_, i) => thisYear + 1 - i)

  /** This year if there was a break before it, and otherwise two years before the first. */
  function addStretch() {
    const last = Math.max(...stretches.map((s) => s.to))
    const y = last < thisYear - 1 ? thisYear : Math.min(...stretches.map((s) => s.from)) - 2
    setStretches([...stretches, { from: y, to: y }])
  }

  const personOf = (side: Side) => side.fresh ?? (side.id ? graph.people.get(side.id) : undefined)
  const [first, second] = [personOf(a), personOf(b)]
  const pairRows = (first && second && graph.adjacency.get(first.id)?.get(second.id)) || []
  const equals = sameShiur ?? pairRows.some((c) => c.sameShiur)
  // Of two others: one of them has to confirm it (owner's decision). On one's own device there is nobody to ask.
  const ofOthers = app.store.kind !== 'device' && (app.me === null || (first?.id !== app.me && second?.id !== app.me))
  const agesDiffer = first && second && ageText(first, second, []) !== ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    const fresh = [a.fresh, b.fresh].filter((p) => p !== null).map(tidy)
    const idA = a.fresh?.id ?? a.id
    const idB = b.fresh?.id ?? b.id
    if (!idA || !idB) return setProblem(t.needBoth)
    if (fresh.some((p) => !p.firstName)) return setProblem(t.needFirstName)
    const [personA, personB] = orderedPair(idA, idB)
    const rows = rowsFor({
      id: existing?.id ?? crypto.randomUUID(),
      personA, personB,
      fromYear: existing?.fromYear ?? null,
      toYear: existing?.toYear ?? null,
      seder: existing?.seder ?? null,
      sameShiur: equals,
      topic: topic.trim(),
      unverified: existing?.unverified ?? false,
      createdBy: existing?.createdBy ?? null,
      version: existing?.version,
    }, unknown ? [] : stretches, sedarim, !existing, () => crypto.randomUUID(), ofOthers)
    const saved = data.chavrutot.filter((c) => c.id !== existing?.id)
    for (const row of rows) {
      const wrong = chavrutaProblem(row, saved, thisYear)
      const which = rows.length > 1 && [formatYears(row.fromYear, row.toYear), row.seder && t.sederNames[row.seder]].filter(Boolean).join(' · ')
      const where = which ? `${which}: ` : ''
      if (wrong === 'overlap') return setProblem(where + (pairRows.some((c) => c.unverified && c.seder === row.seder) ? t.overlapUnverified : t.problems.overlap))
      if (wrong) return setProblem(t.problems[wrong])
    }
    if (!(await reallyNew(app, fresh))) return
    setBusy(true)
    // The mark is about the two people, so their other periods follow it.
    const others = pairRows.filter((c) => c.id !== existing?.id && c.sameShiur !== equals).map((c) => ({ ...c, sameShiur: equals }))
    const failure = await save(app, { people: fresh, chavrutot: [...rows, ...others] })
    setBusy(false)
    if (failure) return setProblem(failure)
    onClose()
    if (!existing) go(to.tree(idA))
  }

  const yearSelect = (label: string, value: number, set: (y: number) => void) => (
    <label className="field"><span className="label">{label}</span>
      <select value={value} disabled={unknown} onChange={(e) => set(Number(e.target.value))}>
        {years.map((y) => <option key={y} value={y}>{hebrewYear(y)}</option>)}
      </select>
    </label>
  )

  return (
    <Dialog title={existing ? t.editChavruta : t.add} onClose={onClose}>
      <form onSubmit={submit}>
        <SideField label={t.who} side={a} onChange={setA} />
        <SideField label={t.withWhom} side={b} onChange={setB} />
        {stretches.map(({ from, to }, i) => {
          const set = (years: Years) => setStretches(stretches.map((s, at) => (at === i ? years : s)))
          return (
            <div className="stretch" key={i} role="group" aria-label={t.stretchN(i + 1)}>
              {yearSelect(t.from, from, (y) => set({ from: y, to: Math.max(y, to) }))}
              {yearSelect(t.to, to, (y) => set({ from: Math.min(y, from), to: y }))}
              {stretches.length > 1 && (
                <button type="button" className="quiet" disabled={unknown} aria-label={`${t.removeStretch}: ${formatYears(from, to)}`} title={t.removeStretch}
                  onClick={() => setStretches(stretches.filter((_, at) => at !== i))}><Icon name="close" /></button>
              )}
            </div>
          )
        })}
        {!unknown && <button type="button" className="quiet more-years" onClick={addStretch}><Icon name="add" />{t.addStretch}</button>}
        <label className="check"><input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} /> {t.dontRemember}</label>
        <SederChoice value={sedarim} onChange={setSedarim} />
        {agesDiffer && (
          <Choice<'byAge' | 'equal'> label={t.level} value={equals ? 'equal' : 'byAge'} onChange={(v) => setSameShiur(v === 'equal')}
            options={[['byAge', t.levels.byAge], ['equal', t.levels.equal]]} />
        )}
        <label className="field"><span className="label">{t.topic} <span className="muted">({t.optional})</span></span>
          <input value={topic} maxLength={120} onChange={(e) => setTopic(e.target.value)} />
        </label>
        {ofOthers && !existing && first && second && <p className="hint">{t.ofOthers}</p>}
        {problem && <p className="error" role="alert">{problem}</p>}
        <div className="dialog-actions">
          <button className="primary" disabled={busy}>{busy ? t.saving : t.save}</button>
          <button type="button" onClick={onClose}>{t.cancel}</button>
          {existing && canDelete(session, existing) && (
            <button type="button" className="quiet danger" onClick={async () => {
              if (!(await app.confirm(t.confirmDeleteChavruta))) return
              if (await app.change(() => app.store.deleteChavruta(existing.id), t.deleteFailed)) onClose()
            }}><Icon name="delete" />{t.delete}</button>
          )}
        </div>
      </form>
    </Dialog>
  )
}

/** Saves at once for whoever may, and otherwise sends the change to wait for an admin. */
export function PersonForm({ person, onClose }: { person: Person; onClose(): void }) {
  const app = useApp()
  const { store, session, suggestions } = app
  const direct = editsNow(store, session, app.me, person.id)
  const waiting = app.admin ? undefined : suggestions.find((s) => s.person.id === person.id)
  const mustLink = direct && !!store.corrections && !app.admin && session.status === 'ready' && session.personId !== person.id
  const [value, setValue] = useState<Person>(() => (waiting && !direct ? { ...waiting.person, createdBy: person.createdBy, version: person.version } : person))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(p: Person): Promise<string | null> {
    if (direct && (!mustLink || (await store.corrections!.claim(p.id).catch(() => false)))) return save(app, { people: [p] })
    if (!(await app.change(() => store.corrections!.suggest(p)))) return t.saveFailed
    app.notify(direct ? t.sentInstead : t.suggested)
    return null
  }

  return (
    <Dialog title={!direct ? t.suggestEdit : app.me === person.id ? t.editMine : t.editPerson} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        const p = tidy(value)
        if (!p.firstName) return setProblem(t.needFirstName)
        const same = p.firstName === person.firstName && p.lastName === person.lastName && p.isRabbi === person.isRabbi && p.machzor === person.machzor
        if (same && !waiting) return onClose()
        setBusy(true)
        const failure = same && !direct && waiting
          ? (await app.change(() => store.corrections!.dismiss(waiting.id))) ? null : t.saveFailed
          : await send(p)
        setBusy(false)
        if (failure) setProblem(failure)
        else onClose()
      }}>
        {!direct && <p className="hint">{t.suggestIntro(fullName(person))}</p>}
        {mustLink && <p className="muted">{t.linkIntro}</p>}
        <PersonFields person={value} onChange={setValue} />
        {problem && <p className="error" role="alert">{problem}</p>}
        <div className="dialog-actions">
          <button className="primary" disabled={busy}>{!direct && <Icon name="send" />}{busy ? t.saving : direct ? t.save : t.sendSuggestion}</button>
          <button type="button" onClick={onClose}>{t.cancel}</button>
        </div>
      </form>
    </Dialog>
  )
}

/** For someone who was entered twice. `person` stays, the one picked here goes. */
export function MergeForm({ person, onClose }: { person: Person; onClose(): void }) {
  const app = useApp()
  const [extraId, setExtraId] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const extra = extraId ? app.graph.people.get(extraId) : undefined
  return (
    <Dialog title={t.mergeTitle(fullName(person))} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (!extra) return setProblem(t.mergeChoose)
        if (extra.id === person.id) return setProblem(t.problems.samePerson)
        if (app.graph.adjacency.get(person.id)?.has(extra.id)) return setProblem(t.mergeTogether)
        setBusy(true)
        const ok = await app.change(() => app.admin!.merge(person.id, extra.id))
        setBusy(false)
        if (ok) onClose()
        else setProblem(t.mergeFailed)
      }}>
        <PersonPicker label={t.mergeWho} value={extraId} onChange={(id) => { setExtraId(id); setProblem('') }} />
        <p className="hint">{t.mergeExplain(fullName(person), extra ? fullName(extra) : null)}</p>
        {problem && <p className="error" role="alert">{problem}</p>}
        <div className="dialog-actions">
          <button className="primary" disabled={busy}><Icon name="merge" />{busy ? t.saving : t.merge}</button>
          <button type="button" onClick={onClose}>{t.cancel}</button>
        </div>
      </form>
    </Dialog>
  )
}
