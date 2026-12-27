import type { Graph } from './graph'
import { compareNames } from './search'
import { yearsTogether } from './statistics'
import type { Person } from './types'

/** What the page about mathematics says by the ideas of social network analysis. People with no chavruta are left out. */
export interface Network {
  /** One person, his chavrutas, and how many pairs of them learned with each other. */
  ego: { of: Person; n: number; ties: number }
  /** The most chavrutas who are of no use to each other in reaching others (Burt's effective size): his number, less how many of the others each one learned with, on average. */
  broker: { of: Person; n: number; size: number }
  /** In the largest group, by the leading eigenvector: 1 for the highest, and by how much each step multiplies. */
  influence: { top: { of: Person; score: number }[]; factor: number }
  /** How much it all hangs on one person (Freeman): 1 when everyone learned only with him, 0 when all are level. Null for a single pair. */
  central: number | null
  /** Of the others whom two chavrutas learned with, the part they share, on average: for those of one year and those of more. */
  ties: { weak: Ties; strong: Ties } | null
  /** Of the pairs whose seder is known, those who learned in more than one. */
  multiplex: { n: number; of: number }
  /** Groups with more links inside than chance would give, the largest first, and how much more (modularity). */
  communities: { sizes: number[]; modularity: number }
  /** Whether those with many learn with those with many: 1 always, -1 never. Null when all have as many. */
  assortative: number | null
  /** The two most alike in whom they learned with, of those who share at least two. */
  twins: { of: [Person, Person]; shared: number; all: number } | null
}
export interface Ties { n: number; overlap: number }

/** Links by weight, by place in the list. A link of one to himself is counted from both its ends. */
type Weighted = Map<number, number>[]

/** Louvain: each moves to the community near him that gains the most, then each community becomes one and it starts over. */
export function communitiesOf(net: number[][]): number[] {
  let links: Weighted = net.map((his) => new Map(his.map((to) => [to, 1])))
  let whose = net.map((_, i) => i)
  const total = net.reduce((s, his) => s + his.length, 0)
  for (;;) {
    const weight = links.map((his) => [...his.values()].reduce((a, b) => a + b, 0))
    const at = links.map((_, i) => i)
    const inside = [...weight]
    let moved = false
    for (let again = true; again; ) {
      again = false
      for (const [i, his] of links.entries()) {
        const to = new Map([[at[i]!, 0]])
        for (const [j, w] of his) if (j !== i) to.set(at[j]!, (to.get(at[j]!) ?? 0) + w)
        inside[at[i]!]! -= weight[i]!
        const gain = (c: number) => to.get(c)! - (inside[c]! * weight[i]!) / total
        let best = at[i]!
        for (const c of to.keys()) if (gain(c) > gain(best) + 1e-9) best = c
        inside[best]! += weight[i]!
        if (best !== at[i]) { at[i] = best; again = moved = true }
      }
    }
    if (!moved) return whose
    const place = new Map([...new Set(at)].map((c, i) => [c, i]))
    const joined: Weighted = [...place].map(() => new Map())
    for (const [i, his] of links.entries()) {
      const from = joined[place.get(at[i]!)!]!
      for (const [j, w] of his) from.set(place.get(at[j]!)!, (from.get(place.get(at[j]!)!) ?? 0) + w)
    }
    whose = whose.map((c) => place.get(at[c]!)!)
    links = joined
  }
}

export function modularity(net: number[][], whose: number[]): number {
  const total = net.reduce((s, his) => s + his.length, 0)
  const ends = new Map<number, number>()
  let inside = 0
  for (const [i, his] of net.entries()) {
    ends.set(whose[i]!, (ends.get(whose[i]!) ?? 0) + his.length)
    inside += his.filter((to) => whose[to] === whose[i]).length
  }
  return inside / total - [...ends.values()].reduce((s, x) => s + (x / total) ** 2, 0)
}

/** Each one's score is the sum of the scores around him, over and over. His own is added too, or a graph of two sides would swing. */
export function influenceOf(net: number[][], group: number[]) {
  let score = net.map(() => 0)
  for (const i of group) score[i] = 1
  let factor = 0
  for (let round = 0; round < 3000; round++) {
    const next = net.map((his, i) => his.reduce((s, to) => s + score[to]!, score[i]!))
    const top = group.reduce((m, i) => Math.max(m, next[i]!), 0)
    const change = group.reduce((m, i) => Math.max(m, Math.abs(next[i]! / top - score[i]!)), 0)
    score = next.map((x) => x / top)
    factor = top - 1
    if (change < 1e-9) break
  }
  return { score, factor }
}

/** `me`: whose own web to show. Without one, or when he has no chavruta, that of whoever has the most. Null when there is no chavruta at all. */
export function networkOf(graph: Graph, me: string | null): Network | null {
  const all = [...graph.people.values()].filter((p) => graph.adjacency.get(p.id)!.size > 0).sort(compareNames)
  if (!all.length) return null
  const place = new Map(all.map((p, i) => [p.id, i]))
  const net = all.map((p) => [...graph.adjacency.get(p.id)!.keys()].map((id) => place.get(id)!))
  const sets = net.map((his) => new Set(his))
  const n = net.length
  const degrees = net.map((his) => his.length)
  const total = degrees.reduce((a, b) => a + b, 0)
  const most = Math.max(...degrees)
  const sharedBy = (a: number, b: number) => net[a]!.filter((x) => sets[b]!.has(x)).length

  const ties = net.map((his, i) => his.reduce((s, to) => s + sharedBy(i, to), 0) / 2)
  const size = degrees.map((d, i) => d - (2 * ties[i]!) / d)
  const broker = size.indexOf(Math.max(...size))
  const ego = (me === null ? undefined : place.get(me)) ?? degrees.indexOf(most)

  const seen = new Set<number>()
  let largest: number[] = []
  for (const from of net.keys()) {
    if (seen.has(from)) continue
    const group = new Set([from])
    for (const at of group) for (const to of net[at]!) group.add(to)
    for (const i of group) seen.add(i)
    if (group.size > largest.length) largest = [...group]
  }
  const { score, factor } = influenceOf(net, largest)

  const overlaps: { weak: number[]; strong: number[] } = { weak: [], strong: [] }
  let [known, several] = [0, 0]
  let [products, squares] = [0, 0]
  for (const [a, his] of net.entries()) for (const b of his) {
    products += degrees[a]! * degrees[b]!
    squares += degrees[a]! ** 2
    if (b < a) continue
    const periods = graph.adjacency.get(all[a]!.id)!.get(all[b]!.id)!
    const sedarim = new Set(periods.flatMap((c) => c.seder ?? [])).size
    if (sedarim) known++
    if (sedarim > 1) several++
    const shared = sharedBy(a, b)
    const others = degrees[a]! + degrees[b]! - 2 - shared
    const years = yearsTogether(periods).size
    if (years && others) overlaps[years > 1 ? 'strong' : 'weak'].push(shared / others)
  }
  const mean = (degrees.reduce((s, d) => s + d * d, 0)) / total // of the degree at the end of a link
  const spread = squares / total - mean ** 2
  const tiesOf = (list: number[]): Ties => ({ n: list.length, overlap: list.reduce((a, b) => a + b, 0) / list.length })

  let twins: Network['twins'] = null
  for (const a of net.keys()) {
    const near = new Map<number, number>()
    for (const x of net[a]!) for (const b of net[x]!) if (b > a) near.set(b, (near.get(b) ?? 0) + 1)
    for (const [b, shared] of near) {
      const of = degrees[a]! + degrees[b]! - shared - (sets[a]!.has(b) ? 2 : 0) // each other left out
      if (shared > 1 && (!twins || shared / of > twins.shared / twins.all || (shared / of === twins.shared / twins.all && shared > twins.shared)))
        twins = { of: [all[a]!, all[b]!], shared, all: of }
    }
  }

  const whose = communitiesOf(net)
  const sizes = new Map<number, number>()
  for (const c of whose) sizes.set(c, (sizes.get(c) ?? 0) + 1)
  return {
    ego: { of: all[ego]!, n: degrees[ego]!, ties: ties[ego]! },
    broker: { of: all[broker]!, n: degrees[broker]!, size: size[broker]! },
    influence: { top: largest.map((i) => ({ of: all[i]!, score: score[i]! })).sort((a, b) => b.score - a.score || compareNames(a.of, b.of)).slice(0, 3), factor },
    central: n > 2 ? degrees.reduce((s, d) => s + most - d, 0) / ((n - 1) * (n - 2)) : null,
    ties: overlaps.weak.length && overlaps.strong.length ? { weak: tiesOf(overlaps.weak), strong: tiesOf(overlaps.strong) } : null,
    multiplex: { n: several, of: known },
    communities: { sizes: [...sizes.values()].sort((a, b) => b - a), modularity: modularity(net, whose) },
    assortative: spread > 1e-9 ? (products / total - mean ** 2) / spread : null,
    twins,
  }
}
