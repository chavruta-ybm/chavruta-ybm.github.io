import { expect, test } from 'vitest'
import { buildGraph, keepSame } from '../src/domain/graph'
import { sampleOf } from '../src/domain/sample'
import type { Chavruta, Person } from '../src/domain/types'
import { DOTS, LINKS } from '../src/ui/drawings'

const N = 60
const id = (i: number) => String(i).padStart(2, '0')
let seed = 3
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const people = [...Array(N)].map((_, i): Person => ({ id: id(i), firstName: id(i), lastName: '', isRabbi: false, machzor: i % 5, createdBy: null }))
const row = (a: number, b: number, unverified = false): Chavruta =>
  ({ id: `${a}-${b}`, personA: id(a), personB: id(b), fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified, createdBy: null })
const chavrutot: Chavruta[] = []
for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (random() < 0.07) chavrutot.push(row(a, b, random() < 0.3))
const graph = buildGraph({ people, chavrutot })

test('the people drawn are linked just as the drawing says, and me among them', () => {
  for (const me of [null, id(7), id(20), 'nobody']) {
    const found = sampleOf(graph, DOTS, LINKS, me)!
    expect(new Set([...found.values()]).size).toBe(DOTS.length)
    for (const a of DOTS) for (const b of DOTS) if (a < b) expect(graph.adjacency.get(found.get(a)!.id)!.has(found.get(b)!.id), a + b).toBe(LINKS.includes(a + b))
    if (me && me !== 'nobody') expect([...found.values()].map((p) => p.id)).toContain(me)
  }
  const suited = sampleOf(graph, DOTS, LINKS, null, (link, a, b) => link !== 'cd' || a.machzor! < b.machzor!)!
  expect(suited.get('c')!.machzor!).toBeLessThan(suited.get('d')!.machzor!)
})

test('nobody is drawn when nobody suits', () => {
  expect(sampleOf(graph, DOTS, LINKS, null, () => false)).toBeNull()
  expect(sampleOf(buildGraph({ people, chavrutot: [row(1, 2)] }), DOTS, LINKS, id(1))).toBeNull()
})

test('rows that did not change stay the same ones', () => {
  const copy = () => structuredClone({ people, chavrutot })
  const before = copy()
  expect(keepSame(before, copy())).toBe(before)
  const loaded = copy()
  loaded.people[3]!.firstName = 'new'
  const after = keepSame(before, loaded)
  expect(after.chavrutot).toBe(before.chavrutot)
  expect(after.people[3]!.firstName).toBe('new')
  expect(after.people[4]).toBe(before.people[4])
  expect(keepSame(before, { people: before.people.slice(1), chavrutot: before.chavrutot }).people).toHaveLength(N - 1)
})
