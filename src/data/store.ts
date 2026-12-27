import type { Chavruta, Person, Snapshot } from '../domain/types'

export type Session =
  | { status: 'signedOut' }
  /** Signed in, but has not used an invite yet. */
  | { status: 'needsCode'; email: string; /** What became of an invite link that was just tried. */ invite?: 'refused' | 'failed' }
  /** An admin took their access away. */
  | { status: 'blocked'; email: string }
  | { status: 'ready'; userId: string | null; email: string | null; /** As in their Google account. */ name?: string | null; isAdmin: boolean; /** Who they are in the tree, once they saved their own details. */ personId?: string | null }

/** Thrown by `save` when someone else changed or deleted the row after it was loaded. */
export class ConflictError extends Error {}

/** Whether a change was refused because the tree is for viewing only. */
export const isReadOnlyError = (e: unknown): boolean => (e as { message?: string } | null)?.message === 'read only'

export interface Change {
  id: number
  at: string
  /** Email of whoever did it. Null when done in the dashboard, or when they are no longer a member. */
  by: string | null
  action: 'added' | 'changed' | 'deleted'
  before: Person | Chavruta | null
  after: Person | Chavruta | null
}

export const ROLES = ['member', 'admin', 'blocked'] as const

export interface Member {
  id: string
  /** As in their Google account. */
  name: string | null
  email: string | null
  role: (typeof ROLES)[number]
  joinedAt: string
  /** Who they are in the tree, if known. */
  personId: string | null
}

/** Whoever added something to the tree. For everyone, so without the email. */
export interface Contributor {
  /** Account, as in `createdBy`. */
  id: string
  /** Who they are in the tree, if known. */
  personId: string | null
  /** As in their Google account, only when `personId` is not known. */
  name: string | null
}

/** What was done in one day, or in a few together. */
export interface ActivityDay {
  /** 2026-12-26, in Israel. The first one, of a few together. */
  day: string
  /** New members. */
  joined: number
  added: number
  changed: number
  deleted: number
}

/** How much the site is used: numbers only, never who. */
export interface Activity {
  members: number
  /** Accounts that added or changed something. */
  contributors: number
  /** Rows from lists that were loaded. They are not in `days`. */
  loaded: number
  /** Chavrutas of an old list that one of the two, or an admin, confirmed. */
  confirmed: number
  /** Only days on which something was done, the first one first. */
  days: ActivityDay[]
}

/** A change to somebody's details that waits for an admin. */
export interface Suggestion {
  id: string
  /** The person as they would be. The id is of the person in the tree. */
  person: Person
  /** Account that suggested it. */
  by: string
  /** Null when no longer a member. Only an admin is told. */
  email: string | null
  at: string
}

export const PERIODS = ['day', 'week', 'month', 'all'] as const
export type Period = (typeof PERIODS)[number]

/** One line of the game's ranking: a member's longest streak of right answers in that period. */
export interface RankedStreak {
  period: Period
  /** Those who are level share it. */
  place: number
  streak: number
  /** Who they said they are in the tree. Then `name` is null. */
  personId: string | null
  /** From their Google account, if it has one. */
  name: string | null
  mine: boolean
}

/** Shared mode: the ranking of the game. */
export interface Ranking {
  /** In each period the first ones, and your own line when it is lower. In the order of the places. */
  /** `me` is who this device says is using it, so that others see that name too. */
  load(me: string | null): Promise<RankedStreak[]>
  /** Kept only when it is your longest today. */
  save(streak: number): Promise<void>
}

/** What a report is about: the id of one of them. */
export type ReportOn = { chavruta: string } | { person: string }

/** Somebody says that something in the tree is wrong. */
export interface Report {
  id: string
  on: ReportOn
  note: string
  /** Account that reported it. */
  by: string
  /** Null when no longer a member. Only an admin is told. */
  email: string | null
  at: string
}

/** Shared mode: anyone tells the admins of a mistake, also in what is not about them. */
export interface Reports {
  send(on: ReportOn, note: string): Promise<void>
  /** Your own that are waiting. For an admin, everybody's. Oldest first. */
  pending(): Promise<Report[]>
  /** Taking your own back, or an admin who has dealt with one. */
  close(reportId: string): Promise<void>
}

/** Shared mode: everyone edits their own details, and suggests changes to others'. The database checks this too. */
export interface Corrections {
  /** Says who this account is. False when it is already somebody else, or that person is another account's. */
  claim(personId: string): Promise<boolean>
  suggest(person: Person): Promise<void>
  /** Your own that are waiting. For an admin, everybody's. Oldest first. */
  pending(): Promise<Suggestion[]>
  /** Taking your own back, or an admin turning one down. */
  dismiss(suggestionId: string): Promise<void>
}

/** What only an admin may do. The database checks this too. */
export interface AdminTools {
  /** Newest first. `exceptBy`: without what this account did. */
  history(limit: number, exceptBy?: string | null): Promise<Change[]>
  /** Refused if the row was changed again since. */
  undo(changeId: number): Promise<void>
  /** This change and every later one by the same person. */
  undoFrom(changeId: number): Promise<{ undone: number; skipped: number }>
  /** Moves every chavruta of `extra` to `keep` and deletes `extra`. */
  merge(keep: string, extra: string): Promise<void>
  /** `current` is the person as the admin saw them. Refused if they were changed since. */
  approve(suggestion: Suggestion, current: Person): Promise<void>
  /** Forgets who a member is in the tree, so that they can choose again. */
  unlink(memberId: string): Promise<void>
  /** Once it is on, nothing changes until it is turned off. */
  setReadOnly(on: boolean): Promise<void>
  /** Admins first. */
  members(): Promise<Member[]>
  /** Refused for your own role, so that an admin always remains. */
  setRole(memberId: string, role: Member['role']): Promise<void>
  /** Null when there is none yet. */
  inviteCode(): Promise<string | null>
  /** Makes a new code. The old one stops working. */
  newInviteCode(): Promise<string>
}

/**
 * The only door between the app and wherever the data lives. To move to another backend,
 * write one class that implements this and pick it in `src/data/index.ts`.
 */
export interface Store {
  /** 'device': this browser only. 'shared': everyone in the yeshiva sees the same tree. 'demo': sample data, not saved. */
  readonly kind: 'device' | 'shared' | 'demo'
  session(): Promise<Session>
  signIn(): Promise<void>
  signOut(): Promise<void>
  /** Returns false when the code is wrong. */
  join(code: string): Promise<boolean>

  load(): Promise<Snapshot>
  /** Shared mode only: whether anybody changed the tree since this was loaded. Quick, so that it can be asked often. */
  changedSince?(loaded: Snapshot): Promise<boolean>
  /**
   * Inserts or updates by id. People are written before chavrutas, so new people may be referenced.
   * Rows with a `version` are only updated if nobody changed them since; the others always are.
   */
  save(rows: Partial<Snapshot>): Promise<void>
  deleteChavruta(id: string): Promise<void>
  /** Refused while the person still has chavrutas. */
  deletePerson(id: string): Promise<void>
  /** Shared mode only: the tree is for viewing only for now, and nobody can change it. */
  readOnly?(): Promise<boolean>
  /** Shared mode only. */
  activity?(): Promise<Activity>
  readonly ranking?: Ranking
  /** Shared mode only: who added the rows that are there now. */
  contributors?(): Promise<Contributor[]>
  /** Shared mode only. Without it, everyone edits everything. */
  readonly corrections?: Corrections
  /** Shared mode only. */
  readonly reports?: Reports
  /** Shared mode only. */
  readonly admin?: AdminTools
}

/** Whether a change to this person's details is saved at once, or waits for an admin. `me` is who the user says they are. */
export function editsNow(store: Store, session: Session, me: string | null, personId: string): boolean {
  if (session.status !== 'ready') return false
  return !store.corrections || session.isAdmin || (session.personId ?? me) === personId
}

/** Anyone who joined may add and correct. Deleting is for whoever added the row, or an admin. */
export function canDelete(session: Session, row: Person | Chavruta): boolean {
  if (session.status !== 'ready') return false
  return session.userId === null || session.isAdmin || row.createdBy === session.userId
}
