// Undo and merge, on the real migrations in an in-process Postgres.
import { beforeEach, expect, test } from 'vitest'
import { openDatabase, uuid, type TestDatabase } from './postgres'

const [ADMIN, MEMBER, OTHER] = [1, 2, 3].map(uuid) as [string, string, string]
const [P1, P2, P3] = [11, 12, 13].map(uuid) as [string, string, string]
let db: TestDatabase

beforeEach(async () => {
  db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN)
  for (const [id, name] of [[P1, 'one'], [P2, 'two'], [P3, 'three']]) await db.as(MEMBER, `insert into people (id, first_name) values ('${id}', '${name}')`)
})

const pair = (id: number, a: string, b: string, from: number | null, to = from, extra = `null, ''`) =>
  db.as(MEMBER, `insert into chavrutot (id, person_a, person_b, from_year, to_year, seder, topic) values ('${uuid(id)}', '${a}', '${b}', ${from}, ${to}, ${extra})`)
/** A member may only change who they are (corrections.test.ts), so here they become whoever they rename. */
async function edit(user: string, id: string, change: string) {
  await db.exec(`update members set person_id = null where person_id = '${id}'; update members set person_id = '${id}' where user_id = '${user}'`)
  await db.as(user, `update people set ${change} where id = '${id}'`)
}
const rename = (user: string, id: string, name: string) => edit(user, id, `first_name = '${name}'`)
const lastChange = async () => (await db.as(ADMIN, 'select max(id) as id from history')).rows[0]!.id as number
const name = async (id: string) => (await db.as(ADMIN, `select first_name from people where id = '${id}'`)).rows[0]?.first_name
const pairs = async () => (await db.as(ADMIN, 'select person_a, person_b, from_year, to_year, seder, topic, same_shiur from chavrutot order by from_year, seder')).rows

test('only an admin may undo or merge, and nobody calls the inner step', async () => {
  for (const call of ['undo_change(1)', 'undo_from(1)', `merge_people('${P1}', '${P2}')`]) {
    await expect(db.as(MEMBER, `select ${call}`)).rejects.toThrow(/admins only/)
    await expect(db.as(null, `select ${call}`)).rejects.toThrow(/permission denied/)
  }
  await expect(db.as(ADMIN, 'select undo_row(h) from history h')).rejects.toThrow(/permission denied/)
})

test('undoes an edit, an addition and a deletion, keeping the author', async () => {
  await rename(OTHER, P1, 'oops')
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect(await name(P1)).toBe('one')

  await pair(21, P1, P2, 5784)
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect(await pairs()).toEqual([])

  await db.as(MEMBER, `delete from people where id = '${P3}'`)
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect((await db.as(ADMIN, `select first_name, created_by from people where id = '${P3}'`)).rows).toEqual([{ first_name: 'three', created_by: MEMBER }])
})

test('never undoes over a later correction', async () => {
  await rename(OTHER, P1, 'oops')
  const bad = await lastChange()
  await rename(MEMBER, P1, 'corrected')
  await expect(db.as(ADMIN, `select undo_change(${bad})`)).rejects.toThrow(/changed since/)
  expect(await name(P1)).toBe('corrected')
})

test('undoes everything one person did from a point on, and only that', async () => {
  await pair(21, P1, P2, 5784)
  await rename(OTHER, P3, 'before')
  await rename(OTHER, P1, 'spam')
  const from = await lastChange()
  await db.as(OTHER, `insert into people (id, first_name) values ('${uuid(50)}', 'spam')`)
  await db.as(OTHER, `insert into chavrutot (id, person_a, person_b) values ('${uuid(51)}', '${P1}', '${uuid(50)}')`)
  await rename(OTHER, P2, 'spam')
  await rename(MEMBER, P2, 'fixed already')
  const { rows } = await db.as(ADMIN, `select undo_from(${from}) as r`)
  expect(rows[0]!.r).toEqual({ undone: 3, skipped: 1 })
  expect([await name(P1), await name(P2), await name(P3), await name(uuid(50))]).toEqual(['one', 'fixed already', 'before', undefined])
  expect(await pairs()).toHaveLength(1)
})

test('merging moves chavrutas, joins overlapping years and fills what was missing', async () => {
  const [KEEP, EXTRA] = [P3, P1] // the kept id sorts last, so the pair has to be turned around
  await edit(MEMBER, EXTRA, `machzor = 35, last_name = 'x'`)
  await pair(21, P2, KEEP, 5783, 5784, `'morning', 'a'`)
  await pair(22, EXTRA, P2, 5784, 5786, `'morning', 'b'`)
  await pair(23, EXTRA, P2, 5786, 5786, `'evening', ''`)
  await db.as(ADMIN, `select merge_people('${KEEP}', '${EXTRA}')`)
  const same = { person_a: P2, person_b: KEEP, same_shiur: false }
  expect(await pairs()).toEqual([
    { ...same, from_year: 5783, to_year: 5786, seder: 'morning', topic: 'b, a' },
    { ...same, from_year: 5786, to_year: 5786, seder: 'evening', topic: '' },
  ])
  expect((await db.as(ADMIN, 'select first_name, last_name, machzor from people order by id')).rows).toEqual([
    { first_name: 'two', last_name: '', machzor: null }, { first_name: 'three', last_name: 'x', machzor: 35 },
  ])
})

test('merging can be undone, and keeps unknown years to one row', async () => {
  await pair(21, P2, P3, null)
  await pair(22, P1, P2, null)
  const before = await lastChange()
  await db.as(ADMIN, `select merge_people('${P3}', '${P1}')`)
  expect(await pairs()).toHaveLength(1)
  const { rows } = await db.as(ADMIN, `select undo_from(${before + 1}) as r`)
  expect((rows[0]!.r as { skipped: number }).skipped).toBe(0)
  expect(await pairs()).toHaveLength(2)
  expect(await name(P1)).toBe('one')
})

test('two people who learned together are not one person', async () => {
  await pair(21, P1, P2, 5784)
  await expect(db.as(ADMIN, `select merge_people('${P1}', '${P2}')`)).rejects.toThrow(/learned together/)
  await expect(db.as(ADMIN, `select merge_people('${P1}', '${P1}')`)).rejects.toThrow(/needs two/)
})

test('confirming a planned pair can be undone, also when the history is from before the mark', async () => {
  const marks = async () => (await db.as(ADMIN, 'select unverified from chavrutot')).rows.map((r) => r.unverified)
  await pair(21, P1, P2, 5784)
  expect(await marks()).toEqual([false])
  await db.exec(`update history set new_row = new_row - 'unverified' where table_name = 'chavrutot'`)
  const added = await lastChange()
  await db.as(MEMBER, `delete from chavrutot where id = '${uuid(21)}'`)
  await db.exec(`update history set old_row = old_row - 'unverified' where table_name = 'chavrutot' and action = 'DELETE'`)
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect(await marks()).toEqual([false])
  await db.as(ADMIN, `select undo_change(${added})`)
  expect(await marks()).toEqual([])

  await pair(22, P1, P2, 5784)
  await db.as(ADMIN, `update chavrutot set unverified = true where id = '${uuid(22)}'`)
  await db.as(OTHER, `update chavrutot set unverified = false where id = '${uuid(22)}'`) // any member may confirm
  expect(await marks()).toEqual([false])
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect(await marks()).toEqual([true])
})

test('any member may deny an unconfirmed pair, and nobody can do so to a confirmed one', async () => {
  await pair(21, P1, P2, 5784)
  await pair(22, P1, P3, 5784)
  await db.as(ADMIN, `update chavrutot set unverified = true where id = '${uuid(21)}'`)
  const left = async () => (await db.as(ADMIN, 'select id from chavrutot order by id')).rows.map((r) => r.id)

  await db.as(OTHER, `delete from chavrutot where id = '${uuid(22)}'`) // confirmed, and someone else's
  await expect(db.as(OTHER, `update chavrutot set unverified = true where id = '${uuid(22)}'`)).rejects.toThrow(/only an admin/)
  expect(await left()).toEqual([uuid(21), uuid(22)])
  await db.as(OTHER, `update chavrutot set topic = 'x' where id = '${uuid(21)}'`) // still open to edits as it is

  await db.as(OTHER, `delete from chavrutot where id = '${uuid(21)}'`)
  expect(await left()).toEqual([uuid(22)])
  await db.as(ADMIN, `select undo_change(${await lastChange()})`)
  expect((await db.as(ADMIN, `select unverified from chavrutot where id = '${uuid(21)}'`)).rows).toEqual([{ unverified: true }])
})

test('a merged row is unverified only if both were', async () => {
  for (const [id, a, b, year] of [[21, P2, P3, 5783], [22, P1, P2, 5783], [23, P2, P3, 5785], [24, P1, P2, 5785]] as const) await pair(id, a, b, year)
  await db.as(ADMIN, `update chavrutot set unverified = true where id <> '${uuid(21)}'`)
  await db.as(ADMIN, `select merge_people('${P3}', '${P1}')`)
  expect((await db.as(ADMIN, 'select from_year, unverified from chavrutot order by from_year')).rows).toEqual([{ from_year: 5783, unverified: false }, { from_year: 5785, unverified: true }])
})
