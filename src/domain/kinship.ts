import type { Graph, Tree } from './graph'
import type { Chavruta, Person } from './types'

/**
 * What `other` was to `person`. Machzorim are numbered from the yeshiva's first, so the lower
 * number is the older one. Null when it is not known, because a machzor is missing.
 */
export function relation(person: Person, other: Person, periods: Chavruta[]): 'older' | 'younger' | 'equal' | null {
  if (periods.some((c) => c.sameShiur)) return 'equal'
  if (person.machzor === null || other.machzor === null) return null
  if (person.machzor === other.machzor) return 'equal'
  return other.machzor < person.machzor ? 'older' : 'younger'
}

/** Generations up from the person in the middle, and from there down. An equal is as another son of the same father. */
export type Kin = readonly [up: number, down: number]

/**
 * One more link of a chain. An older chavruta is a father, a younger one a son and an equal a
 * brother, so an equal of a son, a nephew or an uncle is one too. Only up and then down: a son's other father is no relative, nor is whoever comes
 * after someone who is not one.
 */
function nextKin(from: Kin | undefined, graph: Graph, a: string, b: string): Kin | undefined {
  if (!from) return undefined
  const [up, down] = from
  const step = relation(graph.people.get(a)!, graph.people.get(b)!, graph.adjacency.get(a)!.get(b)!)
  if (step === 'younger') return [up, down + 1]
  if (step === 'equal') return down === 0 ? [up + 1, 1] : from
  return step && down === 0 ? [up + 1, 0] : undefined
}

/** What everyone in the tree is to whoever is in the middle, along the lines of the tree. */
export function kinOf(tree: Tree, graph: Graph): Map<string, Kin> {
  const kin = new Map<string, Kin>([[tree.root.id, [0, 0]]])
  for (const { id, parent } of tree.nodes.values()) { // parents come before their children
    const found = parent ? nextKin(kin.get(parent), graph, parent, id) : undefined
    if (found) kin.set(id, found)
  }
  kin.delete(tree.root.id)
  return kin
}

/** What the last one in a chain of chavrutas is to the first. */
export function kinAlong(path: string[], graph: Graph): Kin | undefined {
  return path.slice(1).reduce<Kin | undefined>((kin, id, i) => nextKin(kin, graph, path[i]!, id), [0, 0])
}

/**
 * A chain in the fewest names, the nearest first: ['דוד', 'סבא', 'אח'] is a brother of the
 * grandfather of the uncle. Of two that are as short, the one with the longer first name.
 * Two with a missing machzor between them are `unknown` to each other: only that they learned together.
 */
export function kinNames(path: string[], graph: Graph, nameOf: (kin: Kin | undefined) => string, unknown: string): string[] {
  const best: (string[] | null)[] = path.map(() => null) // from each place in the chain to its end
  best[path.length - 1] = []
  for (let from = path.length - 2; from >= 0; from--) {
    for (let to = path.length - 1; to > from; to--) {
      const rest = best[to]
      const kin = kinAlong(path.slice(from, to + 1), graph)
      const name = rest && (nameOf(kin) || (!kin && to === from + 1 ? unknown : '')) // one link has no kin only when it is not known
      if (name && rest.length + 1 < (best[from]?.length ?? Infinity)) best[from] = [name, ...rest]
    }
  }
  return best[0] ?? []
}
