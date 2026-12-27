import { orderedPair, type Graph } from './graph'
import { fullName, normalize } from './search'
import type { Chavruta, Person } from './types'

/** "Who of the three was his chavruta?" */
export interface Question {
  of: Person
  options: Person[]
  /** The one of the options who was. */
  answer: Person
  /** When the two learned together. */
  periods: Chavruta[]
  /** The two, so that they are not asked about again. */
  pair: string
}

const OPTIONS = 3
/** A wrong one is drawn from about this many who suit the level best. */
const POOL = 12

/** The more machzorim between the two, the less expected they are, and the harder it is. The fewest machzorim of each level (owner's decision). */
const LEVELS = [0, 1, 2, 4, 5]
export const TOP_LEVEL = LEVELS.length
/** So many right answers take you to the next level. A wrong one does not take you down. */
const TO_NEXT = 3
export const levelAfter = (right: number) => Math.min(TOP_LEVEL, 1 + Math.floor(right / TO_NEXT))

export function machzorimBetween(a: Person, b: Person): number | null {
  return a.machzor === null || b.machzor === null ? null : Math.abs(a.machzor - b.machzor)
}
const levelOf = (a: Person, b: Person) => {
  const between = machzorimBetween(a, b)
  return between === null ? Infinity : LEVELS.filter((least) => between >= least).length
}

/**
 * How much a wrong option suits, the lowest first. To begin with it is far from the one asked about, so whoever knows the machzorim has a
 * hint; then near the right one, so that it gives none; and at last it may also be near the one asked about, as one would expect.
 */
type Suits = (p: Person, of: Person, answer: Person) => number
const near = (a: Person, b: Person) => machzorimBetween(a, b) ?? 1000
const FAR = 4
const farFrom: Suits = (p, of) => { const n = near(p, of); return n >= FAR ? n : 1000 - n }
const nearAnswer: Suits = (p, _, answer) => near(p, answer)
const nearHim: Suits = (p, of) => near(p, of)
/** For each level, what the first and the second wrong option may be. One is always near the right one from the second level on, so that the odd one out is not the answer. */
const WRONG: Record<number, Suits[][]> = {
  1: [[farFrom], [farFrom]], 2: [[nearAnswer], [farFrom]], 3: [[nearAnswer], [nearAnswer]], 4: [[nearAnswer], [nearHim]], 5: [[nearAnswer], [nearAnswer, nearHim]],
}

export function shuffled<T>(all: readonly T[], random: () => number): T[] {
  const out = [...all]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/**
 * A question of `level`, or of the nearest level that has one, or null when there is none. The right answer is only a chavruta
 * that is not in doubt, and a wrong one never learned with him as far as the tree knows, not even in doubt. Rabbis are left out,
 * and so is `me`, who would know,
 * and whoever shares his name with another, since the game shows no machzor to tell them apart. No pair in `asked` is asked about.
 */
export function askQuestion(graph: Graph, me: string | null, asked: ReadonlySet<string>, level: number, random: () => number = Math.random): Question | null {
  const nameOf = (p: Person) => normalize(fullName(p))
  const named = new Map<string, number>()
  for (const p of graph.people.values()) named.set(nameOf(p), (named.get(nameOf(p)) ?? 0) + 1)
  const plays = (id: string) => id !== me && !graph.people.get(id)!.isRabbi && named.get(nameOf(graph.people.get(id)!)) === 1
  const players = new Map<string, Person>()
  const pairs: { pair: string; two: [Person, Person]; periods: Chavruta[]; off: number }[] = []
  for (const [id, partners] of graph.adjacency) {
    for (const [other, all] of partners) {
      const periods = all.filter((c) => !c.unverified)
      if (!periods.length) continue
      if (plays(id)) players.set(id, graph.people.get(id)!)
      if (id > other || !plays(id) || !plays(other)) continue
      const pair = orderedPair(id, other).join('/')
      const two = [graph.people.get(id)!, graph.people.get(other)!] as [Person, Person]
      if (!asked.has(pair)) pairs.push({ pair, two, periods, off: Math.abs(levelOf(...two) - level) })
    }
  }
  const byLevel = shuffled(pairs, random).sort((a, b) => (a.off === b.off ? 0 : a.off - b.off))
  for (const { pair, two, periods } of byLevel) {
    const [of, answer] = shuffled(two, random) as [Person, Person]
    const options = [answer]
    const free = [...players.values()].filter((p) => p !== of && !graph.adjacency.get(of.id)!.has(p.id))
    for (const ways of WRONG[level]!) {
      const suits = ways[Math.floor(random() * ways.length)]!
      const pool = shuffled(free.filter((p) => !options.includes(p)), random).sort((a, b) => suits(a, of, answer) - suits(b, of, answer)).slice(0, POOL)
      const wrong = pool[Math.floor(random() * pool.length)]
      if (!wrong) break
      options.push(wrong)
    }
    if (options.length === OPTIONS) return { of, answer, options: shuffled(options, random), periods, pair }
  }
  return null
}
