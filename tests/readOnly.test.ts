// The switch to viewing only, on the real migrations.
import { expect, test } from 'vitest'
import { openDatabase, uuid } from './postgres'

const [ADMIN, MEMBER] = [1, 2].map(uuid) as [string, string]

test('viewing only: nobody changes the tree, admins too, until it is turned off', async () => {
  const db = await openDatabase([ADMIN, MEMBER], ADMIN)
  const isOn = async () => (await db.as(MEMBER, 'select is_read_only() as v')).rows[0]!.v
  const add = (user: string, n: number) => db.as(user, `insert into people (id, first_name) values ('${uuid(n)}', 'x')`)
  for (const n of [20, 21, 22]) await add(MEMBER, n)
  const pair = (user: string, n: number) => db.as(user, `insert into chavrutot (id, person_a, person_b) values ('${uuid(n)}', '${uuid(20)}', '${uuid(21)}')`)
  await pair(MEMBER, 30)
  const suggest = () => db.as(MEMBER, `select suggest_details('${uuid(20)}', 'y', '', false, 40)`)
  await suggest()
  expect(await isOn()).toBe(false)

  await expect(db.as(MEMBER, 'select set_read_only(true)')).rejects.toThrow(/admins only/)
  await expect(db.as(null, 'select set_read_only(true)')).rejects.toThrow(/permission denied/)
  await expect(db.as(ADMIN, 'update settings set read_only = true')).rejects.toThrow(/permission denied/)
  await db.as(ADMIN, 'select set_read_only(true)')
  expect(await isOn()).toBe(true)

  const newest = (await db.query<{ id: number }>('select max(id) as id from history')).rows[0]!.id
  for (const user of [MEMBER, ADMIN])
    for (const attempt of [
      () => add(user, 23), () => db.as(user, `update people set machzor = 40 where id = '${uuid(20)}'`), () => db.as(user, `delete from people where id = '${uuid(22)}'`),
      () => db.as(user, `update chavrutot set topic = 'x' where id = '${uuid(30)}'`), () => db.as(user, `delete from chavrutot where id = '${uuid(30)}'`),
      () => db.as(user, `delete from suggestions`),
    ]) await expect(attempt()).rejects.toThrow(/read only/)
  await expect(suggest()).rejects.toThrow(/read only/)
  await expect(db.as(ADMIN, `select undo_change(${newest})`)).rejects.toThrow(/read only/)
  await expect(db.as(ADMIN, `select merge_people('${uuid(20)}', '${uuid(22)}')`)).rejects.toThrow(/read only/)
  expect((await db.as(MEMBER, 'select id from people')).rows).toHaveLength(3)

  await db.as(ADMIN, 'select set_read_only(false)')
  await add(MEMBER, 23)
  expect(await isOn()).toBe(false)
})
