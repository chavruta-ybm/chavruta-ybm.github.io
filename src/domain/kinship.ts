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
 * An older chavruta is a father, a younger one a son and an equal a brother, and so on along the
 * lines of the tree. Only up and then down: a son's other father is no relative, nor is whoever
 * comes after someone who is not one.
 */
export function kinOf(tree: Tree, graph: Graph): Map<string, Kin> {
  const kin = new Map<string, Kin>([[tree.root.id, [0, 0]]])
  for (const { id, parent } of tree.nodes.values()) { // parents come before their children
    const from = parent && kin.get(parent)
    if (!parent || !from) continue
    const [up, down] = from
    const step = relation(graph.people.get(parent)!, graph.people.get(id)!, graph.adjacency.get(parent)!.get(id)!)
    if (step === 'younger') kin.set(id, [up, down + 1])
    else if (step && down === 0) kin.set(id, [up + 1, step === 'equal' ? 1 : 0])
  }
  kin.delete(tree.root.id)
  return kin
}
