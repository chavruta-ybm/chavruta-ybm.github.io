// One small graph for all the drawings about mathematics, each with other things marked in it: a triangle, a link that holds
// two parts, a ring of four, one with a single link, and a pair apart. Ten people of the tree who are linked just so are drawn in it,
// if there are such. There is room for a name: above the dots of the first row, and below the others.
export const AT = { a: [32, 42], b: [32, 146], c: [84, 94], d: [148, 94], e: [201, 42], f: [201, 146], g: [254, 94], h: [314, 94], i: [214, 204], j: [292, 204] } as const
export type Dot = keyof typeof AT
export const LINKS = ['ab', 'bc', 'ac', 'cd', 'de', 'df', 'eg', 'fg', 'gh', 'ij']
export const DOTS = Object.keys(AT) as Dot[]

export interface Marks {
  /** Dots in the second colour, and in the gold. */
  dots?: string
  gold?: string
  /** Links that are marked. With `arrows`, from the first letter to the second. */
  links?: string[]
  arrows?: boolean
  /** What is written in each dot, in the order of the letters. */
  says?: string | string[]
  /** 1, 2 or 3 for each dot, 0 for none yet. */
  colors?: string
  /** Which people of the tree to draw, when it is not true of any ten. */
  of?: Sample
}
/** `machzor`: a, b and c are of one machzor and d of another. `sedarim`: i and j learned in more than one. `older`: along the marked way, each is older than the next. */
export type Sample = 'any' | 'machzor' | 'sedarim' | 'older' | 'none'
/** A row of cards instead of the graph. `on`: the places that are marked. */
export interface Cards { cards: string[]; on?: number[] }

/** What is seen in each step of an algorithm. What is said is in `text.ts`, in the same order, and a test compares them with the real thing. */
export const STEPS = {
  bfs: [
    { gold: 'a', says: '0' },
    { gold: 'a', dots: 'bc', links: ['ab', 'ac'], says: '011' },
    { gold: 'c', dots: 'abd', links: ['ab', 'ac', 'cd'], says: '0112' },
    { gold: 'd', dots: 'abcef', links: ['ab', 'ac', 'cd', 'de', 'df'], says: '011233' },
    { gold: 'g', dots: 'abcdefh', links: ['ab', 'ac', 'cd', 'de', 'df', 'eg', 'gh'], says: '01123345' },
    { gold: 'ah', links: ['ac', 'cd', 'de', 'eg', 'gh'], says: '01123345' },
  ],
  bridges: [
    { gold: 'c', dots: 'ab', links: ['ab', 'bc'], arrows: true, says: '123' },
    { gold: 'ac', dots: 'b', links: ['ca'], arrows: true, says: '123' },
    { gold: 'f', dots: 'abcdeg', links: ['cd', 'de', 'eg', 'gf'], arrows: true, says: '1234576' },
    { gold: 'df', dots: 'abceg', links: ['fd'], arrows: true, says: '1234576' },
    { gold: 'h', dots: 'abcdefg', links: ['gh'], arrows: true, says: '12345768' },
    { dots: 'abcdefgh', says: '11144448' },
    { gold: 'cdgh', links: ['cd', 'gh'], says: '11144448' },
  ],
  cliques: [
    { gold: 'c', dots: 'abd' },
    { gold: 'ac', dots: 'b', links: ['ac'] },
    { gold: 'abc', links: ['ab', 'bc', 'ac'] },
    { gold: 'cd', links: ['cd'] },
    { gold: 'd', dots: 'ef' },
    { gold: 'abc', links: ['ab', 'bc', 'ac'] },
  ],
  brandes: [
    { gold: 'a', says: '01123345' },
    { gold: 'g', dots: 'ef', links: ['eg', 'fg'], says: '11111122' },
    { gold: 'g', dots: 'h', links: ['gh'], says: '      10' },
    { gold: 'd', dots: 'ef', links: ['de', 'df'], says: '   41110' },
    { gold: 'c', links: ['ac', 'cd'], says: ' 0541110' },
    { gold: 'd', says: ['0', '0', '10', '12.5', '4', '4', '6.5', '0', '0', '0'] },
  ],
  colors: [
    { colors: '0010000000' },
    { colors: '0012000000' },
    { colors: '2312000000' },
    { colors: '2312102000' },
    { colors: '2312112112' },
  ],
  core: [
    { gold: 'hij', dots: 'abcdefg', says: '2233223111' },
    { dots: 'abcdefg', links: ['ab', 'bc', 'ac', 'cd', 'de', 'df', 'eg', 'fg'], says: '2233222' },
    { gold: 'abefg', dots: 'cd', says: '2233222' },
    { gold: 'cd', says: '  11' },
  ],
  chain: [
    { of: 'none', arrows: true, links: LINKS },
    { of: 'none', arrows: true, links: LINKS, gold: 'hj', says: '       1 1' },
    { of: 'none', arrows: true, links: LINKS, gold: 'gi', dots: 'hj', says: '      2121' },
    { of: 'none', arrows: true, links: LINKS, gold: 'def', dots: 'ghij', says: '   4332121' },
    { of: 'none', arrows: true, links: LINKS, gold: 'abc', dots: 'defghij', says: '7654332121' },
    { of: 'none', arrows: true, links: ['ab', 'bc', 'cd', 'de', 'eg', 'gh'], dots: 'abcdegh', says: '7654332121' },
  ],
  matching: [
    { dots: 'cdfgij', links: ['cd', 'fg', 'ij'] },
    { gold: 'abeh', dots: 'cdfgij', links: ['cd', 'fg', 'ij'] },
    { gold: 'ae', dots: 'cd', links: ['ac', 'cd', 'de'] },
    { dots: 'acdefgij', links: ['ac', 'de', 'fg', 'ij'] },
    { gold: 'abc', links: ['ab', 'bc', 'ac'] },
    { gold: 'bh', dots: 'acdefgij', links: ['ac', 'de', 'fg', 'ij'] },
  ],
  louvain: [
    { says: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
    { gold: 'abc', dots: 'fgh', says: '1112233344', links: ['ab', 'bc', 'ac', 'de', 'fg', 'gh', 'ij'] },
    { gold: 'abc', dots: 'defgh', says: '1112222233', links: ['de', 'df', 'eg', 'fg', 'gh', 'ab', 'bc', 'ac', 'ij'] },
    { colors: '1112222233' },
  ],
  power: [
    { says: '11111111' },
    { says: '33443342' },
    { says: ['10', '10', '14', '14', '11', '11', '12', '6'] },
    { gold: 'cd', says: ['0.7', '0.7', '1', '1', '0.7', '0.7', '0.7', '0.3'] },
  ],
  shuffle: [
    { cards: ['א', 'ב', 'ג', 'ד', 'ה'] },
    { cards: ['א', 'ה', 'ג', 'ד', 'ב'], on: [1, 4] },
    { cards: ['ד', 'ה', 'ג', 'א', 'ב'], on: [0, 3] },
    { cards: ['ד', 'ה', 'ג', 'א', 'ב'], on: [2] },
    { cards: ['ה', 'ד', 'ג', 'א', 'ב'], on: [0, 1] },
  ],
  names: [
    { cards: ['נווה', 'נוה'] },
    { cards: ['נה', 'נה'], on: [0, 1] },
    { cards: ['אברהם', 'אברם'], on: [0, 1] },
    { cards: ['דן', 'רן'] },
  ],
} satisfies Record<string, (Marks | Cards)[]>
export type Algorithm = keyof typeof STEPS
