import { useMemo, useState } from 'react'
import { canDelete, editsNow } from '../data/store'
import { neighborsOf, peopleByDistance } from '../domain/graph'
import { kinOf } from '../domain/kinship'
import { fullName } from '../domain/search'
import type { Chavruta, Person } from '../domain/types'
import { useApp } from './context'
import { AddedBy } from './AddedBy'
import { ReportButton } from './ReportButton'
import { save } from './forms'
import { ageText, detailsText, isNamed, kinText, whenText } from './period'
import { go, to } from './router'
import { Icon } from './Icon'
import { t } from './text'

export function PersonPanel({ person, folded, onFold }: { person: Person; folded: boolean; onFold(folded: boolean): void }) {
  const app = useApp()
  const { graph, me } = app
  const neighbors = neighborsOf(graph, person.id)
  const distances = useMemo(() => peopleByDistance(graph, person.id), [graph, person.id])
  const kin = useMemo(() => kinOf(graph, person.id, isNamed), [graph, person.id])
  const [ring, setRing] = useState<{ around: string; n: number } | null>(null) // whose names are listed
  const shownRing = ring?.around === person.id ? ring.n : -1
  const isMe = me === person.id
  const direct = editsNow(app.store, app.session, me, person.id)
  const mySuggestion = !app.admin && app.suggestions.find((s) => s.person.id === person.id)

  /** Only one of the two can say whether it happened, from either one's page. */
  const mine = (c: Chavruta) => me !== null && (c.personA === me || c.personB === me)

  const partnerIn = (c: Chavruta) => fullName(graph.people.get(c.personA === me ? c.personB : c.personA)!)

  async function deny(c: Chavruta) {
    if (await app.confirm(t.confirmDeny(partnerIn(c), whenText(c)), t.denyYes)) await app.change(() => app.store.deleteChavruta(c.id), t.deleteFailed)
  }

  async function verify(c: Chavruta) {
    if (!(await app.confirm(t.confirmVerify(partnerIn(c), whenText(c)), t.verifyYes))) return
    const failure = await save(app, { chavrutot: [{ ...c, unverified: false }] })
    if (failure) app.notify(failure)
  }

  return (
    <aside className={folded ? 'panel folded' : 'panel'}>
      <header>
        <h2>{fullName(person)}</h2>
        <button className="fold" aria-label={folded ? t.unfold : t.fold} title={folded ? t.unfold : t.fold} onClick={() => onFold(!folded)}>
          <Icon name={folded ? 'up' : 'down'} />
        </button>
        <p className="muted">
          {[isMe && t.isMe, person.machzor && t.machzorN(person.machzor), t.count(neighbors.length)].filter(Boolean).join(' · ')}
        </p>
      </header>

      <div className="actions">
        {!app.readOnly && <button className="primary" onClick={() => app.editChavruta({ withPerson: person.id })}><Icon name="add" />{t.add}</button>}
        {me && !isMe && <button onClick={() => go(to.path(me, person.id))}><Icon name="link" />{t.howConnected}</button>}
        {!me && <button onClick={() => app.setMe(person.id)}><Icon name="check" />{t.me}</button>}
        {isMe && direct && !app.readOnly && <button onClick={() => app.editPerson(person)}><Icon name="edit" />{t.editMine}</button>}
        {isMe && <button className="quiet" onClick={() => app.setMe(null)}>{t.notMe}</button>}
      </div>

      {mySuggestion && (
        <p className="hint">
          {t.waitingFor} {detailsText(mySuggestion.person)}{' '}
          {!app.readOnly && <button className="quiet" onClick={() => void app.change(() => app.store.corrections!.dismiss(mySuggestion.id), t.dismissFailed)}><Icon name="close" />{t.takeBack}</button>}
        </p>
      )}

      {distances.length > 0 && (
        <details className="distances">
          <summary>{t.connectedTo(distances.flat().length, isMe)}</summary>
          <ul>
            {distances.map((ids, i) => (
              <li key={i}>
                <button className="ring-row" aria-expanded={shownRing === i} onClick={() => setRing(shownRing === i ? null : { around: person.id, n: i })}>
                  <span>{t.through(i)}</span>
                  <span className="bar-room"><span className="bar" style={{ width: `${(ids.length / Math.max(...distances.map((d) => d.length))) * 100}%` }} /></span>
                  <b>{ids.length}</b>
                  <Icon name={shownRing === i ? 'up' : 'down'} />
                </button>
                {shownRing === i && (
                  <ul className="ring-people">
                    {ids.map((id) => graph.people.get(id)!).sort((a, b) => fullName(a).localeCompare(fullName(b), 'he')).map((p) => (
                      <li key={p.id}>
                        <a href={to.tree(p.id)}>{fullName(p)}</a>
                        {kinText(kin.get(p.id)) && <span className="kin">{kinText(kin.get(p.id))}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <p className="muted">{t.distancesNote}</p>
        </details>
      )}

      <ul className="chavrutot">
        {neighbors.map(({ person: other, periods }) => (
          <li key={other.id}>
            <a href={to.tree(other.id)}>{fullName(other)}</a>
            {kinText(kin.get(other.id)) && <span className="kin">{kinText(kin.get(other.id))}</span>}
            <span className="age">{ageText(person, other, periods)}</span>
            {periods.map((c) => (
              <div className="period" key={c.id}>
                <span>
                  {whenText(c)}
                  {c.topic && <span className="muted"> · {c.topic}</span>}
                  {c.unverified && <span className="unverified">{t.unverified}</span>}
                </span>
                {c.unverified && mine(c) && !app.readOnly && (
                  <span className="verify" role="group" aria-label={`${t.didYou} ${fullName(other)}, ${whenText(c)}`}>
                    <button onClick={() => void verify(c)} aria-label={t.verifyYes} title={t.verifyYes}><Icon name="check" /></button>
                    <button onClick={() => void deny(c)} aria-label={t.denyYes} title={t.denyYes}><Icon name="close" /></button>
                  </span>
                )}
                {!app.readOnly && <button className="quiet" onClick={() => app.editChavruta({ existing: c })}
                  aria-label={`${t.edit}: ${fullName(other)}, ${whenText(c)}`}>
                  <Icon name="edit" />{t.edit}
                </button>}
                <ReportButton on={{ chavruta: c.id }} what={`${t.pairOf(fullName(person), fullName(other))}, ${whenText(c)}`} />
                <AddedBy row={c} of={`${fullName(other)}, ${whenText(c)}`} />
              </div>
            ))}
          </li>
        ))}
      </ul>

      <footer>
        <ReportButton key={`report ${person.id}`} words on={{ person: person.id }} what={detailsText(person)} />
        <AddedBy key={person.id} row={person} of={fullName(person)} />
        {!(isMe && direct) && !app.readOnly && <button className="quiet" onClick={() => app.editPerson(person)}><Icon name="edit" />{direct ? t.editPerson : t.suggestEdit}</button>}
        {app.admin && !app.readOnly && <button className="quiet" onClick={() => app.mergeInto(person)}><Icon name="merge" />{t.mergeOpen}</button>}
        {canDelete(app.session, person) && !app.readOnly && (
          <button className="quiet" onClick={async () => {
            if (neighbors.length) return app.notify(t.cannotDeletePerson)
            if (!(await app.confirm(t.confirmDeletePerson(fullName(person))))) return
            if (await app.change(() => app.store.deletePerson(person.id), t.deleteFailed)) {
              if (isMe) app.setMe(null)
              go(to.people())
            }
          }}><Icon name="delete" />{t.delete}</button>
        )}
      </footer>
    </aside>
  )
}
