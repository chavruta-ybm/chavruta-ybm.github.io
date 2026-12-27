// The ranking of the game, on the real migrations.
import { expect, test } from 'vitest'
import { openDatabase, uuid } from './postgres'

const [ADMIN, ANN, BEN, NEWCOMER] = [1, 2, 3, 4].map(uuid) as [string, string, string, string]
const TODAY = `(now() at time zone 'Asia/Jerusalem')::date`

test('the best streak of each, today, this week, this month and ever', async () => {
  const db = await openDatabase([ADMIN, ANN, BEN], ADMIN, [NEWCOMER])
  await db.exec(`update auth.users set raw_user_meta_data = '{"full_name": "from Google"}'`)
  await db.exec(`insert into people (id, first_name) values ('${uuid(20)}', 'Ann'); update members set person_id = '${uuid(20)}' where user_id = '${ANN}'`)
  const save = (user: string | null, n: number) => db.as(user, `select save_streak(${n})`)
  const ranking = async (user: string, period: string) => (await db.as(user, 'select * from game_ranking()')).rows.filter((r) => r.period === period).map((r) => [r.place, r.streak, r.person_id ?? r.name, r.mine])
  expect((await db.as(ANN, 'select * from game_ranking()')).rows).toEqual([])

  await save(ANN, 4)
  await save(ANN, 2) // a shorter one changes nothing
  await save(BEN, 3)
  await save(BEN, 4) // level with her, and after her
  await save(ADMIN, 1)
  expect(await ranking(ANN, 'day')).toEqual([[1, 4, uuid(20), true], [1, 4, 'from Google', false], [3, 1, 'from Google', false]])
  for (const period of ['week', 'month', 'all']) expect(await ranking(ANN, period)).toEqual(await ranking(ANN, 'day'))

  // The bounds: the first day of each, and the day before it.
  const place = async (day: string) => {
    await db.exec(`delete from game_streaks; insert into game_streaks (user_id, day, streak) values ('${BEN}', ${day}, 9)`)
    return Promise.all(['day', 'week', 'month', 'all'].map(async (p) => (await ranking(BEN, p)).length)).then((n) => n.join(''))
  }
  const sunday = `${TODAY} - extract(dow from ${TODAY})::integer`
  const first = `date_trunc('month', ${TODAY})::date`
  expect((await place(sunday))[1]).toBe('1')
  expect((await place(`${sunday} - 1`)).slice(0, 2)).toBe('00')
  expect((await place(first))[2]).toBe('1')
  expect((await place(`${first} - 1`)).replace(/^(.)./, '$1')).toBe('001')
  expect(await place(`${TODAY} - 400`)).toBe('0001')

  // More than one day: the best of them, once.
  await db.exec(`delete from game_streaks; insert into game_streaks (user_id, day, streak) values ('${BEN}', ${TODAY}, 2), ('${BEN}', ${TODAY} - 400, 7)`)
  expect([await ranking(BEN, 'day'), await ranking(BEN, 'all')]).toEqual([[[1, 2, 'from Google', true]], [[1, 7, 'from Google', true]]])

  // Only the first ten, and me.
  await db.exec('delete from game_streaks')
  for (let i = 50; i < 62; i++) {
    await db.exec(`insert into auth.users (id) values ('${uuid(i)}')`)
    await db.as(uuid(i), `select join_yeshiva('right-code')`)
    await save(uuid(i), i)
  }
  await save(BEN, 1)
  expect((await ranking(BEN, 'day')).map((r) => r[1])).toEqual([61, 60, 59, 58, 57, 56, 55, 54, 53, 52, 1])
  expect((await ranking(BEN, 'day')).at(-1)).toEqual([13, 1, 'from Google', true])
  expect(await ranking(ANN, 'day')).toHaveLength(10)

  await db.as(ADMIN, `select set_member_role('${uuid(61)}', 'blocked')`)
  expect((await ranking(ANN, 'day'))[0]![1]).toBe(60)
  await db.as(ADMIN, 'select set_read_only(true)')
  await save(ANN, 99) // the tree is closed, not the game
  expect((await ranking(ANN, 'day'))[0]).toEqual([1, 99, uuid(20), true])

  for (const n of [0, -1, 10001]) await expect(save(ANN, n)).rejects.toThrow(/check constraint/)
  for (const user of [NEWCOMER, uuid(61)]) {
    await expect(save(user, 5)).rejects.toThrow(/members only/)
    await expect(db.as(user, 'select * from game_ranking()')).rejects.toThrow(/members only/)
  }
  for (const sql of ['select save_streak(5)', 'select * from game_ranking()']) await expect(db.as(null, sql)).rejects.toThrow(/permission denied/)
  for (const sql of ['select * from game_streaks', `insert into game_streaks values ('${ANN}', '2026-01-01', 5)`, 'update game_streaks set streak = 5', 'delete from game_streaks'])
    await expect(db.as(ADMIN, sql)).rejects.toThrow(/permission denied/)
})

test('everyone is called as who they said they are, without a right to edit that person', async () => {
  const db = await openDatabase([ADMIN, ANN, BEN], ADMIN, [NEWCOMER])
  await db.exec(`update auth.users set raw_user_meta_data = '{"full_name": "from Google"}'`)
  await db.exec(`insert into people (id, first_name) values ('${uuid(20)}', 'Ann'), ('${uuid(21)}', 'Ben')`)
  await db.as(BEN, 'select save_streak(3)')
  const called = async () => (await db.as(ANN, `select * from game_ranking() where period = 'day'`)).rows.map((r) => [r.person_id, r.name])
  expect(await called()).toEqual([[null, 'from Google']])
  await db.as(BEN, `select play_as('${uuid(21)}')`)
  expect(await called()).toEqual([[uuid(21), null]])
  await expect(db.as(BEN, `update people set first_name = 'x' where id = '${uuid(21)}'`)).rejects.toThrow(/needs approval/)

  // Whoever is known to be Ann is the only one called so.
  await db.as(ANN, `select claim_person('${uuid(20)}')`)
  await db.as(BEN, `select play_as('${uuid(20)}')`)
  expect(await called()).toEqual([[null, 'from Google']])
  await db.as(BEN, `select claim_person('${uuid(21)}')`)
  expect(await called()).toEqual([[uuid(21), null]])
  await expect(db.as(NEWCOMER, `select play_as('${uuid(21)}')`)).rejects.toThrow(/members only/)
  await expect(db.as(null, `select play_as('${uuid(21)}')`)).rejects.toThrow(/permission denied/)
})
