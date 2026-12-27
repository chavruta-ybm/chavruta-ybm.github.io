import { expect, test } from 'vitest'
import { buildGraph } from '../src/domain/graph'
import { communitiesOf, modularity, networkOf } from '../src/domain/network'
import type { Chavruta, Person, Seder } from '../src/domain/types'

const name = (i: number) => String.fromCharCode(97 + i)
const row = (link: string, more: Partial<Chavruta> = {}): Chavruta =>
  ({ id: link + JSON.stringify(more), personA: link[0]!, personB: link[1]!, fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null, ...more })
const graphOf = (n: number, chavrutot: Chavruta[]) => buildGraph({
  people: [...Array(n)].map((_, i): Person => ({ id: name(i), firstName: name(i), lastName: '', isRabbi: false, machzor: null, createdBy: null })), chavrutot,
})
const links = (...all: string[]) => all.map((l) => row(l))

test('a star: everything hangs on one', () => {
  const t = networkOf(graphOf(6, links('ab', 'ac', 'ad', 'ae')), null)! // f is alone
  expect(t).toMatchObject({ ego: { of: { id: 'a' }, n: 4, ties: 0 }, broker: { of: { id: 'a' }, size: 4 }, central: 1, ties: null, multiplex: { n: 0, of: 0 }, twins: null })
  expect(t.assortative).toBeCloseTo(-1)
  expect(t.influence.factor).toBeCloseTo(2) // the root of four
  expect(t.influence.top[0]).toMatchObject({ of: { id: 'a' }, score: 1 })
  expect(t.influence.top[1]!.score).toBeCloseTo(1 / 2)
  expect(networkOf(graphOf(6, links('ab', 'ac')), 'b')!.ego).toMatchObject({ of: { id: 'b' }, n: 1 })
  expect(networkOf(graphOf(6, links('ab', 'ac')), 'f')!.ego.of.id).toBe('a')
  expect(networkOf(graphOf(2, []), null)).toBeNull()
  expect(networkOf(graphOf(2, links('ab')), null)).toMatchObject({ central: null, assortative: null })
})

test('a triangle with a tail', () => {
  const year = (link: string, from: number, to: number, seder: Seder | null = null) => row(link, { fromYear: from, toYear: to, seder })
  const t = networkOf(graphOf(4, [year('ab', 5780, 5781, 'morning'), year('ab', 5780, 5780, 'evening'), year('ac', 5780, 5780, 'morning'), year('bc', 5780, 5780), year('cd', 5780, 5780)]), 'c')!
  expect(t.ego).toMatchObject({ n: 3, ties: 1 })
  expect(t.broker).toMatchObject({ of: { id: 'c' }, n: 3 })
  expect(t.broker.size).toBeCloseTo(3 - 2 / 3)
  expect(t.multiplex).toEqual({ n: 1, of: 2 })
  // a-b share c, the only other one. a-c share b of b, d. The same for b-c. c-d share nobody of two.
  expect(t.ties).toMatchObject({ strong: { n: 1, overlap: 1 }, weak: { n: 3 } })
  expect(t.ties!.weak.overlap).toBeCloseTo((1 / 2 + 1 / 2 + 0) / 3)
  expect(t.central).toBeCloseTo((1 + 1 + 0 + 2) / 6)
})

test('two who learned with the same ones', () => {
  expect(networkOf(graphOf(6, links('ac', 'ad', 'ae', 'bc', 'bd', 'be', 'af')), null)!.twins).toMatchObject({ of: [{ id: 'c' }, { id: 'd' }], shared: 2, all: 2 })
  expect(networkOf(graphOf(4, links('ab', 'ac', 'ad', 'bc', 'bd')), null)!.twins).toMatchObject({ of: [{ id: 'a' }, { id: 'b' }], shared: 2, all: 2 })
})

test('communities: never worse than none or one, and near the best there is', () => {
  let seed = 5
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let short = 0
  for (let round = 0; round < 60; round++) {
    const n = 4 + Math.floor(random() * 4)
    const net: number[][] = [...Array(n)].map(() => [])
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (random() < 0.4) { net[a]!.push(b); net[b]!.push(a) }
    if (!net.some((his) => his.length)) continue
    let best = -1
    const all = (whose: number[]): void => {
      if (whose.length === n) { best = Math.max(best, modularity(net, whose)); return }
      for (let c = 0; c <= Math.max(-1, ...whose) + 1; c++) all([...whose, c])
    }
    all([])
    const found = modularity(net, communitiesOf(net))
    expect(found).toBeLessThanOrEqual(best + 1e-9)
    expect(found).toBeGreaterThanOrEqual(-1e-9)
    short = Math.max(short, best - found)
  }
  expect(short).toBeLessThan(0.1)
})
