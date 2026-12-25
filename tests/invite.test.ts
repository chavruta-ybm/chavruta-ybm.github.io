import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { codeFrom, enter, takeInvite } from '../src/data/invite'
import type { Session, Store } from '../src/data/store'

let saved: Map<string, string>
let hash: string
beforeEach(() => {
  saved = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => saved.set(k, v),
    removeItem: (k: string) => saved.delete(k),
  })
  vi.stubGlobal('window', { location: { get hash() { return hash } }, history: { replaceState: (_: unknown, __: string, h: string) => { hash = h } } })
})
afterEach(() => vi.unstubAllGlobals())

function fakeStore(status: Session['status'], right = 'secret-code') {
  const state = { status, joins: 0 }
  const store = {
    session: async () => ({ status: state.status, email: '' }) as Session,
    join: async (code: string) => {
      state.joins++
      if (code !== right) return false
      state.status = 'ready'
      return true
    },
  } as unknown as Store
  return { store, state }
}

test('a link or a bare code both give the code', () => {
  expect(codeFrom('https://x.test/app/#/join/secret-code')).toBe('secret-code')
  expect(codeFrom(' secret-code ')).toBe('secret-code')
  expect(codeFrom(`#/join/${encodeURIComponent('קוד של הישיבה')}`)).toBe('קוד של הישיבה')
})

test('the code waits through sign-in, then joins once without asking', async () => {
  hash = '#/join/secret-code'
  expect(takeInvite()).toBe(true)
  expect(hash).toBe('#/tree')
  const { store, state } = fakeStore('signedOut')
  expect((await enter(store)).status).toBe('signedOut')
  state.status = 'needsCode'
  const both = await Promise.all([enter(store), enter(store)])
  expect(both.map((s) => s.status)).toEqual(['ready', 'ready'])
  expect(state.joins).toBe(1)
  expect(saved.size).toBe(0)
})

test('an old link is tried once, and keeps saying it did not work', async () => {
  hash = '#/join/old-code'
  takeInvite()
  const { store, state } = fakeStore('needsCode')
  expect(await enter(store)).toMatchObject({ status: 'needsCode', invite: 'refused' })
  expect(await enter(store)).toMatchObject({ invite: 'refused' })
  expect(state.joins).toBe(1)
})

test('without a connection the invite waits for the next try', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  hash = '#/join/secret-code'
  takeInvite()
  const { store } = fakeStore('needsCode')
  const { join } = store
  store.join = async () => { throw new Error('offline') }
  expect(await enter(store)).toMatchObject({ status: 'needsCode', invite: 'failed' })
  store.join = join
  expect((await enter(store)).status).toBe('ready')
})

test('other addresses are left alone', () => {
  hash = '#/people'
  expect(takeInvite()).toBe(false)
  expect(hash).toBe('#/people')
})
