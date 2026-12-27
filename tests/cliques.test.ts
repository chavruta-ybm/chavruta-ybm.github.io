import { expect, test } from 'vitest'
import { cliqueIdeas, largestCliques } from '../src/domain/cliques'
import { buildGraph } from '../src/domain/graph'
import type { Chavruta, Person, Snapshot } from '../src/domain/types'

const dataOf = (n: number, links: [number, number][]): Snapshot => {
  const id = (i: number) => String.fromCharCode(97 + i)
  const people = [...Array(n)].map((_, i): Person => ({ id: id(i), firstName: id(i), lastName: '', isRabbi: false, machzor: null, createdBy: null }))
  const chavrutot = links.map(([a, b], i): Chavruta => ({ id: `${i}`, personA: id(Math.min(a, b)), personB: id(Math.max(a, b)), fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null }))
  return { people, chavrutot }
}
const graphOf = (n: number, links: [number, number][]) => buildGraph(dataOf(n, links))
const names = (n: number, links: [number, number][]) => largestCliques(graphOf(n, links)).map((g) => g.map((p) => p.id).join(''))

test('the largest group in which everyone learned with everyone, and all that are as large', () => {
  expect(names(3, [[0, 1], [1, 2]])).toEqual([])
  expect(names(0, [])).toEqual([])
  expect(names(5, [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [2, 4], [1, 2]])).toEqual(['abc', 'cde'])
  expect(names(6, [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [2, 4], [2, 5], [3, 5], [4, 5]])).toEqual(['cdef'])
})
test('the same as going over every group, on webs at random', () => {
  let seed = 5
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let web = 0; web < 150; web++) {
    const n = 3 + Math.floor(random() * 7), density = random()
    const links: [number, number][] = []
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (random() < density) links.push([a, b])
    const linked = new Set(links.map(([a, b]) => `${a}-${b}`))
    let best = 3, all: string[] = []
    for (let mask = 0; mask < 1 << n; mask++) {
      const group = [...Array(n).keys()].filter((i) => mask & (1 << i))
      if (group.length < best || !group.every((a, i) => group.slice(i + 1).every((b) => linked.has(`${a}-${b}`)))) continue
      if (group.length > best) { best = group.length; all = [] }
      all.push(group.map((i) => String.fromCharCode(97 + i)).join(''))
    }
    expect(names(n, links).sort()).toEqual(all.sort())
  }
})

const YEAR = 5787
/** All learned this year. Machzorim 40, 41 and so on. */
const lately = (n: number, links: [number, number][]): Snapshot => {
  const { people, chavrutot } = dataOf(n, links)
  return { people: people.map((p, i) => ({ ...p, machzor: 40 + i })), chavrutot: chavrutot.map((c) => ({ ...c, fromYear: YEAR, toYear: YEAR })) }
}
const ideas = (data: Snapshot, known = data) => cliqueIdeas(data, known, YEAR).map((x) => `${x.pair.map((p) => p.id).join('')}+${x.others.map((p) => p.id).join('')}=${x.size}`)

test('which chavruta would make a clique, the largest first and then the nearest machzorim', () => {
  // a, b, c, d all but ad; e only with d.
  const web = lately(5, [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [3, 4]])
  expect(ideas(web)).toEqual(['ad+bc=4', 'ce+d=3', 'be+d=3'])
  expect(ideas(lately(4, [[0, 1], [2, 3]]))).toEqual([]) // nobody in common
  expect(ideas(lately(3, [[0, 1], [1, 2], [0, 2]]))).toEqual([])
})
test('not a rabbi, not one who left, and not two whose chavruta is only in doubt; but any of them may be in the clique already', () => {
  const web = lately(4, [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]])
  const person = (id: string, more: Partial<Person>) => ({ ...web, people: web.people.map((p) => (p.id === id ? { ...p, ...more } : p)) })
  expect(ideas(person('d', { isRabbi: true }))).toEqual([])
  expect(ideas(person('b', { isRabbi: true }))).toEqual(['ad+bc=4'])
  expect(ideas({ ...web, chavrutot: web.chavrutot.map((c) => (c.personB === 'd' ? { ...c, fromYear: 5780, toYear: 5784 } : c)) })).toEqual([])
  expect(ideas(web, { ...web, chavrutot: [...web.chavrutot, { ...web.chavrutot[0]!, id: 'x', personA: 'a', personB: 'd', unverified: true }] })).toEqual([])
})
test('the clique would really be one, and there is no larger one with the two', () => {
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let web = 0; web < 60; web++) {
    const n = 4 + Math.floor(random() * 5), links: [number, number][] = []
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (random() < 0.5) links.push([a, b])
    const data = lately(n, links)
    for (const { pair: [a, b], others, size } of cliqueIdeas(data, data, YEAR)) {
      const then = buildGraph({ ...data, chavrutot: [...data.chavrutot, { ...data.chavrutot[0]!, id: 'new', personA: a.id, personB: b.id }] })
      const all = [a, b, ...others]
      expect(all.length).toBe(size)
      for (const x of all) for (const y of all) if (x !== y) expect(then.adjacency.get(x.id)!.has(y.id)).toBe(true)
      const near = data.people.filter((p) => then.adjacency.get(a.id)!.has(p.id) && then.adjacency.get(b.id)!.has(p.id))
      const inside = largestCliques(buildGraph({ people: near, chavrutot: data.chavrutot.filter((c) => near.some((p) => p.id === c.personA) && near.some((p) => p.id === c.personB)) }))
      if (inside.length) expect(others.length).toBe(inside[0]!.length)
      else expect(others.length).toBeLessThanOrEqual(2)
    }
  }
})
