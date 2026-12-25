import { useState } from 'react'
import { degree } from '../domain/graph'
import { compareNames, fullName, matchesName } from '../domain/search'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { to } from './router'
import { t } from './text'

export function PeopleView() {
  const { data, graph } = useApp()
  const [query, setQuery] = useState('')
  // Students loaded from the yeshiva's list have no chavruta yet, and are many. They show up when searched for.
  const searching = query.trim() !== ''
  const found = data.people.filter((p) => (searching ? matchesName(p, query) : degree(graph, p.id) > 0)).sort(compareNames)
  const waiting = searching ? 0 : data.people.length - found.length

  const groups = new Map<number, Person[]>()
  for (const p of found) groups.set(p.machzor ?? 0, [...(groups.get(p.machzor ?? 0) ?? []), p])
  const ordered = [...groups].sort(([a], [b]) => b - a) // newest cohort first, no cohort last

  return (
    <section className="page">
      <input type="search" className="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={t.search} aria-label={t.search} />
      {searching && found.length === 0 && <p className="muted">{t.nobodyFound}</p>}
      {waiting > 0 && <p className="muted">{t.waiting(waiting)}</p>}
      {ordered.map(([machzor, people]) => (
        <section key={machzor} className="cohort">
          <h2>{machzor ? t.machzorN(machzor) : t.noMachzor} <span className="muted">{people.length}</span></h2>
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
    </section>
  )
}
