import type { Person } from './types'

export function fullName(p: Person): string {
  return [p.isRabbi ? 'הרב' : '', p.firstName, p.lastName].filter(Boolean).join(' ')
}

/** Ignores niqqud, quote marks, case and extra spaces, so "יונתן  כהן" finds "יוֹנָתָן כהן". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05c7]/g, '')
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

export function compareNames(a: Person, b: Person): number {
  return a.lastName.localeCompare(b.lastName, 'he') || a.firstName.localeCompare(b.firstName, 'he')
}
