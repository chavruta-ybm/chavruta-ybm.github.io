import { SEDARIM, type Chavruta, type Person, type Snapshot, type Seder } from './types'

export interface Neighbor {
  person: Person
  /** Every period these two learned together, oldest first, unknown years last. */
  periods: Chavruta[]
}

export interface Graph {
  people: Map<string, Person>
  /** personId → otherId → periods */
  adjacency: Map<string, Map<string, Chavruta[]>>
}

const byStart = (a: Chavruta, b: Chavruta) => (a.fromYear ?? Infinity) - (b.fromYear ?? Infinity) || (a.id < b.id ? -1 : 1)

export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

export function isActiveIn(c: Chavruta, year: number): boolean {
  return c.fromYear !== null && c.toYear !== null && c.fromYear <= year && year <= c.toYear
}

/** Pass `year` to keep only chavrutas that were active in that year. */
export function buildGraph(data: Snapshot, year: number | null = null): Graph {
  const people = new Map(data.people.map((p) => [p.id, p]))
  const adjacency: Graph['adjacency'] = new Map(data.people.map((p) => [p.id, new Map()]))
  for (const c of [...data.chavrutot].sort(byStart)) {
    if (year !== null && !isActiveIn(c, year)) continue
    const a = adjacency.get(c.personA)
    const b = adjacency.get(c.personB)
    if (!a || !b) continue // a row whose person is missing is ignored, never fatal
    const periods = a.get(c.personB) ?? []
    periods.push(c)
    a.set(c.personB, periods)
    b.set(c.personA, periods)
  }
  return { people, adjacency }
}

export function neighborsOf(graph: Graph, id: string): Neighbor[] {
  return [...(graph.adjacency.get(id) ?? [])]
    .map(([otherId, periods]) => ({ person: graph.people.get(otherId)!, periods }))
    .sort((x, y) => byStart(x.periods[0]!, y.periods[0]!))
}

export function degree(graph: Graph, id: string): number {
  return graph.adjacency.get(id)?.size ?? 0
}

/** What was loaded, with the rows that did not change kept as they were, so that only what changed is drawn again. */
export function keepSame(before: Snapshot | null, loaded: Snapshot): Snapshot {
  if (!before) return loaded
  const keep = <T extends { id: string }>(old: T[], rows: T[]): T[] => {
    const known = new Map(old.map((r) => [r.id, r]))
    const kept = rows.map((r) => { const o = known.get(r.id); return o && JSON.stringify(o) === JSON.stringify(r) ? o : r })
    return kept.length === old.length && kept.every((r, i) => r === old[i]) ? old : kept
  }
  const [people, chavrutot] = [keep(before.people, loaded.people), keep(before.chavrutot, loaded.chavrutot)]
  return people === before.people && chavrutot === before.chavrutot ? before : { people, chavrutot }
}

/** A sensible first person to show: whoever has the most chavrutas. */
export function mostConnected(graph: Graph): string | null {
  let best: string | null = null
  for (const id of graph.people.keys()) if (best === null || degree(graph, id) > degree(graph, best)) best = id
  return best
}

export interface TreeNode {
  id: string
  depth: number
  parent: string | null
  children: TreeNode[]
}

export interface Tree {
  root: TreeNode
  nodes: Map<string, TreeNode>
  /** Chavrutas between two people on screen that are not a parent–child line. */
  crossLinks: [string, string][]
  /** People reachable from the root but beyond maxDepth. */
  hiddenCount: number
}

/**
 * Chavrutas form a web, not a tree. Everyone is placed once, at their shortest distance from
 * the root; the remaining links are returned as `crossLinks` so nothing is silently dropped.
 */
export function treeFrom(graph: Graph, rootId: string, maxDepth: number): Tree {
  const root: TreeNode = { id: rootId, depth: 0, parent: null, children: [] }
  const nodes = new Map([[rootId, root]])
  const queue = [root]
  let hiddenCount = 0
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]!
    for (const { person } of neighborsOf(graph, node.id)) {
      if (nodes.has(person.id)) continue
      const child: TreeNode = { id: person.id, depth: node.depth + 1, parent: node.id, children: [] }
      nodes.set(person.id, child)
      queue.push(child)
      if (child.depth <= maxDepth) node.children.push(child)
      else hiddenCount++
    }
  }
  for (const [id, n] of nodes) if (n.depth > maxDepth) nodes.delete(id)

  const crossLinks: [string, string][] = []
  for (const [id, node] of nodes)
    for (const other of graph.adjacency.get(id)?.keys() ?? []) {
      const otherNode = nodes.get(other)
      if (otherNode && id < other && node.parent !== other && otherNode.parent !== id) crossLinks.push([id, other])
    }
  return { root, nodes, crossLinks, hiddenCount }
}

/** Who is at each distance: [their chavrutas, through one person, through two, …]. */
export function peopleByDistance(graph: Graph, rootId: string): string[][] {
  const rings: string[][] = []
  for (const { id, depth } of treeFrom(graph, rootId, Infinity).nodes.values())
    if (depth > 0) (rings[depth - 1] ??= []).push(id)
  return rings
}

/** Shortest chain of chavrutas from one person to another, both included. Empty if none. */
export function shortestPath(graph: Graph, from: string, to: string): string[] {
  return shortestPaths(graph, from, to, 1)[0] ?? []
}

/** All the chains that are as short, up to `limit`. The first is the one that the tree around `from` draws. */
export function shortestPaths(graph: Graph, from: string, to: string, limit: number): string[][] {
  if (!graph.people.has(from) || !graph.people.has(to)) return []
  const found = new Map<string, { depth: number; previous: string[] }>([[from, { depth: 0, previous: [] }]])
  const queue = [from]
  for (const id of queue) {
    const { depth } = found.get(id)!
    if (depth >= (found.get(to)?.depth ?? Infinity)) break
    for (const { person } of neighborsOf(graph, id)) {
      const known = found.get(person.id)
      if (!known) {
        found.set(person.id, { depth: depth + 1, previous: [id] })
        queue.push(person.id)
      } else if (known.depth === depth + 1) known.previous.push(id)
    }
  }
  const paths: string[][] = []
  const walk = (id: string, rest: string[]) => {
    if (paths.length >= limit) return
    if (id === from) paths.push([id, ...rest])
    else for (const before of found.get(id)?.previous ?? []) walk(before, [id, ...rest])
  }
  walk(to, [])
  return paths
}

/** Both ends included. */
export interface Years { from: number; to: number }

/** The oldest first. Years that touch or overlap are one stretch, so what is left has a break between. */
export function joinYears(stretches: readonly Years[]): Years[] {
  const joined: Years[] = []
  for (const { from, to } of [...stretches].sort((a, b) => a.from - b.from)) {
    const last = joined[joined.length - 1]
    if (last && from <= last.to + 1) last.to = Math.max(last.to, to)
    else joined.push({ from, to })
  }
  return joined
}

/**
 * The rows for a form in which several sedarim, or years with a break between, were chosen: one row for
 * each seder in each stretch of years. No stretches means unknown years, and no sedarim a row with none. The row
 * being edited stays the row of its own seder and years, or becomes the first one chosen if those were taken off.
 * `ofOthers`: whoever adds is not one of the two, so what is new waits for one of them to confirm it.
 */
export function rowsFor(row: Chavruta, stretches: readonly Years[], chosen: readonly Seder[], isNew: boolean, newId: () => string, ofOthers = false): Chavruta[] {
  const sedarim: (Seder | null)[] = SEDARIM.filter((s) => chosen.includes(s))
  if (!sedarim.length) sedarim.push(null)
  const years = joinYears(stretches).map((y) => ({ fromYear: y.from, toYear: y.to }))
  const all: { fromYear: number | null; toYear: number | null }[] = years.length ? years : [{ fromYear: null, toYear: null }]
  const ownSeder = sedarim.includes(row.seder) ? row.seder : sedarim[0] ?? null
  const ownYears = years.find((y) => row.fromYear !== null && y.fromYear <= row.toYear! && row.fromYear <= y.toYear) ?? all[0]!
  const others = all.flatMap((y) => sedarim.filter((s) => y !== ownYears || s !== ownSeder).map((seder): Chavruta =>
    ({ ...row, ...y, id: newId(), seder, version: undefined, unverified: ofOthers, ...(!isNew && { createdBy: null }) })))
  return [{ ...row, ...ownYears, seder: ownSeder, unverified: isNew ? ofOthers : row.unverified }, ...others]
}

export type ChavrutaProblem = 'samePerson' | 'halfYears' | 'yearOrder' | 'yearRange' | 'overlap'

/** Why a chavruta cannot be saved, or null. The database enforces the same rules. */
export function chavrutaProblem(c: Chavruta, existing: Chavruta[], currentYear: number): ChavrutaProblem | null {
  if (c.personA === c.personB) return 'samePerson'
  if ((c.fromYear === null) !== (c.toYear === null)) return 'halfYears'
  if (c.fromYear !== null && c.toYear !== null) {
    if (c.fromYear > c.toYear) return 'yearOrder'
    if (c.fromYear < 5600 || c.toYear > currentYear + 1) return 'yearRange'
  }
  const [a, b] = orderedPair(c.personA, c.personB)
  const clash = existing.some((e) => {
    if (e.id === c.id || e.personA !== a || e.personB !== b || e.seder !== c.seder) return false
    if (e.fromYear === null || c.fromYear === null) return e.fromYear === c.fromYear
    return e.fromYear <= c.toYear! && c.fromYear <= e.toYear!
  })
  return clash ? 'overlap' : null
}
