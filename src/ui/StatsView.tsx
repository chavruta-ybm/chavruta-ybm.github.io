import { useMemo, useState, type ReactNode } from 'react'
import { hebrewYear } from '../domain/hebrew'
import { fullName } from '../domain/search'
import { statistics, type Pair, type Ranked } from '../domain/statistics'
import type { Person } from '../domain/types'
import { useApp } from './context'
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

function Ranking<T>({ rows, children, amount }: { rows: Ranked<T>[]; children(of: T): ReactNode; amount(n: number): string }) {
  return (
    <ol className="ranking">
      {rows.map(({ of, n }, i) => <li key={i}><span>{children(of)}</span><span className="muted">{amount(n)}</span></li>)}
    </ol>
  )
}

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="stat">
    <h3>{title}</h3>
    {children}
    {note && <p className="muted">{note}</p>}
  </section>
)

const personLink = (p: Person) => <a href={to.tree(p.id)}>{fullName(p)}</a>
const pairLink = ([a, b]: Pair) => <a href={to.path(a.id, b.id)}>{t.pairOf(fullName(a), fullName(b))}</a>

/** For everyone: what the whole tree says. */
export function StatsView() {
  const { data } = useApp()
  const [withUnverified, setWithUnverified] = useState(true)
  const unverified = data.chavrutot.filter((c) => c.unverified).length
  const s = useMemo(
    () => statistics(withUnverified ? data : { ...data, chavrutot: data.chavrutot.filter((c) => !c.unverified) }),
    [data, withUnverified],
  )
  const { web } = s

  return (
    <section className="page">
      <h2>{t.stats}</h2>
      {unverified > 0 && (
        <label className="check"><input type="checkbox" checked={withUnverified} onChange={(e) => setWithUnverified(e.target.checked)} /> {t.countUnverified(unverified)}</label>
      )}
      <dl className="tiles">
        <div><dt>{t.statPeople}</dt><dd>{whole.format(s.people)}</dd></div>
        <div><dt>{t.statPairs}</dt><dd>{whole.format(s.pairs)}</dd></div>
        {s.sameMachzor && <div><dt>{t.statSameMachzor}</dt><dd>{Math.round((s.sameMachzor.n / s.sameMachzor.of) * 100)}%</dd></div>}
        {web && <div><dt>{t.statAverage}</dt><dd>{decimal.format(web.average)}</dd></div>}
      </dl>
      <div className="stats">
        {web && (
          <Card title={t.statFarthest} note={web.farthest.pairs > 1 ? t.farthestMore(web.farthest.pairs - 1) : undefined}>
            <p>{pairLink(web.farthest.of)}</p>
            <p>{t.steps(web.farthest.links)}</p>
          </Card>
        )}
        {s.mostChavrutot.length > 0 && <Card title={t.statMost}><Ranking rows={s.mostChavrutot} amount={t.count}>{personLink}</Ranking></Card>}
        {s.longest.length > 0 && <Card title={t.statLongest}><Ranking rows={s.longest} amount={t.yearsN}>{pairLink}</Ranking></Card>}
        {web && <Card title={t.statCenter} note={t.centerNote(web.people)}><Ranking rows={web.center} amount={(n) => t.linksAway(decimal.format(n))}>{personLink}</Ranking></Card>}
        {s.widestGap.length > 0 && <Card title={t.statGap}><Ranking rows={s.widestGap} amount={t.machzorimN}>{pairLink}</Ranking></Card>}
        {s.byYear.length > 0 && <Card title={t.statByYear}><Bars rows={[...s.byYear].reverse()} name={hebrewYear} id={(y) => y} /></Card>}
        {s.bySeder.length > 0 && <Card title={t.statBySeder} note={t.bySederNote}><Bars rows={s.bySeder} name={(x) => t.sederNames[x]} id={(x) => x} /></Card>}
        {s.topics.length > 0 && <Card title={t.statTopics}><Bars rows={s.topics} name={(x) => x} id={(x) => x} /></Card>}
      </div>
      <p className="muted">{t.statsNote}</p>
    </section>
  )
}
