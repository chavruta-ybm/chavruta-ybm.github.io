import type { Person } from './types'

export function fullName(p: Person): string {
  return [p.isRabbi ? 'הרב' : '', p.firstName, p.lastName].filter(Boolean).join(' ')
}

/** Ignores niqqud, quote marks, case and extra spaces, so "יונתן  כהן" finds "יוֹנָתָן כהן". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05bd\u05bf-\u05c7]/g, '')
    .replace(/["'`׳״’]/g, '')
    .replace(/[\s־-]+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Every typed word must start some word of the name, in any order. */
export function matchesName(p: Person, query: string): boolean {
  const words = normalize(fullName(p)).split(' ')
  return normalize(query)
    .split(' ')
    .every((q) => words.some((w) => w.startsWith(q)))
}

export function sameName(p: Person, firstName: string, lastName: string): boolean {
  return normalize(`${p.firstName} ${p.lastName}`) === normalize(`${firstName} ${lastName}`)
}

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }

/** The letters without those that are written or left out at will: נוה and נווה, דוד and דויד. */
const skeleton = (word: string) => word.slice(0, 1) + word.slice(1).replace(/[וי]/g, '')

/** One letter added, left out, replaced, or two that changed places. */
function oneSlip(a: string, b: string): boolean {
  if (a.length > b.length) return oneSlip(b, a)
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1)
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

/** In a short name another letter is another name: דן and רן. */
const likeWord = (a: string, b: string) => skeleton(a) === skeleton(b) || (Math.min(a.length, b.length) >= 4 && oneSlip(a, b))

const wordsOf = (text: string) => normalize(text).replace(/[ךםןףץ]/g, (c) => FINALS[c]!).split(' ').filter(Boolean)
const nameWords = (p: { firstName: string; lastName: string }) => wordsOf(`${p.firstName} ${p.lastName}`)

/**
 * Whether two names may be one person written in two ways: another spelling, a slip of one letter in a
 * word, the words in another order, or a middle name that only one has. A guess, only to warn by. The
 * machzor is not looked at, since it may be the mistake.
 */
export function similarName(a: { firstName: string; lastName: string }, b: { firstName: string; lastName: string }): boolean {
  const [short, long] = [nameWords(a), nameWords(b)].sort((x, y) => x.length - y.length) as [string[], string[]]
  if (short.length < 2) return short.length === 1 && short.join() === long.join()
  if (skeleton(short.join('')) === skeleton(long.join(''))) return true
  if (short.length === long.length && short.every((w, i) => likeWord(w, long[i]!))) return true
  return short.every((w) => long.some((l) => skeleton(l) === skeleton(w))) && (short.length < long.length || long.every((w) => short.some((l) => skeleton(l) === skeleton(w))))
}

/** Whether a typed word may be the start of this one, written in another way. What is short is not guessed, or it would be like almost anything. */
function likeStart(typed: string, word: string): boolean {
  if (word.startsWith(typed) || likeWord(typed, word)) return true
  if (skeleton(typed).length >= 3 && skeleton(word).startsWith(skeleton(typed))) return true
  return typed.length >= 5 && [-1, 0, 1].some((more) => oneSlip(typed, word.slice(0, typed.length + more)))
}

/** Whom a search finds, by name: `found` by what was typed, and `alike` whoever may be meant though the name is spelled in another way. */
export function searchPeople(people: readonly Person[], query: string): { found: Person[]; alike: Person[] } {
  const typed = wordsOf(query)
  const found = people.filter((p) => matchesName(p, query)).sort(compareNames)
  if (!typed.length) return { found, alike: [] }
  const is = new Set(found)
  const alike = people.filter((p) => {
    if (is.has(p)) return false
    const words = wordsOf(fullName(p))
    return typed.every((q) => words.some((w) => likeStart(q, w))) || similarName(p, { firstName: query, lastName: '' })
  })
  return { found, alike: alike.sort(compareNames) }
}

export function compareNames(a: Person, b: Person): number {
  return a.lastName.localeCompare(b.lastName, 'he') || a.firstName.localeCompare(b.firstName, 'he')
}
