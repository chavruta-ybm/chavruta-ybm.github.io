import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Chavruta, Person, Seder, Snapshot } from '../domain/types'
import { ConflictError, type Activity, type AdminTools, type Change, type Contributor, type Corrections, type Member, type Period, type Ranking, type Report, type Reports, type Session, type Store, type Suggestion } from './store'

interface PersonRow {
  id: string
  first_name: string
  last_name: string
  is_rabbi: boolean
  machzor: number | null
  created_by: string | null
  updated_at: string
}
interface ChavrutaRow {
  id: string
  person_a: string
  person_b: string
  from_year: number | null
  to_year: number | null
  seder: Seder | null
  same_shiur: boolean
  topic: string
  unverified: boolean
  created_by: string | null
  updated_at: string
}
interface SuggestionRow {
  id: string
  person_id: string
  first_name: string
  last_name: string
  is_rabbi: boolean
  machzor: number | null
  suggested_by: string
  suggested_at: string
}
interface ReportRow {
  id: string
  chavruta_id: string | null
  person_id: string | null
  note: string
  reported_by: string
  reported_at: string
}
interface HistoryRow {
  id: number
  table_name: 'people' | 'chavrutot'
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_row: PersonRow | ChavrutaRow | null
  new_row: PersonRow | ChavrutaRow | null
  changed_by: string | null
  changed_at: string
}

const toPerson = (r: PersonRow): Person => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  isRabbi: r.is_rabbi,
  machzor: r.machzor,
  createdBy: r.created_by,
  version: r.updated_at,
})
const toChavruta = (r: ChavrutaRow): Chavruta => ({
  id: r.id,
  personA: r.person_a,
  personB: r.person_b,
  fromYear: r.from_year,
  toYear: r.to_year,
  seder: r.seder,
  sameShiur: r.same_shiur,
  topic: r.topic,
  unverified: r.unverified ?? false, // rows in the history from before the column
  createdBy: r.created_by,
  version: r.updated_at,
})
const fromPerson = (p: Person) => ({
  id: p.id,
  first_name: p.firstName,
  last_name: p.lastName,
  is_rabbi: p.isRabbi,
  machzor: p.machzor,
})
const fromChavruta = (c: Chavruta) => ({
  id: c.id,
  person_a: c.personA,
  person_b: c.personB,
  from_year: c.fromYear,
  to_year: c.toYear,
  seder: c.seder,
  same_shiur: c.sameShiur,
  topic: c.topic,
  unverified: c.unverified,
})
const ACTIONS = { INSERT: 'added', UPDATE: 'changed', DELETE: 'deleted' } as const

const PAGE = 1000 // Supabase returns at most this many rows per request

export class SupabaseStore implements Store {
  readonly kind = 'shared'
  private db: SupabaseClient
  /** What opening the app needs, asked for together with the session instead of after it. Each is used once. */
  private ahead = new Map<string, Promise<unknown>>()

  constructor(url: string, anonKey: string) {
    // PKCE returns a ?code= parameter. The default flow uses the #hash, which the router owns.
    this.db = createClient(url, anonKey, { auth: { flowType: 'pkce' } })
  }

  async session(): Promise<Session> {
    const { data } = await this.db.auth.getSession()
    const user = data.session?.user
    this.ahead.clear()
    if (!user) return { status: 'signedOut' }
    // Whoever is not a member gets nothing from these: the database checks each of them by itself.
    for (const [name, ask] of Object.entries(this.opening)) {
      const asked = ask()
      asked.catch(() => {}) // whoever uses it hears of it
      this.ahead.set(name, asked)
    }
    const { data: member, error } = await this.db.from('members').select('role, person_id').eq('user_id', user.id).maybeSingle()
    if (error || !member || member.role === 'blocked') this.ahead.clear()
    if (error) throw error
    if (!member) return { status: 'needsCode', email: user.email ?? '' }
    if (member.role === 'blocked') return { status: 'blocked', email: user.email ?? '' }
    return { status: 'ready', userId: user.id, email: user.email ?? null, name: (user.user_metadata?.full_name as string | undefined) ?? null, isAdmin: member.role === 'admin', personId: member.person_id as string | null }
  }

  async signIn() {
    const redirectTo = window.location.origin + window.location.pathname
    const { error } = await this.db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
    if (error) throw error
  }

  async signOut() {
    const { error } = await this.db.auth.signOut()
    if (error) throw error
  }

  async join(code: string): Promise<boolean> {
    const { data, error } = await this.db.rpc('join_yeshiva', { code })
    if (error) throw error
    return data === true
  }

  private readonly opening = {
    load: async (): Promise<Snapshot> => {
      const [people, chavrutot] = await Promise.all([
        this.all<PersonRow>('people', 'id', 2),
        this.all<ChavrutaRow>('chavrutot', 'id', 2),
      ])
      return { people: people.map(toPerson), chavrutot: chavrutot.map(toChavruta) }
    },
    readOnly: () => this.call('is_read_only'),
    contributors: () => this.call('contributors'),
    suggestions: () => this.all<SuggestionRow>('suggestions'),
    reports: () => this.all<ReportRow>('reports'),
  }

  private open<K extends keyof SupabaseStore['opening']>(name: K): ReturnType<SupabaseStore['opening'][K]> {
    const asked = this.ahead.get(name) ?? this.opening[name]()
    this.ahead.delete(name)
    return asked as ReturnType<SupabaseStore['opening'][K]>
  }

  load(): Promise<Snapshot> {
    return this.open('load')
  }

  async changedSince({ people, chavrutot }: Snapshot): Promise<boolean> {
    const newer = async (table: string, rows: { version?: string }[]) => {
      const { data, count, error } = await this.db.from(table).select('updated_at', { count: 'exact' }).order('updated_at', { ascending: false }).limit(1)
      if (error) throw error
      const last = rows.reduce((max, r) => (r.version! > max ? r.version! : max), '')
      return count !== rows.length || (data[0]?.updated_at ?? '') !== last // the number tells of what was deleted
    }
    return (await Promise.all([newer('people', people), newer('chavrutot', chavrutot)])).includes(true)
  }

  async save({ people = [], chavrutot = [] }: Partial<Snapshot>) {
    await this.write('people', people, fromPerson)
    await this.write('chavrutot', chavrutot, fromChavruta)
  }

  async readOnly(): Promise<boolean> {
    return (await this.open('readOnly')) === true
  }

  async activity(): Promise<Activity> {
    return (await this.call('activity')) as Activity
  }

  async contributors(): Promise<Contributor[]> {
    const rows = (await this.open('contributors')) as { user_id: string; person_id: string | null; name: string | null }[]
    return rows.map((r) => ({ id: r.user_id, personId: r.person_id, name: r.name }))
  }

  private async write<T extends { id: string; version?: string }>(table: string, rows: T[], toRow: (row: T) => { id: string }) {
    // Changes go first: a new row may take years that the changed one gave up. Ids are made on the client,
    // so repeating the adding is harmless.
    const added = rows.filter((r) => !r.version).map(toRow)
    for (const row of rows) {
      if (!row.version) continue
      const { data, error } = await this.db.from(table).update(toRow(row)).eq('id', row.id).eq('updated_at', row.version).select('id')
      if (error) throw error
      if (!data.length) throw new ConflictError('changed or deleted by someone else')
    }
    if (added.length) {
      const { error } = await this.db.from(table).upsert(added)
      if (error) throw error
    }
  }

  readonly corrections: Corrections = {
    claim: async (person) => (await this.call('claim_person', { person })) === true,
    suggest: async (p) => void (await this.call('suggest_details', {
      person: p.id, new_first: p.firstName, new_last: p.lastName, new_rabbi: p.isRabbi, new_machzor: p.machzor,
    })),
    pending: async () => {
      const rows = await this.open('suggestions')
      if (!rows.length) return []
      const emails = await this.emails()
      return rows.map((r): Suggestion => ({
        id: r.id, by: r.suggested_by, email: emails.get(r.suggested_by) ?? null, at: r.suggested_at,
        person: { id: r.person_id, firstName: r.first_name, lastName: r.last_name, isRabbi: r.is_rabbi, machzor: r.machzor, createdBy: null },
      })).sort((a, b) => a.at.localeCompare(b.at))
    },
    dismiss: (id) => this.remove('suggestions', id),
  }

  readonly ranking: Ranking = {
    load: async (me) => {
      if (me) await this.call('play_as', { person: me }).catch((e: unknown) => console.error(e)) // only the name depends on it
      const rows = (await this.call('game_ranking')) as { period: Period; place: number; streak: number; person_id: string | null; name: string | null; mine: boolean }[]
      return rows.map(({ person_id, ...r }) => ({ ...r, personId: person_id ?? (r.mine ? me : null) }))
    },
    save: async (streak) => void (await this.call('save_streak', { n: streak })),
  }

  readonly reports: Reports = {
    send: async (on, note) => {
      const { error } = await this.db.from('reports').insert({ chavruta_id: 'chavruta' in on ? on.chavruta : null, person_id: 'person' in on ? on.person : null, note })
      if (error) throw error
    },
    pending: async () => {
      const rows = await this.open('reports')
      if (!rows.length) return []
      const emails = await this.emails()
      return rows.map((r): Report => ({
        id: r.id, note: r.note, by: r.reported_by, email: emails.get(r.reported_by) ?? null, at: r.reported_at,
        on: r.chavruta_id ? { chavruta: r.chavruta_id } : { person: r.person_id! },
      })).sort((a, b) => a.at.localeCompare(b.at))
    },
    close: (id) => this.remove('reports', id),
  }

  /** By account. A member sees only their own. */
  private async emails() {
    const members = await this.all<{ user_id: string; email: string | null }>('members', 'user_id')
    return new Map(members.map((m) => [m.user_id, m.email]))
  }

  readonly admin: AdminTools = {
    history: async (limit, exceptBy) => {
      const emails = await this.emails()
      const changes: HistoryRow[] = []
      while (changes.length < limit) {
        const size = Math.min(PAGE, limit - changes.length)
        let query = this.db.from('history').select('*').order('id', { ascending: false }).limit(size)
        // Null is what was done in the dashboard, which a plain "not equal" would drop too.
        if (exceptBy) query = query.or(`changed_by.is.null,changed_by.neq.${exceptBy}`)
        // By id and not by position, since rows may be added at the top meanwhile.
        if (changes.length) query = query.lt('id', changes.at(-1)!.id)
        const { data, error } = await query
        if (error) throw error
        changes.push(...(data as HistoryRow[]))
        if (data.length < size) break
      }
      return changes.map((h): Change => {
        const read = (row: HistoryRow['old_row']) =>
          row && (h.table_name === 'people' ? toPerson(row as PersonRow) : toChavruta(row as ChavrutaRow))
        const by = (h.changed_by && emails.get(h.changed_by)) || null
        return { id: h.id, at: h.changed_at, by, action: ACTIONS[h.action], before: read(h.old_row), after: read(h.new_row) }
      })
    },
    undo: async (changeId) => void (await this.call('undo_change', { change_id: changeId })),
    undoFrom: async (changeId) => (await this.call('undo_from', { change_id: changeId })) as { undone: number; skipped: number },
    merge: async (keep, extra) => void (await this.call('merge_people', { keep, extra })),
    approve: async (s, current) => {
      try {
        await this.call('approve_suggestion', { suggestion: s.id, seen: current.version })
      } catch (e) {
        // Changed, approved or taken back meanwhile: a conflict makes the app load what is there now.
        const { message } = e as { message?: string }
        throw /changed since|no such/.test(message ?? '') ? new ConflictError(message) : e
      }
    },
    unlink: async (memberId) => void (await this.call('unlink_member', { member: memberId })),
    members: async () => {
      const rows = (await this.call('member_list')) as { user_id: string; name: string | null; email: string | null; role: Member['role']; joined_at: string; person_id: string | null }[]
      return rows.map((r) => ({ id: r.user_id, name: r.name, email: r.email, role: r.role, joinedAt: r.joined_at, personId: r.person_id }))
    },
    setRole: async (memberId, role) => void (await this.call('set_member_role', { member: memberId, new_role: role })),
    setReadOnly: async (on) => void (await this.call('set_read_only', { on_now: on })),
    inviteCode: async () => (await this.call('invite_code')) as string | null,
    newInviteCode: async () => (await this.call('new_invite_code')) as string,
  }

  private async call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const { data, error } = await this.db.rpc(name, args)
    if (error) throw error
    return data
  }

  deleteChavruta(id: string) {
    return this.remove('chavrutot', id)
  }
  deletePerson(id: string) {
    return this.remove('people', id)
  }

  private async remove(table: string, id: string) {
    // Row-level security hides a forbidden row instead of failing, so ask what was deleted.
    const { data, error } = await this.db.from(table).delete().eq('id', id).select('id')
    if (error) throw error
    if (!data.length) throw new ConflictError('not allowed, or already deleted')
  }

  /** `atOnce`: how many pages to ask for together, for a table that is known to be long. */
  private async all<T>(table: string, key = 'id', atOnce = 1): Promise<T[]> {
    const rows: T[] = []
    for (let page = 0; ; page += atOnce) {
      const answers = await Promise.all(Array.from({ length: atOnce }, (_, i) =>
        this.db.from(table).select('*').order(key).range((page + i) * PAGE, (page + i + 1) * PAGE - 1)))
      for (const { data, error } of answers) {
        if (error) throw error
        rows.push(...(data as T[]))
      }
      if (answers.at(-1)!.data!.length < PAGE) return rows
    }
  }
}
