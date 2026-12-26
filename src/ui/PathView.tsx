import { Fragment } from 'react'
import { shortestPath } from '../domain/graph'
import { kinAlong, relation } from '../domain/kinship'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { PersonPicker } from './PersonPicker'
import { kinText, whenText } from './period'
import { go, to } from './router'
import { t } from './text'

export function PathView({ a, b }: { a: string | null; b: string | null }) {
  const { graph, me } = useApp()
  const known = (id: string | null) => (id && graph.people.has(id) ? id : null)
  const [first, second] = [known(a), known(b)]
  const path = first && second ? shortestPath(graph, first, second) : null
  const steps = path ? path.length - 1 : 0

  /** "משה הוא סבא של אבי". Told about the other one when one of them is you. */
  function kinship(chain: string[]): string {
    const say = (way: string[]) => {
      const [of, who] = [way[0]!, way[way.length - 1]!]
      const kin = kinText(kinAlong(way, graph))
      const name = (id: string) => fullName(graph.people.get(id)!)
      if (!kin) return ''
      return of === me ? t.kinIsYours(name(who), kin) : who === me ? t.youAreKin(kin, name(of)) : t.kinIs(name(who), kin, name(of))
    }
    const back = [...chain].reverse()
    // Some have a name one way only: a נכדוד has no name for the other one.
    const text = back[0] === me ? say(back) || say(chain) : say(chain) || say(back)
    if (text) return text
    const unknown = chain.slice(1).some((id, i) => relation(graph.people.get(chain[i]!)!, graph.people.get(id)!, graph.adjacency.get(id)!.get(chain[i]!)!) === null)
    return unknown ? t.kinUnknown : t.noKin
  }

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
          {steps > 0 && <p className="kinship">{kinship(path)}</p>}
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
