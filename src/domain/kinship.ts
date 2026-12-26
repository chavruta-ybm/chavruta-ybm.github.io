import type { Graph } from './graph'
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
 * `other`: another son of the father, who is no relative himself.
 */
interface Place { kin: Kin; below: Person | null; above: readonly Person[]; other?: boolean }

const kinAt = (place: Place | undefined): Kin | undefined => (place?.other ? undefined : place?.kin)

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
 *   fathers of one son. Otherwise the second is no relative, nor are his sons, but
 *   another father of his, of the first one's machzor: the father's brother, to whom the first is a nephew.
 */
function nextPlace(from: Place | undefined, graph: Graph, a: string, b: string): Place | undefined {
  if (!from) return undefined
  const { kin: [up, down], below, above } = from
  const [person, other] = [graph.people.get(a)!, graph.people.get(b)!]
  switch (familyStep(person, other, graph.adjacency.get(a)!.get(b)!)) {
    case 'equal':
      return down === 0 ? { kin: [up + 1, 1], below, above: [] } : from
    case 'younger':
      return { kin: [up, down + 1], below, above: [...above, person], other: from.other || (below !== null && down === 0 && !sameLevel(below, other)) }
    case 'older': {
      if (down === 0) return { kin: [up + 1, 0], below: person, above }
      const father = above[above.length - 1]
      if (!father) return { kin: [up, 0], below: person, above } // a brother's father
      if (!sameLevel(father, other)) return undefined
      return { kin: down === 1 ? [up + 1, 1] : [up, down - 1], below, above: above.slice(0, -1), other: down > 1 && from.other } // as a brother of the father we came through
    }
    default:
      return undefined
  }
}

/**
 * Of the names that chains as short give, the lowest here is said: the fewest generations. It is the
 * same one from both sides. With marked equals one chain may make `other` a father of `person` and
 * another a son: then the older is the one above, and of equals whoever has the lower id, so that never both are.
 */
export function kinRank([up, down]: Kin, person: Person, other: Person): number {
  const step = familyStep(person, other, [])
  const above = step === 'older' || (step !== 'younger' && other.id < person.id)
  return (up + down) * 20 + Math.abs(up - down) * 2 + (up !== down && up > down !== above ? 1 : 0)
}

const MOST_PLACES = 300

/**
 * What everyone connected to `center` is to him, of those who have a name. By every chain that is as short: one of them may
 * give a name where another gives none.
 */
export function kinOf(graph: Graph, center: string, hasName: (kin: Kin) => boolean): Map<string, Kin> {
  const found = new Map([[center, { depth: 0, places: new Map([['', start]]) }]])
  const queue = [center]
  const level = (p: Person | null) => p && `${p.machzor}${p.isRabbi ? 'r' : ''}`
  for (const id of queue) {
    const { depth, places } = found.get(id)!
    for (const other of graph.adjacency.get(id)?.keys() ?? []) {
      if (!found.has(other)) {
        found.set(other, { depth: depth + 1, places: new Map() })
        queue.push(other)
      }
      const next = found.get(other)!
      if (next.depth !== depth + 1) continue
      for (const from of places.values()) {
        const place = nextPlace(from, graph, id, other)
        if (!place || place.kin[0] > 4 || next.places.size >= MOST_PLACES) continue // higher than that no one has a name again
        const key = [place.kin, place.other, level(place.below), ...place.above.map(level)].join('|') // two that go on alike are one
        if (!next.places.has(key)) next.places.set(key, place)
      }
    }
  }
  found.delete(center)
  const kin = new Map<string, Kin>()
  for (const [id, { places }] of found) {
    const named = [...places.values()].map(kinAt).filter((k) => k !== undefined).filter(hasName)
    const rank = (k: Kin) => kinRank(k, graph.people.get(center)!, graph.people.get(id)!)
    if (named.length) kin.set(id, named.sort((a, b) => rank(a) - rank(b))[0]!)
  }
  return kin
}

/** What the last one in a chain of chavrutas is to the first. */
export function kinAlong(path: string[], graph: Graph): Kin | undefined {
  return kinAt(path.slice(1).reduce<Place | undefined>((place, id, i) => nextPlace(place, graph, path[i]!, id), start))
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
