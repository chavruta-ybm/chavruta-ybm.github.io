import { useCallback, useEffect, useRef, useState } from 'react'
import { PERIODS, type Period, type RankedStreak } from '../data/store'
import { askQuestion, levelAfter, machzorimBetween, TOP_LEVEL, type Question } from '../domain/game'
import type { Graph } from '../domain/graph'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { Icon } from './Icon'
import { whenText } from './period'
import { t } from './text'

interface Game {
  question: Question | null
  /** Id of the option that was chosen. Null until then. */
  chosen: string | null
  /** The pairs it asked about already. */
  asked: Set<string>
  right: number
  answered: number
  streak: number
}

function next(game: Game | null, graph: Graph, me: string | null): Game {
  const before = game ?? { asked: new Set<string>(), right: 0, answered: 0, streak: 0 }
  let asked = before.asked
  const level = levelAfter(before.right)
  let question = askQuestion(graph, me, asked, level)
  if (!question && asked.size) question = askQuestion(graph, me, (asked = new Set()), level) // every pair was asked about: from the start
  return { ...before, question, chosen: null, asked: question ? new Set(asked).add(question.pair) : asked }
}

function Ranking({ rows, failed }: { rows: RankedStreak[]; failed: boolean }) {
  const { graph } = useApp()
  const [period, setPeriod] = useState<Period>('day')
  const shown = rows.filter((r) => r.period === period)
  const nameOf = (r: RankedStreak) => { const p = r.personId ? graph.people.get(r.personId) : undefined; return p ? fullName(p) : r.name || t.unknownMember }
  return (
    <section className="stat">
      <h3>{t.ranking}</h3>
      <div className="periods" role="group" aria-label={t.ranking}>
        {PERIODS.map((p) => <button key={p} type="button" aria-pressed={p === period} onClick={() => setPeriod(p)}>{t.periods[p]}</button>)}
      </div>
      {failed && <p role="alert">{t.streakNotSaved}</p>}
      {!shown.length ? <p className="muted">{t.rankingEmpty}</p> : (
        <ol className="ranking">
          {shown.map((r, i) => (
            <li key={i} className={r.mine ? 'mine' : undefined}>
              <span className={r.place === 1 ? 'place best' : 'place'}>{r.place}</span>
              <span className="whom">{nameOf(r)}{r.mine && ` (${t.rankingMe})`}</span>
              <span className="amount">{t.gameStreak(r.streak)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="muted">{t.rankingNote}</p>
    </section>
  )
}

/** The game is kept only here: leaving the page starts it over, or one could look up the answer in the tree (owner's decision). */
export function GameView() {
  const { graph, me, store } = useApp()
  const [game, setGame] = useState<Game | null>(null)
  /** Null when there is none here, or it did not load. The game is the same without it. */
  const [ranking, setRanking] = useState<RankedStreak[] | null>(null)
  const [notSaved, setNotSaved] = useState(false)
  const loadRanking = useCallback(async () => setRanking((await store.ranking?.load(me).catch((e: unknown) => { console.error(e); return null })) ?? null), [store, me])
  useEffect(() => void loadRanking(), [loadRanking])
  const heading = useRef<HTMLHeadingElement>(null)
  const forward = useRef<HTMLButtonElement>(null)
  const { question, chosen } = game ?? { question: null, chosen: null }
  useEffect(() => { if (!game?.question) setGame(next(game, graph, me)) }, [graph]) // also when the tree has grown enough since
  // The buttons of the answers are closed once one is chosen, and the keyboard would be lost with them.
  useEffect(() => { if (chosen) forward.current?.focus() }, [chosen])

  if (!game) return null
  if (!question) return <section className="page"><h2>{t.game}</h2><p>{t.gameNone}</p></section>

  const { of, options, answer, periods } = question
  const between = machzorimBetween(of, answer)
  const rose = chosen === answer.id && levelAfter(game.right) > levelAfter(game.right - 1)
  // Until the next question, the level is still the one of this question.
  const level = levelAfter(chosen === answer.id ? game.right - 1 : game.right)
  const choose = (id: string) => {
    const right = id === answer.id
    const streak = right ? game.streak + 1 : 0
    setGame({ ...game, chosen: id, right: game.right + Number(right), answered: game.answered + 1, streak })
    if (store.ranking && ranking && streak > (ranking.find((r) => r.period === 'day' && r.mine)?.streak ?? 0))
      store.ranking.save(streak).then(() => { setNotSaved(false); return loadRanking() }, (e: unknown) => { console.error(e); setNotSaved(true) })
  }
  return (
    <section className="page game">
      <h2>{t.game}</h2>
      <p className="score"><strong>{t.gameLevel(level, TOP_LEVEL)}</strong><span>{t.gameScore(game.right, game.answered)}</span>{game.streak > 1 && <b>{t.gameStreak(game.streak)}</b>}</p>
      <div className="riddle">
        <h3 ref={heading} tabIndex={-1}><span>{t.gameAsk}</span> <strong>{fullName(of)}</strong></h3>
        <div className="choices">
          {options.map((p) => {
            const mark = !chosen ? null : p === answer ? 'right' : p.id === chosen ? 'wrong' : 'other'
            return (
              <button key={p.id} type="button" className={mark ?? undefined} disabled={!!chosen} onClick={() => choose(p.id)}>
                <span>{fullName(p)}</span>{mark === 'right' ? <Icon name="check" /> : mark === 'wrong' && <Icon name="close" />}
              </button>
            )
          })}
        </div>
        <div className="reply" role="status">
          {chosen && <><p><strong>{chosen === answer.id ? t.gameRight : t.gameWrong(fullName(answer))}</strong></p><p>{t.gameWhen(periods.map(whenText).join(', '))}{between !== null && between >= 4 && ` ${t.gameBetween(between)}`}</p>{rose && <p><b className="rose">{t.gameRose(levelAfter(game.right))}</b></p>}</>}
        </div>
        {chosen && (
          <div className="actions">
            <button ref={forward} type="button" className="primary" onClick={() => { setGame(next(game, graph, me)); heading.current?.focus() }}>{t.gameNext}</button>
          </div>
        )}
      </div>
      <p className="muted">{t.gameNote}</p>
      {ranking && <Ranking rows={ranking} failed={notSaved} />}
    </section>
  )
}
