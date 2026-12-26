import type { Snapshot } from '../domain/types'
import type { Session, Store } from './store'

const KEY = 'chavruta-tree/v1'

/** Keeps everything in this browser. For trying the app and for working before a backend exists. */
export class DeviceStore implements Store {
  readonly kind: Store['kind'] = 'device'

  async session(): Promise<Session> {
    return { status: 'ready', userId: null, email: null, isAdmin: true }
  }
  async signIn() {}
  async signOut() {}
  async join() {
    return true
  }

  async load(): Promise<Snapshot> {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { people: [], chavrutot: [] }
    const data = JSON.parse(raw) as Snapshot
    // Rows saved before these fields existed do not have them.
    return { ...data, chavrutot: data.chavrutot.map((c) => ({ ...c, seder: c.seder ?? null, sameShiur: c.sameShiur ?? false, unverified: c.unverified ?? false })) }
  }

  async save(rows: Partial<Snapshot>) {
    const data = await this.load()
    const merge = <T extends { id: string }>(old: T[], added: T[] = []) => [
      ...new Map([...old, ...added].map((r) => [r.id, r])).values(),
    ]
    this.write({ people: merge(data.people, rows.people), chavrutot: merge(data.chavrutot, rows.chavrutot) })
  }

  async deleteChavruta(id: string) {
    const data = await this.load()
    this.write({ ...data, chavrutot: data.chavrutot.filter((c) => c.id !== id) })
  }

  async deletePerson(id: string) {
    const data = await this.load()
    if (data.chavrutot.some((c) => c.personA === id || c.personB === id)) throw new Error('person has chavrutas')
    this.write({ ...data, people: data.people.filter((p) => p.id !== id) })
  }

  protected write(data: Snapshot) {
    localStorage.setItem(KEY, JSON.stringify(data))
  }
}
