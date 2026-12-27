import { useSyncExternalStore } from 'react'

export type Route =
  | { view: 'tree'; id: string | null }
  | { view: 'people' }
  | { view: 'stats' }
  | { view: 'game' }
  | { view: 'math'; at: string | null }
  | { view: 'history' }
  | { view: 'members' }
  | { view: 'suggestions' }
  | { view: 'path'; a: string | null; b: string | null }

export function parseRoute(hash: string): Route {
  const [view, a, b] = hash.replace(/^#\/?/, '').split('/')
  if (view === 'people' || view === 'stats' || view === 'game' || view === 'history' || view === 'members' || view === 'suggestions') return { view }
  if (view === 'math') return { view, at: a || null }
  // "-" stands for a first person not chosen yet.
  if (view === 'path') return { view, a: a && a !== '-' ? a : null, b: b || null }
  return { view: 'tree', id: (view === 'tree' && a) || null }
}

export const to = {
  tree: (id?: string | null) => (id ? `#/tree/${id}` : '#/tree'),
  people: () => '#/people',
  stats: () => '#/stats',
  game: () => '#/game',
  /** `at`: what to go to on the page. */
  math: (at?: string) => (at ? `#/math/${at}` : '#/math'),
  history: () => '#/history',
  members: () => '#/members',
  suggestions: () => '#/suggestions',
  path: (a?: string | null, b?: string | null) => `#/path/${a ?? '-'}${b ? `/${b}` : ''}`,
}

export const go = (hash: string) => void (window.location.hash = hash)

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
export const useRoute = (): Route => parseRoute(useSyncExternalStore(subscribe, () => window.location.hash))
