import { orderedPair } from '../domain/graph'
import type { Activity, Contributor } from './store'
import { SEDARIM, type Chavruta, type Person, type Snapshot } from '../domain/types'

/** For the move to the portal (scripts/to-portal.mjs): who the accounts in `createdBy` are, and how much the site was used. Loading a file ignores it. */
export interface BackupExtra {
  contributors: Pick<Contributor, 'id' | 'personId'>[]
  activity: Activity
}

export function toBackup(data: Snapshot, extra?: BackupExtra): string {
  // Row versions stay out: a restored row is meant to replace whatever is there.
  return JSON.stringify({ format: 'chavruta-tree', version: 1, ...data, ...extra }, (key, value) => (key === 'version' && typeof value === 'string' ? undefined : value), 2)
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const yearOrNull = (v: unknown) => (Number.isInteger(v) ? (v as number) : null)

/**
 * Reads a file, checking every row. Throws on anything that is not valid. A backup replaces what is in
 * the tree. A list ("chavruta-list", same rows) only adds what is missing: see `onlyNew`.
 */
export function readFile(text: string): { kind: 'backup' | 'list'; data: Snapshot } {
  const raw: unknown = JSON.parse(text)
  if (!isObject(raw) || (raw.format !== 'chavruta-tree' && raw.format !== 'chavruta-list') || !Array.isArray(raw.people) || !Array.isArray(raw.chavrutot))
    throw new Error('not a backup file')
  const people = raw.people.map((p: unknown): Person => {
    if (!isObject(p) || typeof p.id !== 'string' || typeof p.firstName !== 'string') throw new Error('bad person row')
    return {
      id: p.id,
      firstName: p.firstName,
      lastName: typeof p.lastName === 'string' ? p.lastName : '',
      isRabbi: p.isRabbi === true,
      machzor: yearOrNull(p.machzor),
      createdBy: null,
    }
  })
  const ids = new Set(people.map((p) => p.id))
  const chavrutot = raw.chavrutot.map((c: unknown): Chavruta => {
    if (!isObject(c) || typeof c.id !== 'string' || !ids.has(c.personA as string) || !ids.has(c.personB as string))
      throw new Error('bad chavruta row')
    const [personA, personB] = orderedPair(c.personA as string, c.personB as string)
    const topic = typeof c.topic === 'string' ? c.topic : ''
    const seder = SEDARIM.find((s) => s === c.seder) ?? null
    const [fromYear, toYear] = [yearOrNull(c.fromYear), yearOrNull(c.toYear)]
    return { id: c.id, personA, personB, fromYear, toYear, seder, sameShiur: c.sameShiur === true, topic, unverified: c.unverified === true, createdBy: null }
  })
  return { kind: raw.format === 'chavruta-list' ? 'list' : 'backup', data: { people, chavrutot } }
}

export const fromBackup = (text: string): Snapshot => readFile(text).data
