import { useEffect, useRef } from 'react'
import { askQuestion, levelAfter, machzorimBetween, TOP_LEVEL, type Question } from '../domain/game'
import type { Graph } from '../domain/graph'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { Icon } from './Icon'
import { detailsText, whenText } from './period'
import { to } from './router'
import { t } from './text'

export interface Game {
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

export function GameView({ game, setGame }: { game: Game | null; setGame(game: Game): void }) {
  const { graph, me } = useApp()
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
    setGame({ ...game, chosen: id, right: game.right + Number(right), answered: game.answered + 1, streak: right ? game.streak + 1 : 0 })
  }
  return (
    <section className="page game">
      <h2>{t.game}</h2>
      <p className="score"><strong>{t.gameLevel(level, TOP_LEVEL)}</strong><span>{t.gameScore(game.right, game.answered)}</span>{game.streak > 1 && <b>{t.gameStreak(game.streak)}</b>}</p>
      <div className="riddle">
        <h3 ref={heading} tabIndex={-1}><span>{t.gameAsk}</span> <strong>{detailsText(of)}</strong></h3>
        <div className="choices">
          {options.map((p) => {
            const mark = !chosen ? null : p === answer ? 'right' : p.id === chosen ? 'wrong' : 'other'
            return (
              <button key={p.id} type="button" className={mark ?? undefined} disabled={!!chosen} onClick={() => choose(p.id)}>
                <span>{detailsText(p)}</span>{mark === 'right' ? <Icon name="check" /> : mark === 'wrong' && <Icon name="close" />}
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
            <a href={to.tree(of.id)}>{t.gameSee(fullName(of))}</a>
          </div>
        )}
      </div>
      <p className="muted">{t.gameNote}</p>
    </section>
  )
}
