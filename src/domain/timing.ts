import { largestCliques } from './cliques'
import { shuffled } from './game'
import { dynastyOf } from './generations'
import type { Graph } from './graph'
import { communitiesOf, influenceOf } from './network'
import { similarName } from './search'
import { betweenness, colorsOf, coreOf, distances, groupsOf, largestMatching, netOf, weakPoints } from './theory'

/** Each algorithm of the page about mathematics, once over the whole tree, to see how long it takes. */
export function runsOf(graph: Graph) {
  const { all, net } = netOf(graph)
  const groups = groupsOf(net)
  return {
    bfs: () => distances(net, groups[0]![0]!),
    bridges: () => weakPoints(net, groups),
    cliques: () => largestCliques(graph),
    brandes: () => betweenness(net),
    colors: () => colorsOf(net),
    core: () => coreOf(net),
    louvain: () => communitiesOf(net),
    power: () => influenceOf(net, groups[0]!),
    chain: () => dynastyOf(graph),
    matching: () => largestMatching(net),
    shuffle: () => shuffled(all, Math.random),
    names: () => all.filter((p) => similarName(p, all[0]!)),
  }
}

/** A browser's clock is coarse, so what is quick is run until it adds up to this. */
const ENOUGH = 10

/** Milliseconds that one run takes, on average. */
export function timeOf(run: () => unknown, clock: () => number = () => performance.now()): number {
  run() // the first one is slower, before the browser has prepared the code
  for (let times = 1; ; times *= 4) {
    const start = clock()
    for (let i = 0; i < times; i++) run()
    const took = clock() - start
    if (took >= ENOUGH || times > 1e6) return took / times
  }
}
