import { expect, test } from 'vitest'
import { buildGraph } from '../src/domain/graph'
import { runsOf, timeOf } from '../src/domain/timing'
import type { Chavruta, Person } from '../src/domain/types'
import { STEPS } from '../src/ui/drawings'

const people = ['a', 'b', 'c'].map((id): Person => ({ id, firstName: id, lastName: id, isRabbi: false, machzor: 40, createdBy: null }))
const chavruta = (personA: string, personB: string): Chavruta => ({ id: personA + personB, personA, personB, fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null })

test('every algorithm of the page can be timed, also when there is one pair', () => {
  for (const links of [[chavruta('a', 'b')], [chavruta('a', 'b'), chavruta('b', 'c'), chavruta('a', 'c')]]) {
    const runs = runsOf(buildGraph({ people, chavrutot: links }))
    expect(Object.keys(runs).sort()).toEqual(Object.keys(STEPS).sort())
    for (const run of Object.values(runs)) run()
  }
})

test('what one run takes: the first is not counted, and a quick one is run many times', () => {
  let now = 0, runs = 0
  const clock = () => now
  expect(timeOf(() => { now += runs++ ? 30 : 500 }, clock)).toBe(30)
  expect(runs).toBe(2)
  // A clock that shows only whole milliseconds.
  let exact = 0
  expect(timeOf(() => { exact += 0.25 }, () => Math.floor(exact))).toBeCloseTo(0.25, 1)
})
