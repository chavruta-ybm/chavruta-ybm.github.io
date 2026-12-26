import { useEffect, useState } from 'react'
import { inviteLink } from '../data/invite'
import { ROLES, type AdminTools, type Member } from '../data/store'
import { fullName, normalize } from '../domain/search'
import { useApp } from './context'
import { Icon } from './Icon'
import { t } from './text'

const day = new Intl.DateTimeFormat('he', { dateStyle: 'short' })

/** Admins only: who has joined, what each may do, and the invite link. */
export function MembersView({ admin }: { admin: AdminTools }) {
  const app = useApp()
  const { data, graph, session } = app
  const [members, setMembers] = useState<Member[] | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)

  // `data` is replaced after every change, so the list follows it.
  useEffect(() => {
    let current = true
    Promise.all([admin.members(), admin.inviteCode()]).then(
      ([found, now]) => { if (current) { setMembers(found); setCode(now); setFailed(false) } },
      (e) => { console.error(e); if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [admin, data])

  if (failed) return <section className="page narrow"><h2>{t.members}</h2><p className="error" role="alert">{t.membersFailed}</p></section>
  if (!members) return <section className="page narrow"><h2>{t.members}</h2><p className="muted">{t.loading}</p></section>

  const me = session.status === 'ready' ? session.userId : null
  const nameOf = (m: Member) => m.name || m.email || t.unknownMember
  const shown = members.filter((m) => normalize(`${m.name ?? ''} ${m.email ?? ''}`).includes(normalize(query)))

  async function setRole(m: Member, role: Member['role']) {
    if (await app.confirm(t.confirmRole[role](nameOf(m)), t.roleYes[role])) await app.change(() => admin.setRole(m.id, role), t.roleFailed)
  }
  async function unlink(m: Member, person: string) {
    if (await app.confirm(t.confirmUnlink(nameOf(m), person), t.unlink)) await app.change(() => admin.unlink(m.id), t.dismissFailed)
  }
  async function replaceLink() {
    if (code && !(await app.confirm(t.confirmNewLink, t.newLink))) return
    setCopied(false)
    await app.change(async () => { await admin.newInviteCode() }, t.linkFailed)
  }

  return (
    <section className="page narrow">
      <h2>{t.members}</h2>
      <p className="muted">{t.membersIntro}</p>

      <div className="invite">
        <h3>{t.codeTitle}</h3>
        <p className="muted">{t.inviteIntro}</p>
        {code && <input readOnly dir="ltr" value={inviteLink(code)} aria-label={t.codeTitle} onFocus={(e) => e.target.select()} />}
        <div className="actions">
          {code && <button className="primary" onClick={() => {
            navigator.clipboard.writeText(inviteLink(code)).then(() => setCopied(true), () => app.notify(t.copyFailed))
          }}><Icon name={copied ? 'check' : 'copy'} />{copied ? t.copied : t.copy}</button>}
          <button onClick={() => void replaceLink()}><Icon name="refresh" />{t.newLink}</button>
        </div>
      </div>

      {members.length > 8 && (
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchMembers} aria-label={t.searchMembers} />
      )}
      {shown.length === 0 && <p className="muted">{t.nobodyFound}</p>}
      <ul className="members">
        {shown.map((m) => {
          const person = m.personId && graph.people.get(m.personId)
          return (
          <li key={m.id}>
            <div>
              <strong>{nameOf(m)}</strong>
              {m.name && m.email && <p className="muted"><bdi>{m.email}</bdi></p>}
              <p className="muted">{t.joined(day.format(new Date(m.joinedAt)))}</p>
              {person && <p className="muted">{t.linkedTo(fullName(person))} <button className="quiet" onClick={() => void unlink(m, fullName(person))}><Icon name="unlink" />{t.unlink}</button></p>}
            </div>
            {m.id === me ? <span className="muted">{t.roles[m.role]} ({t.you})</span> : (
              <select value={m.role} aria-label={t.roleOf(nameOf(m))} onChange={(e) => void setRole(m, e.target.value as Member['role'])}>
                {ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
              </select>
            )}
          </li>
          )
        })}
      </ul>
    </section>
  )
}
