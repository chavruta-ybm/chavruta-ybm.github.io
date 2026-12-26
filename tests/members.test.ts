// Roles, taking access away, and the invite link, on the real migrations.
import { beforeEach, expect, test } from 'vitest'
import { openDatabase, uuid, type TestDatabase } from './postgres'

const [ADMIN, MEMBER, OTHER, NEWCOMER] = [1, 2, 3, 4].map(uuid) as [string, string, string, string]
let db: TestDatabase
beforeEach(async () => { db = await openDatabase([ADMIN, MEMBER, OTHER], ADMIN, [NEWCOMER]) })

const value = async (user: string, call: string) => (await db.as(user, `select ${call} as v`)).rows[0]!.v
const setRole = (user: string, member: string, role: string) => db.as(user, `select set_member_role('${member}', '${role}')`)
const add = (user: string, n: number) => db.as(user, `insert into people (id, first_name) values ('${uuid(n)}', 'x')`)

test('only an admin manages members', async () => {
  for (const call of ['member_list()', `set_member_role('${OTHER}', 'admin')`, 'invite_code()', 'new_invite_code()']) {
    await expect(db.as(MEMBER, `select ${call}`)).rejects.toThrow(/admins only/)
    await expect(db.as(null, `select ${call}`)).rejects.toThrow(/permission denied/)
  }
  await expect(db.as(ADMIN, `update members set role = 'admin'`)).rejects.toThrow(/permission denied/)
})

test('the list has names from Google, admins first', async () => {
  await db.exec(`update auth.users set raw_user_meta_data = '{"full_name": "Someone"}' where id = '${MEMBER}'`)
  const { rows } = await db.as(ADMIN, 'select user_id, email, name, role from member_list()')
  expect(rows).toEqual([
    { user_id: ADMIN, email: `${ADMIN}@x`, name: null, role: 'admin' },
    { user_id: MEMBER, email: `${MEMBER}@x`, name: 'Someone', role: 'member' },
    { user_id: OTHER, email: `${OTHER}@x`, name: null, role: 'member' },
  ])
})

test('a new admin can do what admins do, until it is taken back', async () => {
  await setRole(ADMIN, MEMBER, 'admin')
  expect(await value(MEMBER, 'invite_code()')).toBe('right-code')
  await setRole(ADMIN, MEMBER, 'member')
  await expect(db.as(MEMBER, 'select invite_code()')).rejects.toThrow(/admins only/)
})

test('nobody changes their own role, so an admin always remains', async () => {
  await expect(setRole(ADMIN, ADMIN, 'member')).rejects.toThrow(/not your own/)
  await expect(setRole(ADMIN, NEWCOMER, 'member')).rejects.toThrow(/no such member/)
  await expect(setRole(ADMIN, MEMBER, 'owner')).rejects.toThrow(/members_role_check/)
})

test('a blocked person sees and changes nothing, and the link does not let them back', async () => {
  await add(MEMBER, 20)
  await setRole(ADMIN, MEMBER, 'blocked')
  expect((await db.as(MEMBER, 'select * from people')).rows).toEqual([])
  await expect(add(MEMBER, 21)).rejects.toThrow(/row-level security/)
  expect((await db.as(MEMBER, `delete from people where id = '${uuid(20)}' returning id`)).rows).toEqual([])
  expect(await value(MEMBER, `join_yeshiva('right-code')`)).toBe(false)
  // They can tell that they were blocked, and what they added stays.
  expect((await db.as(MEMBER, 'select role from members')).rows).toEqual([{ role: 'blocked' }])
  expect((await db.as(ADMIN, 'select id from people')).rows).toHaveLength(1)

  await setRole(ADMIN, MEMBER, 'member')
  expect((await db.as(MEMBER, 'select id from people')).rows).toHaveLength(1)
})

test('a new link replaces the old one', async () => {
  const fresh = await value(ADMIN, 'new_invite_code()')
  expect(fresh).toMatch(/^[0-9a-f]{32}$/)
  expect(await value(ADMIN, 'invite_code()')).toBe(fresh)
  expect(await value(NEWCOMER, `join_yeshiva('right-code')`)).toBe(false)
  expect(await value(NEWCOMER, `join_yeshiva('${fresh}')`)).toBe(true)
})

test('every member sees who added what is in the tree, by name and never by email', async () => {
  await db.exec(`update auth.users set raw_user_meta_data = '{"full_name": "From Google"}'`)
  const list = async (user: string) => (await db.as(user, 'select * from contributors() order by user_id')).rows
  expect(await list(OTHER)).toEqual([])
  await add(MEMBER, 20)
  await add(ADMIN, 21)
  const google = { person_id: null, name: 'From Google' }
  expect(await list(OTHER)).toEqual([{ user_id: ADMIN, ...google }, { user_id: MEMBER, ...google }])
  // Known in the tree: as that person, without the name from Google.
  await db.as(MEMBER, `select claim_person('${uuid(20)}')`)
  await setRole(ADMIN, MEMBER, 'blocked')
  expect((await list(OTHER))[1]).toEqual({ user_id: MEMBER, person_id: uuid(20), name: null })
  await expect(list(MEMBER)).rejects.toThrow(/members only/)
  await expect(list(NEWCOMER)).rejects.toThrow(/members only/)
  await expect(db.as(null, 'select * from contributors()')).rejects.toThrow(/permission denied/)
})
test('whoever added only a chavruta is there too', async () => {
  await add(ADMIN, 20)
  await add(ADMIN, 21)
  await db.as(MEMBER, `insert into chavrutot (id, person_a, person_b) values ('${uuid(30)}', '${uuid(20)}', '${uuid(21)}')`)
  expect((await db.as(OTHER, 'select user_id from contributors()')).rows).toContainEqual({ user_id: MEMBER })
})
