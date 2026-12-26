import type { Graph } from './graph'
import { relation } from './kinship'
import { compareNames } from './search'
import { top, type Ranked } from './statistics'
import type { Person } from './types'

/** Two who learned together, by their machzorim: how far apart, and how many such pairs. */
export interface Generations {
  /** Pairs by the machzorim between them. The last one is that many or more. */
  gaps: Ranked<number>[]
  /** For each machzor, the oldest first: with which machzorim its people learned, the most pairs first. */
  machzorim: Map<number, Ranked<number>[]>
  /** Who learned with people of the most machzorim, his own included. */
  variety: Ranked<Person>[]
  /** Who learned with the most people younger than he is. */
  mentors: Ranked<Person>[]
  /** The most people of whom each learned with a younger one, the next. The oldest first. */
  dynasty: Person[]
}

export const LAST_GAP = 5

type Chains = Map<string, { n: number; next: string | null }>

/** A rabbi is above everyone, whatever his machzor. */
const counts = (p: Person): p is Person & { machzor: number } => !p.isRabbi && p.machzor !== null

function stepsOf(graph: Graph): { older: Map<string, string[]>; younger: Map<string, string[]>; order: Person[] } {
  const order = [...graph.people.values()].filter(counts).filter((p) => graph.adjacency.get(p.id)?.size)
    .sort((a, b) => a.machzor - b.machzor || compareNames(a, b) || (a.id < b.id ? -1 : 1))
  const [older, younger] = [new Map<string, string[]>(), new Map<string, string[]>()]
  const place = new Map(order.map((p, i) => [p.id, i]))
  for (const p of order) {
    const others = [...graph.adjacency.get(p.id)!].filter(([id]) => place.has(id)).sort(([a], [b]) => place.get(a)! - place.get(b)!)
    const are = (what: 'older' | 'younger') => others.filter(([id, periods]) => relation(p, graph.people.get(id)!, periods) === what).map(([id]) => id)
    older.set(p.id, are('older'))
    younger.set(p.id, are('younger'))
  }
  return { older, younger, order }
}

/** The longest way on from each. Those it goes to have to come before it in `order`. */
function chains(order: Person[], to: Map<string, string[]>): Chains {
  const found: Chains = new Map()
  for (const { id } of order) {
    let best: { n: number; next: string | null } = { n: 1, next: null }
    for (const next of to.get(id)!) if (found.get(next)!.n + 1 > best.n) best = { n: found.get(next)!.n + 1, next }
    found.set(id, best)
  }
  return found
}

/** The longest dynasty there is, or the longest that goes through one person. Empty when nobody is above or below. */
export function dynastyOf(graph: Graph, through?: string): Person[] {
  const { older, younger, order } = stepsOf(graph)
  const [up, down] = [chains(order, older), chains([...order].reverse(), younger)]
  const start = through === undefined ? order.reduce<Person | null>((best, p) => (!best || down.get(p.id)!.n > down.get(best.id)!.n ? p : best), null)?.id : through
  if (!start || !down.has(start)) return []
  const walk = (ways: Chains) => {
    const ids: string[] = []
    for (let id = ways.get(start)!.next; id; id = ways.get(id)!.next) ids.push(id)
    return ids
  }
  const ids = [...walk(up).reverse(), start, ...walk(down)]
  return ids.length > 1 ? ids.map((id) => graph.people.get(id)!) : []
}

export function generations(graph: Graph): Generations {
  const gaps = new Map<number, number>()
  const machzorim = new Map<number, Map<number, number>>()
  const { younger, order: people } = stepsOf(graph)
  const add = <T>(to: Map<T, number>, key: T) => to.set(key, (to.get(key) ?? 0) + 1)
  for (const [a, others] of graph.adjacency)
    for (const b of others.keys()) {
      const [p, q] = [graph.people.get(a)!, graph.people.get(b)!]
      if (a > b || !counts(p) || !counts(q)) continue
      add(gaps, Math.min(LAST_GAP, Math.abs(p.machzor - q.machzor)))
      for (const [one, other] of p.machzor === q.machzor ? [[p.machzor, q.machzor]] as const : [[p.machzor, q.machzor], [q.machzor, p.machzor]] as const) {
        if (!machzorim.has(one)) machzorim.set(one, new Map())
        add(machzorim.get(one)!, other)
      }
    }
  return {
    gaps: gaps.size ? Array.from({ length: LAST_GAP + 1 }, (_, n) => ({ of: n, n: gaps.get(n) ?? 0 })) : [],
    machzorim: new Map([...machzorim].sort(([a], [b]) => a - b).map(([one, others]) => [one, [...others].map(([of, n]) => ({ of, n })).sort((a, b) => b.n - a.n || a.of - b.of)])),
    variety: top(people.map((p) => ({ of: p, n: new Set([...graph.adjacency.get(p.id)!.keys()].map((id) => graph.people.get(id)!).filter(counts).map((o) => o.machzor)).size })).filter((r) => r.n > 1), compareNames),
    mentors: top(people.map((p) => ({ of: p, n: younger.get(p.id)!.length })).filter((r) => r.n > 0), compareNames),
    dynasty: dynastyOf(graph),
  }
}
