import type { Graph } from './graph'
import { compareNames } from './search'
import type { Person } from './types'

/** Two always learned together, and that is a pair. */
const LEAST = 3

/** The largest groups in which every two learned together: all that are of the largest size, each by the names. None when no three did. */
export function largestCliques(graph: Graph): Person[][] {
  const friends = new Map([...graph.adjacency].map(([id, partners]) => [id, new Set(partners.keys())]))
  let size = LEAST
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
  const order = [...friends.keys()].filter((id) => friends.get(id)!.size >= LEAST - 1).sort((a, b) => friends.get(a)!.size - friends.get(b)!.size)
  const place = new Map(order.map((id, i) => [id, i]))
  for (const [i, id] of order.entries()) {
    const his = [...friends.get(id)!].filter((x) => place.has(x))
    grow([id], new Set(his.filter((x) => place.get(x)! > i)), new Set(his.filter((x) => place.get(x)! < i)))
  }
  return found.map((ids) => ids.map((id) => graph.people.get(id)!).sort(compareNames)).sort((a, b) => compareNames(a[0]!, b[0]!))
}
