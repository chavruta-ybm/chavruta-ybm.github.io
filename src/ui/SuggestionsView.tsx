import type { AdminTools } from '../data/store'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { detailsText } from './period'
import { to } from './router'
import { Icon } from './Icon'
import { t } from './text'

const time = new Intl.DateTimeFormat('he', { dateStyle: 'short', timeStyle: 'short' })

/** Admins only: changes to people's details that members suggested. */
export function SuggestionsView({ admin }: { admin: AdminTools }) {
  const app = useApp()
  const { graph, store, suggestions } = app
  return (
    <section className="page narrow">
      <h2>{t.suggestions}</h2>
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
