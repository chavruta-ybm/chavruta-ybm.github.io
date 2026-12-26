import { useState } from 'react'
import { sameName } from '../domain/search'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { reallyNew, save, SideField, tidy, type Side } from './forms'
import { Icon } from './Icon'
import { t } from './text'

/** The one person called what the Google account is called. Two namesakes are nobody's guess. */
export function guessMe(people: Person[], googleName: string | null | undefined): string | null {
  const found = googleName ? people.filter((p) => sameName(p, googleName, '')) : []
  return found.length === 1 ? found[0]!.id : null
}

/** Shown on the first visit, so that the app opens on whoever is using it and not on somebody else. */
export function WhoAmI({ onSkip }: { onSkip(): void }) {
  const app = useApp()
  const { session, data } = app
  const [side, setSide] = useState<Side>(() => (
    { id: session.status === 'ready' ? (session.personId ?? guessMe(data.people, session.name)) : null, fresh: null }
  ))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!side.fresh) return side.id ? app.setMe(side.id) : setProblem(t.chooseMe)
    const person = tidy(side.fresh)
    if (!person.firstName) return setProblem(t.needFirstName)
    if (!(await reallyNew(app, [person]))) return
    setBusy(true)
    const failure = await save(app, { people: [person] })
    setBusy(false)
    if (failure) setProblem(failure)
    else app.setMe(person.id)
  }

  return (
    <main className="welcome who">
      <h2>{t.whoAmI}</h2>
      <p>{t.whoAmIText}</p>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <SideField label={t.myName} side={side} onChange={(s) => { setSide(s); setProblem('') }} />
        {problem && <p className="error" role="alert">{problem}</p>}
        <div className="actions">
          <button className="primary" disabled={busy}><Icon name="check" />{t.me}</button>
          <button type="button" className="quiet" onClick={onSkip}>{t.notNow}</button>
        </div>
      </form>
    </main>
  )
}
