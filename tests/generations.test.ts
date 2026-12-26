import { describe, expect, test } from 'vitest'
import { buildGraph } from '../src/domain/graph'
import { dynastyOf, generations } from '../src/domain/generations'
import { suggestFor } from '../src/domain/suggest'
import type { Chavruta, Person, Snapshot } from '../src/domain/types'

const person = (id: string, machzor: number | null = 40, isRabbi = false): Person => ({ id, firstName: id, lastName: '', isRabbi, machzor, createdBy: null })
const row = (a: string, b: string, more: Partial<Chavruta> = {}): Chavruta => ({
  id: `${a}-${b}`, personA: a < b ? a : b, personB: a < b ? b : a, fromYear: 5786, toYear: 5787, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null, ...more,
})
const ids = (people: Person[]) => people.map((p) => p.id).sort()

describe('generations and machzorim', () => {
  const people = [person('a', 40), person('b', 41), person('c', 43), person('d', 44), person('e', 43), person('f', 50), person('g', 41), person('rav', 1, true), person('none', null), person('lone', 30), person('twin', 40)]
  const chavrutot = [row('a', 'b'), row('b', 'c'), row('c', 'd'), row('b', 'e'), row('a', 'f'), row('a', 'g'), row('rav', 'd'), row('none', 'a'), row('g', 'e', { sameShiur: true }), row('a', 'twin'), row('a', 'b', { id: 'again', seder: 'evening' })]
  const graph = buildGraph({ people, chavrutot })
  const g = generations(graph)

  test('the longest dynasty goes from the oldest down, each a father of the next, with no rabbi and no equals', () => {
    expect(g.dynasty.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(dynastyOf(graph, 'f').map((p) => p.id)).toEqual(['a', 'f'])
    expect(dynastyOf(graph, 'e').map((p) => p.id)).toEqual(['a', 'b', 'e'])
    expect(dynastyOf(graph, 'c').map((p) => p.id)).toEqual(['a', 'b', 'c', 'd'])
    expect([dynastyOf(graph, 'rav'), dynastyOf(graph, 'none'), dynastyOf(graph, 'lone'), dynastyOf(graph, 'twin'), dynastyOf(graph, 'gone')]).toEqual([[], [], [], [], []])
  })
  test('the machzorim between the two, each pair once', () => {
    expect(g.gaps).toEqual([{ of: 0, n: 1 }, { of: 1, n: 3 }, { of: 2, n: 3 }, { of: 3, n: 0 }, { of: 4, n: 0 }, { of: 5, n: 1 }])
  })
  test('with whom each machzor learned: a pair of one machzor is counted once', () => {
    expect([...g.machzorim.keys()]).toEqual([40, 41, 43, 44, 50])
    expect(g.machzorim.get(40)).toEqual([{ of: 41, n: 2 }, { of: 40, n: 1 }, { of: 50, n: 1 }])
    expect(g.machzorim.get(43)).toEqual([{ of: 41, n: 3 }, { of: 44, n: 1 }])
  })
  test('who learned with the most machzorim, and with the most who are younger', () => {
    expect(g.variety.map((r) => [r.of.id, r.n]).slice(0, 2)).toEqual([['a', 3], ['b', 2]])
    expect(g.mentors.map((r) => [r.of.id, r.n])).toEqual([['a', 3], ['b', 2], ['c', 1]])
  })
  test('nothing recorded', () => expect(generations(buildGraph({ people, chavrutot: [] }))).toEqual({ gaps: [], machzorim: new Map(), variety: [], mentors: [], dynasty: [] }))
  test('in any web the dynasty is a true one, and a large one is quick', () => {
    let seed = 5
    const rnd = (n: number) => Math.floor((seed = (seed * 48271) % 2147483647) / 65536) % n
    const many = Array.from({ length: 1200 }, (_, i) => person(`p${i}`, 30 + rnd(21)))
    const links = new Map(Array.from({ length: 2400 }, () => [rnd(1200), rnd(1200)].sort((x, y) => x - y)).filter(([x, y]) => x !== y).map(([x, y]) => [`${x}-${y}`, row(`p${x}`, `p${y}`)]))
    const web = buildGraph({ people: many, chavrutot: [...links.values()] })
    const start = performance.now()
    const { dynasty } = generations(web)
    expect(performance.now() - start).toBeLessThan(2000)
    dynasty.slice(1).forEach((p, i) => {
      expect(p.machzor!).toBeGreaterThan(dynasty[i]!.machzor!)
      expect(web.adjacency.get(p.id)!.has(dynasty[i]!.id)).toBe(true)
    })
    expect(Math.max(...many.slice(0, 20).map((p) => dynastyOf(web, p.id).length))).toBeLessThanOrEqual(dynasty.length)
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
