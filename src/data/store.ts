import type { Chavruta, Person, Snapshot } from '../domain/types'

export type Session =
  | { status: 'signedOut' }
  /** Signed in, but has not used an invite yet. */
  | { status: 'needsCode'; email: string; /** What became of an invite link that was just tried. */ invite?: 'refused' | 'failed' }
  /** An admin took their access away. */
  | { status: 'blocked'; email: string }
  | { status: 'ready'; userId: string | null; email: string | null; /** As in their Google account. */ name?: string | null; isAdmin: boolean }

/** Thrown by `save` when someone else changed or deleted the row after it was loaded. */
export class ConflictError extends Error {}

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
}

/** What only an admin may do. The database checks this too. */
export interface AdminTools {
  /** Newest first. */
  history(limit: number): Promise<Change[]>
  /** Refused if the row was changed again since. */
  undo(changeId: number): Promise<void>
  /** This change and every later one by the same person. */
  undoFrom(changeId: number): Promise<{ undone: number; skipped: number }>
  /** Moves every chavruta of `extra` to `keep` and deletes `extra`. */
  merge(keep: string, extra: string): Promise<void>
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
  /**
   * Inserts or updates by id. People are written before chavrutas, so new people may be referenced.
   * Rows with a `version` are only updated if nobody changed them since; the others always are.
   */
  save(rows: Partial<Snapshot>): Promise<void>
  deleteChavruta(id: string): Promise<void>
  /** Refused while the person still has chavrutas. */
  deletePerson(id: string): Promise<void>
  /** Shared mode only. */
  readonly admin?: AdminTools
}

/** Anyone who joined may add and correct. Deleting is for whoever added the row, or an admin. */
export function canDelete(session: Session, row: Person | Chavruta): boolean {
  if (session.status !== 'ready') return false
  return session.userId === null || session.isAdmin || row.createdBy === session.userId
}
