// How much the site is used, on the real migrations.
import { expect, test } from 'vitest'
import { openDatabase, uuid } from './postgres'

const [ADMIN, MEMBER, OTHER, NEWCOMER] = [1, 2, 3, 4].map(uuid) as [string, string, string, string]

test('numbers for every member, and never who', async () => {
  const db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN, [NEWCOMER])
  const activity = async (user: string) => (await db.as(user, 'select activity() as v')).rows[0]!.v as { days: Record<string, unknown>[] } & Record<string, unknown>
  await db.exec(`update members set joined_at = '2026-12-24T10:00:00Z'`)
  const empty = await activity(OTHER)
  expect(empty).toEqual({ members: 3, contributors: 0, loaded: 0, confirmed: 0, days: [{ day: '2026-12-24', joined: 3, added: 0, changed: 0, deleted: 0 }] })

  const people = (from: number, n: number) => Array.from({ length: n }, (_, i) => `('${uuid(from + i)}', 'x')`).join(', ')
  await db.as(ADMIN, `insert into people (id, first_name) values ${people(100, 6)}`) // a list
  await db.as(MEMBER, `insert into people (id, first_name) values ${people(20, 2)}`)
  await db.as(ADMIN, `insert into chavrutot (id, person_a, person_b, unverified) values ('${uuid(30)}', '${uuid(20)}', '${uuid(21)}', true)`)
  await db.as(MEMBER, `update chavrutot set unverified = false where id = '${uuid(30)}'`)
  await db.as(MEMBER, `update chavrutot set unverified = false where id = '${uuid(30)}'`) // nothing new
  await db.as(ADMIN, `delete from people where id = '${uuid(100)}'`)
  // Just after midnight in Israel, when it is still the day before in UTC.
  await db.exec(`update history set changed_at = '2026-12-25T22:30:00Z' where action <> 'INSERT'; update history set changed_at = '2026-12-25T08:00:00Z' where action = 'INSERT' and row_id::text not like '%10_'`)
  await db.exec(`update history set changed_at = '2026-12-25T08:00:01Z' where row_id = '${uuid(30)}' and action = 'INSERT'`)
  const now = await activity(OTHER)
  expect(now).toMatchObject({ members: 3, contributors: 2, loaded: 6, confirmed: 1 })
  expect(now.days).toEqual([
    { day: '2026-12-24', joined: 3, added: 0, changed: 0, deleted: 0 },
    { day: '2026-12-25', joined: 0, added: 3, changed: 0, deleted: 0 },
    { day: '2026-12-26', joined: 0, added: 0, changed: 1, deleted: 1 },
  ])
  expect(JSON.stringify(now)).not.toContain('0000-4000')

  await db.as(ADMIN, `select set_member_role('${MEMBER}', 'blocked')`)
  expect((await activity(OTHER)).members).toBe(2)
  for (const user of [MEMBER, NEWCOMER]) await expect(activity(user)).rejects.toThrow(/members only/)
  await expect(db.as(null, 'select activity()')).rejects.toThrow(/permission denied/)
})
