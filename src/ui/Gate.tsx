import { useState } from 'react'
import { codeFrom } from '../data/invite'
import type { Session, Store } from '../data/store'
import { Brand } from './Brand'
import { Icon } from './Icon'
import { t } from './text'

/** Shared mode only: sign in, then join. An invite link joins by itself; the form is for whoever came without one. */
export function Gate({ store, session, onDone }: { store: Store; session: Session; onDone(): void }) {
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState('')
  const fromLink = session.status === 'needsCode' && session.invite
  const shown = problem || (fromLink === 'refused' ? t.wrongCode : fromLink === 'failed' ? t.joinFailed : '')
  const attempt = (action: () => Promise<void>, failure: string) => {
    setProblem('')
    action().catch((e) => { console.error(e); setProblem(failure) })
  }
  const signOut = (
    <button type="button" className="quiet" onClick={() => attempt(async () => { await store.signOut(); onDone() }, t.signInFailed)}><Icon name="signOut" />{t.signOut}</button>
  )
  return (
    <main className="welcome">
      <Brand large />
      {session.status === 'signedOut' ? (
        <>
          <p>{t.signInText}</p>
          <button className="primary" onClick={() => attempt(() => store.signIn(), t.signInFailed)}>{t.signIn}</button>
        </>
      ) : session.status === 'blocked' ? (
        <>
          <p>{t.blocked(session.email)}</p>
          {signOut}
        </>
      ) : (
        <form onSubmit={(e) => {
          e.preventDefault()
          attempt(async () => ((await store.join(codeFrom(code))) ? onDone() : setProblem(t.wrongCode)), t.joinFailed)
        }}>
          <label className="field"><span className="label">{t.codeTitle}</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required />
          </label>
          <p className="muted">{t.codeText}</p>
          <button className="primary">{t.join}</button>{' '}
          {signOut}
        </form>
      )}
      {shown && <p className="error" role="alert">{shown}</p>}
      <a className="muted" href="./privacy.html">{t.privacy}</a>
    </main>
  )
}
