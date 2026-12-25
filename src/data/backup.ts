import { orderedPair } from '../domain/graph'
import { SEDARIM, type Chavruta, type Person, type Snapshot } from '../domain/types'

export function toBackup(data: Snapshot): string {
  // Row versions stay out: a restored row is meant to replace whatever is there.
  return JSON.stringify({ format: 'chavruta-tree', version: 1, ...data }, (key, value) => (key === 'version' && typeof value === 'string' ? undefined : value), 2)
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const yearOrNull = (v: unknown) => (Number.isInteger(v) ? (v as number) : null)

/** Reads a backup file, checking every row. Throws on anything that is not a valid backup. */
export function fromBackup(text: string): Snapshot {
  const raw: unknown = JSON.parse(text)
  if (!isObject(raw) || raw.format !== 'chavruta-tree' || !Array.isArray(raw.people) || !Array.isArray(raw.chavrutot))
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
    return { id: c.id, personA, personB, fromYear, toYear, seder, sameShiur: c.sameShiur === true, topic, createdBy: null }
  })
  return { people, chavrutot }
}
