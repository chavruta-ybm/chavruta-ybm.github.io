import { buildGraph, type Graph } from './graph'
import { compareNames } from './search'
import { lately } from './suggest'
import type { Person, Snapshot } from './types'

/** Two always learned together, and that is a pair. */
const LEAST = 3

type Friends = Map<string, Set<string>>
const friendsOf = (graph: Graph): Friends => new Map([...graph.adjacency].map(([id, partners]) => [id, new Set(partners.keys())]))

/** All the cliques of the largest size, none when it is less than `least`. */
function largest(friends: Friends, least: number): string[][] {
  let size = least
  let found: string[][] = []
  // Bron and Kerbosch: `group` all know each other, `may` can still join it, and `done` could too but were tried already.
  const grow = (group: string[], may: Set<string>, done: Set<string>) => {
    if (group.length + may.size < size) return
    if (!may.size) {
      if (done.size) return
      if (group.length > size) { size = group.length; found = [] }
      found.push(group)
      return
    }
    // Whoever is not joined because he knows `pivot` is reached through him, so only the others are tried here.
    const known = (id: string) => [...may].filter((other) => friends.get(id)!.has(other)).length
    const pivot = [...may, ...done].reduce((best, id) => (known(id) > known(best) ? id : best))
    for (const id of [...may].filter((other) => !friends.get(pivot)!.has(other))) {
      const his = friends.get(id)!
      grow([...group, id], new Set([...may].filter((x) => his.has(x))), new Set([...done].filter((x) => his.has(x))))
      may.delete(id)
      done.add(id)
    }
  }
  // Each one with those who come after him, the ones with the fewest chavrutas first, so that no start is large.
  const order = [...friends.keys()].filter((id) => friends.get(id)!.size >= least - 1).sort((a, b) => friends.get(a)!.size - friends.get(b)!.size)
  const place = new Map(order.map((id, i) => [id, i]))
  for (const [i, id] of order.entries()) {
    const his = [...friends.get(id)!].filter((x) => place.has(x))
    grow([id], new Set(his.filter((x) => place.get(x)! > i)), new Set(his.filter((x) => place.get(x)! < i)))
  }
  return found
}

/** The largest groups in which every two learned together: all that are of the largest size, each by the names. None when no three did. */
export function largestCliques(graph: Graph): Person[][] {
  return largest(friendsOf(graph), LEAST).map((ids) => ids.map((id) => graph.people.get(id)!).sort(compareNames)).sort((a, b) => compareNames(a[0]!, b[0]!))
}

/** Two who never learned together, and with whom they would then be a clique. */
export interface CliqueIdea {
  pair: [Person, Person]
  others: Person[]
  /** Of the whole clique, the two included. */
  size: number
}

/**
 * Every chavruta that would make a clique by itself, the largest first; of those that are level, the nearest machzorim. `data` is what
 * counts, and `known` are all the pairs there are, so that two whose chavruta is only in doubt are not told to begin. Only
 * those who learned in the last years, and no rabbi, as in the other ideas for a chavruta.
 */
export function cliqueIdeas(data: Snapshot, known: Snapshot, year: number): CliqueIdea[] {
  const graph = buildGraph(data)
  const friends = friendsOf(graph)
  const already = friendsOf(buildGraph(known))
  const could = data.people.filter((p) => !p.isRabbi && lately(graph, p.id, year).active)
  const found: CliqueIdea[] = []
  for (const [i, a] of could.entries()) {
    const his = friends.get(a.id)!
    for (const b of could.slice(i + 1)) {
      if (already.get(a.id)!.has(b.id)) continue
      const both = new Set([...his].filter((id) => friends.get(b.id)!.has(id)))
      if (!both.size) continue
      const among: Friends = new Map([...both].map((id) => [id, new Set([...friends.get(id)!].filter((x) => both.has(x)))]))
      const others = largest(among, 1)[0]!.map((id) => graph.people.get(id)!).sort(compareNames)
      found.push({ pair: [a, b].sort(compareNames) as [Person, Person], others, size: others.length + 2 })
    }
  }
  const gap = ({ pair: [a, b] }: CliqueIdea) => (a.machzor === null || b.machzor === null ? Infinity : Math.abs(a.machzor - b.machzor))
  return found.sort((x, y) => y.size - x.size || (gap(x) === gap(y) ? 0 : gap(x) - gap(y)) || compareNames(x.pair[0], y.pair[0]) || compareNames(x.pair[1], y.pair[1]))
}
