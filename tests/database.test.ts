// Runs the real migrations in an in-process Postgres and checks the permission rules.
import { beforeAll, expect, test } from 'vitest'
import { SEDARIM } from '../src/domain/types'
import { openDatabase, uuid, type TestDatabase } from './postgres'

const [ADMIN, MEMBER, OTHER, STRANGER, GUESSER] = [1, 2, 3, 4, 5].map(uuid) as [string, string, string, string, string]
const [P1, P2, P3] = [11, 12, 13].map(uuid) as [string, string, string]
let db: TestDatabase
const as = (user: string | null, sql: string) => db.as(user, sql)
const addPerson = (id: string) => `insert into people (id, first_name) values ('${id}', 'x')`
const addPair = (id: number, a: string, b: string, from: number | null, to = from) =>
  `insert into chavrutot (id, person_a, person_b, from_year, to_year) values ('${uuid(id)}', '${a}', '${b}', ${from}, ${to})`

beforeAll(async () => {
  db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN, [STRANGER, GUESSER])
  await as(MEMBER, addPerson(P1))
  await as(MEMBER, addPerson(P2))
  await as(OTHER, addPerson(P3))
  await as(MEMBER, addPair(21, P1, P2, 5783, 5784))
})

test('outsiders see and change nothing', async () => {
  await expect(as(null, 'select * from people')).rejects.toThrow(/permission denied/)
  await expect(as(null, `select join_yeshiva('right-code')`)).rejects.toThrow(/permission denied/)
  expect((await as(STRANGER, 'select * from people')).rows).toEqual([])
  expect((await as(STRANGER, 'select * from chavrutot')).rows).toEqual([])
  await expect(as(STRANGER, addPerson(uuid(90)))).rejects.toThrow(/row-level security/)
})

test('nobody can read the join code or promote themselves', async () => {
  await expect(as(ADMIN, 'select * from settings')).rejects.toThrow(/permission denied/)
  await expect(as(MEMBER, `update members set role = 'admin'`)).rejects.toThrow(/permission denied/)
  await expect(as(STRANGER, `insert into members (user_id) values ('${STRANGER}')`)).rejects.toThrow(/permission denied/)
  expect((await as(MEMBER, 'select * from members')).rows).toHaveLength(1)
})

test('making a new invite link replaces the old code', async () => {
  const make = `insert into settings (join_code) values (replace(gen_random_uuid()::text, '-', ''))
    on conflict (only_row) do update set join_code = excluded.join_code returning join_code`
  await db.exec('begin')
  const code = (await db.query<{ join_code: string }>(make)).rows[0]!.join_code
  expect(code).toMatch(/^[0-9a-f]{32}$/)
  expect((await db.query('select join_code from settings')).rows).toEqual([{ join_code: code }])
  await db.exec('rollback')
})

test('guessing the join code is limited', async () => {
  for (let i = 0; i < 10; i++) expect((await as(GUESSER, `select join_yeshiva('wrong')`)).rows[0]).toEqual({ join_yeshiva: false })
  await expect(as(GUESSER, `select join_yeshiva('right-code')`)).rejects.toThrow(/too many attempts/)
})

test('members read everything, and correcting a row does not take over who added it', async () => {
  expect((await as(OTHER, 'select * from people')).rows).toHaveLength(3)
  await as(OTHER, `select claim_person('${P1}')`) // whose details may be changed: corrections.test.ts
  await as(OTHER, `update people set first_name = 'fixed', created_by = '${OTHER}' where id = '${P1}'`)
  const { rows } = await as(MEMBER, `select first_name, created_by from people where id = '${P1}'`)
  expect(rows).toEqual([{ first_name: 'fixed', created_by: MEMBER }]) // authorship cannot be taken over
})

test('the author cannot be forged', async () => {
  await as(OTHER, `insert into people (id, first_name, created_by) values ('${uuid(50)}', 'x', '${MEMBER}')`)
  expect((await as(OTHER, `select created_by from people where id = '${uuid(50)}'`)).rows).toEqual([{ created_by: OTHER }])
})

test('bad chavrutas are refused', async () => {
  await expect(as(MEMBER, addPair(30, P2, P1, 5786))).rejects.toThrow(/ordered_pair/)
  await expect(as(MEMBER, addPair(31, P1, P1, 5786))).rejects.toThrow(/ordered_pair/)
  await expect(as(MEMBER, addPair(32, P1, P3, 5786, 5785))).rejects.toThrow(/years_in_order|range/)
  await expect(as(MEMBER, addPair(33, P1, P3, 5786, null))).rejects.toThrow(/both_years_or_none/)
  await expect(as(MEMBER, addPair(34, P1, P2, 5784, 5785))).rejects.toThrow(/no_overlap/)
  await as(MEMBER, addPair(35, P1, P2, 5786))
  await as(MEMBER, addPair(36, P1, P2, null))
  await expect(as(MEMBER, addPair(37, P1, P2, null))).rejects.toThrow(/one_unknown_period/)
})

test('one row per seder', async () => {
  const set = (id: number, what: string) => as(MEMBER, `update chavrutot set ${what} where id = '${uuid(id)}'`)
  await as(MEMBER, addPair(38, P1, P2, 5790))
  await set(38, `seder = 'morning'`)
  await as(MEMBER, addPair(39, P1, P2, 5790)) // same year, seder not given
  await expect(set(39, `seder = 'morning'`)).rejects.toThrow(/no_overlap/)
  await set(39, `seder = 'evening'`)
  await expect(set(39, `seder = 'night'`)).rejects.toThrow(/seder/)
  for (const seder of SEDARIM.filter((s) => s !== 'morning')) await set(39, `seder = '${seder}'`)
})

test('deleting: author or admin only, and never someone who has chavrutas', async () => {
  const del = (table: string, id: string) => `delete from ${table} where id = '${id}' returning id`
  await as(MEMBER, addPair(40, P2, P3, 5780))
  expect((await as(OTHER, del('chavrutot', uuid(40)))).rows).toHaveLength(0)
  await expect(as(ADMIN, del('people', P3))).rejects.toThrow(/foreign key/)
  expect((await as(MEMBER, del('chavrutot', uuid(40)))).rows).toHaveLength(1)
  expect((await as(ADMIN, del('people', P3))).rows).toHaveLength(1)
})

test('every change is kept in history, for admins only', async () => {
  const { rows } = await as(ADMIN, `select action, changed_by, old_row->>'first_name' as was from history where row_id = '${P1}' order by id`)
  expect(rows).toEqual([
    { action: 'INSERT', changed_by: MEMBER, was: null },
    { action: 'UPDATE', changed_by: OTHER, was: 'x' },
  ])
  expect((await as(MEMBER, 'select * from history')).rows).toEqual([])
})

test('deleting an account keeps what it added', async () => {
  await db.exec(`delete from auth.users where id = '${OTHER}'`)
  expect((await db.query(`select created_by from people where id = '${uuid(50)}'`)).rows).toEqual([{ created_by: null }])
})
