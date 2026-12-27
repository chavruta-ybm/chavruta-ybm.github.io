// The steps shown for each algorithm, against the same algorithms as the site runs them.
import { expect, test } from 'vitest'
import { largestCliques } from '../src/domain/cliques'
import { buildGraph, peopleByDistance } from '../src/domain/graph'
import { communitiesOf, networkOf } from '../src/domain/network'
import { similarName } from '../src/domain/search'
import { theoryOf } from '../src/domain/theory'
import type { Chavruta, Person } from '../src/domain/types'
import { AT, DOTS, LINKS, STEPS, type Algorithm, type Cards, type Marks } from '../src/ui/drawings'
import { t } from '../src/ui/text'

const graph = buildGraph({
  people: DOTS.map((id): Person => ({ id, firstName: id, lastName: '', isRabbi: false, machzor: null, createdBy: null })),
  chavrutot: LINKS.map((id) => ({ id, personA: id[0]!, personB: id[1]!, seder: null, fromYear: null, toYear: null, sameShiur: false, unverified: false, topic: '', note: '', createdBy: null }) as Chavruta),
})
const theory = theoryOf(graph)!
const last = (of: Algorithm) => STEPS[of].at(-1) as Marks

test('each step has its words, and marks only links that are there', () => {
  for (const of of Object.keys(STEPS) as Algorithm[]) {
    expect(t.math.algorithms[of].says, of).toHaveLength(STEPS[of].length)
    for (const step of STEPS[of] as (Marks | Cards)[]) {
      if ('cards' in step) continue
      for (const [a, b] of step.links ?? []) expect(LINKS.includes(a! + b!) || LINKS.includes(b! + a!), of).toBe(true)
      for (const dot of `${step.dots ?? ''}${step.gold ?? ''}`) expect(AT).toHaveProperty(dot)
    }
  }
})

test('what the last step shows is right', () => {
  const far = peopleByDistance(graph, 'a')
  expect(last('bfs').says).toBe('0' + 'bcdefgh'.replace(/./g, (x) => String(far.findIndex((ring) => ring.includes(x)) + 1)))
  expect([theory.bridges.n, theory.joints.n]).toEqual([3, 3])
  expect(largestCliques(graph).map((c) => c.map((p) => p.id).sort().join(''))).toEqual([last('cliques').gold])
  expect(theory.between!.of.id).toBe(last('brandes').gold)
  expect(theory.colors).toEqual({ enough: 3, least: 3 })
  expect(LINKS.every(([a, b]) => last('colors').colors![DOTS.indexOf(a as 'a')] !== last('colors').colors![DOTS.indexOf(b as 'a')])).toBe(true)
  expect(theory.core).toEqual({ k: 2, people: 7 })
  expect(theory.matching.pairs).toBe(last('matching').links!.length)
  const net = DOTS.map((d) => LINKS.flatMap((l) => (l[0] === d ? [DOTS.indexOf(l[1] as 'a')] : l[1] === d ? [DOTS.indexOf(l[0] as 'a')] : [])))
  const whose = communitiesOf(net)
  expect(last('louvain').colors).toBe(whose.map((c) => [...new Set(whose)].indexOf(c) + 1).join(''))
  let score = DOTS.map((d) => Number(d < 'i'))
  for (const step of STEPS.power.slice(0, 3)) {
    expect([...step.says].map(Number)).toEqual(score.slice(0, 8))
    score = net.map((his, i) => his.reduce((s, to) => s + score[to]!, score[i]!))
  }
  for (let i = 0; i < 99; i++) { score = net.map((his, j) => his.reduce((s, to) => s + score[to]!, score[j]!)); score = score.map((x) => x / Math.max(...score)) }
  expect(last('power').says).toEqual(score.slice(0, 8).map((x) => String(Math.round(x * 10) / 10)))
  expect(networkOf(graph, null)!.twins!.of.map((p) => p.id)).toEqual(['e', 'f'])
  const long = (dot: string): number => 1 + Math.max(0, ...LINKS.filter((l) => l[0] === dot).map((l) => long(l[1]!)))
  expect(last('chain').says).toBe(DOTS.map(long).join(''))
  const named = (cards: string[]) => similarName({ firstName: cards[0]!, lastName: 'כהן' }, { firstName: cards[1]!, lastName: 'כהן' })
  expect(STEPS.names.map((s) => named(s.cards))).toEqual([true, true, true, false])
})
