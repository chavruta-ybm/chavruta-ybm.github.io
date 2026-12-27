import { select } from 'd3-selection'
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior } from 'd3-zoom'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildGraph, neighborsOf, treeFrom } from '../domain/graph'
import { currentHebrewYear, hebrewYear, formatYears } from '../domain/hebrew'
import { layoutTree, NODE_H, NODE_W, type Layout, type Point } from '../domain/layout'
import { kinOf } from '../domain/kinship'
import { fullName } from '../domain/search'
import { useApp } from './context'
import { isNamed, kinText } from './period'
import { go, to } from './router'
import { t } from './text'

const ALL = 99
/** The tree opens no smaller than this, so names stay about 12px. Whoever does not fit is a drag away. */
const READABLE = 0.8
const SMALLEST = 0.04
/** Below this, only names are drawn, larger. */
const FAR = 0.5

export function TreeView({ rootId }: { rootId: string }) {
  const { data, graph: allYears } = useApp()
  const [year, setYear] = useState<number | null>(null)
  const [depth, setDepth] = useState(2)

  const graph = useMemo(() => buildGraph(data, year), [data, year])
  const tree = useMemo(() => treeFrom(graph, rootId, depth), [graph, rootId, depth])
  // By all the years also when one is chosen, as in the panel and in "מה הקשר?".
  const kin = useMemo(() => kinOf(allYears, rootId, isNamed), [allYears, rootId])
  // The same one when everybody stays in place, so that a change elsewhere does not move the map.
  const placed = useRef<Layout>(null)
  const layout = useMemo(() => {
    const next = layoutTree(tree)
    const same = placed.current && JSON.stringify([...next.positions]) === JSON.stringify([...placed.current.positions]) && String(next.rings) === String(placed.current.rings)
    return same ? placed.current! : (placed.current = next)
  }, [tree])
  const positions = useGlide(layout.positions, tree.nodes)

  const years = useMemo(() => {
    const known = data.chavrutot.filter((c) => c.fromYear !== null)
    if (!known.length) return []
    const first = Math.min(...known.map((c) => c.fromYear!))
    const last = Math.max(...known.map((c) => c.toYear!), currentHebrewYear())
    return Array.from({ length: last - first + 1 }, (_, i) => last - i)
  }, [data])

  // Pan and zoom
  const viewport = useRef<HTMLDivElement>(null)
  const zoomer = useRef<ZoomBehavior<HTMLDivElement, unknown>>(null)
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  /** Nobody has moved the map since it was fitted. */
  const fitted = useRef(false)
  useLayoutEffect(() => {
    const behavior = zoom<HTMLDivElement, unknown>()
      .scaleExtent([SMALLEST, 2])
      .on('zoom', (e) => {
        fitted.current = false
        setView({ x: e.transform.x, y: e.transform.y, k: e.transform.k })
      })
    zoomer.current = behavior
    const el = select(viewport.current!)
    el.call(behavior)
    return () => void el.on('.zoom', null)
  }, [])

  /** smallest: how far it may shrink. */
  const fit = (smallest: number) => {
    const el = viewport.current
    if (!el || !zoomer.current) return
    const points = [...layout.positions.values()]
    const halfW = Math.max(...points.map((p) => Math.abs(p.x))) + NODE_W / 2 + 16
    const halfH = Math.max(...points.map((p) => Math.abs(p.y))) + NODE_H / 2 + 16
    const k = Math.min(1.15, Math.max(smallest, Math.min(el.clientWidth / 2 / halfW, el.clientHeight / 2 / halfH)))
    const target = zoomIdentity.translate(el.clientWidth / 2, el.clientHeight / 2).scale(k)
    zoomer.current.transform(select(el), target)
    fitted.current = smallest === READABLE
  }
  const latestFit = useRef(fit)
  latestFit.current = fit
  const shownOf = useRef('')
  useLayoutEffect(() => {
    // Somebody else added someone meanwhile: whoever moved the map is left where they are.
    const of = `${rootId} ${depth} ${year}`
    if (of !== shownOf.current || fitted.current) latestFit.current(READABLE)
    shownOf.current = of
  }, [layout, rootId, depth, year])
  useEffect(() => {
    const el = viewport.current!
    let { clientWidth: w, clientHeight: h } = el
    const observer = new ResizeObserver(() => {
      const [dx, dy] = [(el.clientWidth - w) / 2, (el.clientHeight - h) / 2]
      ;[w, h] = [el.clientWidth, el.clientHeight]
      if (fitted.current) latestFit.current(READABLE)
      else if (dx || dy) select(el).call(zoomer.current!.transform, zoomTransform(el).translate(dx / zoomTransform(el).k, dy / zoomTransform(el).k))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const zoomBy = (factor: number) => zoomer.current?.scaleBy(select(viewport.current!), factor)

  const at = (id: string): Point => positions.get(id) ?? { x: 0, y: 0 }
  const line = (a: string, b: string) => `M${at(a).x},${at(a).y}L${at(b).x},${at(b).y}`
  /** Nobody has confirmed any of the periods of these two. */
  const doubtful = (a: string, b: string) => graph.adjacency.get(a)!.get(b)!.every((c) => c.unverified)
  const rootName = fullName(graph.people.get(rootId)!)

  return (
    <section className="tree" aria-label={t.treeOf(rootName)}>
      <div className="tree-controls">
        <label>
          {t.year}
          <select value={year ?? ''} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t.allYears}</option>
            {years.map((y) => (
              <option key={y} value={y}>{hebrewYear(y)}</option>
            ))}
          </select>
        </label>
        <label>
          {t.distance}
          <select value={depth} onChange={(e) => setDepth(Number(e.target.value))}>
            {[1, 2, 3, 4].map((d) => <option key={d} value={d}>{d}</option>)}
            <option value={ALL}>{t.everyone}</option>
          </select>
        </label>
      </div>

      <div className="tree-viewport" ref={viewport}>
        <div className={view.k < FAR ? 'tree-world far' : 'tree-world'} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="tree-lines" width="1" height="1" aria-hidden="true">
            {layout.rings.map((r, i) => <circle key={i} r={r} className="ring" />)}
            {tree.crossLinks.map(([a, b]) => <path key={a + b} d={line(a, b)} className="cross" />)}
            {[...tree.nodes.values()].map((n) => n.parent && (
              <path key={n.id} d={line(n.parent, n.id)}
                className={['branch', n.depth === 1 && 'near', doubtful(n.parent, n.id) && 'doubtful'].filter(Boolean).join(' ')} />
            ))}
          </svg>
          {[...tree.nodes.values()].map((n) => {
            const person = graph.people.get(n.id)!
            const periods = n.parent ? graph.adjacency.get(n.parent)!.get(n.id)! : []
            const years = new Set(periods.map((c) => formatYears(c.fromYear, c.toYear)).filter(Boolean))
            const when = [...years].join(', ')
            const note = n.parent && doubtful(n.parent, n.id) ? t.unverified : ''
            const kinship = kinText(kin.get(n.id))
            const { x, y } = at(n.id)
            return (
              <button
                key={n.id}
                className={`node depth-${Math.min(n.depth, 3)}`}
                aria-current={n.depth === 0 || undefined}
                title={[fullName(person), kinship, when, note].filter(Boolean).join(', ')}
                style={{ width: NODE_W, height: NODE_H, transform: `translate(${x - NODE_W / 2}px, ${y - NODE_H / 2}px)` }}
                onClick={() => go(to.tree(n.id))}
              >
                <span className="node-name">{fullName(person)}</span>
                {kinship && <span className="kin">{kinship}</span>}
                {(when || note) && <span className="node-years">{[note, when].filter(Boolean).join(' · ')}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="tree-zoom">
        <button className="icon" onClick={() => zoomBy(1.3)} aria-label={t.zoomIn} title={t.zoomIn}>+</button>
        <button className="icon" onClick={() => zoomBy(1 / 1.3)} aria-label={t.zoomOut} title={t.zoomOut}>−</button>
        <button className="quiet" onClick={() => fit(SMALLEST)}>{t.fit}</button>
      </div>
      {year !== null && neighborsOf(graph, rootId).length === 0 ? (
        <p className="tree-note">{t.noneThatYear(hebrewYear(year))}</p>
      ) : (
        tree.hiddenCount > 0 && <p className="tree-note">{t.hidden(tree.hiddenCount)}</p>
      )}
    </section>
  )
}

/** Moves everyone smoothly to their new place, so you can follow who went where. */
function useGlide(target: Map<string, Point>, nodes: Map<string, { parent: string | null }>) {
  const [shown, setShown] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const show = (p: Map<string, Point>) => setShown((current.current = p))
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(target)
    // Someone who just appeared starts from the person they branch off.
    const start = new Map<string, Point>()
    for (const [id, end] of target) {
      const parent = nodes.get(id)?.parent
      start.set(id, current.current.get(id) ?? (parent ? start.get(parent) : undefined) ?? end)
    }
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - began) / 450))
      if (p === 1) return show(target)
      const ease = 1 - (1 - p) ** 3
      show(new Map([...target].map(([id, end]) => {
        const s = start.get(id)!
        return [id, { x: s.x + (end.x - s.x) * ease, y: s.y + (end.y - s.y) * ease }]
      })))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target]) // the nodes are of the same moment
  return shown
}
