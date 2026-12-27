import { expect, test } from 'vitest'
import { buildGraph } from '../src/domain/graph'
import { largestMatching, theoryOf } from '../src/domain/theory'
import type { Chavruta, Person } from '../src/domain/types'

const name = (i: number) => String.fromCharCode(97 + i)
const graphOf = (n: number, links: [number, number][], machzor: (i: number) => number | null = () => null) => buildGraph({
  people: [...Array(n)].map((_, i): Person => ({ id: name(i), firstName: name(i), lastName: '', isRabbi: false, machzor: machzor(i), createdBy: null })),
  chavrutot: links.map(([a, b], i): Chavruta => ({ id: `${i}`, personA: name(Math.min(a, b)), personB: name(Math.max(a, b)), fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null })),
})

test('a small tree by hand', () => {
  // a, b, c all learned together; c-d; d, e, f a chain; g-h apart; i alone.
  const t = theoryOf(graphOf(9, [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [4, 5], [6, 7], [0, 1]], (i) => (i < 3 ? 40 : i < 6 ? 41 : null)))!
  expect(t).toMatchObject({
    people: 8, pairs: 7, degrees: [{ of: 1, n: 3 }, { of: 2, n: 4 }, { of: 3, n: 1 }], odd: 4, groups: [6, 2], radius: 2, leaves: 3, extra: 1, triangles: 1,
    core: { k: 2, people: 3 }, colors: { enough: 3, least: 3 },
  })
  expect(t.most).toMatchObject({ of: { id: 'c' }, n: 3 })
  expect(t.density).toBeCloseTo(7 / 28)
  expect(t.center.map((p) => p.id)).toEqual(['d'])
  expect(t.between).toMatchObject({ of: { id: 'c' } }) // 2 before him and 3 after him, of the ten pairs of others; d has 3 and 2
  expect(t.between!.share).toBeCloseTo(6 / 10)
  expect(t.bridges.n).toBe(4)
  expect(t.bridges.example!.map((p) => p.id).sort()).toEqual(['d', 'e']) // not one that only holds a leaf
  expect(t.joints).toMatchObject({ n: 3, most: { of: { id: 'c' }, cuts: 2 } })
  expect(t.closed).toBeCloseTo(3 / 7)
  expect(t.paradox.own).toBeCloseTo(14 / 8)
  expect(t.matching.pairs).toBe(4)
  expect(t.alike!.share).toBeCloseTo(5 / 6)
  expect(t.alike!.random).toBeCloseTo((7 / 12) ** 2 + (5 / 12) ** 2)
})
test('nobody, one pair, and a ring', () => {
  expect(theoryOf(graphOf(3, []))).toBeNull()
  expect(theoryOf(graphOf(2, [[0, 1]]))).toMatchObject({ people: 2, pairs: 1, density: 1, between: null, extra: 0, closed: 0, colors: { enough: 2, least: 2 }, joints: { n: 0, most: null }, alike: null })
  expect(theoryOf(graphOf(5, [[0, 1], [1, 2], [2, 3], [3, 4], [0, 4]]))).toMatchObject({ bridges: { n: 0, example: null }, joints: { n: 0 }, extra: 1, colors: { enough: 3, least: 3 }, triangles: 0, matching: { pairs: 2 } })
  expect(theoryOf(graphOf(4, [[0, 1], [1, 2], [2, 3], [0, 3]]))!.colors).toEqual({ enough: 2, least: 2 })
})
test('the same as the slow way, on webs at random', () => {
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const parts = (n: number, links: [number, number][], without = -1) => {
    const group = [...Array(n).keys()]
    for (const [a, b] of links) if (a !== without && b !== without) { const [x, y] = [group[a]!, group[b]!]; group.forEach((g, i) => { if (g === x) group[i] = y }) }
    const sizes = new Map<number, number>()
    group.forEach((g, i) => { if (i !== without) sizes.set(g, (sizes.get(g) ?? 0) + 1) })
    return [...sizes.values()].sort((a, b) => b - a)
  }
  const most = (links: [number, number][]): number => links.length ? Math.max(most(links.slice(1)), 1 + most(links.slice(1).filter(([a, b]) => !links[0]!.includes(a) && !links[0]!.includes(b)))) : 0
  for (let web = 0; web < 250; web++) {
    const n = 3 + Math.floor(random() * 7)
    const links: [number, number][] = []
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (random() < 0.15 + 0.35 * random()) links.push([a, b])
    if (links.length > 14 || new Set(links.flat()).size < n) continue // everyone has someone, so that places are names
    const net = [...Array(n).keys()].map((i) => links.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])))
    const t = theoryOf(graphOf(n, links))!
    const whole = parts(n, links)
    expect(t.groups).toEqual(whole)
    expect(t.bridges.n).toBe(links.filter((l) => parts(n, links.filter((x) => x !== l)).length > whole.length).length)
    const joints = [...Array(n).keys()].filter((i) => parts(n, links, i).length > whole.length)
    expect(t.joints.n).toBe(joints.length)
    expect(t.matching.pairs).toBe(most(links))
    const match = largestMatching(net)
    match.forEach((b, a) => { if (b >= 0) { expect(match[b]).toBe(a); expect(net[a]).toContain(b) } })
    let colors = 2
    const fits = (k: number, i = 0, c: number[] = []): boolean => i === n || [...Array(k).keys()].some((x) => net[i]!.every((to) => c[to] !== x) && fits(k, i + 1, [...c.slice(0, i), x]))
    while (!fits(colors)) colors++
    expect(t.colors.enough).toBeGreaterThanOrEqual(colors)
    expect(t.colors.least).toBeLessThanOrEqual(colors)
    expect(t.groups.reduce((a, b) => a + b, 0)).toBe(n)
  }
})
