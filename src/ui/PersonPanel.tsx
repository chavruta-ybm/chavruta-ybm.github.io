import { canDelete } from '../data/store'
import { neighborsOf } from '../domain/graph'
import { fullName } from '../domain/search'
import type { Chavruta, Person } from '../domain/types'
import { useApp } from './context'
import { save } from './forms'
import { ageText, whenText } from './period'
import { go, to } from './router'
import { t } from './text'

export function PersonPanel({ person }: { person: Person }) {
  const app = useApp()
  const { graph, me } = app
  const neighbors = neighborsOf(graph, person.id)
  const isMe = me === person.id

  /** Only one of the two can say that it happened, from either one's page. */
  const mine = (c: Chavruta) => me !== null && (c.personA === me || c.personB === me)

  async function verify(c: Chavruta) {
    const partner = graph.people.get(c.personA === me ? c.personB : c.personA)!
    if (!(await app.confirm(t.confirmVerify(fullName(partner), whenText(c)), t.verifyYes))) return
    const failure = await save(app, { chavrutot: [{ ...c, unverified: false }] })
    if (failure) app.notify(failure)
  }

  return (
    <aside className="panel">
      <header>
        <h2>{fullName(person)}</h2>
        <p className="muted">
          {[isMe && t.isMe, person.machzor && t.machzorN(person.machzor), t.count(neighbors.length)].filter(Boolean).join(' · ')}
        </p>
      </header>

      <div className="actions">
        <button className="primary" onClick={() => app.editChavruta({ withPerson: person.id })}>{t.add}</button>
        {me && !isMe && <button onClick={() => go(to.path(me, person.id))}>{t.howConnected}</button>}
        {!me && <button onClick={() => app.setMe(person.id)}>{t.me}</button>}
        {isMe && <button onClick={() => app.setMe(null)}>{t.notMe}</button>}
      </div>

      <ul className="chavrutot">
        {neighbors.map(({ person: other, periods }) => (
          <li key={other.id}>
            <a href={to.tree(other.id)}>{fullName(other)}</a>
            <span className="age">{ageText(person, other, periods)}</span>
            {periods.map((c) => (
              <div className="period" key={c.id}>
                <span>
                  {whenText(c)}
                  {c.topic && <span className="muted"> · {c.topic}</span>}
                  {c.unverified && <span className="unverified">{t.unverified}</span>}
                </span>
                {c.unverified && mine(c) && (
                  <button className="verify" onClick={() => void verify(c)} aria-label={`${t.verify}: ${fullName(other)}, ${whenText(c)}`}>{t.verify}</button>
                )}
                <button className="quiet" onClick={() => app.editChavruta({ existing: c })}
                  aria-label={`${t.edit}: ${fullName(other)}, ${whenText(c)}`}>
                  {t.edit}
                </button>
              </div>
            ))}
          </li>
        ))}
      </ul>

      <footer>
        <button className="quiet" onClick={() => app.editPerson(person)}>{t.editPerson}</button>
        {app.admin && <button className="quiet" onClick={() => app.mergeInto(person)}>{t.mergeOpen}</button>}
        {canDelete(app.session, person) && (
          <button className="quiet" onClick={async () => {
            if (neighbors.length) return app.notify(t.cannotDeletePerson)
            if (!(await app.confirm(t.confirmDeletePerson(fullName(person))))) return
            if (await app.change(() => app.store.deletePerson(person.id), t.deleteFailed)) {
              if (isMe) app.setMe(null)
              go(to.people())
            }
          }}>{t.delete}</button>
        )}
      </footer>
    </aside>
  )
}
