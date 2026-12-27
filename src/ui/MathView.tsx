import { createContext, Fragment, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { largestCliques } from '../domain/cliques'
import { generations } from '../domain/generations'
import { buildGraph, shortestPath, type Graph } from '../domain/graph'
import { gematria } from '../domain/hebrew'
import { relation } from '../domain/kinship'
import { networkOf } from '../domain/network'
import { sampleOf } from '../domain/sample'
import { fullName } from '../domain/search'
import { statistics } from '../domain/statistics'
import { theoryOf } from '../domain/theory'
import { runsOf, timeOf } from '../domain/timing'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { AT, DOTS, LINKS, STEPS, type Algorithm, type Cards, type Dot, type Marks, type Sample } from './drawings'
import { choose, Formula, frac, mean, over, row, sub, sup, type Part } from './formula'
import { Icon } from './Icon'
import { to } from './router'
import { Columns } from './StatsView'
import { t } from './text'

type Drawn = Map<string, Person> | null
/** Who is drawn at the dots. */
const Samples = createContext<Record<Sample, Drawn>>({ any: null, machzor: null, sedarim: null, older: null, none: null })

const WAY = ['ac', 'cd', 'de', 'eg', 'gh']
const machzorKnown = (a: Person, b: Person) => a.machzor !== null && b.machzor !== null
const samplesOf = (graph: Graph, me: string | null): Record<Sample, Drawn> => ({
  any: sampleOf(graph, DOTS, LINKS, me),
  machzor: sampleOf(graph, DOTS, LINKS, me, (link, a, b) => machzorKnown(a, b) && (link === 'cd' ? a.machzor !== b.machzor : !['ab', 'bc', 'ac'].includes(link) || a.machzor === b.machzor)),
  sedarim: sampleOf(graph, DOTS, LINKS, me, (link, _a, _b, periods) => link !== 'ij' || new Set(periods.flatMap((c) => c.seder ?? [])).size > 1),
  older: sampleOf(graph, DOTS, LINKS, me, (link, a, b, periods) => !WAY.includes(link) || (!a.isRabbi && !b.isRabbi && relation(a, b, periods) === 'younger')),
  none: null,
})

/** Each one's machzor, with the links inside a machzor marked. */
function machzorMarks(people: Drawn): Marks {
  const machzor = (dot: string) => people?.get(dot)!.machzor ?? (dot < 'd' ? 1 : dot < 'i' ? 2 : 3)
  return { of: 'machzor', says: DOTS.map((dot) => gematria(machzor(dot))), links: LINKS.filter(([a, b]) => machzor(a!) === machzor(b!)) }
}

function Drawing({ dots = '', gold = '', links = [], arrows, says, colors, of = 'any' }: Marks) {
  const arrow = useId()
  const people = useContext(Samples)[of]
  const line = (key: string) => {
    const [[x1, y1], [x2, y2]] = [AT[key[0] as Dot], AT[key[1] as Dot]]
    return { x1, y1, x2, y2 }
  }
  const high = (dot: Dot) => AT[dot][1] === AT.a[1]
  const name = (text: string, dot: Dot, down: number) => (
    <text className={text.length > 9 ? 'name long' : 'name'} x={AT[dot][0]} y={AT[dot][1] + down}>{text}</text>
  )
  return (
    <svg className="drawing" viewBox="0 0 346 242" {...(people ? { role: 'img', 'aria-label': t.math.drawn([...people.values()].map(fullName)) } : { 'aria-hidden': true })}>
      {arrows && <marker id={arrow} viewBox="0 0 10 10" refX="21" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>}
      {LINKS.map((key) => <line key={key} {...line(key)} />)}
      {links.map((key) => <line key={key} className="on" {...line(key)} markerEnd={arrows ? `url(#${arrow})` : undefined} />)}
      {DOTS.map((dot, i) => (
        <g key={dot} className={colors ? `color${colors[i]}` : gold.includes(dot) ? 'gold' : dots.includes(dot) ? 'on' : undefined}>
          <circle cx={AT[dot][0]} cy={AT[dot][1]} r="11" />
          {says && <text x={AT[dot][0]} y={AT[dot][1]} className={(says[i]?.length ?? 0) > 3 || says[i]?.includes('״') ? 'long' : undefined}>{says[i]}</text>}
          {people && name(people.get(dot)!.firstName, dot, high(dot) ? -31 : 20)}
          {people && name(people.get(dot)!.lastName, dot, high(dot) ? -19 : 32)}
        </g>
      ))}
    </svg>
  )
}

type IdeaName = keyof typeof t.math.ideas

/** The formula as it is for any graph, and then with the numbers of this one. */
function Idea({ of, marks, formula, here, children }: { of: IdeaName; marks: Marks; formula: Part[]; here: string; children?: ReactNode }) {
  const [title, what] = t.math.ideas[of]
  return (
    <section className="stat idea" id={of}>
      <h4 tabIndex={-1}>{title}</h4>
      <Drawing {...marks} />
      <p>{what}</p>
      <Formula lines={formula} />
      <div className="here"><p><b>{t.math.here}</b> {here}</p>{children}</div>
    </section>
  )
}

/** Goes through an algorithm step by step on the small graph. */
function Steps({ of }: { of: Algorithm }) {
  const [step, setStep] = useState(0)
  const shown: (Marks | Cards)[] = STEPS[of]
  const now = shown[step]!
  return (
    <div className="steps">
      {'cards' in now
        ? <p className="cards" aria-hidden="true">{now.cards.map((c, i) => <span key={i} className={now.on?.includes(i) ? 'on' : undefined}>{c}</span>)}</p>
        : <Drawing {...now} />}
      <p className="says" aria-live="polite">{t.math.algorithms[of].says[step]}</p>
      <div className="actions">
        <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>{t.math.back}</button>
        <span className="muted">{t.math.step(step + 1, shown.length)}</span>
        {step < shown.length - 1
          ? <button type="button" className="primary" onClick={() => setStep(step + 1)}>{t.math.next}</button>
          : <button type="button" onClick={() => setStep(0)}>{t.math.again}</button>}
      </div>
    </div>
  )
}

/** How long each algorithm takes over the whole tree on this device, one after the other, so that the page does not stop meanwhile. */
function useTimes(graph: Graph | undefined): Partial<Record<Algorithm, number>> {
  const [times, setTimes] = useState<Partial<Record<Algorithm, number>>>({})
  useEffect(() => {
    if (!graph) return
    const runs = Object.entries(runsOf(graph)) as [Algorithm, () => unknown][]
    let timer = 0
    const next = () => {
      const [of, run] = runs.shift()!
      const took = timeOf(run)
      setTimes((before) => ({ ...before, [of]: took }))
      if (runs.length) timer = window.setTimeout(next, 50)
    }
    timer = window.setTimeout(next, 600)
    return () => window.clearTimeout(timer)
  }, [graph])
  return times
}

function AlgorithmCard({ of, time, took }: { of: Algorithm; time: Part[]; took: number | undefined }) {
  const { title, what, how, where } = t.math.algorithms[of]
  return (
    <section className="stat idea" id={`how-${of}`}>
      <h4 tabIndex={-1}>{title}</h4>
      <p>{what}</p>
      <ol className="how">{how.map((x) => <li key={x}>{x}</li>)}</ol>
      <Steps of={of} />
      <p>{of === 'louvain' || of === 'power' ? t.math.timeOfRound : t.math.time}</p>
      <Formula lines={time} />
      <div className="here"><p><b>{t.math.took}</b> {took === undefined ? t.math.timing : t.math.tookTime(took)}</p><p><b>{t.math.where}</b> {where}</p></div>
    </section>
  )
}

const CONTENTS = 'contents'

/** Brings a part of the page to the top, and the keyboard with it. */
function show(id: string) {
  const part = document.getElementById(id)
  part?.scrollIntoView({ block: 'start' })
  ;(part?.querySelector<HTMLElement>('[tabindex="-1"]') ?? part)?.focus({ preventScroll: true })
}
// The address does not change when it is pressed again, so the pressing itself shows it.
const Jump = ({ id, children }: { id: string; children: ReactNode }) => <a href={to.math(id)} onClick={() => show(id)}>{children}</a>

const personLink = (p: Person) => <a href={to.tree(p.id)}>{fullName(p)}</a>
const pairLink = ([a, b]: [Person, Person]) => <a href={to.path(a.id, b.id)}>{t.pairOf(fullName(a), fullName(b))}</a>
const Chain = ({ people }: { people: Person[] }) => <ol className="dynasty">{people.map((p) => <li key={p.id}>{personLink(p)}</li>)}</ol>
const Names = ({ children }: { children: ReactNode[] }) => <ul className="dynasty clique">{children.map((x, i) => <li key={i}>{x}</li>)}</ul>
const CENTER = 5

const round = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 })
const whole = new Intl.NumberFormat('en')
const about = (n: number) => `${Number.isInteger(n) ? '=' : '≈'} ${round.format(n)}`

/** Graph theory by the tree itself: each idea with a drawing, in words, as a formula and how it is here. Then the algorithms of the site. */
export function MathView({ at }: { at: string | null }) {
  const { data, me } = useApp()
  const [withUnverified, setWithUnverified] = useState(true)
  const unverified = data.chavrutot.filter((c) => c.unverified).length
  const found = useMemo(() => {
    const counted = withUnverified ? data : { ...data, chavrutot: data.chavrutot.filter((c) => !c.unverified) }
    const graph = buildGraph(counted)
    const theory = theoryOf(graph)
    return theory && { graph, theory, web: statistics(counted).web, cliques: largestCliques(graph), dynasty: generations(graph).dynasty, network: networkOf(graph, me)! }
  }, [data, withUnverified, me])
  // Not again when somebody else adds a chavruta, or the people would change while one looks at them.
  const [drawnFrom, setDrawnFrom] = useState({ graph: found?.graph, me, withUnverified })
  if (drawnFrom.me !== me || drawnFrom.withUnverified !== withUnverified || !drawnFrom.graph) {
    if (found) setDrawnFrom({ graph: found.graph, me, withUnverified })
  }
  const samples = useMemo(() => (drawnFrom.graph ? samplesOf(drawnFrom.graph, drawnFrom.me) : null), [drawnFrom])
  const times = useTimes(drawnFrom.graph)
  useEffect(() => { if (at) show(at) }, [at])
  const m = t.math

  /** The parts of the page. What cannot be shown yet for lack of chavrutas is null. */
  const parts = (): { title: string; ideas: [string, ReactNode][] }[] => {
    if (!found) return []
    const { graph, theory: g, web, cliques, dynasty, network: w } = found
    const [n, e, c] = [g.people, g.pairs, g.groups.length]
    const [N, E] = [whole.format(n), whole.format(e)]
    const largest = g.groups[0]!
    const degree = 2 * e / n
    const clique = cliques[0]?.length ?? 2
    const idea = (of: IdeaName, node: ReactNode): [string, ReactNode][] => (node ? [[of, node]] : [])
    const degrees = '2233223111'
    return [
      { title: m.basics, ideas: [
        ...idea('graph', <Idea of="graph" marks={{ dots: 'abcdefghij', links: LINKS }} formula={['G = (V, E)', 'E ⊆ {{u, v} : u, v ∈ V, u ≠ v}', `|V| = ${N},  |E| = ${E}`]} here={m.graph(n, e)} />),
        ...idea('degree', <Idea of="degree" marks={{ gold: 'c', links: ['ac', 'bc', 'cd'], says: degrees }} formula={['N(v) = {u : {u, v} ∈ E}', 'deg(v) = |N(v)|', row('Δ(G) = ', over('max', 'v ∈ V'), `deg(v) = ${g.most.n}`)]} here={m.degree(g.most.n)}><Names>{[personLink(g.most.of)]}</Names></Idea>),
        ...idea('handshake', <Idea of="handshake" marks={{ dots: 'cdghij', says: degrees }} formula={[row(over('Σ', 'v ∈ V'), 'deg(v) = 2|E|'), `2 · ${E} = ${whole.format(2 * e)}`]} here={m.handshake(g.odd)} />),
        ...idea('density', <Idea of="density" marks={{ links: LINKS }} formula={[row('D = ', frac('|E|', choose('|V|', 2)), ' = ', frac('2|E|', '|V|(|V| − 1)')), row(frac(`2 · ${E}`, `${N} · ${whole.format(n - 1)}`), about(g.density))]} here={m.density(g.density, n - 1)} />),
        ...idea('spread', (
          <section className="stat idea wide" id="spread">
            <h4 tabIndex={-1}>{m.ideas.spread[0]}</h4>
            <p>{m.ideas.spread[1]}</p>
            <Columns label={m.ideas.spread[0]} start={0} columns={g.degrees.map(({ of, n }) => ({ key: of, short: String(of), n, says: m.spread(of, n) }))} />
            <Formula lines={[row('P(k) = ', frac('|{v : deg(v) = k}|', '|V|')), row(mean('k'), ' = ', over('Σ', 'k'), 'k · P(k) = ', frac('2|E|', '|V|'), about(degree))]} />
            <div className="here"><p><b>{m.here}</b> {m.mean(degree)}</p></div>
          </section>
        )),
      ] },
      { title: m.ways, ideas: [
        ...idea('groups', <Idea of="groups" marks={{ dots: 'abcdefgh', gold: 'ij' }} formula={[row('u ~ v ⇔ d(u, v) < ∞'), `c(G) = |V / ~| = ${c}`]} here={m.groups(c, largest, n)} />),
        ...idea('path', web && <Idea of="path" marks={{ gold: 'a', dots: 'h', links: ['ac', 'cd', 'de', 'eg', 'gh'], says: '01123345' }}
          formula={[row('d(u, v) = min{k : u = ', sub('x', 0), ', …, ', sub('x', 'k'), ' = v}'), row('{', sub('x', 'i'), ', ', sub('x', 'i + 1'), '} ∈ E'), row(mean('d'), ' = ', frac(1, choose('n', 2)), over('Σ', '{u, v}'), 'd(u, v)', about(web.average))]} here={m.path(web.average)} />),
        ...idea('diameter', web && (
          <Idea of="diameter" marks={{ gold: 'def', dots: 'ah', says: '55433345' }} formula={[row('ecc(v) = ', over('max', 'u ∈ V'), 'd(u, v)'), row('diam(G) = ', over('max', 'v'), `ecc(v) = ${web.farthest.links}`), row('rad(G) = ', over('min', 'v'), `ecc(v) = ${g.radius}`), 'rad ≤ diam ≤ 2 · rad']} here={m.diameter(web.farthest.links, g.radius, g.center.length)}>
            <Names>{g.center.slice(0, CENTER).map(personLink)}</Names>
          </Idea>
        )),
        ...idea('small', web && degree > 1.5 && <Idea of="small" marks={{ gold: 'd', says: '22101123' }} formula={[row(mean('d'), ' ≈ ', frac('ln n', row('ln ', mean('k')))), row(frac(`ln ${whole.format(web.people)}`, `ln ${round.format(degree)}`), about(Math.log(web.people) / Math.log(degree)))]} here={m.small(web.average, Math.log(web.people) / Math.log(degree))} />),
        ...idea('longest', web && (
          <section className="stat idea wide" id="longest">
            <h4 tabIndex={-1}>{m.ideas.longest[0]}</h4>
            <p>{m.longest(web.farthest.links)}</p>
            <Chain people={shortestPath(graph, web.farthest.of[0].id, web.farthest.of[1].id).map((id) => graph.people.get(id)!)} />
          </section>
        )),
        ...idea('tree', <Idea of="tree" marks={{ gold: 'd', links: ['cd', 'de', 'df', 'ac', 'bc', 'eg', 'gh', 'ij'] }} formula={['μ(G) = |E| − |V| + c(G)', `${E} − ${N} + ${c} = ${whole.format(g.extra)}`]} here={m.tree(g.extra)} />),
        ...idea('euler', <Idea of="euler" marks={{ dots: 'cdghij', says: degrees }} formula={['|{v : deg(v) ≡ 1 (mod 2)}| ≤ 2', `${g.odd} ${g.odd > 2 ? '>' : '≤'} 2`]} here={m.euler(g.odd)} />),
      ] },
      { title: m.places, ideas: [
        ...idea('leaf', <Idea of="leaf" marks={{ gold: 'hij' }} formula={['deg(v) = 1', `|{v : deg(v) = 1}| = ${g.leaves}`]} here={m.leaf(g.leaves)} />),
        ...idea('bridge', <Idea of="bridge" marks={{ links: ['cd', 'gh', 'ij'] }} formula={['c(G − e) > c(G)']} here={m.bridge(g.bridges.n)}>{g.bridges.example && <Names>{[pairLink(g.bridges.example)]}</Names>}</Idea>),
        ...idea('joint', <Idea of="joint" marks={{ gold: 'cdg' }} formula={['c(G − v) > c(G)']} here={m.joint(g.joints.n, g.joints.most?.cuts ?? 0)}>{g.joints.most && <Names>{[personLink(g.joints.most.of)]}</Names>}</Idea>),
        ...idea('between', g.between && <Idea of="between" marks={{ gold: 'd', dots: 'c' }} formula={[row('B(v) = ', frac(1, choose('n − 1', 2)), over('Σ', '{s, t} ∌ v'), frac(row(sub('σ', 'st'), '(v)'), sub('σ', 'st'))), row(over('max', 'v'), 'B(v)', about(g.between.share))]} here={m.between(g.between.share)}><Names>{[personLink(g.between.of)]}</Names></Idea>),
      ] },
      { title: m.together, ideas: [
        ...idea('clique', <Idea of="clique" marks={{ dots: 'abc', links: ['ab', 'bc', 'ac'] }} formula={['∀ u ≠ v ∈ Q : {u, v} ∈ E', `ω(G) = max |Q| = ${clique}`]} here={m.clique(clique, cliques.length)}>{cliques[0] && <Names>{cliques[0].map(personLink)}</Names>}</Idea>),
        ...idea('closed', <Idea of="closed" marks={{ gold: 'c', dots: 'ab', links: ['ac', 'bc', 'ab'] }} formula={[row('C = ', frac('3 · t', row(over('Σ', 'v ∈ V'), choose('deg(v)', 2)))), ...(g.corners ? [row(frac(`3 · ${g.triangles}`, whole.format(g.corners)), about(g.closed))] : [])]} here={m.closed(g.closed, g.density)} />),
        ...idea('core', <Idea of="core" marks={{ dots: 'abcdefg', links: ['ab', 'bc', 'ac', 'cd', 'de', 'df', 'eg', 'fg'] }} formula={['∀ v ∈ H : |N(v) ∩ H| ≥ k', `max k = ${g.core.k},  |H| = ${g.core.people}`]} here={m.core(g.core.k, g.core.people)} />),
        ...idea('colors', <Idea of="colors" marks={{ colors: '1231221212' }} formula={['f : V → {1, …, k}', '{u, v} ∈ E ⇒ f(u) ≠ f(v)', 'ω(G) ≤ χ(G) ≤ Δ(G) + 1', g.colors.enough === g.colors.least ? `χ(G) = ${g.colors.enough}` : `${g.colors.least} ≤ χ(G) ≤ ${g.colors.enough}`]} here={m.colors(g.colors.enough, g.colors.least)} />),
      ] },
      { title: m.whom, ideas: [
        ...idea('paradox', <Idea of="paradox" marks={{ gold: 'h', dots: 'g', says: degrees }} formula={[row(frac(1, '|V|'), over('Σ', 'v ∈ V'), frac(1, 'deg(v)'), over('Σ', 'u ∈ N(v)'), 'deg(u) ≥ ', mean('k')), `${round.format(g.paradox.theirs)} ≥ ${round.format(g.paradox.own)}`]} here={m.paradox(g.paradox.own, g.paradox.theirs, g.paradox.share)} />),
        ...idea('alike', g.alike && <Idea of="alike" marks={machzorMarks(samples?.machzor ?? null)} formula={[row('Q = P − ', over('Σ', 'm'), sup(sub('a', 'm'), 2)), row(`${round.format(g.alike.share)} − ${round.format(g.alike.random)}`, about(g.alike.share - g.alike.random))]} here={m.alike(g.alike.share, g.alike.random)} />),
        ...idea('matching', <Idea of="matching" marks={{ dots: 'abcdghij', links: ['ab', 'cd', 'gh', 'ij'] }} formula={['M ⊆ E', "∀ e ≠ e' ∈ M : e ∩ e' = ∅", `ν(G) = max |M| = ${g.matching.pairs}`]} here={m.matching(g.matching.pairs, n)}><Names>{g.matching.example.map(pairLink)}</Names></Idea>),
        ...idea('directed', dynasty.length > 1 && <Idea of="directed" marks={{ dots: 'acdegh', links: ['ac', 'cd', 'de', 'eg', 'gh'], arrows: true, of: 'older' }} formula={[row('L(v) = 1 + ', over('max', 'v → u'), 'L(u)'), row(over('max', 'v'), `L(v) = ${dynasty.length}`)]} here={m.directed(dynasty.length)}><Chain people={dynasty} /></Idea>),
      ] },
      { title: m.sna, ideas: [
        ...idea('ego', <Idea of="ego" marks={{ gold: 'c', dots: 'abd', links: ['ac', 'bc', 'cd', 'ab'] }} formula={['V = {v} ∪ N(v)', ...(w.ego.n > 1 ? [row('D = ', frac(sub('t', 'v'), choose('deg(v)', 2)), ' = ', frac(w.ego.ties, whole.format(w.ego.n * (w.ego.n - 1) / 2)), about(w.ego.ties / (w.ego.n * (w.ego.n - 1) / 2)))] : [])]} here={m.ego(w.ego.n, w.ego.ties)}><Names>{[personLink(w.ego.of)]}</Names></Idea>),
        ...idea('near', web && <Idea of="near" marks={{ gold: 'd', says: '22101123' }} formula={[row('C(v) = ', frac('n − 1', row(over('Σ', 'u'), 'd(u, v)'))), row(over('max', 'v'), 'C(v) = ', frac(1, round.format(web.center[0]!.n)), about(1 / web.center[0]!.n))]} here={m.near(web.center[0]!.n, web.average)}><Names>{[personLink(web.center[0]!.of)]}</Names></Idea>),
        ...idea('influence', n > 2 && <Idea of="influence" marks={{ gold: 'cd', says: ['0.7', '0.7', '1', '1', '0.7', '0.7', '0.7', '0.3'] }} formula={[row(sub('x', 'v'), ' = ', frac(1, 'λ'), over('Σ', 'u ∈ N(v)'), sub('x', 'u')), 'Ax = λx', row('λ', about(w.influence.factor))]} here={m.influence}><Names>{w.influence.top.map(({ of }) => personLink(of))}</Names></Idea>),
        ...idea('central', w.central !== null && <Idea of="central" marks={{ gold: 'cdg', says: degrees }} formula={[row('C = ', frac(row(over('Σ', 'v ∈ V'), '(Δ(G) − deg(v))'), '(|V| − 1)(|V| − 2)'), about(w.central))]} here={m.central(w.central)} />),
        ...idea('broker', <Idea of="broker" marks={{ gold: 'd', dots: 'cef', links: ['cd', 'de', 'df'] }} formula={[row('S(v) = deg(v) − ', frac(row('2', sub('t', 'v')), 'deg(v)')), row(over('max', 'v'), `S(v)`, about(w.broker.size))]} here={m.broker(w.broker.n, w.broker.size)}><Names>{[personLink(w.broker.of)]}</Names></Idea>),
        ...idea('weak', w.ties && <Idea of="weak" marks={{ gold: 'cd', dots: 'ab', links: ['ab', 'bc', 'ac'] }} formula={[row('O(u, v) = ', frac('|N(u) ∩ N(v)|', '|N(u) ∪ N(v)| − 2')), row(sub(mean('O'), 1), about(w.ties.weak.overlap)), row(sub(mean('O'), '2+'), about(w.ties.strong.overlap))]} here={m.weak(w.ties.weak.overlap, w.ties.strong.overlap)} />),
        ...idea('multiplex', w.multiplex.of > 0 && <Idea of="multiplex" marks={{ gold: 'ij', links: ['ij'], of: 'sedarim' }} formula={[row('s(u, v) = |{i : {u, v} ∈ ', sub('E', 'i'), '}|'), row(frac('|{{u, v} : s(u, v) > 1}|', '|E|'), ' = ', frac(w.multiplex.n, whole.format(w.multiplex.of)), about(w.multiplex.n / w.multiplex.of))]} here={m.multiplex(w.multiplex.n, w.multiplex.of)} />),
        ...idea('communities', <Idea of="communities" marks={{ colors: '1112222233' }} formula={[row('Q = ', over('Σ', 'c'), '(', frac(sub('E', 'c'), '|E|'), ' − ', sup(row('(', frac(sub('k', 'c'), '2|E|'), ')'), 2), ')'), row('Q', about(w.communities.modularity))]} here={m.communities(w.communities.sizes.length, w.communities.sizes[0]!)} />),
        ...idea('assortative', w.assortative !== null && <Idea of="assortative" marks={{ gold: 'cdg', links: ['cd'], says: degrees }} formula={[row('r = ', sub('corr', '{u, v} ∈ E'), '(deg(u), deg(v))'), '−1 ≤ r ≤ 1', row('r', about(w.assortative))]} here={m.assortative(w.assortative)} />),
        ...idea('twins', w.twins && <Idea of="twins" marks={{ gold: 'ef', dots: 'dg', links: ['de', 'df', 'eg', 'fg'] }} formula={[row('J(u, v) = ', frac('|N(u) ∩ N(v)|', '|N(u) ∪ N(v)|')), row(over('max', 'u, v'), 'J(u, v) = ', frac(w.twins.shared, w.twins.all))]} here={m.twins(w.twins.shared, w.twins.all)}><Names>{[pairLink(w.twins.of)]}</Names></Idea>),
      ] },
      { title: m.algorithmsTitle, ideas: ([
        ['bfs', ['O(|V| + |E|)', `${N} + ${E} = ${whole.format(n + e)}`]],
        ['bridges', ['O(|V| + |E|)']],
        ['cliques', [row('O(', sup(3, '|V| / 3'), ')')]],
        ['brandes', ['O(|V| · |E|)', `${N} · ${E} = ${whole.format(n * e)}`]],
        ['colors', ['O(|V| · (|V| + |E|))']],
        ['core', [row('O(', sup('|V|', 2), ' + |E|)')]],
        ['louvain', ['O(|E|)']],
        ['power', ['O(|V| + |E|)']],
        ['chain', ['O(|V| + |E|)']],
        ['matching', [row('O(', sup('|V|', 3), ')')]],
        ['shuffle', ['O(n)', row('P = ', frac(1, 'n!'), ' ,  ', frac(1, '5!'), ' = ', frac(1, 120))]],
        ['names', ['O(n)']],
      ] as [Algorithm, Part[]][]).map(([of, time]) => [`how-${of}`, <AlgorithmCard key={of} of={of} time={time} took={times[of]} />]) },
    ]
  }
  const all = parts()
  const shown = new Set(all.flatMap(({ ideas }) => ideas.map(([id]) => id)))
  const snaToo = (['density', 'groups', 'small', 'between', 'clique', 'closed', 'core', 'alike', 'paradox'] satisfies IdeaName[]).filter((id) => shown.has(id))
  const titleOf = (id: string) => (id.startsWith('how-') ? t.math.algorithms[id.slice(4) as Algorithm].title : m.ideas[id as IdeaName][0])

  return (
    <section className="page statistics">
      <h2>{m.title}</h2>
      <p>{m.intro}</p>
      {unverified > 0 && (
        <label className="check"><input type="checkbox" checked={withUnverified} onChange={(e) => setWithUnverified(e.target.checked)} /> {t.countUnverified(unverified)}</label>
      )}
      {!all.length || !samples ? <p>{m.none}</p> : (
        <Samples value={samples}>
          {samples.any && <p>{m.realPeople}</p>}
          <nav className="stat contents" id={CONTENTS} aria-labelledby="contents-title">
            <h3 id="contents-title" tabIndex={-1}>{m.contents}</h3>
            <div>
              {all.map(({ title, ideas }) => (
                <section key={title}>
                  <h4>{title}</h4>
                  <ul>{ideas.map(([id]) => <li key={id}><Jump id={id}>{titleOf(id)}</Jump></li>)}</ul>
                </section>
              ))}
            </div>
          </nav>
          <section className="stat">
            <h4>{m.signs}</h4>
            <dl className="signs">{m.signList.map(([sign, means]) => <div key={sign}><dt dir="ltr"><math>{row(sign)}</math></dt><dd>{means}</dd></div>)}</dl>
          </section>
          {all.map(({ title, ideas }) => (
            <section key={title} className="part">
              <div className="part-title"><h3>{title}</h3><Jump id={CONTENTS}><Icon name="up" />{m.contents}</Jump></div>
              {title === m.algorithmsTitle && <p>{m.algorithmsIntro}</p>}
              {title === m.sna && <p>{m.snaIntro} {snaToo.map((id, i) => <Fragment key={id}>{i > 0 && ', '}<Jump id={id}>{titleOf(id)}</Jump></Fragment>)}.</p>}
              <div className="stats">{ideas.map(([id, node]) => <Fragment key={id}>{node}</Fragment>)}</div>
            </section>
          ))}
        </Samples>
      )}
      <p className="muted">{t.statsNote}</p>
    </section>
  )
}
