// Reports of mistakes to the admins, on the real migrations.
import { expect, test } from 'vitest'
import { openDatabase, uuid } from './postgres'

const [ADMIN, MEMBER, OTHER, NEWCOMER] = [1, 2, 3, 4].map(uuid) as [string, string, string, string]
const [A, B, PAIR] = [20, 21, 30].map(uuid) as [string, string, string]

test('any member reports, only they and the admins see it, and either takes it off', async () => {
  const db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN, [NEWCOMER])
  await db.as(ADMIN, `insert into people (id, first_name) values ('${A}', 'x'), ('${B}', 'x')`)
  await db.as(ADMIN, `insert into chavrutot (id, person_a, person_b) values ('${PAIR}', '${A}', '${B}')`)
  const report = (user: string | null, note = 'wrong', on = `'${PAIR}', null`) => db.as(user, `insert into reports (chavruta_id, person_id, note) values (${on}, '${note}')`)
  const seen = async (user: string) => (await db.as(user, 'select note, reported_by from reports order by reported_at')).rows

  await report(MEMBER)
  await report(OTHER, 'also')
  await report(OTHER, 'twice', `null, '${A}'`)
  expect(await seen(MEMBER)).toEqual([{ note: 'wrong', reported_by: MEMBER }])
  expect((await seen(ADMIN)).map((r) => r.reported_by)).toEqual([MEMBER, OTHER, OTHER])

  await expect(report(MEMBER)).rejects.toThrow(/unique/) // one of each member on each thing
  await expect(report(ADMIN, ' ')).rejects.toThrow(/check/)
  await expect(report(ADMIN, 'x'.repeat(501))).rejects.toThrow(/check/)
  await expect(report(ADMIN, 'x', 'null, null')).rejects.toThrow(/about_one/)
  await expect(report(ADMIN, 'x', `'${PAIR}', '${A}'`)).rejects.toThrow(/about_one/)
  await expect(db.as(MEMBER, `insert into reports (person_id, note, reported_by) values ('${A}', 'x', '${OTHER}')`)).rejects.toThrow(/permission denied/)
  await expect(db.as(MEMBER, `update reports set note = 'x'`)).rejects.toThrow(/permission denied/)
  await expect(report(NEWCOMER)).rejects.toThrow(/row-level security/)
  await expect(report(null)).rejects.toThrow(/permission denied/)
  expect(await seen(NEWCOMER)).toEqual([])

  await db.as(MEMBER, 'delete from reports') // only their own
  expect((await seen(ADMIN)).map((r) => r.note)).toEqual(['also', 'twice'])
  await db.as(ADMIN, `delete from chavrutot where id = '${PAIR}'`)
  expect((await seen(ADMIN)).map((r) => r.note)).toEqual(['twice'])

  await db.as(ADMIN, 'select set_read_only(true)')
  await expect(report(MEMBER, 'x', `null, '${A}'`)).rejects.toThrow(/read only/)
  await db.as(ADMIN, 'select set_read_only(false)')
  await db.as(ADMIN, 'delete from reports')
  expect(await seen(OTHER)).toEqual([])
  await db.as(ADMIN, `select set_member_role('${MEMBER}', 'blocked')`)
  await expect(report(MEMBER, 'x', `null, '${A}'`)).rejects.toThrow(/row-level security/)
})
