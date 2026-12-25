import type { Session, Store } from './store'

// An invite link is the site's address + "#/join/<code>". The code waits in this browser while the
// person goes to Google and back, and is then used by itself, so nobody types it.
const KEY = 'chavruta-tree/invite'

/** The code in an invite link, or the text itself when it is not a link. */
export function codeFrom(text: string): string {
  const inLink = /#\/join\/([^/?\s]+)/.exec(text)?.[1]
  if (inLink === undefined) return text.trim()
  try { return decodeURIComponent(inLink) } catch { return inLink }
}

export const inviteLink = (code: string) => `${window.location.origin}${window.location.pathname}#/join/${encodeURIComponent(code)}`

/** If the address is an invite link, keeps its code and takes it out of the address bar. */
export function takeInvite(): boolean {
  if (!window.location.hash.startsWith('#/join/')) return false
  refused = false
  try { localStorage.setItem(KEY, codeFrom(window.location.hash)) } catch { /* storage blocked: they can paste the link */ }
  window.history.replaceState(null, '', '#/tree')
  return true
}

let joining: Promise<boolean> | null = null
let refused = false // remembered, so a second refresh does not wipe the message

/** The session, after using a waiting invite if there is one. Says so when the invite did not work. */
export async function enter(store: Store): Promise<Session> {
  const session = await store.session()
  if (session.status === 'signedOut') return session // keep the invite until they are back from Google
  let code: string | null = null
  try { code = localStorage.getItem(KEY) } catch { /* storage blocked */ }
  if (session.status === 'ready' || session.status === 'blocked') {
    if (code) localStorage.removeItem(KEY)
    return session
  }
  if (!code) return refused ? { ...session, invite: 'refused' } : session
  try {
    joining ??= store.join(code).finally(() => { joining = null }) // two refreshes at once must not join twice
    refused = !(await joining)
  } catch (e) {
    console.error(e)
    return { ...session, invite: 'failed' } // no connection, or too many tries: keep the invite for the next refresh
  }
  localStorage.removeItem(KEY)
  return refused ? { ...session, invite: 'refused' } : store.session()
}
