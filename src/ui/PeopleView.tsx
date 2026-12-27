import { useState } from 'react'
import { degree } from '../domain/graph'
import { compareNames, fullName, searchPeople } from '../domain/search'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { Icon } from './Icon'
import { usePreference } from './preference'
import { to } from './router'
import { t } from './text'

export function PeopleView() {
  const { data, graph } = useApp()
  const [query, setQuery] = useState('')
  const [order, setOrder] = usePreference('machzorim')
  const oldestFirst = order === 'oldest'
  // Students loaded from the yeshiva's list have no chavruta yet, and are many. They show up when searched for.
  const searching = query.trim() !== ''
  const { found, alike } = searching ? searchPeople(data.people, query) : { found: data.people.filter((p) => degree(graph, p.id) > 0).sort(compareNames), alike: [] }
  const waiting = searching ? 0 : data.people.length - found.length

  const groups = new Map<number, Person[]>()
  for (const p of found) groups.set(p.machzor ?? 0, [...(groups.get(p.machzor ?? 0) ?? []), p])
  const ordered = [...groups].sort(([a], [b]) => (oldestFirst && a && b ? a - b : b - a)) // no cohort last in both

  return (
    <section className="page">
      <div className="finder">
        <input type="search" className="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search} aria-label={t.search} />
        {ordered.length > 1 && (
          <div className="jump">
            {/* Always back to the first line, so that the same one can be chosen again. */}
            <select value="" aria-label={t.toMachzor} onChange={(e) => {
              const heading = document.getElementById(`machzor-${e.target.value}`)
              heading?.scrollIntoView({ block: 'start' })
              heading?.focus({ preventScroll: true })
            }}>
              <option value="" disabled>{t.toMachzor}</option>
              {ordered.map(([machzor]) => <option key={machzor} value={machzor}>{machzor ? t.machzorN(machzor) : t.noMachzor}</option>)}
            </select>
            <button type="button" onClick={(e) => { setOrder(oldestFirst ? null : 'oldest'); e.currentTarget.closest('main')?.scrollTo(0, 0) }}>
              <Icon name={oldestFirst ? 'down' : 'up'} />{oldestFirst ? t.newestFirst : t.oldestFirst}
            </button>
          </div>
        )}
      </div>
      {searching && found.length + alike.length === 0 && <p className="muted">{t.nobodyFound}</p>}
      {waiting > 0 && <p className="muted">{t.waiting(waiting)}</p>}
      {ordered.map(([machzor, people]) => (
        <section key={machzor} className="cohort">
          <h2 id={`machzor-${machzor}`} tabIndex={-1}>{machzor ? t.machzorN(machzor) : t.noMachzor} <span className="muted">{people.length}</span></h2>
          <ul>
            {people.map((p) => (
              <li key={p.id}>
                <a href={to.tree(p.id)}>
                  <span>{fullName(p)}</span>
                  <span className="muted">{t.count(degree(graph, p.id))}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {alike.length > 0 && (
        <section className="cohort">
          <h2>{t.alike} <span className="muted">{alike.length}</span></h2>
          <ul>
            {alike.map((p) => (
              <li key={p.id}>
                <a href={to.tree(p.id)}>
                  <span>{fullName(p)}</span>
                  <span className="muted">{[p.machzor && t.machzorN(p.machzor), t.count(degree(graph, p.id))].filter(Boolean).join(' · ')}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
