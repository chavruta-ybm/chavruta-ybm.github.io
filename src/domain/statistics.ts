import { buildGraph, degree, type Graph } from './graph'
import { compareNames } from './search'
import { SEDARIM, type Chavruta, type Person, type Seder, type Snapshot } from './types'

export type Pair = [Person, Person]
export interface Ranked<T> { of: T; n: number }

export interface Statistics {
  /** With at least one chavruta. */
  people: number
  pairs: number
  /** Pairs that learned in each year, from the first year recorded to the last, also years with none. */
  byYear: Ranked<number>[]
  /** Pairs in each seder, in the order of the day. Those with none recorded are left out. */
  bySeder: Ranked<Seder>[]
  mostChavrutot: Ranked<Person>[]
  /** By how many years they learned together, from two up. */
  longest: Ranked<Pair>[]
  /** The most machzorim between two who learned together. Rabbis are not counted. */
  widestGap: Ranked<Pair>[]
  /** Of the pairs whose machzorim are both known. Null when there are none. */
  sameMachzor: { n: number; of: number } | null
  topics: Ranked<string>[]
  web: Web | null
}

/** The largest group in which there is a chain between everyone. */
export interface Web {
  people: number
  /** Links between two of them, on average. */
  average: number
  /** One pair of those farthest apart, and how many such pairs there are. */
  farthest: { of: Pair; links: number; pairs: number }
  /** Those with the fewest links to everybody else, on average. */
  center: Ranked<Person>[]
}

const SHOWN = 5
const MOST = 10

/** The highest first. Those level with the last one are all shown, or none of them if they are too many. */
export function top<T>(all: Ranked<T>[], compare: (a: T, b: T) => number): Ranked<T>[] {
  const sorted = [...all].sort((a, b) => b.n - a.n || compare(a.of, b.of))
  const last = sorted[SHOWN - 1]
  if (!last) return sorted
  const level = sorted.filter((r) => r.n >= last.n)
  if (level.length <= MOST) return level
  const above = sorted.filter((r) => r.n > last.n)
  return above.length ? above : sorted.slice(0, SHOWN)
}

const comparePairs = (a: Pair, b: Pair) => compareNames(a[0], b[0]) || compareNames(a[1], b[1])

/** Years in which two learned together. A year of two sedarim is one. */
export function yearsTogether(periods: Chavruta[]): Set<number> {
  const years = new Set<number>()
  for (const { fromYear, toYear } of periods)
    if (fromYear !== null && toYear !== null) for (let y = fromYear; y <= toYear; y++) years.add(y)
  return years
}

function distancesFrom(graph: Graph, id: string): Map<string, number> {
  const found = new Map([[id, 0]]) // also the queue: a map goes on to what is added on the way
  for (const [at, depth] of found) for (const other of graph.adjacency.get(at)!.keys()) if (!found.has(other)) found.set(other, depth + 1)
  return found
}

function webOf(graph: Graph): Web | null {
  let ids: string[] = []
  const seen = new Set<string>()
  for (const id of graph.people.keys()) {
    if (seen.has(id)) continue
    const group = [...distancesFrom(graph, id).keys()]
    for (const other of group) seen.add(other)
    if (group.length > ids.length) ids = group
  }
  if (ids.length < 3) return null
  const person = (id: string) => graph.people.get(id)!
  ids.sort((a, b) => compareNames(person(a), person(b)))
  const place = new Map(ids.map((id, i) => [id, i]))
  let total = 0
  let farthest: { of: [string, string]; links: number; pairs: number } = { of: [ids[0]!, ids[1]!], links: 0, pairs: 0 }
  const averages = ids.map((id, i) => {
    let sum = 0
    for (const [other, links] of distancesFrom(graph, id)) {
      sum += links
      if (place.get(other)! <= i) continue
      if (links > farthest.links) farthest = { of: [id, other], links, pairs: 1 }
      else if (links === farthest.links) farthest.pairs++
    }
    total += sum
    return { of: person(id), n: sum / (ids.length - 1) }
  })
  return {
    people: ids.length,
    average: total / (ids.length * (ids.length - 1)),
    farthest: { ...farthest, of: [person(farthest.of[0]), person(farthest.of[1])] },
    center: averages.sort((a, b) => a.n - b.n || compareNames(a.of, b.of)).slice(0, 3),
  }
}

export function statistics(data: Snapshot): Statistics {
  const graph = buildGraph(data)
  const pairs: { of: Pair; periods: Chavruta[] }[] = []
  for (const [a, others] of graph.adjacency)
    for (const [b, periods] of others)
      if (a < b) pairs.push({ of: [graph.people.get(a)!, graph.people.get(b)!].sort(compareNames) as Pair, periods })

  const years = new Map<number, number>()
  const sedarim = new Map<Seder, number>()
  const topics = new Map<string, number>()
  const longest: Ranked<Pair>[] = []
  const gaps: Ranked<Pair>[] = []
  let same = 0
  let known = 0
  const add = <T>(to: Map<T, number>, keys: Iterable<T>) => { for (const k of keys) to.set(k, (to.get(k) ?? 0) + 1) }
  for (const { of, periods } of pairs) {
    const together = yearsTogether(periods)
    add(years, together)
    add(sedarim, new Set(periods.flatMap((c) => c.seder ?? [])))
    add(topics, new Set(periods.map((c) => c.topic.trim()).filter(Boolean)))
    if (together.size > 1) longest.push({ of, n: together.size })
    const [a, b] = of
    if (a.isRabbi || b.isRabbi || a.machzor === null || b.machzor === null) continue
    known++
    if (a.machzor === b.machzor) same++
    else gaps.push({ of, n: Math.abs(a.machzor - b.machzor) })
  }
  const active = data.people.filter((p) => degree(graph, p.id) > 0)
  const [first, last] = [Math.min(...years.keys()), Math.max(...years.keys())]
  return {
    people: active.length,
    pairs: pairs.length,
    byYear: years.size ? Array.from({ length: last - first + 1 }, (_, i) => ({ of: first + i, n: years.get(first + i) ?? 0 })) : [],
    bySeder: SEDARIM.flatMap((s) => (sedarim.has(s) ? [{ of: s, n: sedarim.get(s)! }] : [])),
    mostChavrutot: top(active.map((p) => ({ of: p, n: degree(graph, p.id) })), compareNames),
    longest: top(longest, comparePairs),
    widestGap: top(gaps, comparePairs),
    sameMachzor: known ? { n: same, of: known } : null,
    topics: top([...topics].filter(([, n]) => n > 1).map(([of, n]) => ({ of, n })), (a, b) => a.localeCompare(b, 'he')),
    web: webOf(graph),
  }
}

export interface Day { day: string; joined: number; added: number; changed: number; deleted: number }

const DAY = 86_400_000
const FEW_DAYS = 21

/** Every day from the first to the last, also those with nothing, so that the width is time. When they are many, seven together. */
export function timeline(days: Day[]): { days: Day[]; weekly: boolean } {
  if (!days.length) return { days: [], weekly: false }
  const at = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY
  const [first, last] = [at(days[0]!.day), at(days[days.length - 1]!.day)]
  const weekly = last - first >= FEW_DAYS
  const size = weekly ? 7 : 1
  const all = Array.from({ length: Math.floor((last - first) / size) + 1 }, (_, i): Day =>
    ({ day: new Date((first + i * size) * DAY).toISOString().slice(0, 10), joined: 0, added: 0, changed: 0, deleted: 0 }))
  for (const d of days) {
    const sum = all[Math.floor((at(d.day) - first) / size)]!
    for (const what of ['joined', 'added', 'changed', 'deleted'] as const) sum[what] += d[what]
  }
  return { days: all, weekly }
}
