// The adapter against a stand-in for Supabase's REST API. Permissions are tested in database.test.ts.
import { afterEach, expect, test, vi } from 'vitest'
import { DeviceStore } from '../src/data/deviceStore'
import { ConflictError, editsNow, isReadOnlyError } from '../src/data/store'
import { SupabaseStore } from '../src/data/supabaseStore'

type Handler = (url: URL, init: RequestInit) => unknown
function storeWith(handler: Handler) {
  const calls: { url: URL; method: string; body: string }[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    calls.push({ url, method: init.method ?? 'GET', body: String(init.body ?? '') })
    return new Response(JSON.stringify(handler(url, init)), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  return { store: new SupabaseStore('https://example.test', 'anon'), calls }
}
afterEach(() => vi.unstubAllGlobals())

const personRow = (n: number) => ({ id: `p${n}`, first_name: `f${n}`, last_name: '', is_rabbi: n === 0, machzor: 35, created_by: 'u', updated_at: 'v1' })

test('loads past the 1000-row page limit and maps the columns', async () => {
  const all = Array.from({ length: 1500 }, (_, i) => personRow(i))
  const pair = { id: 'c', person_a: 'p0', person_b: 'p1', from_year: 5784, to_year: 5785, seder: 'noon', same_shiur: true, topic: 'x', unverified: true, created_by: null, updated_at: 'v2' }
  const { store } = storeWith((url) => {
    const start = Number(url.searchParams.get('offset') ?? 0)
    return url.pathname.endsWith('/people') ? all.slice(start, start + 1000) : [pair].slice(start)
  })
  const data = await store.load()
  expect(data.people).toHaveLength(1500)
  expect(data.people[0]).toEqual({ id: 'p0', firstName: 'f0', lastName: '', isRabbi: true, machzor: 35, createdBy: 'u', version: 'v1' })
  expect(data.chavrutot).toEqual([{ id: 'c', personA: 'p0', personB: 'p1', fromYear: 5784, toYear: 5785, seder: 'noon', sameShiur: true, topic: 'x', unverified: true, createdBy: null, version: 'v2' }])
})

test('what opening needs is asked for together with the session, used once, and not kept for whoever is not a member', async () => {
  let role: string | null = 'member'
  const { store, calls } = storeWith((url) => (url.pathname.endsWith('/members') ? (role ? [{ role, person_id: null }] : []) : url.pathname.includes('/rpc/') ? true : []))
  const user = { id: 'u', email: 'a@example.com', user_metadata: {} }
  vi.spyOn((store as unknown as { db: { auth: { getSession(): Promise<unknown> } } }).db.auth, 'getSession').mockResolvedValue({ data: { session: { user } } })
  const asked = (what: string) => calls.filter((c) => c.url.pathname.endsWith(what)).length
  expect((await store.session()).status).toBe('ready')
  const before = asked('/people')
  expect(before).toBeGreaterThan(0)
  await Promise.all([store.load(), store.readOnly()])
  expect([asked('/people'), asked('/is_read_only')]).toEqual([before, 1])
  await store.load() // again: what there is now, not the same answer
  expect(asked('/people')).toBe(before * 2)
  for (const [other, status] of [['blocked', 'blocked'], [null, 'needsCode']] as const) {
    role = other
    expect((await store.session()).status).toBe(status)
    const now = asked('/people')
    await store.load()
    expect(asked('/people')).toBeGreaterThan(now)
  }
})

test('whether anybody changed the tree since it was loaded', async () => {
  const answer = (people: [number, string], chavrutot: [number, string]) => vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const [n, last] = String(input).includes('/people') ? people : chavrutot
    return new Response(JSON.stringify(n ? [{ updated_at: last }] : []), { status: 200, headers: { 'content-type': 'application/json', 'content-range': n ? `0-0/${n}` : '*/0' } })
  })
  const { store } = storeWith(() => [])
  const person = (version: string) => ({ id: version, firstName: 'f', lastName: '', isRabbi: false, machzor: null, createdBy: null, version })
  const loaded = { people: [person('2026-12-25T08:00:00.12+00:00'), person('2026-12-25T08:00:00+00:00')], chavrutot: [] }
  const last = '2026-12-25T08:00:00.12+00:00'
  answer([2, last], [0, ''])
  expect(await store.changedSince(loaded)).toBe(false)
  answer([1, last], [0, '']) // deleted
  expect(await store.changedSince(loaded)).toBe(true)
  answer([2, '2026-12-25T08:00:00.123+00:00'], [0, '']) // changed
  expect(await store.changedSince(loaded)).toBe(true)
  answer([2, last], [1, last]) // added
  expect(await store.changedSince(loaded)).toBe(true)
})

test('writes people before chavrutas', async () => {
  const { store, calls } = storeWith(() => [])
  await store.save({
    people: [{ id: 'p', firstName: 'f', lastName: 'l', isRabbi: false, machzor: null, createdBy: 'forged' }],
    chavrutot: [{ id: 'c', personA: 'a', personB: 'p', fromYear: null, toYear: null, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null }],
  })
  expect(calls.map((c) => [c.method, c.url.pathname])).toEqual([['POST', '/rest/v1/people'], ['POST', '/rest/v1/chavrutot']])
  expect(calls[0]!.body).not.toContain('forged')
})

test('an edit only lands on the version that was loaded', async () => {
  const edited = { id: 'p', firstName: 'f', lastName: 'l', isRabbi: false, machzor: null, createdBy: 'u', version: '2026-12-25T08:00:00.123456+00:00' }
  const { store, calls } = storeWith(() => [{ id: 'p' }])
  await store.save({ people: [edited] })
  expect(calls[0]!.method).toBe('PATCH')
  expect(calls[0]!.url.searchParams.get('updated_at')).toBe(`eq.${edited.version}`)
  await expect(storeWith(() => []).store.save({ people: [edited] })).rejects.toThrow(ConflictError)
})

test('a changed row gives up its years before a new one takes them, and nothing is added if it was changed by another', async () => {
  const row = { id: 'c', personA: 'a', personB: 'b', fromYear: 5783, toYear: 5783, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null }
  const split = { chavrutot: [{ ...row, id: 'new', fromYear: 5786, toYear: 5786 }, { ...row, version: 'v1' }] }
  const { store, calls } = storeWith(() => [{ id: 'c' }])
  await store.save(split)
  expect(calls.map((c) => c.method)).toEqual(['PATCH', 'POST'])
  const late = storeWith(() => [])
  await expect(late.store.save(split)).rejects.toThrow(ConflictError)
  expect(late.calls.map((c) => c.method)).toEqual(['PATCH'])
})

test('history names who did what', async () => {
  const { store } = storeWith((url) => url.pathname.endsWith('/members')
    ? [{ user_id: 'u', email: 'a@example.com' }]
    : [{ id: 7, table_name: 'people', action: 'DELETE', old_row: personRow(1), new_row: null, changed_by: 'u', changed_at: 'now' }])
  const [change] = await store.admin.history(10)
  expect(change).toMatchObject({ id: 7, at: 'now', by: 'a@example.com', action: 'deleted', before: { firstName: 'f1' }, after: null })
})

test('history can leave out one account, and keeps what was done in the dashboard', async () => {
  const { store, calls } = storeWith(() => [])
  await store.admin.history(10, 'u')
  await store.admin.history(10)
  const asked = calls.filter((c) => c.url.pathname.endsWith('/history')).map((c) => c.url.searchParams.get('or'))
  expect(asked).toEqual(['(changed_by.is.null,changed_by.neq.u)', null])
})

test('history goes past the 1000-row page limit', async () => {
  const { store, calls } = storeWith((url) => {
    if (url.pathname.endsWith('/members')) return []
    const below = Number(url.searchParams.get('id')?.replace('lt.', '') ?? 1301)
    return Array.from({ length: Math.min(Number(url.searchParams.get('limit')), below - 1) }, (_, i) => (
      { id: below - 1 - i, table_name: 'people', action: 'INSERT', old_row: null, new_row: personRow(1), changed_by: null, changed_at: 'now' }))
  })
  const changes = await store.admin.history(2100)
  expect(changes.map((c) => c.id)).toEqual(Array.from({ length: 1300 }, (_, i) => 1300 - i))
  expect(calls).toHaveLength(3)
})

test('members come with their role, and a role change names the member', async () => {
  const { store, calls } = storeWith(() => [{ user_id: 'u', name: 'n', email: 'a@example.com', role: 'admin', joined_at: 'then', person_id: 'p' }])
  expect(await store.admin.members()).toEqual([{ id: 'u', name: 'n', email: 'a@example.com', role: 'admin', joinedAt: 'then', personId: 'p' }])
  await store.admin.setRole('u', 'blocked')
  expect(calls[1]!.url.pathname).toBe('/rest/v1/rpc/set_member_role')
  expect(JSON.parse(calls[1]!.body)).toEqual({ member: 'u', new_role: 'blocked' })
})

test('suggestions come oldest first, with who suggested, and are approved on the version that was seen', async () => {
  const row = (id: string, at: string) => ({ id, person_id: 'p', first_name: 'f', last_name: '', is_rabbi: false, machzor: null, suggested_by: 'u', suggested_at: at })
  const { store, calls } = storeWith((url) => url.pathname.endsWith('/members') ? [{ user_id: 'u', email: 'a@example.com' }]
    : url.pathname.endsWith('/suggestions') ? [row('late', '2'), row('early', '1')] : null)
  const found = await store.corrections.pending()
  expect(found.map((s) => [s.id, s.email, s.person.id])).toEqual([['early', 'a@example.com', 'p'], ['late', 'a@example.com', 'p']])
  await store.admin.approve(found[0]!, { ...found[0]!.person, version: 'v1' })
  expect(calls.at(-1)!.url.pathname).toBe('/rest/v1/rpc/approve_suggestion')
  expect(JSON.parse(calls.at(-1)!.body)).toEqual({ suggestion: 'early', seen: 'v1' })
})

test('whose details are saved at once', () => {
  const { store } = storeWith(() => [])
  const as = (isAdmin: boolean, personId: string | null) => ({ status: 'ready' as const, userId: 'u', email: null, isAdmin, personId })
  expect(editsNow(store, as(false, null), 'p', 'p')).toBe(true) // the account is linked on this save
  expect(editsNow(store, as(false, null), 'p', 'q')).toBe(false)
  expect(editsNow(store, as(false, 'q'), 'p', 'p')).toBe(false) // says to be p, but already saved as q
  expect(editsNow(store, as(false, 'q'), 'p', 'q')).toBe(true)
  expect(editsNow(store, as(true, null), null, 'q')).toBe(true)
  expect(editsNow(new DeviceStore(), as(false, null), null, 'q')).toBe(true)
})

test('a delete the database ignored is reported as a failure', async () => {
  await expect(storeWith(() => []).store.deletePerson('p')).rejects.toThrow(/not allowed/)
  await expect(storeWith(() => [{ id: 'p' }]).store.deletePerson('p')).resolves.toBeUndefined()
})

test('nobody is signed in at first', async () => {
  expect(await storeWith(() => []).store.session()).toEqual({ status: 'signedOut' })
})

test('who added what is asked for in one call', async () => {
  const { store, calls } = storeWith(() => [{ user_id: 'u', person_id: 'p1', name: null }])
  expect(await store.contributors()).toEqual([{ id: 'u', personId: 'p1', name: null }])
  expect(calls[0]!.url.pathname).toBe('/rest/v1/rpc/contributors')
})

test('viewing only is asked for, set, and known by the error of a change that was refused', async () => {
  const { store, calls } = storeWith(() => true)
  expect(await store.readOnly()).toBe(true)
  await store.admin.setReadOnly(false)
  expect([calls[1]!.url.pathname, JSON.parse(calls[1]!.body)]).toEqual(['/rest/v1/rpc/set_read_only', { on_now: false }])
  expect([{ message: 'read only' }, new Error('x'), null].map(isReadOnlyError)).toEqual([true, false, false])
})

test('a report is about a chavruta or a person, and comes with who sent it', async () => {
  const { store, calls } = storeWith((url, init) => init.method === 'POST' ? null : url.pathname.endsWith('/members') ? [{ user_id: 'u', email: 'a@example.com' }]
    : [{ id: '2', chavruta_id: null, person_id: 'p', note: 'b', reported_by: 'gone', reported_at: '2' }, { id: '1', chavruta_id: 'c', person_id: null, note: 'a', reported_by: 'u', reported_at: '1' }])
  await store.reports.send({ chavruta: 'c' }, 'n')
  await store.reports.send({ person: 'p' }, 'n')
  expect(calls.map((c) => JSON.parse(c.body))).toEqual([{ chavruta_id: 'c', person_id: null, note: 'n' }, { chavruta_id: null, person_id: 'p', note: 'n' }])
  expect(await store.reports.pending()).toEqual([
    { id: '1', on: { chavruta: 'c' }, note: 'a', by: 'u', email: 'a@example.com', at: '1' }, { id: '2', on: { person: 'p' }, note: 'b', by: 'gone', email: null, at: '2' }])
})

test('the ranking of the game', async () => {
  const { store, calls } = storeWith(() => [{ period: 'day', place: 1, streak: 4, person_id: 'p1', name: null, mine: true }])
  expect(await store.ranking.load('p1')).toEqual([{ period: 'day', place: 1, streak: 4, personId: 'p1', name: null, mine: true }])
  await store.ranking.save(5)
  expect(calls.map((c) => c.url.pathname)).toEqual(['/rest/v1/rpc/play_as', '/rest/v1/rpc/game_ranking', '/rest/v1/rpc/save_streak'])
  expect(JSON.parse(calls[2]!.body)).toEqual({ n: 5 })
})
