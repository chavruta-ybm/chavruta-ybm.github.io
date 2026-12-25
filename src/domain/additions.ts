import { orderedPair } from './graph'
import { normalize } from './search'
import type { Chavruta, Person, Snapshot } from './types'

/**
 * What a list from elsewhere (the yeshiva's student portal) adds to the tree. Nothing that is already
 * there changes. Someone is recognised by id, or by name when the machzor does not contradict it.
 * A chavruta is skipped when the same two already have one in those years and that seder, or in those
 * years with no seder recorded.
 */
export function onlyNew(existing: Snapshot, list: Snapshot): Snapshot {
  const name = (p: Person) => normalize(`${p.firstName} ${p.lastName}`)
  const byId = new Map(existing.people.map((p) => [p.id, p]))
  const byName = new Map<string, Person[]>()
  for (const p of existing.people) byName.set(name(p), [...(byName.get(name(p)) ?? []), p])

  const listed = new Set(list.people.map((p) => p.id))
  const idInTree = new Map<string, string>()
  const people: Person[] = []
  for (const p of list.people) {
    // A namesake with their own row in the list is somebody else.
    const namesakes = (byName.get(name(p)) ?? []).filter((q) => !listed.has(q.id))
    const known = byId.get(p.id)
      ?? namesakes.find((q) => q.machzor === p.machzor)
      ?? namesakes.find((q) => q.machzor === null || p.machzor === null)
    idInTree.set(p.id, known?.id ?? p.id)
    if (!known) people.push(p)
  }

  const sameYears = (a: Chavruta, b: Chavruta) =>
    a.fromYear === null || b.fromYear === null ? a.fromYear === b.fromYear : a.fromYear <= b.toYear! && b.fromYear <= a.toYear!
  const chavrutot: Chavruta[] = []
  for (const c of list.chavrutot) {
    const [personA, personB] = orderedPair(idInTree.get(c.personA)!, idInTree.get(c.personB)!)
    if (personA === personB) continue
    const together = [...existing.chavrutot, ...chavrutot].filter((e) => e.personA === personA && e.personB === personB)
    if (together.some((e) => e.id === c.id || (sameYears(e, c) && (e.seder === c.seder || e.seder === null)))) continue
    // The same-shiur mark is about the pair, so a new row takes it from the others.
    chavrutot.push({ ...c, personA, personB, sameShiur: together[0]?.sameShiur ?? c.sameShiur })
  }
  return { people, chavrutot }
}
