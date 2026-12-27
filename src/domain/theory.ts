import type { Graph } from './graph'
import { compareNames } from './search'
import type { Person } from './types'

/** What the page about mathematics says of the tree as a graph. People with no chavruta are left out of everything. */
export interface Theory {
  people: number
  pairs: number
  /** How many people have each number of chavrutas, from one up. */
  degrees: { of: number; n: number }[]
  most: { of: Person; n: number }
  /** People with an odd number of chavrutas: always an even number of them. */
  odd: number
  /** Of all the pairs that could be, how many there are, 0 to 1. */
  density: number
  /** Sizes of the groups with no chain between them, the largest first. */
  groups: number[]
  /** In the largest group: how far the farthest one is from the one whose farthest is nearest, and all who are so. */
  radius: number
  center: Person[]
  /** In the largest group: through whom the most shortest chains of two others go, 0 to 1. Null when there are no two others. */
  between: { of: Person; share: number } | null
  leaves: number
  /** Links without which there would be no chain between their two. */
  bridges: { n: number; example: [Person, Person] | null }
  /** People without whom a group would fall apart, and how many would be cut off from the largest part without the one who holds the most. */
  joints: { n: number; most: { of: Person; cuts: number } | null }
  /** Links that could go without parting anybody. A tree has none. */
  extra: number
  triangles: number
  /** Times that two learned with the same one. */
  corners: number
  /** Of the times that two learned with the same one, how often they learned with each other too, 0 to 1. */
  closed: number
  /** Chavrutas of a person on average, and of a chavruta of theirs; and how many have fewer than theirs have on average. */
  paradox: { own: number; theirs: number; share: number }
  /** The largest k for which there is a group where each learned with k others of it, and how many are in it. */
  core: { k: number; people: number }
  /** So many colours are enough for no two chavrutas to share one, and fewer than `least` never are. */
  colors: { enough: number; least: number }
  /** The most pairs that can learn at one time, each with someone they learned with. */
  matching: { pairs: number; example: [Person, Person][] }
  /** Pairs of one machzor among those whose machzorim are known, and what it would be if chavrutas were drawn at random, 0 to 1. */
  alike: { share: number; random: number } | null
}

/** Neighbours by place in the list, which is quicker than by id. */
export type Net = number[][]

/** Those with a chavruta by name, and the links between them. */
export function netOf(graph: Graph): { all: Person[]; net: Net } {
  const all = [...graph.people.values()].filter((p) => graph.adjacency.get(p.id)!.size > 0).sort(compareNames)
  const place = new Map(all.map((p, i) => [p.id, i]))
  return { all, net: all.map((p) => [...graph.adjacency.get(p.id)!.keys()].map((id) => place.get(id)!)) }
}

export function distances(net: Net, from: number): number[] {
  const far = net.map(() => -1)
  far[from] = 0
  const queue = [from]
  for (const at of queue) for (const to of net[at]!) if (far[to]! < 0) { far[to] = far[at]! + 1; queue.push(to) }
  return far
}

export function groupsOf(net: Net): number[][] {
  const seen = new Set<number>()
  return net.flatMap((_, from) => {
    if (seen.has(from)) return []
    const group = distances(net, from).flatMap((d, i) => (d >= 0 ? [i] : []))
    for (const i of group) seen.add(i)
    return [group]
  }).sort((a, b) => b.length - a.length)
}

/** Brandes: for each one, how many pairs of others have their shortest chains through him. Of several as short, his part of them. */
export function betweenness(net: Net): number[] {
  const total = net.map(() => 0)
  for (const from of net.keys()) {
    const far = net.map(() => -1), ways = net.map(() => 0), part = net.map(() => 0)
    far[from] = 0
    ways[from] = 1
    const queue = [from]
    for (const at of queue) for (const to of net[at]!) {
      if (far[to]! < 0) { far[to] = far[at]! + 1; queue.push(to) }
      if (far[to] === far[at]! + 1) ways[to]! += ways[at]!
    }
    for (const at of queue.reverse()) {
      for (const to of net[at]!) if (far[to] === far[at]! + 1) part[at]! += (ways[at]! / ways[to]!) * (1 + part[to]!)
      if (at !== from) total[at]! += part[at]!
    }
  }
  return total.map((x) => x / 2) // each pair was gone over from both of its ends
}

/** Tarjan: the links and the people that hold a group together. `cuts`: how many are cut off from the largest part without him. */
export function weakPoints(net: Net, groups: number[][]) {
  const order = net.map(() => -1), low = net.map(() => 0)
  const bridges: [number, number][] = []
  const joints: { at: number; cuts: number }[] = []
  let next = 0
  for (const group of groups) {
    const visit = (at: number, parent: number): number => {
      order[at] = low[at] = next++
      let size = 1
      const parts: number[] = []
      for (const to of net[at]!) {
        if (to === parent) continue
        if (order[to]! >= 0) { low[at] = Math.min(low[at]!, order[to]!); continue }
        const below = visit(to, at)
        size += below
        low[at] = Math.min(low[at]!, low[to]!)
        if (low[to]! > order[at]!) bridges.push([at, to])
        if (low[to]! >= order[at]!) parts.push(below)
      }
      const rest = group.length - 1 - parts.reduce((a, b) => a + b, 0)
      if (parts.length + Number(rest > 0) > 1) joints.push({ at, cuts: group.length - 1 - Math.max(rest, ...parts) })
      return size
    }
    visit(group[0]!, -1)
  }
  return { bridges, joints }
}

export function coreOf(net: Net): { k: number; people: number } {
  const left = new Map(net.map((his, i) => [i, his.length]))
  let best = { k: 0, people: net.length }
  for (let k = 1; left.size; k++) {
    for (let out; (out = [...left].filter(([, n]) => n < k)).length; )
      for (const [i] of out) {
        left.delete(i)
        for (const to of net[i]!) if (left.has(to)) left.set(to, left.get(to)! - 1)
      }
    if (left.size) best = { k, people: left.size }
  }
  return best
}

/** Always next whoever has the most colours around already (DSATUR). Not always the fewest colours, but near it. */
export function colorsOf(net: Net): number[] {
  const color = net.map(() => -1)
  const around = (i: number) => new Set(net[i]!.map((to) => color[to]!).filter((c) => c >= 0))
  for (let done = 0; done < net.length; done++) {
    let at = -1, most = -1
    for (const i of net.keys()) {
      if (color[i]! >= 0) continue
      const here = around(i).size * net.length + net[i]!.length
      if (here > most) { most = here; at = i }
    }
    const taken = around(at)
    let c = 0
    while (taken.has(c)) c++
    color[at] = c
  }
  return color
}

/** Edmonds: the most links of which no two meet. For each one, his other, or -1. */
export function largestMatching(net: Net): number[] {
  const match = net.map(() => -1)
  const improve = (root: number): boolean => {
    const from = net.map(() => -1), base = net.map((_, i) => i), used = net.map(() => false)
    used[root] = true
    const queue = [root]
    const meeting = (a: number, b: number) => {
      const passed = new Set<number>()
      for (let x = base[a]!; ; x = base[from[match[x]!]!]!) { passed.add(x); if (match[x] === -1) break }
      let y = base[b]!
      while (!passed.has(y)) y = base[from[match[y]!]!]!
      return y
    }
    for (const at of queue) {
      for (const to of net[at]!) {
        if (base[at] === base[to] || match[at] === to) continue
        if (to === root || (match[to] !== -1 && from[match[to]!] !== -1)) { // an odd ring: from here on it is as one
          const top = meeting(at, to)
          const ring = new Set<number>()
          const mark = (start: number, child: number) => {
            for (let x = start, c = child; base[x] !== top; c = match[x]!, x = from[c]!) {
              ring.add(base[x]!).add(base[match[x]!]!)
              from[x] = c
            }
          }
          mark(at, to)
          mark(to, at)
          for (const i of net.keys()) if (ring.has(base[i]!)) { base[i] = top; if (!used[i]) { used[i] = true; queue.push(i) } }
        } else if (from[to] === -1) {
          from[to] = at
          if (match[to] === -1) {
            for (let x = to; x !== -1; ) { const before = from[x]!, next = match[before]!; match[x] = before; match[before] = x; x = next }
            return true
          }
          used[match[to]!] = true
          queue.push(match[to]!)
        }
      }
    }
    return false
  }
  for (const i of net.keys()) if (match[i] === -1) improve(i)
  return match
}

/** Null when there is no chavruta at all. */
export function theoryOf(graph: Graph): Theory | null {
  const { all, net } = netOf(graph)
  if (!all.length) return null
  const n = net.length
  const sum = net.reduce((s, his) => s + his.length, 0)
  const pairs = sum / 2

  const groups = groupsOf(net)
  const largest = groups[0]!
  const reach = largest.map((i) => Math.max(...distances(net, i)))
  const radius = Math.min(...reach)
  const between = betweenness(net)
  const through = largest.reduce((best, i) => (between[i]! > between[best]! ? i : best))
  const others = ((largest.length - 1) * (largest.length - 2)) / 2
  const { bridges, joints } = weakPoints(net, groups)
  const joint = joints.length ? joints.reduce((best, x) => (x.cuts > best.cuts || (x.cuts === best.cuts && x.at < best.at) ? x : best)) : null

  const sets = net.map((his) => new Set(his))
  let corners = 0 // each triangle is met once in each of its corners
  let twos = 0
  for (const his of net) {
    twos += (his.length * (his.length - 1)) / 2
    for (const [i, a] of his.entries()) for (const b of his.slice(i + 1)) if (sets[a]!.has(b)) corners++
  }
  const theirs = net.map((his) => his.reduce((s, to) => s + net[to]!.length, 0) / his.length)
  const colors = colorsOf(net)
  // Two colours are enough only without a ring of odd length, and then going out from one person finds them.
  const twoSides = groups.every((group) => { const far = distances(net, group[0]!); return group.every((i) => net[i]!.every((to) => far[to]! % 2 !== far[i]! % 2)) })
  const enough = twoSides ? 2 : Math.max(...colors) + 1
  const matching = largestMatching(net)

  const known = net.flatMap((his, a) => his.filter((b) => all[a]!.machzor !== null && all[b]!.machzor !== null).map((b) => [all[a]!.machzor!, all[b]!.machzor!] as const))
  const ends = new Map<number, number>()
  for (const [machzor] of known) ends.set(machzor, (ends.get(machzor) ?? 0) + 1)

  const counts = net.map((his) => his.length)
  const top = Math.max(...counts)
  return {
    people: n, pairs,
    degrees: Array.from({ length: top }, (_, i) => ({ of: i + 1, n: counts.filter((x) => x === i + 1).length })),
    most: { of: all[counts.indexOf(top)]!, n: top },
    odd: counts.filter((x) => x % 2).length,
    density: pairs / ((n * (n - 1)) / 2),
    groups: groups.map((g) => g.length),
    radius, center: largest.filter((_, i) => reach[i] === radius).map((i) => all[i]!),
    between: others > 0 ? { of: all[through]!, share: between[through]! / others } : null,
    leaves: counts.filter((x) => x === 1).length,
    bridges: { n: bridges.length, example: bridges.length ? (() => { const b = bridges.find(([x, y]) => net[x]!.length > 1 && net[y]!.length > 1) ?? bridges[0]!; return [all[b[0]]!, all[b[1]]!] as [Person, Person] })() : null },
    joints: { n: joints.length, most: joint && { of: all[joint.at]!, cuts: joint.cuts } },
    extra: pairs - n + groups.length,
    triangles: corners / 3, corners: twos,
    closed: twos ? corners / twos : 0,
    paradox: { own: sum / n, theirs: theirs.reduce((a, b) => a + b, 0) / n, share: net.filter((his, i) => his.length < theirs[i]!).length / n },
    core: coreOf(net),
    colors: { enough, least: twoSides ? 2 : 3 },
    matching: { pairs: matching.filter((x) => x >= 0).length / 2, example: matching.flatMap((b, a) => (b > a ? [[all[a]!, all[b]!] as [Person, Person]] : [])).slice(0, 3) },
    alike: known.length ? { share: known.filter(([a, b]) => a === b).length / known.length, random: [...ends.values()].reduce((s, x) => s + (x / known.length) ** 2, 0) } : null,
  }
}
