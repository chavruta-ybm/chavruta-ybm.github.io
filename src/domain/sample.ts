import type { Graph } from './graph'
import { compareNames } from './search'
import type { Chavruta, Person } from './types'

/** Whether two who stand at two linked dots suit the drawing. */
export type Suits = (link: string, a: Person, b: Person, periods: Chavruta[]) => boolean

const LONG = 9
const longest = (p: Person) => Math.max(p.firstName.length, p.lastName.length)
/** How many places to try before giving up: the page should not wait for a drawing. */
const TRIES = 60_000

/**
 * People of the tree whose links to each other are just those of the drawing, one for each dot, so that whatever is said of the
 * drawing is true of them. With `me` among them if possible, and otherwise only confirmed links if possible. Null when nothing was found.
 */
export function sampleOf(graph: Graph, dots: readonly string[], links: readonly string[], me: string | null, suits: Suits = () => true): Map<string, Person> | null {
  const people = [...graph.people.values()].filter((p) => graph.adjacency.get(p.id)!.size > 0)
    .sort((a, b) => Number(longest(a) > LONG) - Number(longest(b) > LONG) || compareNames(a, b)) // so that the names have room
  const place = new Map(people.map((p, i) => [p.id, i]))
  const near = new Map(people.map((p) => [p.id, [...graph.adjacency.get(p.id)!.keys()].sort((a, b) => place.get(a)! - place.get(b)!)]))
  const linked = new Map(dots.map((d) => [d, new Set(links.flatMap((l) => (l[0] === d ? [l[1]!] : l[1] === d ? [l[0]!] : [])))]))

  const search = (start: string, from: Person[], confirmed: boolean): Map<string, Person> | null => {
    // Each next dot is near one that is already placed, as long as there is such.
    const order = [start]
    while (order.length < dots.length) order.push(dots.find((d) => !order.includes(d) && order.some((o) => linked.get(d)!.has(o))) ?? dots.find((d) => !order.includes(d))!)
    const at = new Map<string, Person>()
    let tries = 0
    const fits = (dot: string, p: Person) => {
      for (const [other, q] of at) {
        if (p === q) return false
        const periods = graph.adjacency.get(p.id)!.get(q.id)
        if (Boolean(periods) !== linked.get(dot)!.has(other)) return false
        if (!periods) continue
        if (confirmed && periods.every((c) => c.unverified)) return false
        const [link, a, b] = links.includes(dot + other) ? [dot + other, p, q] : [other + dot, q, p]
        if (!suits(link, a, b, periods)) return false
      }
      return true
    }
    const fill = (i: number): boolean => {
      if (i === order.length) return true
      const dot = order[i]!
      const by = [...at.keys()].find((o) => linked.get(dot)!.has(o))
      for (const p of i === 0 ? from : by ? near.get(at.get(by)!.id)!.map((id) => graph.people.get(id)!) : people) {
        if (++tries > TRIES) return false
        if (!fits(dot, p)) continue
        at.set(dot, p)
        if (fill(i + 1)) return true
        at.delete(dot)
      }
      return false
    }
    return fill(0) ? at : null
  }

  const mine = me !== null && place.has(me) ? [graph.people.get(me)!] : []
  for (const confirmed of [true, false]) for (const dot of mine.length ? dots : []) { const found = search(dot, mine, confirmed); if (found) return found }
  for (const confirmed of [true, false]) { const found = search(dots[0]!, people, confirmed); if (found) return found }
  return null
}
