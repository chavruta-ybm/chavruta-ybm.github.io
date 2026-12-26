import { degree, type Graph } from './graph'
import { compareNames } from './search'
import { yearsTogether } from './statistics'
import type { Person } from './types'

/** People who learned much with one another and little with others. */
export interface Group {
  /** Who has the most chavrutas inside it first. The group is called by him. */
  people: Person[]
  /** Chavrutas between two of them. */
  pairs: number
  /** The lowest and the highest machzor in it, without rabbis. */
  machzorim: [number, number] | null
}
/** Someone with chavrutas in several groups. */
export interface Bridge { of: Person; groups: Group[] }
export interface Groups {
  /** The largest first. */
  groups: Group[]
  /** Who has chavrutas in three groups or more, his own included: those with the most first. */
  bridges: Bridge[]
  /** Of all the pairs, those whose two are in one group: from 0 to 1. */
  inside: number
}

/** Fewer than this is just a few chavrutas, and not a group. */
export const SMALLEST = 4
const BRIDGES = 5

type Links = Map<number, number>[] // for each place, to whom and how much

/**
 * One round of the Louvain method: everyone goes to the group of a neighbour as long as it makes the links inside
 * groups more than chance would give ("modularity"). Always in the same order, so the same tree gives the same groups.
 */
function gather(links: Links): number[] {
  const weight = links.map((to) => [...to.values()].reduce((a, b) => a + b, 0))
  const all = weight.reduce((a, b) => a + b, 0)
  const group = links.map((_, i) => i)
  const total = [...weight]
  for (let moved = true, rounds = 0; moved && rounds < 50; rounds++) {
    moved = false
    links.forEach((to, i) => {
      const mine = group[i]!
      const into = new Map<number, number>([[mine, 0]])
      for (const [j, w] of to) if (j !== i) into.set(group[j]!, (into.get(group[j]!) ?? 0) + w)
      total[mine]! -= weight[i]!
      const gain = (g: number) => into.get(g)! - (total[g]! * weight[i]!) / all
      let best = mine
      for (const g of into.keys()) if (gain(g) > gain(best) + 1e-9) best = g
      total[best]! += weight[i]!
      if (best !== mine) { group[i] = best; moved = true }
    })
  }
  const names = new Map<number, number>()
  return group.map((g) => names.get(g) ?? names.set(g, names.size).get(g)!)
}

/** Which group each is in. A chavruta of more years counts for more, but not by much. */
function divide(graph: Graph, ids: string[]): number[] {
  const place = new Map(ids.map((id, i) => [id, i]))
  let links: Links = ids.map((id) => new Map([...graph.adjacency.get(id)!].map(([other, periods]) => [place.get(other)!, 1 + Math.log2(Math.max(1, yearsTogether(periods).size))])))
  let group = ids.map((_, i) => i)
  for (;;) {
    const next = gather(links)
    const count = Math.max(-1, ...next) + 1
    group = group.map((g) => next[g]!)
    if (count === links.length) return group
    const joined: Links = Array.from({ length: count }, () => new Map())
    links.forEach((to, i) => { for (const [j, w] of to) joined[next[i]!]!.set(next[j]!, (joined[next[i]!]!.get(next[j]!) ?? 0) + w) })
    links = joined
  }
}

export function groupsOf(graph: Graph): Groups {
  const ids = [...graph.people.keys()].filter((id) => degree(graph, id) > 0).sort()
  const divided = divide(graph, ids)
  const wanted = new Map(ids.map((id, i) => [id, divided[i]!]))
  // The method may leave in one group people whom only someone who moved on had connected: there, each part is a group.
  const part = new Map<string, string>()
  for (const id of ids) {
    if (part.has(id)) continue
    const reached = new Set([id]) // also the queue
    for (const at of reached) for (const other of graph.adjacency.get(at)!.keys()) if (wanted.get(other) === wanted.get(id)) reached.add(other)
    for (const other of reached) part.set(other, id)
  }
  const members = new Map<string, string[]>()
  for (const id of ids) members.set(part.get(id)!, [...(members.get(part.get(id)!) ?? []), id])

  let within = 0
  let pairs = 0
  const byName = new Map<string, Group>()
  for (const [name, list] of members) {
    const inside = new Map(list.map((id) => [id, [...graph.adjacency.get(id)!.keys()].filter((o) => part.get(o) === name).length]))
    const own = [...inside.values()].reduce((a, b) => a + b, 0) / 2
    pairs += list.reduce((n, id) => n + degree(graph, id), 0) / 2
    if (list.length < SMALLEST) continue
    within += own
    const people = list.map((id) => graph.people.get(id)!).sort((a, b) => inside.get(b.id)! - inside.get(a.id)! || compareNames(a, b))
    const machzorim = people.flatMap((p) => (p.isRabbi || p.machzor === null ? [] : [p.machzor]))
    byName.set(name, { people, pairs: own, machzorim: machzorim.length ? [Math.min(...machzorim), Math.max(...machzorim)] : null })
  }
  const bridges = ids.flatMap((id): Bridge[] => {
    const touched = new Set([id, ...graph.adjacency.get(id)!.keys()].flatMap((o) => byName.get(part.get(o)!) ?? []))
    return touched.size > 2 ? [{ of: graph.people.get(id)!, groups: [...touched] }] : []
  })
  return {
    groups: [...byName.values()].sort((a, b) => b.people.length - a.people.length || compareNames(a.people[0]!, b.people[0]!)),
    bridges: bridges.sort((a, b) => b.groups.length - a.groups.length || degree(graph, b.of.id) - degree(graph, a.of.id) || compareNames(a.of, b.of)).slice(0, BRIDGES),
    inside: pairs ? within / pairs : 0,
  }
}
