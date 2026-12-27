import type { Graph } from './graph'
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
}

const OPTIONS = 3
/** The wrong ones are drawn from this many who are nearest to the right one in machzor, so that the machzor does not tell. */
const NEAREST = 12

function shuffled<T>(all: readonly T[], random: () => number): T[] {
  const out = [...all]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/**
 * A question at random, or null when the tree is too small for one. The right answer is only a chavruta that is not in doubt,
 * and a wrong one never learned with him as far as the tree knows, not even in doubt. Rabbis are left out, and so is `me`,
 * who would know. Nobody in `asked` is asked about.
 */
export function askQuestion(graph: Graph, me: string | null, asked: ReadonlySet<string>, random: () => number = Math.random): Question | null {
  const sure = (periods: Chavruta[]) => periods.filter((c) => !c.unverified)
  const plays = (p: Person) => !p.isRabbi && p.id !== me
  const players = [...graph.people.values()].filter((p) => plays(p) && [...graph.adjacency.get(p.id)!.values()].some((periods) => sure(periods).length > 0))

  for (const of of shuffled(players.filter((p) => !asked.has(p.id)), random)) {
    const his = graph.adjacency.get(of.id)!
    const partners = [...his].filter(([id, periods]) => plays(graph.people.get(id)!) && sure(periods).length > 0)
    for (const [id, periods] of shuffled(partners, random)) {
      const answer = graph.people.get(id)!
      const far = (p: Person) => (p.machzor === null || answer.machzor === null ? Infinity : Math.abs(p.machzor - answer.machzor))
      const near = shuffled(players.filter((p) => p !== of && !his.has(p.id)), random)
        .sort((a, b) => (far(a) === far(b) ? 0 : far(a) - far(b))).slice(0, NEAREST)
      // One name twice would be a riddle of another kind, or one person who was entered twice.
      const names = new Set([of, answer].map((p) => normalize(fullName(p))))
      const wrong = shuffled(near, random).filter((p) => {
        const name = normalize(fullName(p))
        return !names.has(name) && names.add(name)
      }).slice(0, OPTIONS - 1)
      if (wrong.length === OPTIONS - 1) return { of, answer, options: shuffled([answer, ...wrong], random), periods: sure(periods) }
    }
  }
  return null
}
