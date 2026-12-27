import { useId, useMemo, useState, type ReactNode } from 'react'
import { largestCliques } from '../domain/cliques'
import { generations } from '../domain/generations'
import { buildGraph, shortestPath } from '../domain/graph'
import { fullName } from '../domain/search'
import { statistics } from '../domain/statistics'
import { theoryOf } from '../domain/theory'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { to } from './router'
import { Columns } from './StatsView'
import { t } from './text'

// One small graph for all the drawings, each with other things marked in it: a triangle, a link that holds two parts, a ring of
// four, one with a single link, and a pair apart.
const AT = { a: [22, 22], b: [22, 98], c: [72, 60], d: [128, 60], e: [178, 22], f: [178, 98], g: [228, 60], h: [280, 60], i: [240, 112], j: [285, 112] } as const
type Dot = keyof typeof AT
const LINKS = ['ab', 'bc', 'ac', 'cd', 'de', 'df', 'eg', 'fg', 'gh', 'ij']
const DOTS = Object.keys(AT) as Dot[]

interface Marks {
  /** Dots in the second colour, and in the gold. */
  dots?: string
  gold?: string
  /** Links that are marked. With `arrows`, from the first letter to the second. */
  links?: string[]
  arrows?: boolean
  /** What is written in each dot, in the order of the letters. */
  says?: string
  /** 1, 2 or 3 for each dot. */
  colors?: string
}

/** Everything it shows is said in words beside it. */
function Drawing({ dots = '', gold = '', links = [], arrows, says, colors }: Marks) {
  const arrow = useId()
  const line = (key: string) => {
    const [[x1, y1], [x2, y2]] = [AT[key[0] as Dot], AT[key[1] as Dot]]
    return { x1, y1, x2, y2 }
  }
  return (
    <svg className="drawing" viewBox="0 0 306 126" aria-hidden="true">
      {arrows && <marker id={arrow} viewBox="0 0 10 10" refX="21" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>}
      {LINKS.map((key) => <line key={key} {...line(key)} />)}
      {links.map((key) => <line key={key} className="on" {...line(key)} markerEnd={arrows ? `url(#${arrow})` : undefined} />)}
      {DOTS.map((dot, i) => (
        <g key={dot} className={colors ? `color${colors[i]}` : gold.includes(dot) ? 'gold' : dots.includes(dot) ? 'on' : undefined}>
          <circle cx={AT[dot][0]} cy={AT[dot][1]} r="11" />
          {says && <text x={AT[dot][0]} y={AT[dot][1]}>{says[i]}</text>}
        </g>
      ))}
    </svg>
  )
}

function Idea({ of, marks, formula, here, children }: { of: keyof typeof t.math.ideas; marks: Marks; formula?: string; here: string; children?: ReactNode }) {
  const [title, what] = t.math.ideas[of]
  return (
    <section className="stat idea">
      <h4>{title}</h4>
      <Drawing {...marks} />
      <p>{what}</p>
      {formula && <p className="formula" dir="ltr">{formula}</p>}
      <div className="here"><p><b>{t.math.here}</b> {here}</p>{children}</div>
    </section>
  )
}

const personLink = (p: Person) => <a href={to.tree(p.id)}>{fullName(p)}</a>
const pairLink = ([a, b]: [Person, Person]) => <a href={to.path(a.id, b.id)}>{t.pairOf(fullName(a), fullName(b))}</a>
const Chain = ({ people }: { people: Person[] }) => <ol className="dynasty">{people.map((p) => <li key={p.id}>{personLink(p)}</li>)}</ol>
const Names = ({ children }: { children: ReactNode[] }) => <ul className="dynasty clique">{children.map((x, i) => <li key={i}>{x}</li>)}</ul>
const CENTER = 5

/** Graph theory by the tree itself: each idea with a drawing, in words, and how it is here. */
export function MathView() {
  const { data } = useApp()
  const [withUnverified, setWithUnverified] = useState(true)
  const unverified = data.chavrutot.filter((c) => c.unverified).length
  const found = useMemo(() => {
    const counted = withUnverified ? data : { ...data, chavrutot: data.chavrutot.filter((c) => !c.unverified) }
    const graph = buildGraph(counted)
    const theory = theoryOf(graph)
    return theory && { graph, theory, web: statistics(counted).web, cliques: largestCliques(graph), dynasty: generations(graph).dynasty }
  }, [data, withUnverified])
  const m = t.math
  const content = found && (() => {
    const { graph, theory: g, web, cliques, dynasty } = found
    const largest = g.groups[0]!
    const degree = 2 * g.pairs / g.people
    return (
      <>
        <h3>{m.basics}</h3>
        <div className="stats">
          <Idea of="graph" marks={{ dots: 'abcdefghij', links: LINKS }} formula={`|V| = ${g.people}, |E| = ${g.pairs}`} here={m.graph(g.people, g.pairs)} />
          <Idea of="degree" marks={{ gold: 'c', links: ['ac', 'bc', 'cd'], says: '2233223111' }} formula="deg(v)" here={m.degree(g.most.n)}><Names>{[personLink(g.most.of)]}</Names></Idea>
          <Idea of="handshake" marks={{ dots: 'cdghij', says: '2233223111' }} formula={`Σ deg(v) = 2|E| = ${2 * g.pairs}`} here={m.handshake(g.odd)} />
          <Idea of="density" marks={{ links: LINKS }} formula="2|E| / (|V|·(|V|−1))" here={m.density(g.density, g.people - 1)} />
          <section className="stat idea wide">
            <h4>{m.ideas.spread[0]}</h4>
            <p>{m.ideas.spread[1]}</p>
            <Columns label={m.ideas.spread[0]} start={0} columns={g.degrees.map(({ of, n }) => ({ key: of, short: String(of), n, says: m.spread(of, n) }))} />
          </section>
        </div>

        <h3>{m.ways}</h3>
        <div className="stats">
          <Idea of="groups" marks={{ dots: 'abcdefgh', gold: 'ij' }} here={m.groups(g.groups.length, largest, g.people)} />
          {web && (
            <>
              <Idea of="path" marks={{ gold: 'a', dots: 'h', links: ['ac', 'cd', 'de', 'eg', 'gh'], says: '01123345' }} formula="d(u, v)" here={m.path(web.average)} />
              <Idea of="diameter" marks={{ gold: 'def', dots: 'ah', says: '55433345' }} formula={`diam = ${web.farthest.links}, rad = ${g.radius}`} here={m.diameter(web.farthest.links, g.radius, g.center.length)}>
                <Names>{g.center.slice(0, CENTER).map(personLink)}</Names>
              </Idea>
              {degree > 1.5 && <Idea of="small" marks={{ gold: 'd', says: '22101123' }} formula="ln |V| / ln k" here={m.small(web.average, Math.log(web.people) / Math.log(degree))} />}
              <section className="stat idea wide">
                <h4>{m.longest(web.farthest.links)}</h4>
                <Chain people={shortestPath(graph, web.farthest.of[0].id, web.farthest.of[1].id).map((id) => graph.people.get(id)!)} />
              </section>
            </>
          )}
          <Idea of="tree" marks={{ gold: 'd', links: ['cd', 'de', 'df', 'ac', 'bc', 'eg', 'gh', 'ij'] }} formula={`|E| − |V| + ${g.groups.length} = ${g.extra}`} here={m.tree(g.extra)} />
          <Idea of="euler" marks={{ dots: 'cdghij', says: '2233223111' }} here={m.euler(g.odd)} />
        </div>

        <h3>{m.places}</h3>
        <div className="stats">
          <Idea of="leaf" marks={{ gold: 'hij' }} formula="deg(v) = 1" here={m.leaf(g.leaves)} />
          <Idea of="bridge" marks={{ links: ['cd', 'gh', 'ij'] }} here={m.bridge(g.bridges.n)}>{g.bridges.example && <Names>{[pairLink(g.bridges.example)]}</Names>}</Idea>
          <Idea of="joint" marks={{ gold: 'cdg' }} here={m.joint(g.joints.n, g.joints.most?.cuts ?? 0)}>{g.joints.most && <Names>{[personLink(g.joints.most.of)]}</Names>}</Idea>
          {g.between && <Idea of="between" marks={{ gold: 'd', dots: 'c' }} formula="Σ σ(s,t|v) / σ(s,t)" here={m.between(g.between.share)}><Names>{[personLink(g.between.of)]}</Names></Idea>}
        </div>

        <h3>{m.together}</h3>
        <div className="stats">
          <Idea of="clique" marks={{ dots: 'abc', links: ['ab', 'bc', 'ac'] }} formula={`ω = ${cliques[0]?.length ?? 2}`} here={m.clique(cliques[0]?.length ?? 2, cliques.length)}>
            {cliques[0] && <Names>{cliques[0].map(personLink)}</Names>}
          </Idea>
          <Idea of="closed" marks={{ gold: 'c', dots: 'ab', links: ['ac', 'bc', 'ab'] }} formula="3·△ / ∧" here={m.closed(g.closed, g.density)} />
          <Idea of="core" marks={{ dots: 'abcdefg', links: ['ab', 'bc', 'ac', 'cd', 'de', 'df', 'eg', 'fg'] }} formula={`k = ${g.core.k}`} here={m.core(g.core.k, g.core.people)} />
          <Idea of="colors" marks={{ colors: '1231221212' }} formula={g.colors.enough === g.colors.least ? `χ = ${g.colors.enough}` : `${g.colors.least} ≤ χ ≤ ${g.colors.enough}`} here={m.colors(g.colors.enough, g.colors.least)} />
        </div>

        <h3>{m.whom}</h3>
        <div className="stats">
          <Idea of="paradox" marks={{ gold: 'h', dots: 'g', says: '2233223111' }} here={m.paradox(g.paradox.own, g.paradox.theirs, g.paradox.share)} />
          {g.alike && <Idea of="alike" marks={{ colors: '1112222233' }} here={m.alike(g.alike.share, g.alike.random)} />}
          <Idea of="matching" marks={{ dots: 'abcdghij', links: ['ab', 'cd', 'gh', 'ij'] }} here={m.matching(g.matching.pairs, g.people)}><Names>{g.matching.example.map(pairLink)}</Names></Idea>
          {dynasty.length > 1 && <Idea of="directed" marks={{ dots: 'acdegh', links: ['ac', 'cd', 'de', 'eg', 'gh'], arrows: true }} here={m.directed(dynasty.length)}><Chain people={dynasty} /></Idea>}
        </div>
      </>
    )
  })()

  return (
    <section className="page statistics">
      <h2>{m.title}</h2>
      <p>{m.intro}</p>
      {unverified > 0 && (
        <label className="check"><input type="checkbox" checked={withUnverified} onChange={(e) => setWithUnverified(e.target.checked)} /> {t.countUnverified(unverified)}</label>
      )}
      {content ?? <p>{m.none}</p>}
      <p className="muted">{t.statsNote}</p>
    </section>
  )
}
