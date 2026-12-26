// Who may change a person's details, on the real migrations.
import { beforeEach, expect, test } from 'vitest'
import { openDatabase, uuid, type TestDatabase } from './postgres'

const [ADMIN, MEMBER, OTHER, STRANGER, P1, P2] = [1, 2, 3, 4, 11, 12].map(uuid) as [string, string, string, string, string, string]
let db: TestDatabase
beforeEach(async () => {
  db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN, [STRANGER])
  for (const p of [P1, P2]) await db.as(ADMIN, `insert into people (id, first_name) values ('${p}', 'old')`)
})

const claim = async (user: string, person: string) => (await db.as(user, `select claim_person('${person}') as ok`)).rows[0]!.ok
const rename = (user: string, person: string, name: string) => db.as(user, `update people set first_name = '${name}' where id = '${person}'`)
const suggest = (user: string, person: string, name: string) => db.as(user, `select suggest_details('${person}', '${name}', 'l', true, 40)`)
const nameOf = async (person: string) => (await db.query<{ first_name: string }>(`select first_name from people where id = '${person}'`)).rows[0]!.first_name
const pending = async (user: string) => (await db.as(user, 'select id, first_name from suggestions')).rows as { id: string; first_name: string }[]
const seen = async (person: string) => (await db.query<{ v: string }>(`select updated_at::text as v from people where id = '${person}'`)).rows[0]!.v

test('a member changes only their own details, an admin everyone\'s', async () => {
  await expect(rename(MEMBER, P1, 'new')).rejects.toThrow(/needs approval/)
  expect(await claim(MEMBER, P1)).toBe(true)
  await rename(MEMBER, P1, 'mine')
  expect(await nameOf(P1)).toBe('mine')
  await expect(rename(MEMBER, P2, 'new')).rejects.toThrow(/needs approval/)
  await rename(ADMIN, P2, 'by admin')
  expect(await nameOf(P2)).toBe('by admin')
})

test('sending a new person again unchanged works, as after a save that failed half way', async () => {
  const insert = (name: string) => db.as(MEMBER, `insert into people (id, first_name) values ('${uuid(20)}', '${name}')
    on conflict (id) do update set first_name = excluded.first_name`)
  await insert('x')
  await insert('x')
  await expect(insert('y')).rejects.toThrow(/needs approval/)
})

test('an account is one person, and a person one account, until an admin clears it', async () => {
  expect(await claim(MEMBER, P1)).toBe(true)
  expect(await claim(MEMBER, P1)).toBe(true)
  expect(await claim(MEMBER, P2)).toBe(false)
  expect(await claim(OTHER, P1)).toBe(false)
  await expect(db.as(MEMBER, `update members set person_id = '${P2}'`)).rejects.toThrow(/permission denied/)
  await expect(db.as(MEMBER, `select unlink_member('${MEMBER}')`)).rejects.toThrow(/admins only/)
  expect((await db.as(ADMIN, `select person_id from member_list() where user_id = '${MEMBER}'`)).rows).toEqual([{ person_id: P1 }])
  await db.as(ADMIN, `select unlink_member('${MEMBER}')`)
  expect(await claim(OTHER, P1)).toBe(true)
  expect(await claim(MEMBER, P2)).toBe(true)
})

test('a suggestion changes nothing until an admin approves it, and then it is in the history', async () => {
  await suggest(MEMBER, P1, 'first')
  await suggest(MEMBER, P1, 'better')
  expect(await nameOf(P1)).toBe('old')
  expect(await pending(OTHER)).toEqual([])
  expect(await pending(MEMBER)).toHaveLength(1)
  const [s] = await pending(ADMIN)
  expect(s!.first_name).toBe('better')
  await expect(db.as(MEMBER, `select approve_suggestion('${s!.id}', '${await seen(P1)}')`)).rejects.toThrow(/admins only/)
  await db.as(ADMIN, `select approve_suggestion('${s!.id}', '${await seen(P1)}')`)
  expect((await db.query(`select first_name, last_name, is_rabbi, machzor from people where id = '${P1}'`)).rows)
    .toEqual([{ first_name: 'better', last_name: 'l', is_rabbi: true, machzor: 40 }])
  expect(await pending(ADMIN)).toEqual([])
  const last = (await db.query<{ id: number; changed_by: string }>('select id, changed_by from history order by id desc limit 1')).rows[0]!
  expect(last.changed_by).toBe(ADMIN)
  await db.as(ADMIN, `select undo_change(${last.id})`)
  expect(await nameOf(P1)).toBe('old')
})

test('approving what was corrected meanwhile is refused, and the suggestion stays', async () => {
  await suggest(MEMBER, P1, 'better')
  const before = await seen(P1)
  await rename(ADMIN, P1, 'corrected')
  const [s] = await pending(ADMIN)
  await expect(db.as(ADMIN, `select approve_suggestion('${s!.id}', '${before}')`)).rejects.toThrow(/changed since/)
  expect(await nameOf(P1)).toBe('corrected')
  expect(await pending(ADMIN)).toHaveLength(1)
})

test('only whoever suggested, or an admin, may take a suggestion away', async () => {
  await suggest(MEMBER, P1, 'a')
  await suggest(OTHER, P1, 'b')
  await db.as(OTHER, 'delete from suggestions')
  expect((await pending(ADMIN)).map((s) => s.first_name)).toEqual(['a'])
  await db.as(ADMIN, 'delete from suggestions')
  expect(await pending(MEMBER)).toEqual([])
})

test('whoever is not a member, or was blocked, can do none of it', async () => {
  for (const call of [`claim_person('${P1}')`, `suggest_details('${P1}', 'x', '', false, null)`]) {
    await expect(db.as(STRANGER, `select ${call}`)).rejects.toThrow(/members only/)
    await expect(db.as(null, `select ${call}`)).rejects.toThrow(/permission denied/)
  }
  await claim(MEMBER, P1)
  await suggest(MEMBER, P2, 'x')
  await db.as(ADMIN, `select set_member_role('${MEMBER}', 'blocked')`)
  expect(await pending(MEMBER)).toEqual([])
  await rename(MEMBER, P1, 'x') // row-level security: no row to change
  expect(await nameOf(P1)).toBe('old')
  await expect(db.as(MEMBER, `insert into suggestions (person_id, first_name, last_name, is_rabbi, suggested_by) values ('${P1}', 'x', '', false, '${MEMBER}')`)).rejects.toThrow(/permission denied/)
})

test('merging a person entered twice still works, and the link to the one that went is gone', async () => {
  await claim(MEMBER, P2)
  await suggest(OTHER, P2, 'x')
  await db.as(ADMIN, `select merge_people('${P1}', '${P2}')`)
  expect(await pending(ADMIN)).toEqual([])
  expect(await claim(MEMBER, P1)).toBe(true)
})
