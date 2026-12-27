import { describe, expect, test } from 'vitest'
import { askQuestion, levelAfter, machzorimBetween, TOP_LEVEL } from '../src/domain/game'
import { buildGraph } from '../src/domain/graph'
import type { Chavruta, Person } from '../src/domain/types'

const person = (id: string, machzor: number | null = 40, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: '', isRabbi: false, machzor, createdBy: null, ...more })
const row = (a: string, b: string, more: Partial<Chavruta> = {}): Chavruta => ({
  id: `${a}-${b}`, personA: a < b ? a : b, personB: a < b ? b : a, fromYear: 5786, toYear: 5787, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null, ...more,
})
/** The same numbers in every run. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const none = new Set<string>()

describe('guess the chavruta', () => {
  test('one of the three is his chavruta for certain, and the others are not known to be, also not in doubt', () => {
    const people = [...Array(20)].map((_, i) => person(`p${i}`, 40 + (i % 5)))
    people.push(person('rav', 1, { isRabbi: true }), person('lone'), person('doubted'), person('me'))
    const chavrutot = [...Array(19)].map((_, i) => row(`p${i}`, `p${i + 1}`))
    chavrutot.push(...[2, 5, 9].map((i) => row(`p${i}`, `p${i + 7}`, { unverified: true })), row('p1', 'doubted', { unverified: true }), row('p3', 'rav'), row('p4', 'me'),
      row('p6', 'p7', { id: 'more', fromYear: 5780, toYear: 5780, unverified: true }))
    const graph = buildGraph({ people, chavrutot })
    const places = [0, 0, 0]
    for (let seed = 1; seed <= 600; seed++) {
      const q = askQuestion(graph, 'me', none, 1 + (seed % TOP_LEVEL), dice(seed))!
      const with_ = (p: Person) => graph.adjacency.get(q.of.id)!.get(p.id)
      expect(new Set([q.of, ...q.options]).size).toBe(4)
      expect(q.options.filter(with_)).toEqual([q.answer])
      expect(q.periods).toEqual(with_(q.answer)!.filter((c) => !c.unverified))
      expect(q.periods.length).toBeGreaterThan(0)
      expect([q.of, ...q.options].filter((p) => ['rav', 'lone', 'doubted', 'me'].includes(p.id))).toEqual([])
      places[q.options.indexOf(q.answer)]!++
    }
    expect(Math.min(...places)).toBeGreaterThan(150)
  })
  // Eight in each machzor, and pairs of every distance from 0 to 9.
  const many = [...Array(20)].flatMap((_, m) => [...Array(8)].map((_, i) => person(`m${30 + m}-${i}`, 30 + m)))
  const wide = [...Array(10)].flatMap((_, gap) => [...Array(10)].map((_, i) => row(`m${30 + i}-${gap % 8}`, `m${30 + i + gap}-${(gap % 8 + 1) % 8}`, { id: `${gap}-${i}` })))
  const graph = buildGraph({ people: many, chavrutot: wide })
  const between = (level: number, seeds = 200) => [...Array(seeds)].map((_, i) => askQuestion(graph, null, none, level, dice(i + 1))!)

  test('the higher the level, the more machzorim between the two', () => {
    const range = [1, 2, 3, 4, 5].map((level) => { const n = between(level).map((q) => machzorimBetween(q.of, q.answer)!); return [Math.min(...n), Math.max(...n)] })
    expect(range).toEqual([[0, 0], [1, 1], [2, 3], [4, 4], [5, 9]])
    expect([0, 2, 3, 5, 6, 12, 50].map(levelAfter)).toEqual([1, 1, 2, 2, 3, 5, 5])
  })
  test('the wrong ones hint by their machzor at first, and later do not', () => {
    const wrong = (level: number) => between(level).map((q) => q.options.filter((p) => p !== q.answer).map((p) => ({ him: machzorimBetween(p, q.of)!, answer: machzorimBetween(p, q.answer)! })))
    expect(wrong(1).flat().every((p) => p.him >= 4)).toBe(true)
    expect(wrong(2).every((two) => two.some((p) => p.him >= 4) && two.some((p) => p.answer <= 2))).toBe(true)
    expect(wrong(3).flat().every((p) => p.answer <= 2)).toBe(true)
    // Neither "the farthest" nor "the nearest" is a way to win at the top. Those who are level share the chance.
    const wins = (of: (...n: number[]) => number) => between(5).reduce((sum, q) => {
      const best = q.options.filter((p, _, all) => machzorimBetween(p, q.of) === of(...all.map((x) => machzorimBetween(x, q.of)!)))
      return sum + (best.includes(q.answer) ? 1 / best.length : 0)
    }, 0) / 200
    expect(wins(Math.min)).toBeLessThan(0.4)
    expect(wins(Math.max)).toBeLessThan(0.55)
  })
  test('no pair twice, also when its level has no more, and a pair with a missing machzor is the last', () => {
    const people = [...many, person('x', null)]
    const g = buildGraph({ people, chavrutot: [...wide, row('x', 'm30-0')] })
    const asked: string[] = []
    for (let q; (q = askQuestion(g, null, new Set(asked), 5)); ) asked.push(q.pair)
    expect(new Set(asked).size).toBe(asked.length)
    expect(asked.length).toBe([...g.adjacency.values()].reduce((n, of) => n + of.size, 0) / 2)
    expect(asked.at(-1)).toBe('m30-0/x')
  })
  test('whoever shares his name with another, also one with no chavruta, is not in it: no machzor tells them apart', () => {
    const g = buildGraph({ people: [...many, person('other', 35, { firstName: 'm30-0' })], chavrutot: wide })
    for (let seed = 1; seed <= 100; seed++) {
      const q = askQuestion(g, null, none, 1, dice(seed))!
      expect([q.of, ...q.options].every((p) => p.id !== 'm30-0' && p.id !== 'other')).toBe(true)
    }
  })
  test('no name twice, and nothing when the tree is too small', () => {
    const people = ['a', 'b', 'c', 'd'].map((id) => person(id))
    const small = buildGraph({ people, chavrutot: [row('a', 'b'), row('c', 'd')] })
    expect(askQuestion(small, null, none, 1)).not.toBeNull()
    expect(askQuestion(small, 'd', none, 1)).toBeNull() // only two are left to choose from
    expect(askQuestion(buildGraph({ people: [...people.slice(0, 3), person('d', 40, { firstName: 'b' })], chavrutot: [row('a', 'b'), row('c', 'd')] }), null, new Set(['c/d']), 1)).toBeNull()
    expect(askQuestion(buildGraph({ people, chavrutot: [row('a', 'b'), row('b', 'c'), row('a', 'c')] }), null, none, 1)).toBeNull()
    expect(askQuestion(buildGraph({ people: [], chavrutot: [] }), null, none, 1)).toBeNull()
  })
})
