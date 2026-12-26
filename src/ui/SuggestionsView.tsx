import type { AdminTools, Report } from '../data/store'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { detailsText, whenText } from './period'
import { to } from './router'
import { Icon } from './Icon'
import { t } from './text'

const time = new Intl.DateTimeFormat('he', { dateStyle: 'short', timeStyle: 'short' })

/** Admins only: mistakes that members reported, and changes to people's details that they suggested. */
export function SuggestionsView({ admin }: { admin: AdminTools }) {
  const app = useApp()
  const { data, graph, store, suggestions, reports } = app

  const reportItem = (r: Report) => {
    const { on } = r
    const pair = 'chavruta' in on ? data.chavrutot.find((c) => c.id === on.chavruta) : undefined
    const person = graph.people.get('person' in on ? on.person : (pair?.personA ?? ''))
    if (!person) return null
    const what = pair ? `${t.pairOf(fullName(person), fullName(graph.people.get(pair.personB)!))} · ${whenText(pair)}` : detailsText(person)
    return (
      <li key={r.id}>
        <p className="muted">{time.format(new Date(r.at))} · <bdi>{r.email ?? t.unknownMember}</bdi></p>
        <p><a href={to.tree(person.id)}>{what}</a></p>
        <p className="quote"><strong>{r.note}</strong></p>
        {!app.readOnly && (
          <div className="actions">
            <button className="primary" aria-label={`${t.edit}: ${what}`} onClick={() => (pair ? app.editChavruta({ existing: pair }) : app.editPerson(person))}><Icon name="edit" />{t.edit}</button>
            <button aria-label={`${t.reportDone}: ${what}`} onClick={() => void app.change(() => store.reports!.close(r.id), t.dismissFailed)}><Icon name="check" />{t.reportDone}</button>
          </div>
        )}
      </li>
    )
  }

  return (
    <section className="page narrow">
      {reports && (
        <>
          <h2>{t.reports}</h2>
          <p className="muted">{t.reportsIntro}</p>
          {reports.length === 0 && <p>{t.noReports}</p>}
          <ol className="changes">{reports.map(reportItem)}</ol>
        </>
      )}
      <h2>{t.suggestionsTitle}</h2>
      <p className="muted">{t.suggestionsIntro}</p>
      {suggestions.length === 0 && <p>{t.noSuggestions}</p>}
      <ol className="changes">
        {suggestions.map((s) => {
          const current = graph.people.get(s.person.id)
          return current && (
            <li key={s.id}>
              <p className="muted">{time.format(new Date(s.at))} · <bdi>{s.email ?? t.unknownMember}</bdi></p>
              <p>{t.now} <a href={to.tree(current.id)}>{detailsText(current)}</a></p>
              <p>{t.proposed} <strong>{detailsText(s.person)}</strong></p>
              {!app.readOnly && <div className="actions">
                <button className="primary" aria-label={`${t.approve}: ${fullName(s.person)}`}
                  onClick={() => void app.change(() => admin.approve(s, current), t.approveFailed)}><Icon name="check" />{t.approve}</button>
                <button aria-label={`${t.reject}: ${fullName(s.person)}`}
                  onClick={() => void app.change(() => store.corrections!.dismiss(s.id), t.dismissFailed)}><Icon name="close" />{t.reject}</button>
              </div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
