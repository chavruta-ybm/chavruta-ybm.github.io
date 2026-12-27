import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Activity } from '../data/store'
import { currentHebrewYear, gematria, hebrewYear } from '../domain/hebrew'
import { fullName } from '../domain/search'
import { buildGraph } from '../domain/graph'
import { cliqueIdeas, largestCliques, type CliqueIdea } from '../domain/cliques'
import { dynastyOf, generations, LAST_GAP } from '../domain/generations'
import { suggestFor } from '../domain/suggest'
import { statistics, timeline, type Day, type Pair, type Ranked } from '../domain/statistics'
import type { Person, Snapshot } from '../domain/types'
import { useApp } from './context'
import { Icon } from './Icon'
import { to } from './router'
import { t } from './text'

const decimal = new Intl.NumberFormat('he', { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('he')

/** One bar for each, with its number beside it, so nothing is said by the length alone. */
function Bars<T>({ rows, name, id }: { rows: Ranked<T>[]; name(of: T): string; id(of: T): string | number }) {
  const most = Math.max(1, ...rows.map((r) => r.n))
  return (
    <ul className="bars">
      {rows.map(({ of, n }) => (
        <li key={id(of)}>
          <span>{name(of)}</span>
          <span className="bar-room" aria-hidden="true">{n > 0 && <span className="bar" style={{ width: `${(n / most) * 100}%` }} />}</span>
          <b>{whole.format(n)}</b>
        </li>
      ))}
    </ul>
  )
}

/** Columns in their order, mostly along time. What the chosen one is stands above them: `start` to begin with, or else the last. */
export function Columns({ columns, label, start = columns.length - 1 }: { start?: number; columns: { key: string | number; short: string; n: number; says: ReactNode }[]; label: string }) {
  const [chosen, setChosen] = useState<string | number | null>(null)
  const most = Math.max(1, ...columns.map((c) => c.n))
  const at = Math.max(0, columns.findIndex((c) => c.key === chosen))
  const current = columns[chosen === null ? start : at]!
  const every = Math.ceil(columns.length / 6) // so that the names below do not meet
  return (
    <div className="columns" role="group" aria-label={label}>
      <p className="says" aria-live="polite">{current.says}</p>
      <div className="plot">
        {columns.map((c, i) => (
          <button key={c.key} type="button" aria-pressed={c === current} aria-label={`${c.short}: ${c.n}`} onClick={() => setChosen(c.key)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setChosen(c.key) }}>
            <span className="room" aria-hidden="true">{c.n > 0 && <span className="column" style={{ height: `${(c.n / most) * 100}%` }} />}</span>
            <span className="tick" aria-hidden="true">{(columns.length - 1 - i) % every === 0 ? c.short : ''}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Ranking<T>({ rows, children, amount }: { rows: Ranked<T>[]; children(of: T): ReactNode; amount(n: number): string }) {
  // Those who are level share their place.
  const place = (n: number) => rows.findIndex((r) => r.n === n) + 1
  return (
    <ol className="ranking">
      {rows.map(({ of, n }, i) => (
        <li key={i}>
          <span className={place(n) === 1 ? 'place best' : 'place'}>{place(n)}</span>
          <span className="whom">{children(of)}</span>
          <span className="amount">{amount(n)}</span>
        </li>
      ))}
    </ol>
  )
}

const Card = ({ title, note, wide, children }: { title: string; note?: string; wide?: boolean; children: ReactNode }) => (
  <section className={wide ? 'stat wide' : 'stat'}>
    <h4>{title}</h4>
    {children}
    {note && <p className="muted">{note}</p>}
  </section>
)

/** A few numbers, each with what it is. */
const Tiles = ({ tiles }: { tiles: (readonly [string, string] | null)[] }) => (
  <dl className="tiles">
    {tiles.filter((x) => x !== null).map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
  </dl>
)

const personLink = (p: Person) => <a href={to.tree(p.id)}>{fullName(p)}</a>
const pairLink = ([a, b]: Pair) => <a href={to.path(a.id, b.id)}>{t.pairOf(fullName(a), fullName(b))}</a>

const dayName = new Intl.DateTimeFormat('he', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
const dateOf = (d: Day) => dayName.format(new Date(`${d.day}T00:00:00Z`))

function UseOfSite({ activity }: { activity: Activity }) {
  const { days, weekly } = useMemo(() => timeline(activity.days), [activity])
  const sum = (what: 'added' | 'changed' | 'deleted') => activity.days.reduce((n, d) => n + d[what], 0)
  return (
    <>
      <h3>{t.statSite}</h3>
      <Tiles tiles={[
        [t.statMembers, whole.format(activity.members)], [t.statContributors, whole.format(activity.contributors)],
        [t.statAdded, whole.format(sum('added'))], [t.statEdits, whole.format(sum('changed'))],
        activity.confirmed > 0 ? [t.statConfirmed, whole.format(activity.confirmed)] : null,
      ]} />
      {days.length > 1 && (
        <div className="stats">
          <Card wide title={weekly ? t.statWeekly : t.statDaily} note={activity.loaded > 0 ? t.loadedNote(whole.format(activity.loaded)) : undefined}>
            <Columns label={weekly ? t.statWeekly : t.statDaily} columns={days.map((d) => ({
              key: d.day, short: dateOf(d), n: d.added + d.changed + d.deleted,
              says: <><strong>{weekly ? t.weekFrom(dateOf(d)) : dateOf(d)}</strong> {t.dayWas(d)}</>,
            }))} />
          </Card>
        </div>
      )}
    </>
  )
}

/** From father to son: each with his machzor, in one line that goes on below. */
const Dynasty = ({ people, me }: { people: Person[]; me: string | null }) => (
  <ol className="dynasty">
    {people.map((p) => <li key={p.id}><a className={p.id === me ? 'mine' : undefined} href={to.tree(p.id)}>{fullName(p)} <small>{t.machzorN(p.machzor!)}</small></a></li>)}
  </ol>
)

const CLIQUES = 3

/** The largest groups in which everyone learned with everyone. Mine come first, and the button shows all the others. */
function Cliques({ data, known, me }: { data: Snapshot; known: Snapshot; me: string | null }) {
  const all = useMemo(() => largestCliques(buildGraph(data)), [data])
  const [open, setOpen] = useState(false)
  if (!all.length) return null
  const mine = (group: Person[]) => group.some((p) => p.id === me)
  const shown = [...all.filter(mine), ...all.filter((group) => !mine(group))].slice(0, open ? undefined : CLIQUES)
  return (
    <Card wide title={t.statClique}>
      <p>{t.cliqueIntro(all[0]!.length)}</p>
      <ul className="cliques">
        {shown.map((group) => (
          <li key={group.map((p) => p.id).join()}>
            <ul className="dynasty clique">{group.map((p) => <li key={p.id}><a className={p.id === me ? 'mine' : undefined} href={to.tree(p.id)}>{fullName(p)}</a></li>)}</ul>
          </li>
        ))}
      </ul>
      {all.length > CLIQUES && <button type="button" className="more" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'up' : 'down'} />{open ? t.cliquesLess : t.cliquesAll(all.length)}</button>}
      <CliqueIdeas data={data} known={known} me={me} size={all[0]!.length} />
    </Card>
  )
}

/** Which chavruta would make a larger clique than those of `size` that there are, and what would be the best for me. */
function CliqueIdeas({ data, known, me, size }: { data: Snapshot; known: Snapshot; me: string | null; size: number }) {
  const all = useMemo(() => cliqueIdeas(data, known, currentHebrewYear()), [data, known])
  const [open, setOpen] = useState(false)
  if (!all.length) return null
  const isMine = (idea: CliqueIdea) => idea.pair.some((p) => p.id === me)
  const best = all.filter((idea) => idea.size === all[0]!.size)
  const mine = all.find(isMine)
  const shown = [...best.filter(isMine), ...best.filter((idea) => !isMine(idea))].slice(0, open ? undefined : CLIQUES)
  const list = (ideas: CliqueIdea[]) => (
    <ul className="clique-ideas">
      {ideas.map(({ pair, others, size: n }) => (
        <li key={pair.map((p) => p.id).join()}>
          <p><strong>{personLink(pair[0])} {t.cliqueWith} {personLink(pair[1])}</strong> <span className="amount">{t.cliqueOf(n)}</span></p>
          <p className="muted">{t.cliqueOthers(others.map(fullName).join(', '))}</p>
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <h5>{t.cliqueIdeas}</h5>
      <p>{all[0]!.size > size ? t.cliqueLarger : t.cliqueNoLarger(all[0]!.size)}</p>
      {list(shown)}
      {best.length > CLIQUES && <button type="button" className="more" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'up' : 'down'} />{open ? t.cliquesLess : t.cliqueIdeasAll(best.length)}</button>}
      {mine && !best.includes(mine) && <><p>{t.cliqueMine}</p>{list([mine])}</>}
    </>
  )
}

const MACHZORIM = 6

function Generations({ data, me }: { data: Snapshot; me: string | null }) {
  const graph = useMemo(() => buildGraph(data), [data])
  const g = useMemo(() => generations(graph), [graph])
  const mine = useMemo(() => (me ? dynastyOf(graph, me) : []), [graph, me])
  const [chosen, setChosen] = useState<number | null>(null)
  if (!g.gaps.length) return null
  const myMachzor = data.people.find((p) => p.id === me)?.machzor
  const all = [...g.machzorim.keys()]
  const busiest = all.reduce((best, m) => (g.machzorim.get(m)!.length > g.machzorim.get(best)!.length ? m : best))
  const machzor = [chosen, myMachzor].find((m) => typeof m === 'number' && g.machzorim.has(m)) ?? busiest
  const others = g.machzorim.get(machzor)!
  const inIt = g.dynasty.some((p) => p.id === me)
  return (
    <>
      <h3>{t.statGenerations}</h3>
      <div className="stats">
        {g.dynasty.length > 2 && <Card wide title={t.statDynasty} note={inIt ? t.myDynasty : undefined}><p>{t.dynastyIntro(g.dynasty.length)}</p><Dynasty people={g.dynasty} me={me} /></Card>}
        {mine.length > 2 && !inIt && <Card wide title={t.statMyDynasty}><Dynasty people={mine} me={me} /></Card>}
        {g.variety.length > 0 && <Card title={t.statVariety}><Ranking rows={g.variety} amount={t.machzorimN}>{personLink}</Ranking></Card>}
        {g.mentors.length > 0 && <Card title={t.statMentors}><Ranking rows={g.mentors} amount={t.youngerN}>{personLink}</Ranking></Card>}
        <Card title={t.statGaps}><Bars rows={g.gaps} name={(n) => t.gapN(n, n === LAST_GAP)} id={(n) => n} /></Card>
        <Card title={t.statMachzor}>
          <label className="pick">{t.machzorPick} <select value={machzor} onChange={(e) => setChosen(Number(e.target.value))}>{[...all].reverse().map((m) => <option key={m} value={m}>{gematria(m)}</option>)}</select></label>
          <p>{t.machzorMost(others[0]!.n, others[0]!.of, others[0]!.of === machzor)}</p>
          <Bars rows={others.slice(0, MACHZORIM)} name={(m) => t.machzorN(m)} id={(m) => m} />
        </Card>
      </div>
    </>
  )
}

const NAMED = 3

function Suggestions({ data, me }: { data: Snapshot; me: string | null }) {
  const found = useMemo(() => (me ? suggestFor(data, me, currentHebrewYear()) : []), [data, me])
  if (data.people.find((p) => p.id === me)?.isRabbi) return null
  const names = (people: Person[]) => [people.slice(0, NAMED).map(fullName).join(', '), people.length > NAMED && t.andMore(people.length - NAMED)].filter(Boolean).join(' ')
  return (
    <>
      <h3>{t.ideas}</h3>
      {!found.length ? <p className="muted">{me ? t.suggestNone : t.suggestWho}</p> : (
        <>
          <p>{t.ideasIntro}</p>
          <ul className="stats suggest">
            {found.map(({ of, shared, habit, mutual, sedarim }) => (
              <li key={of.id} className="stat">
                <h4>{personLink(of)}{of.machzor !== null && <small> {t.machzorN(of.machzor)}</small>}</h4>
                <ul>
                  <li>{t.suggestShared(shared.length, names(shared))}</li>
                  {habit && <li>{[t.suggestHabit(habit.kind, habit.n), mutual && t.suggestMutual[habit.kind]].filter(Boolean).join('. ')}</li>}
                  {sedarim.length > 0 && <li>{t.suggestSeder(sedarim.map((s) => t.sederNames[s]).join(', '))}</li>}
                </ul>
                <a href={to.path(me!, of.id)}>{t.suggestLink}</a>
              </li>
            ))}
          </ul>
          <p className="muted">{t.suggestNote}</p>
        </>
      )}
    </>
  )
}

/** For everyone: what the whole tree says, and how much the site is used. */
export function StatsView() {
  const { data, store, me } = useApp()
  const [withUnverified, setWithUnverified] = useState(true)
  const [activity, setActivity] = useState<Activity | null>(null)
  // Without it the rest of the page is the same.
  useEffect(() => void store.activity?.().then(setActivity, console.error), [store, data])
  const unverified = data.chavrutot.filter((c) => c.unverified).length
  const counted = useMemo(() => (withUnverified ? data : { ...data, chavrutot: data.chavrutot.filter((c) => !c.unverified) }), [data, withUnverified])
  const s = useMemo(() => statistics(counted), [counted])
  const { web } = s

  return (
    <section className="page statistics">
      <h2>{t.stats}</h2>
      <Tiles tiles={[
        [t.statPeople, whole.format(s.people)], [t.statPairs, whole.format(s.pairs)],
        s.sameMachzor && [t.statSameMachzor, `${Math.round((s.sameMachzor.n / s.sameMachzor.of) * 100)}%`],
        web && [t.statAverage, decimal.format(web.average)],
      ]} />
      {unverified > 0 && (
        <label className="check"><input type="checkbox" checked={withUnverified} onChange={(e) => setWithUnverified(e.target.checked)} /> {t.countUnverified(unverified)}</label>
      )}

      {s.pairs > 0 && <h3>{t.statRecords}</h3>}
      <div className="stats">
        {web && (
          <Card wide title={t.statFarthest} note={web.farthest.pairs > 1 ? t.farthestMore(web.farthest.pairs - 1) : undefined}>
            <a className="farthest" href={to.path(web.farthest.of[0].id, web.farthest.of[1].id)}>
              <span>{fullName(web.farthest.of[0])}</span>
              <span className="links" aria-hidden="true">{Array.from({ length: Math.max(0, web.farthest.links - 1) }, (_, i) => <i key={i} />)}</span>
              <span>{fullName(web.farthest.of[1])}</span>
            </a>
            <p>{t.steps(web.farthest.links)}</p>
          </Card>
        )}
        <Cliques data={counted} known={data} me={me} />
        {s.mostChavrutot.length > 0 && <Card title={t.statMost}><Ranking rows={s.mostChavrutot} amount={t.count}>{personLink}</Ranking></Card>}
        {s.longest.length > 0 && <Card title={t.statLongest}><Ranking rows={s.longest} amount={t.yearsN}>{pairLink}</Ranking></Card>}
        {web && <Card title={t.statCenter} note={t.centerNote(web.people)}><Ranking rows={web.center} amount={(n) => t.linksAway(decimal.format(n))}>{personLink}</Ranking></Card>}
        {s.widestGap.length > 0 && <Card title={t.statGap}><Ranking rows={s.widestGap} amount={t.machzorimN}>{pairLink}</Ranking></Card>}
      </div>

      {(s.byYear.length > 0 || s.bySeder.length > 0) && <h3>{t.statWhen}</h3>}
      <div className="stats">
        {s.byYear.length > 0 && (
          <Card wide title={t.statByYear}>
            <Columns label={t.statByYear} columns={s.byYear.map(({ of, n }) => ({ key: of, short: hebrewYear(of), n, says: <><strong>{hebrewYear(of)}</strong> {t.pairsN(n)}</> }))} />
          </Card>
        )}
        {s.bySeder.length > 0 && <Card title={t.statBySeder} note={t.bySederNote}><Bars rows={s.bySeder} name={(x) => t.sederNames[x]} id={(x) => x} /></Card>}
        {s.topics.length > 0 && <Card title={t.statTopics}><Bars rows={s.topics} name={(x) => x} id={(x) => x} /></Card>}
      </div>

      <Generations data={counted} me={me} />
      <Suggestions data={data} me={me} />

      {activity && <UseOfSite activity={activity} />}
      <p className="muted">{t.statsNote}</p>
    </section>
  )
}
