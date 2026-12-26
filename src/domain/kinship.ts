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
 * On the way along a chain. `below` is who the last step up was from: the son through whom his
 * father is reached. `above` is who the steps down were from, the
 * last one last: the fathers through whom their sons are reached. A brother's father is not in it.
 */
interface Place { kin: Kin; below: Person | null; above: readonly Person[] }

const start: Place = { kin: [0, 0], below: null, above: [] }

/** As `relation`, but a rabbi is a father to a student also when their machzorim do not say so. Only the mark on the pair makes them equals. */
function familyStep(person: Person, other: Person, periods: Chavruta[]): 'older' | 'younger' | 'equal' | null {
  const step = relation(person, other, periods)
  if (person.isRabbi === other.isRabbi || step === 'older' || step === 'younger' || periods.some((c) => c.sameShiur)) return step
  return other.isRabbi ? 'older' : 'younger'
}

const sameLevel = (a: Person, b: Person) => familyStep(a, b, []) === 'equal'

/**
 * One more link of a chain. An older chavruta is a father, a younger one a son and an equal a
 * brother. What follows from that:
 * - A brother's brother, father and son are a brother, the father and a nephew, and so on up and down.
 * - Two sons of one father are brothers only if they are of the same machzor, and so are two
 *   fathers of one son. Otherwise the second is no relative, nor is whoever comes after him.
 */
function nextPlace(from: Place | undefined, graph: Graph, a: string, b: string): Place | undefined {
  if (!from) return undefined
  const { kin: [up, down], below, above } = from
  const [person, other] = [graph.people.get(a)!, graph.people.get(b)!]
  switch (familyStep(person, other, graph.adjacency.get(a)!.get(b)!)) {
    case 'equal':
      return down === 0 ? { kin: [up + 1, 1], below, above: [] } : from
    case 'younger':
      if (below && down === 0 && !sameLevel(below, other)) return undefined
      return { kin: [up, down + 1], below, above: [...above, person] }
    case 'older': {
      if (down === 0) return { kin: [up + 1, 0], below: person, above }
      const father = above[above.length - 1]
      if (!father) return { kin: [up, 0], below: person, above } // a brother's father
      if (!sameLevel(father, other)) return undefined
      return { kin: down === 1 ? [up + 1, 1] : [up, down - 1], below, above: above.slice(0, -1) } // as a brother of the father we came through
    }
    default:
      return undefined
  }
}

/** What everyone in the tree is to whoever is in the middle, along the lines of the tree. */
export function kinOf(tree: Tree, graph: Graph): Map<string, Kin> {
  const places = new Map([[tree.root.id, start]])
  for (const { id, parent } of tree.nodes.values()) { // parents come before their children
    const place = parent ? nextPlace(places.get(parent), graph, parent, id) : undefined
    if (place) places.set(id, place)
  }
  places.delete(tree.root.id)
  return new Map([...places].map(([id, { kin }]) => [id, kin]))
}

/** What the last one in a chain of chavrutas is to the first. */
export function kinAlong(path: string[], graph: Graph): Kin | undefined {
  return path.slice(1).reduce<Place | undefined>((place, id, i) => nextPlace(place, graph, path[i]!, id), start)?.kin
}

/**
 * A chain in the fewest names, the nearest first: uncle, grandfather, brother is a brother of the
 * grandfather of the uncle. Of two that are as short, the one with the longer first name. Null is
 * two with a missing machzor between them: only that they learned together.
 */
export function kinSteps(path: string[], graph: Graph, hasName: (kin: Kin) => boolean): (Kin | null)[] {
  const best: ((Kin | null)[] | null)[] = path.map(() => null) // from each place in the chain to its end
  best[path.length - 1] = []
  for (let from = path.length - 2; from >= 0; from--) {
    for (let to = path.length - 1; to > from; to--) {
      const rest = best[to]
      const kin = kinAlong(path.slice(from, to + 1), graph) ?? null
      if (!rest || (kin ? !hasName(kin) : to > from + 1)) continue // one link has no kin only when it is not known
      if (rest.length + 1 < (best[from]?.length ?? Infinity)) best[from] = [kin, ...rest]
    }
  }
  return best[0]!
}

/** Whether a name after another needs "another": a son of my father who is not I, or a father of my son. */
export function isAnother(kin: Kin | null, before: Kin | null | undefined): boolean {
  if (!kin || !before) return false
  if (kin[1] === 0) return before[1] > 0
  return kin[0] === 0 && before[1] === 0 && kin[1] <= before[0]
}
