import { buildGraph, degree, type Graph } from './graph'
import { relation } from './kinship'
import { compareNames } from './search'
import { SEDARIM, type Person, type Seder, type Snapshot } from './types'

export type Kind = 'older' | 'younger' | 'equal'

/** Someone you have not learned with yet, and why him. Only what the tree says: who learned with whom, and when. */
export interface Suggestion {
  of: Person
  /** Your chavrutas who learned with him too, those with the fewest others first. */
  shared: Person[]
  /** What he would be to you, when you learned with such before: with how many of yours. */
  habit: { kind: Kind; n: number } | null
  /** He learned with such as you are to him. */
  mutual: boolean
  /** Sedarim in which both of you learned lately. */
  sedarim: Seder[]
}

const SHOWN = 5
/** Whoever has no chavruta in these last years may have left. */
const LATELY = 2

const kinds = (graph: Graph, id: string): Map<Kind, number> => {
  const found = new Map<Kind, number>()
  const person = graph.people.get(id)!
  for (const [other, periods] of graph.adjacency.get(id)!) {
    const partner = graph.people.get(other)!
    const kind = partner.isRabbi ? null : relation(person, partner, periods)
    if (kind) found.set(kind, (found.get(kind) ?? 0) + 1)
  }
  return found
}
const reversed = { older: 'younger', younger: 'older', equal: 'equal' } as const

/** Sedarim of the last years, and whether he learned in them at all. */
export function lately(graph: Graph, id: string, year: number) {
  const recent = [...graph.adjacency.get(id)!.values()].flat().filter((c) => c.toYear !== null && c.toYear >= year - LATELY)
  return { active: recent.length > 0, sedarim: new Set(recent.flatMap((c) => c.seder ?? [])) }
}

/**
 * Those who may suit `me`, the likeliest first. Mostly by shared chavrutas, where one who learned with few says more than
 * one who learned with everybody; then by what both are used to (an older one, a younger one, an equal), the seder, and
 * a near machzor. A pair that nobody has confirmed counts for nothing, but its two are not suggested to each other.
 */
export function suggestFor(data: Snapshot, me: string, year: number): Suggestion[] {
  const graph = buildGraph({ ...data, chavrutot: data.chavrutot.filter((c) => !c.unverified) })
  const person = graph.people.get(me)
  if (!person || person.isRabbi || !degree(graph, me)) return []
  const already = new Set([me, ...buildGraph(data).adjacency.get(me)!.keys()])
  const mine = kinds(graph, me)
  const now = lately(graph, me, year).sedarim
  const share = (of: Map<Kind, number>, kind: Kind | null) => (kind ? (of.get(kind) ?? 0) / Math.max(1, [...of.values()].reduce((a, b) => a + b, 0)) : 0)

  const found: { score: number; suggestion: Suggestion }[] = []
  for (const of of data.people) {
    if (already.has(of.id) || of.isRabbi) continue
    const his = lately(graph, of.id, year)
    if (!his.active) continue
    const shared = [...graph.adjacency.get(me)!.keys()].filter((id) => graph.adjacency.get(id)!.has(of.id))
      .map((id) => graph.people.get(id)!).sort((a, b) => degree(graph, a.id) - degree(graph, b.id) || compareNames(a, b))
    if (!shared.length) continue // without one it would be a guess by the machzor alone
    const kind = relation(person, of, [])
    const theirs = kinds(graph, of.id)
    const n = kind ? mine.get(kind) ?? 0 : 0
    const back = kind && reversed[kind]
    const sedarim = SEDARIM.filter((s) => now.has(s) && his.sedarim.has(s))
    const gap = person.machzor === null || of.machzor === null ? null : Math.abs(person.machzor - of.machzor)
    const score = 2 * shared.reduce((sum, p) => sum + 1 / Math.log2(1 + degree(graph, p.id)), 0)
      + share(mine, kind) + share(theirs, back) + (sedarim.length ? 0.5 : 0) + (gap === null ? 0 : 1 / (1 + gap))
    found.push({ score, suggestion: { of, shared, habit: kind && n ? { kind, n } : null, mutual: !!back && theirs.has(back), sedarim } })
  }
  return found.sort((a, b) => b.score - a.score || compareNames(a.suggestion.of, b.suggestion.of)).slice(0, SHOWN).map((x) => x.suggestion)
}
