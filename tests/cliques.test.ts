import { expect, test } from 'vitest'
import { largestCliques } from '../src/domain/cliques'
import { buildGraph } from '../src/domain/graph'
import type { Chavruta, Person } from '../src/domain/types'

const graphOf = (n: number, links: [number, number][]) => {
  const id = (i: number) => String.fromCharCode(97 + i)
  const people = [...Array(n)].map((_, i): Person => ({ id: id(i), firstName: id(i), lastName: '', isRabbi: false, machzor: null, createdBy: null }))
  const chavrutot = links.map(([a, b], i): Chavruta => ({ id: `${i}`, personA: id(Math.min(a, b)), personB: id(Math.max(a, b)), fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null }))
  return buildGraph({ people, chavrutot })
}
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
