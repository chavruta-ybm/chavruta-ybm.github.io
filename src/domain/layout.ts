import type { Tree, TreeNode } from './graph'

export const NODE_W = 128
export const NODE_H = 50
const CLEARANCE = 10
/** Two boxes can never overlap once their centres are this far apart, at any angle. */
const MIN_DISTANCE = Math.hypot(NODE_W, NODE_H) + CLEARANCE
const RING_GAP = 172

export interface Point {
  x: number
  y: number
}

export interface Layout {
  positions: Map<string, Point>
  /** Radius of each ring, starting with ring 1. */
  rings: number[]
}

/** The branch layout, or the packed one when branches would spread people too far apart to look at. */
export function layoutTree(tree: Tree): Layout {
  const branches = radialLayout(tree)
  const packed = packedLayout(tree)
  const size = (l: Layout) => l.rings.at(-1) ?? 0
  return size(branches) > Math.max(1200, size(packed) * 1.5) ? packed : branches
}

/**
 * For hundreds of people: as many full circles as each distance needs, closest people innermost.
 * People stay in the order of whoever they branch off, so lines mostly run outwards.
 */
export function packedLayout(tree: Tree): Layout {
  const positions = new Map<string, Point>([[tree.root.id, { x: 0, y: 0 }]])
  const angles = new Map<string, number>([[tree.root.id, 0]])
  const rings: number[] = []
  let r = 0
  let level = tree.root.children
  while (level.length) {
    let left = level.length
    const circles: { r: number; count: number }[] = []
    while (left > 0) {
      r += MIN_DISTANCE
      const room = Math.floor(Math.PI / Math.asin(Math.min(1, MIN_DISTANCE / (2 * r))))
      const count = Math.min(room, left)
      circles.push({ r, count })
      left -= count
    }
    // Deal people out to the circles in turn, so that each branch keeps its direction on all of them.
    const seats = circles
      .flatMap(({ r, count }) => Array.from({ length: count }, (_, i) => ({ r, angle: ((i + 0.5) / count) * Math.PI * 2 })))
      .sort((a, b) => a.angle - b.angle || a.r - b.r)
    level.forEach((n, i) => {
      const { r, angle } = seats[i]!
      angles.set(n.id, angle)
      positions.set(n.id, { x: r * Math.cos(angle - Math.PI / 2), y: r * Math.sin(angle - Math.PI / 2) })
    })
    rings.push(r)
    level = level.flatMap((n) => n.children).sort((a, b) => angles.get(a.parent!)! - angles.get(b.parent!)!)
  }
  return { positions, rings }
}

/**
 * Radial tree: the root in the middle, everyone else on the ring of their distance from it.
 * Each branch gets a slice of the circle in proportion to how much it holds, and each ring is
 * pushed out until its closest neighbours clear each other.
 */
export function radialLayout(tree: Tree): Layout {
  const weights = new Map<string, number>()
  const weigh = (n: TreeNode): number => {
    const own = 1 / Math.max(1, n.depth) // a childless person close to the centre needs a wider slice
    const w = Math.max(own, n.children.reduce((sum, c) => sum + weigh(c), 0))
    weights.set(n.id, w)
    return w
  }
  weigh(tree.root)

  const angles = new Map<string, number>()
  const byDepth: number[][] = []
  const place = (n: TreeNode, start: number, span: number) => {
    if (n.depth > 0) {
      const angle = start + span / 2
      angles.set(n.id, angle)
      ;(byDepth[n.depth - 1] ??= []).push(angle)
    }
    const total = n.children.reduce((sum, c) => sum + weights.get(c.id)!, 0)
    let at = start
    for (const c of n.children) {
      const slice = (span * weights.get(c.id)!) / total
      place(c, at, slice)
      at += slice
    }
  }
  place(tree.root, -Math.PI / 2, Math.PI * 2)

  const rings: number[] = []
  for (const ring of byDepth) {
    const sorted = ring.sort((a, b) => a - b)
    let closest = Math.PI * 2
    sorted.forEach((angle, i) => {
      const next = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + Math.PI * 2
      closest = Math.min(closest, next - angle)
    })
    const forNeighbours = sorted.length > 1 ? MIN_DISTANCE / (2 * Math.sin(Math.min(closest, Math.PI) / 2)) : 0
    rings.push(Math.max((rings.at(-1) ?? 0) + RING_GAP, forNeighbours))
  }

  const positions = new Map<string, Point>([[tree.root.id, { x: 0, y: 0 }]])
  for (const [id, angle] of angles) {
    const r = rings[tree.nodes.get(id)!.depth - 1]!
    positions.set(id, { x: r * Math.cos(angle), y: r * Math.sin(angle) })
  }
  return { positions, rings }
}
