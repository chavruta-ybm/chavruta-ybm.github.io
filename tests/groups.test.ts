import { describe, expect, test } from 'vitest'
import { buildGraph } from '../src/domain/graph'
import { groupsOf } from '../src/domain/groups'
import { suggestFor } from '../src/domain/suggest'
import type { Chavruta, Person, Snapshot } from '../src/domain/types'

const person = (id: string, machzor: number | null = 40, isRabbi = false): Person => ({ id, firstName: id, lastName: '', isRabbi, machzor, createdBy: null })
const row = (a: string, b: string, more: Partial<Chavruta> = {}): Chavruta => ({
  id: `${a}-${b}`, personA: a < b ? a : b, personB: a < b ? b : a, fromYear: 5786, toYear: 5787, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null, ...more,
})
/** Everyone with everyone. */
const clique = (ids: string[]) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => row(a, b)))
const ids = (people: Person[]) => people.map((p) => p.id).sort()

describe('groups of chavrutas', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((x) => [1, 2, 3, 4, 5].map((i) => x + i))
  const people = [...a!.map((id) => person(id, 40)), ...b!.map((id, i) => person(id, 41 + i)), ...c!.map((id) => person(id, null)), person('x', 44), person('rav', 1, true), person('lone')]
  const chavrutot = [...clique(a!), ...clique(b!), ...clique(c!), row('a1', 'x'), row('b1', 'x'), row('c1', 'x'), row('b2', 'rav'), row('a2', 'b3')]
  const g = groupsOf(buildGraph({ people, chavrutot }))

  test('each circle is one, and everyone is in one only', () => {
    for (const circle of [a, b, c]) expect(g.groups.filter((x) => circle!.every((id) => ids(x.people).includes(id)))).toHaveLength(1)
    expect(g.groups).toHaveLength(3)
    const all = g.groups.flatMap((x) => ids(x.people))
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain('lone')
  })
  test('what is said of each: who has the most in it, how many pairs, and the machzorim without rabbis', () => {
    const ofB = g.groups.find((x) => ids(x.people).includes('b1'))!
    expect(ids(ofB.people)).toContain('rav')
    expect(ofB.machzorim![0]).toBe(41)
    expect(g.groups.find((x) => ids(x.people).includes('c5'))!.pairs).toBeGreaterThanOrEqual(10)
    expect(g.inside).toBeGreaterThan(0.8)
    expect(g.inside).toBeLessThan(1)
  })
  test('who joins three of them', () => expect(g.bridges.map((x) => [x.of.id, x.groups.length])).toEqual([['x', 3]]))
  test('the order of the rows does not change them', () => {
    const said = (x: typeof g) => x.groups.map((y) => ids(y.people).join())
    expect(said(groupsOf(buildGraph({ people: [...people].reverse(), chavrutot: [...chavrutot].reverse() })))).toEqual(said(g))
  })
  test('a few chavrutas are no group, and an empty tree does not fail', () => {
    expect(groupsOf(buildGraph({ people, chavrutot: clique(a!.slice(0, 3)) }))).toMatchObject({ groups: [], inside: 0 })
    expect(groupsOf(buildGraph({ people, chavrutot: [] }))).toEqual({ groups: [], bridges: [], inside: 0 })
  })
  test('in any web each group is connected inside, and a large one is quick', () => {
    let seed = 5
    const rnd = (n: number) => Math.floor((seed = (seed * 48271) % 2147483647) / 65536) % n
    const start = performance.now()
    for (const size of [30, 60, 120, 1200]) {
      const many = Array.from({ length: size }, (_, i) => person(`p${i}`))
      const links = new Map(Array.from({ length: size * 2 }, () => [rnd(size), rnd(size)].sort((x, y) => x - y)).filter(([x, y]) => x !== y).map(([x, y]) => [`${x}-${y}`, row(`p${x}`, `p${y}`)]))
      const graph = buildGraph({ people: many, chavrutot: [...links.values()] })
      const said = (g: typeof graph) => groupsOf(g).groups.map((x) => ids(x.people).join()).sort()
      expect(said(buildGraph({ people: [...many].reverse(), chavrutot: [...links.values()].reverse() }))).toEqual(said(graph))
      for (const { people: group } of groupsOf(graph).groups) {
        const inside = new Set(group.map((p) => p.id))
        const reached = new Set([group[0]!.id])
        for (const id of reached) for (const o of graph.adjacency.get(id)!.keys()) if (inside.has(o)) reached.add(o)
        expect(reached.size).toBe(inside.size)
      }
    }
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('ideas for a chavruta', () => {
  const people = [person('me', 40), person('p', 40), person('q', 38), person('hub', 40), person('good', 40), person('far', 40), person('old', 40), person('ravA', 1, true), person('doubt', 40),
    person('elder', 38), ...Array.from({ length: 12 }, (_, i) => person(`h${i}`, 60))]
  const base: Snapshot = { people, chavrutot: [
    row('me', 'p', { seder: 'morning' }), row('me', 'q'), row('me', 'hub'), row('p', 'good', { seder: 'morning' }), row('q', 'good'), row('q', 'elder'),
    row('p', 'ravA'), row('p', 'old', { fromYear: 5780, toYear: 5781 }), row('p', 'doubt'), row('me', 'doubt', { unverified: true }), row('good', 'far'),
    ...Array.from({ length: 12 }, (_, i) => row('hub', `h${i}`)),
  ] }
  const found = suggestFor(base, 'me', 5787)
  test('two shared chavrutas before one, and one who learned with few before one who learned with all', () => {
    expect(found[0]!.of.id).toBe('good')
    expect(found[1]!.of.id).toBe('elder')
    expect(found).toHaveLength(5)
  })
  test('and why', () => {
    expect(found[0]).toMatchObject({ habit: { kind: 'equal', n: 2 }, mutual: true, sedarim: ['morning'] })
    expect(ids(found[0]!.shared)).toEqual(['p', 'q'])
    expect(found[1]).toMatchObject({ habit: { kind: 'older', n: 1 }, mutual: false, sedarim: [] })
  })
  test('never himself, a partner, a rabbi, one of long ago, one with no shared chavruta, or one with whom a pair waits to be confirmed', () => {
    const few = suggestFor({ ...base, people: people.filter((p) => !p.id.startsWith('h')) }, 'me', 5787).map((s) => s.of.id)
    expect(few.sort()).toEqual(['elder', 'good'])
  })
  test('a pair that nobody confirmed is no reason', () => {
    const data = { ...base, chavrutot: base.chavrutot.map((c) => (c.personA === 'elder' || c.personB === 'elder' ? { ...c, unverified: true } : c)) }
    expect(suggestFor(data, 'me', 5787).map((s) => s.of.id)).not.toContain('elder')
  })
  test('nothing for a rabbi, for one with no chavruta, or for one who is not there', () => {
    expect([suggestFor(base, 'ravA', 5787), suggestFor({ ...base, people: [...people, person('new')] }, 'new', 5787), suggestFor(base, 'gone', 5787)]).toEqual([[], [], []])
  })
})
