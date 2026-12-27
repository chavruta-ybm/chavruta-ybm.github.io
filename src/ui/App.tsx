import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { readFile, toBackup, type BackupExtra } from '../data/backup'
import { enter, takeInvite } from '../data/invite'
import { sampleData } from '../data/sample'
import { ConflictError, isReadOnlyError, type Contributor, type Report, type Session, type Store, type Suggestion } from '../data/store'
import { onlyNew } from '../domain/additions'
import { buildGraph, mostConnected, keepSame } from '../domain/graph'
import { fullName } from '../domain/search'
import type { Person, Snapshot } from '../domain/types'
import { Brand } from './Brand'
import { AppContext, type AppState, type ChavrutaDraft } from './context'
import { Dialog } from './Dialog'
import { ChavrutaForm, MergeForm, PersonForm } from './forms'
import { GameView } from './GameView'
import { Gate } from './Gate'
import { HistoryView } from './HistoryView'
import { MathView } from './MathView'
import { MembersView } from './MembersView'
import { Moved, MovedBanner } from './Moved'
import { PathView } from './PathView'
import { PeopleView } from './PeopleView'
import { PersonPanel } from './PersonPanel'
import { SearchButton } from './SearchButton'
import { StatsView } from './StatsView'
import { SuggestionsView } from './SuggestionsView'
import { go, to, useRoute } from './router'
import { TreeView } from './TreeView'
import { usePreference } from './preference'
import { WhoAmI } from './WhoAmI'
import { Icon } from './Icon'
import { t } from './text'

/** Kept instead of a person's id by whoever would rather not say who they are. */
const SKIPPED = '-'
const CHECK_EVERY = 60_000

export function App({ store }: { store: Store }) {
  const [me, setMe] = usePreference('me')
  const route = useRoute()

  const [session, setSession] = useState<Session | null>(null)
  const [data, setData] = useState<Snapshot | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [contributors, setContributors] = useState<Contributor[] | null>(null)
  const [reports, setReports] = useState<Report[] | null>(null)
  const [readOnly, setReadOnly] = useState(false)
  const [othersChanges, setOthersChanges] = useState<number[]>([])
  const [seenChange, setSeenChange] = usePreference('seen-change')
  /** The game's tab is marked as new until it is opened on this device. */
  const [seenGame, setSeenGame] = usePreference('seen-game')
  const [failed, setFailed] = useState(false)
  /** The page that shows how to get to the tree in the yeshiva's portal, from the banner. */
  const [showingWay, setShowingWay] = useState(false)
  /** Until the site is opened again: whoever comes back to add something has to see where that is done now. */
  const [bannerHidden, setBannerHidden] = useState(false)
  /** On a phone: only the map, without the person's details below it. */
  const [folded, setFolded] = useState(false)
  const [notice, setNotice] = useState('')
  const [question, setQuestion] = useState<{ text: string; yes: string; answer(yes: boolean): void } | null>(null)
  const [draft, setDraft] = useState<ChavrutaDraft | null>(null)
  const [editing, setEditing] = useState<Person | null>(null)
  const [merging, setMerging] = useState<Person | null>(null)

  /** How many loads and saves are under way, and which load was the last to begin: an earlier one that ends later is older. */
  const busy = useRef(0)
  const lastLoad = useRef(0)
  const refresh = useCallback(async () => {
    const turn = ++lastLoad.current
    busy.current++
    try {
      const s = await enter(store)
      if (s.status === 'ready') {
        // If one of these fails, the app works all the same with what it had.
        const later = <T,>(asked: Promise<T> | undefined, show: (answer: T) => void) =>
          asked?.then((answer) => { if (turn === lastLoad.current) show(answer) }, console.error)
        const aside = [
          later(store.corrections?.pending(), setSuggestions), later(store.contributors?.(), setContributors), later(store.reports?.pending(), setReports),
          s.isAdmin && later(store.admin?.history(100, s.userId), (changes) => setOthersChanges(changes.map((c) => c.id))), // for a number in the menu
        ]
        const [loaded, closed] = await Promise.all([
          store.load(),
          // If this fails the database still refuses, and says why.
          store.readOnly?.().catch((e: unknown) => { console.error(e); return false }) ?? false,
        ])
        if (turn !== lastLoad.current) return
        setReadOnly(closed)
        setData((before) => keepSame(before, loaded))
        setSession(s)
        setFailed(false)
        await Promise.all(aside) // the tree is on the screen already; whoever saved something waits for all of it
        return
      }
      setSession(s)
      setFailed(false)
    } catch (e) {
      console.error(e)
      setFailed(true)
    } finally {
      busy.current--
    }
  }, [store])

  // Load once, and again whenever the app comes back to the front, to pick up others' changes.
  useEffect(() => {
    void refresh()
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    const onHash = () => takeInvite() && void refresh() // an invite link opened in a tab that is already here
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('hashchange', onHash)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('hashchange', onHash)
    }
  }, [refresh])

  // While the app is open: what others change shows up within a minute. Nothing is loaded when nothing changed.
  useEffect(() => {
    if (!data || !store.changedSince) return
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible' || busy.current) return
      const changed = await store.changedSince!(data).catch(() => false) // offline for a moment: the next time will tell
      if (changed && !busy.current) void refresh()
    }, CHECK_EVERY)
    return () => clearInterval(timer)
  }, [data, store, refresh])

  useEffect(() => { if (route.view === 'game' && !seenGame) setSeenGame('yes') }, [route.view, seenGame, setSeenGame])

  const change = useCallback(async (action: () => Promise<void>, failure?: string) => {
    setNotice('') // about an earlier try
    busy.current++
    try {
      await action()
    } catch (e) {
      console.error(e)
      if (failure && !isReadOnlyError(e)) setNotice(failure)
      if (e instanceof ConflictError || isReadOnlyError(e)) await refresh() // so that opening it again shows the new version
      return false
    } finally {
      busy.current--
    }
    await refresh()
    return true
  }, [refresh])

  const graph = useMemo(() => data && buildGraph(data), [data])

  if (showingWay) return <Moved onStay={() => setShowingWay(false)} />
  const banner = !bannerHidden && <MovedBanner onHow={() => setShowingWay(true)} onHide={() => setBannerHidden(true)} />
  if (session && session.status !== 'ready') return <>{banner}<Gate store={store} session={session} onDone={refresh} /></>
  if (!session || !data || !graph)
    return (
      <main className="welcome">
        {failed ? <><p>{t.loadFailed}</p><button onClick={refresh}>{t.retry}</button></> : <p className="muted">{t.loading}</p>}
      </main>
    )

  const has = (id: string | null) => (id && graph.people.has(id) ? id : null)
  const rootId = (route.view === 'tree' && has(route.id)) || has(me) || mostConnected(graph)
  const askWho = store.kind === 'shared' && route.view === 'tree' && !route.id && !has(me) && me !== SKIPPED
  const admin = (session.isAdmin && store.admin) || null
  const app: AppState = {
    admin,
    store, session, data, graph, me: has(me), suggestions, reports, contributors, readOnly, setMe,
    news: admin ? othersChanges.filter((id) => id > Number(seenChange)).length : 0,
    seenChange: seenChange === null ? null : Number(seenChange), setSeenChange: (id) => setSeenChange(String(id)),
    change, notify: setNotice,
    confirm: (text, yes = t.delete) => new Promise((answer) => setQuestion({ text, yes, answer })),
    editChavruta: setDraft, editPerson: setEditing, mergeInto: setMerging,
  }
  const tab = (view: typeof route.view, href: string, label: ReactNode) => (
    <a href={href} aria-current={route.view === view ? 'page' : undefined}>{label}</a>
  )

  return (
    <AppContext value={app}>
      {readOnly && banner}
      <header className="top">
        <Brand />
        <nav>
          {tab('tree', to.tree(), has(me) ? t.myTree : t.tree)}
          {tab('people', to.people(), t.people)}
          {tab('path', to.path(has(me)), t.connection)}
          {tab('stats', to.stats(), t.stats)}
          {tab('game', to.game(), <><span className="wide">{t.game}</span><span className="short">{t.gameShort}</span>{!seenGame && <span className="fresh">{t.gameIsNew}</span>}</>)}
        </nav>
        <SearchButton />
        {!readOnly && <button className="primary add" onClick={() => setDraft({ withPerson: has(me) })} aria-label={t.add}><Icon name="add" /><span className="wide">{t.add}</span><span className="short">{t.addShort}</span></button>}
        <Menu app={app} />
      </header>

      {store.kind === 'demo' && <p className="notice demo">{t.demo}</p>}
      {notice && (
        <p className="notice" role="alert">{notice} <button className="quiet" onClick={() => setNotice('')}>{t.close}</button></p>
      )}

      {!rootId ? (
        <main className="welcome">
          <h2>{t.emptyTitle}</h2>
          <p>{t.emptyText}</p>
          <div className="actions">
            <button className="primary" onClick={() => setDraft({ withPerson: null })}><Icon name="add" />{t.addFirst}</button>
            {store.kind === 'device' && <button onClick={() => change(() => store.save(sampleData()), t.saveFailed)}>{t.loadSample}</button>}
          </div>
        </main>
      ) : askWho ? (
        <WhoAmI onSkip={() => setMe(SKIPPED)} />
      ) : route.view === 'people' ? (
        <main><PeopleView /></main>
      ) : route.view === 'stats' ? (
        <main><StatsView /></main>
      ) : route.view === 'game' ? (
        <main><GameView /></main>
      ) : route.view === 'math' ? (
        <main><MathView at={route.at} /></main>
      ) : route.view === 'history' && admin ? (
        <main><HistoryView admin={admin} /></main>
      ) : route.view === 'members' && admin ? (
        <main><MembersView admin={admin} /></main>
      ) : route.view === 'suggestions' && admin ? (
        <main><SuggestionsView admin={admin} /></main>
      ) : route.view === 'path' ? (
        <main><PathView a={route.a} b={route.b} /></main>
      ) : (
        <main className="explore">
          <TreeView rootId={rootId} />
          <PersonPanel person={graph.people.get(rootId)!} folded={folded} onFold={setFolded} />
        </main>
      )}

      {draft && <ChavrutaForm draft={draft} onClose={() => setDraft(null)} />}
      {editing && <PersonForm person={editing} onClose={() => setEditing(null)} />}
      {merging && <MergeForm person={merging} onClose={() => setMerging(null)} />}
      {question && <Question {...question} onDone={() => setQuestion(null)} />}
    </AppContext>
  )
}

function Question({ text, yes, answer, onDone }: { text: string; yes: string; answer(yes: boolean): void; onDone(): void }) {
  const reply = (yes: boolean) => () => { onDone(); answer(yes) }
  return (
    <Dialog title={text} onClose={reply(false)}>
      <div className="dialog-actions question">
        <button className={yes === t.verifyYes || yes === t.newYes ? 'primary' : 'danger'} onClick={reply(true)}>{yes === t.delete && <Icon name="delete" />}{yes === t.verifyYes && <Icon name="check" />}{yes}</button>
        <button onClick={reply(false)}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

function Menu({ app }: { app: AppState }) {
  const { store, data, session } = app
  const waiting = app.admin ? app.suggestions.length + (app.reports?.length ?? 0) : 0
  const details = useRef<HTMLDetailsElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const run = (action: () => void) => () => {
    details.current!.open = false
    action()
  }

  async function exportFile() {
    let extra: BackupExtra | undefined
    try {
      // Names of Google accounts stay out of the file.
      if (app.admin && store.contributors && store.activity)
        extra = { contributors: (await store.contributors()).map(({ id, personId }) => ({ id, personId })), activity: await store.activity() }
    } catch (e) {
      console.error(e) // the backup itself matters more
    }
    const url = URL.createObjectURL(new Blob([toBackup(data, extra)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: 'chavruta-tree.json' })
    link.click()
    URL.revokeObjectURL(url)
  }

  async function importFile(input: HTMLInputElement) {
    const chosen = input.files?.[0]
    input.value = ''
    if (!chosen) return
    let file: ReturnType<typeof readFile>
    try {
      file = readFile(await chosen.text())
    } catch (e) {
      console.error(e)
      return app.notify(t.importFailed)
    }
    const backup = file.data
    if (file.kind === 'list') {
      const fresh = onlyNew(data, backup)
      if (!fresh.people.length && !fresh.chavrutot.length) return app.notify(t.nothingNew)
      if (!(await app.confirm(t.confirmAdd(fresh.people.length, fresh.chavrutot.length, backup.chavrutot.length - fresh.chavrutot.length), t.addYes))) return
      if (await app.change(() => store.save(fresh), t.saveFailed)) app.notify(t.added(fresh.people.length, fresh.chavrutot.length))
      return
    }
    // Loading replaces what is there now, including newer corrections by others.
    if (data.people.length && !(await app.confirm(t.confirmImport(backup.people.length, backup.chavrutot.length), t.importYes))) return
    await app.change(() => store.save(backup), t.saveFailed)
  }

  async function switchReadOnly(admin: NonNullable<AppState['admin']>) {
    const on = !app.readOnly
    if (await app.confirm(on ? t.confirmReadOnly : t.confirmOpen, on ? t.readOnlyYes : t.openYes)) await app.change(() => admin.setReadOnly(on), t.readOnlyFailed)
  }

  async function clear() {
    if (!(await app.confirm(t.confirmClear))) return
    await app.change(async () => {
      for (const c of data.chavrutot) await store.deleteChavruta(c.id)
      for (const p of data.people) await store.deletePerson(p.id)
    }, t.deleteFailed)
    app.setMe(null)
  }

  return (
    <details className="menu" ref={details} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
    }}>
      <summary aria-label={[t.menu, waiting > 0 && t.suggestionsN(waiting), app.news > 0 && t.historyNew(app.news)].filter(Boolean).join(', ')} title={t.menu}>
        <span aria-hidden="true">⋯</span>{waiting > 0 && <span className="badge" aria-hidden="true">{waiting}</span>}
        {!waiting && app.news > 0 && <span className="badge dot" aria-hidden="true" />}
      </summary>
      <div className="menu-items">
        {store.kind === 'device' && <p className="muted">{t.onDevice}</p>}
        <button onClick={run(() => go(to.math()))}><Icon name="math" />{t.math.title}</button>
        {store.kind === 'demo' ? <p>{t.demoMenu}</p> : (
          <>
            <button onClick={run(() => void exportFile())}><Icon name="download" />{t.export}</button>
            {(store.kind === 'device' || app.admin) && !app.readOnly && <button onClick={run(() => file.current!.click())}><Icon name="upload" />{t.import}</button>}
            {app.admin && store.corrections && <button onClick={run(() => go(to.suggestions()))}><Icon name="edit" />{waiting ? t.suggestionsN(waiting) : t.suggestions}</button>}
            {app.admin && <button onClick={run(() => go(to.history()))}><Icon name="history" />{app.news ? t.historyNew(app.news) : t.history}</button>}
            {app.admin && <button onClick={run(() => go(to.members()))}><Icon name="members" />{t.members}</button>}
            {app.admin && <button onClick={run(() => void switchReadOnly(app.admin!))}><Icon name={app.readOnly ? 'edit' : 'close'} />{app.readOnly ? t.readOnlyOff : t.readOnlyOn}</button>}
          </>
        )}
        {store.kind === 'device' && data.people.length > 0 && <button className="danger" onClick={run(clear)}><Icon name="delete" />{t.clear}</button>}
        {store.kind === 'shared' && (
          <button onClick={run(() => { app.setMe(null); go(to.tree()) })}>
            <Icon name="person" />{app.me ? t.switchMe(fullName(app.graph.people.get(app.me)!)) : t.whoAmI}
          </button>
        )}
        {store.kind === 'shared' && session.status === 'ready' && (
          <button onClick={run(() => void app.change(async () => {
            await store.signOut()
            app.setMe(null) // the next one to sign in on this device may be somebody else
          }))}><Icon name="signOut" />{t.signOut} ({session.email})</button>
        )}
      </div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void importFile(e.currentTarget)} />
    </details>
  )
}
