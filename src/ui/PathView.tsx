import { Fragment } from 'react'
import { shortestPath } from '../domain/graph'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { PersonPicker } from './PersonPicker'
import { whenText } from './period'
import { go, to } from './router'
import { t } from './text'

export function PathView({ a, b }: { a: string | null; b: string | null }) {
  const { graph } = useApp()
  const known = (id: string | null) => (id && graph.people.has(id) ? id : null)
  const [first, second] = [known(a), known(b)]
  const path = first && second ? shortestPath(graph, first, second) : null
  const steps = path ? path.length - 1 : 0

  return (
    <section className="page narrow">
      <h2>{t.pathTitle}</h2>
      <p className="muted">{t.pathIntro}</p>
      <div className="pair">
        <PersonPicker label={t.first} value={first} onChange={(id) => go(to.path(id, second))} />
        <PersonPicker label={t.second} value={second} onChange={(id) => go(to.path(first, id))} />
      </div>
      {path && (
        <div className="result" aria-live="polite">
          <p className="verdict">
            {first === second ? t.problems.samePerson : steps < 0 ? t.noPath : steps === 1 ? t.direct : t.steps(steps)}
          </p>
          {steps > 0 && (
            <ol className="chain">
              {path.map((id, i) => {
                const next = path[i + 1]
                const periods = next ? graph.adjacency.get(id)!.get(next)! : []
                return (
                  <Fragment key={id}>
                    <li><a className="chain-person" href={to.tree(id)}>{fullName(graph.people.get(id)!)}</a></li>
                    {next && (
                      <li className="chain-link">
                        {periods.map((c) => (
                          <span key={c.id}>
                            {[whenText(c), c.topic].filter(Boolean).join(' · ')}
                            {c.unverified && <span className="unverified">{t.unverified}</span>}
                          </span>
                        ))}
                      </li>
                    )}
                  </Fragment>
                )
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
