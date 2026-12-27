import { describe, expect, test } from 'vitest'
import { askQuestion } from '../src/domain/game'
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
      const q = askQuestion(graph, 'me', none, dice(seed))!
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
  test('the wrong ones are of about the machzor of the right one, and none has a name that is there already', () => {
    const people = [person('a', 40), person('b', 60), ...[...Array(30)].map((_, i) => person(`near${i}`, 59 + (i % 3))), ...[...Array(30)].map((_, i) => person(`far${i}`, 20)), person('b2', 60, { firstName: 'b' })]
    const chavrutot = [row('a', 'b'), ...['near', 'far'].flatMap((k) => [...Array(15)].map((_, i) => row(`${k}${2 * i}`, `${k}${2 * i + 1}`))), row('b2', 'far0')]
    const asked = new Set(people.map((p) => p.id).filter((id) => id !== 'a'))
    for (let seed = 1; seed <= 100; seed++) {
      const q = askQuestion(buildGraph({ people, chavrutot }), null, asked, dice(seed))!
      expect([q.of.id, q.answer.id]).toEqual(['a', 'b'])
      expect(q.options.every((p) => p.machzor! >= 59 && p.id !== 'b2')).toBe(true)
    }
  })
  test('nobody twice, and nothing when the tree is too small', () => {
    const people = ['a', 'b', 'c', 'd'].map((id) => person(id))
    const graph = buildGraph({ people, chavrutot: [row('a', 'b'), row('c', 'd')] })
    const asked = new Set<string>()
    for (let q; (q = askQuestion(graph, null, asked)); ) asked.add(q.of.id)
    expect([...asked].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(askQuestion(graph, 'd', none)).toBeNull() // only two are left to choose from
    expect(askQuestion(buildGraph({ people, chavrutot: [row('a', 'b'), row('b', 'c'), row('a', 'c')] }), null, none)).toBeNull()
    expect(askQuestion(buildGraph({ people: [], chavrutot: [] }), null, none)).toBeNull()
  })
})
