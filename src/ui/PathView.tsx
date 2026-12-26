import { Fragment } from 'react'
import { shortestPaths, type Graph } from '../domain/graph'
import { kinRank, kinSteps, type Kin } from '../domain/kinship'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { PersonPicker } from './PersonPicker'
import { isNamed, kinStepsText, whenText } from './period'
import { go, to } from './router'
import { t } from './text'

export function PathView({ a, b }: { a: string | null; b: string | null }) {
  const { graph, me } = useApp()
  const known = (id: string | null) => (id && graph.people.has(id) ? id : null)
  const [first, second] = [known(a), known(b)]
  const link = first && second ? connection(graph, first, second, me) : null
  const path = link?.path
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
          {steps > 0 && <p className="kinship">{link!.kinship}</p>}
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

const MOST_PATHS = 300 // enough to find a good one, and quick also in a dense tree

/**
 * The chain to show and what the two are to each other: "משה הוא סבא של אבי", or "אח של סבא של אבי"
 * when no one name fits. Of chains as short, and of the two ways to say it, the one in the fewest
 * names, told about the other one when one of them is you. Of single names, the one on the badge (`kinRank`).
 */
function connection(graph: Graph, first: string, second: string, me: string | null): { path: string[]; kinship: string } {
  const [from, to] = second === me ? [second, first] : [first, second]
  const name = (id: string) => fullName(graph.people.get(id)!)
  const options = shortestPaths(graph, from, to, MOST_PATHS).flatMap((chain) =>
    [chain, [...chain].reverse()].map((way) => ({ chain, way, kin: kinSteps(way, graph, isNamed) })))
  const rank = (kin: Kin) => kinRank(kin, graph.people.get(from)!, graph.people.get(to)!)
  const oneName = [true, false].map((ahead) => options.filter((o) => o.kin.length === 1 && (o.way === o.chain) === ahead)
    .sort((x, y) => (ahead && x.kin[0] && y.kin[0] ? rank(x.kin[0]) - rank(y.kin[0]) : 0))[0]).find(Boolean)
  // In several names, only the first way: from you, or from the first of the two.
  const best = oneName ?? options.filter((o) => o.way === o.chain).sort((x, y) => x.kin.length - y.kin.length)[0]
  if (!best) return { path: [], kinship: '' }
  const [of, who] = [best.way[0]!, best.way[best.way.length - 1]!]
  const kin = kinStepsText(best.kin)
  return {
    path: best.chain[0] === first ? best.chain : [...best.chain].reverse(),
    kinship: of === me ? t.kinIsYours(name(who), kin) : who === me ? t.youAreKin(kin, name(of)) : t.kinIs(name(who), kin, name(of)),
  }
}
