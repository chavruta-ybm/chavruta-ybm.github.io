import { createContext, useContext } from 'react'
import type { AdminTools, Contributor, Report, Session, Store, Suggestion } from '../data/store'
import type { Graph } from '../domain/graph'
import type { Chavruta, Person, Snapshot } from '../domain/types'

export interface AppState {
  store: Store
  session: Session
  data: Snapshot
  /** All years. The tree view builds its own filtered graph. */
  graph: Graph
  /** Set only in shared mode, for an admin. */
  admin: AdminTools | null
  me: string | null
  /** Changes to people's details that wait for an admin: your own, or everybody's for an admin. */
  suggestions: Suggestion[]
  /** Mistakes that wait for an admin: those you reported, or everybody's for an admin. Null where there are no reports. */
  reports: Report[] | null
  /** Nobody can change the tree for now, so what changes it is not offered. */
  readOnly: boolean
  /** Who added what is in the tree. Null when that is not known here: on one device, or if it did not load. */
  contributors: Contributor[] | null
  /** For an admin: how many changes others made since the admin last looked at them, on this device. */
  news: number
  /** The newest change the admin has seen. Null before the first look. */
  seenChange: number | null
  setSeenChange(id: number): void
  setMe(id: string | null): void
  /** Runs a change, reloads, and returns whether it worked. */
  change(action: () => Promise<void>, failure?: string): Promise<boolean>
  /** Asks inside the page. window.confirm is blocked when the app is embedded. */
  confirm(question: string, yes?: string): Promise<boolean>
  notify(text: string): void
  editChavruta(draft: ChavrutaDraft): void
  editPerson(person: Person): void
  mergeInto(person: Person): void
}

export type ChavrutaDraft = { existing: Chavruta } | { withPerson: string | null }

export const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
  const app = useContext(AppContext)
  if (!app) throw new Error('useApp outside AppContext')
  return app
}
