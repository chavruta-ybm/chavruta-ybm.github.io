import { statistics, timeline, top } from '../src/domain/statistics'
import { byKin, isNamed, kinStepsText, kinText } from '../src/ui/period'
import { kinAlong, kinOf, kinSteps } from '../src/domain/kinship'
import { describe, expect, test } from 'vitest'
import { fromBackup, readFile, toBackup } from '../src/data/backup'
import { onlyNew } from '../src/domain/additions'
import { sampleData } from '../src/data/sample'
import { buildGraph, chavrutaProblem, neighborsOf, joinYears, peopleByDistance, rowsFor, shortestPath, treeFrom } from '../src/domain/graph'
import { currentHebrewYear, formatYears, gematria, hebrewYear, parseNumeral } from '../src/domain/hebrew'
import { layoutTree, NODE_H, NODE_W, packedLayout, radialLayout } from '../src/domain/layout'
import { matchesName, sameName, searchPeople, similarName } from '../src/domain/search'
import type { Chavruta, Person, Seder, Snapshot } from '../src/domain/types'
import { dayText, inBatches } from '../src/ui/HistoryView'
import { ageText } from '../src/ui/period'
import { t } from '../src/ui/text'
import { guessMe } from '../src/ui/WhoAmI'

const person = (id: string, extra: Partial<Person> = {}): Person => ({
  id, firstName: id, lastName: '', isRabbi: false, machzor: null, createdBy: null, ...extra,
})
const pair = (a: string, b: string, from: number | null = 5784, to = from): Chavruta => ({
  id: `${a}${b}${from}`, personA: a < b ? a : b, personB: a < b ? b : a, fromYear: from, toYear: to, seder: null, sameShiur: false, topic: '', unverified: false, createdBy: null,
})
const web = (ids: string, ...chavrutot: Chavruta[]): Snapshot => ({ people: [...ids].map((i) => person(i)), chavrutot })

describe('Hebrew years', () => {
  test('numbers typed as letters or digits', () => {
    for (let n = 1; n <= 999; n++) expect([parseNumeral(gematria(n)), parseNumeral(String(n))]).toEqual([n, n])
    expect(['לה', 'ל"ה', "ה'", ' ל״ה ', 'ל’', 'יה', 'יו', 'טו', 'ם', '035'].map(parseNumeral)).toEqual([35, 35, 5, 35, 30, 15, 16, 15, 40, 35])
    expect(['', ' ', '0', '1000', '3.5', '-3', 'הל', 'יונתן', 'abc', 'ל5', 'תתתת'].map(parseNumeral)).toEqual(Array(11).fill(null))
  })
  test('gematria', () => {
    expect([5, 15, 16, 30, 35, 115, 784, 787].map(gematria)).toEqual(['ה׳', 'ט״ו', 'ט״ז', 'ל׳', 'ל״ה', 'קט״ו', 'תשפ״ד', 'תשפ״ז'])
    expect(hebrewYear(5784)).toBe('תשפ״ד')
  })
  test('ranges', () => {
    expect(formatYears(5783, 5785)).toBe('תשפ״ג–תשפ״ה')
    expect(formatYears(5784, 5784)).toBe('תשפ״ד')
    expect(formatYears(null, null)).toBe('')
  })
  test('the year turns over on Rosh Hashana', () => {
    expect(currentHebrewYear(new Date(2026, 11, 25))).toBe(5787)
    expect(currentHebrewYear(new Date(2023, 8, 15, 12))).toBe(5783)
    expect(currentHebrewYear(new Date(2023, 8, 16, 12))).toBe(5784)
  })
})

describe('graph', () => {
  // a-b, a-c, b-c, c-d, and e alone
  const data = web('abcde', pair('a', 'b', 5780), pair('c', 'a', 5781), pair('b', 'c', 5782), pair('c', 'd', 5784))

  test('a pair seen from both sides, with separate periods kept', () => {
    const g = buildGraph(web('ab', pair('b', 'a', 5784), pair('a', 'b', 5781)))
    for (const [me, other] of [['a', 'b'], ['b', 'a']] as const) {
      const [n] = neighborsOf(g, me)
      expect(n!.person.id).toBe(other)
      expect(n!.periods.map((p) => p.fromYear)).toEqual([5781, 5784])
    }
  })
  test('everyone appears once and no link is lost', () => {
    const t = treeFrom(buildGraph(data), 'a', 9)
    expect([...t.nodes.keys()].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(t.crossLinks).toEqual([['b', 'c']])
  })
  test('who is at each distance, each at the shortest one', () => {
    const g = buildGraph(web('abcdef', pair('a', 'b', 5780), pair('a', 'b', 5785), pair('a', 'c', 5781), pair('b', 'c', 5782), pair('c', 'd', 5784), pair('d', 'f', 5784)))
    expect(['a', 'f', 'e'].map((id) => peopleByDistance(g, id))).toEqual([[['b', 'c'], ['d'], ['f']], [['d'], ['c'], ['a', 'b']], []])
  })
  test('several sedarim are a row each, and an edited row stays itself', () => {
    let n = 0
    const rows = (row: Chavruta, chosen: Seder[], isNew: boolean) => rowsFor(row, [{ from: row.fromYear!, to: row.toYear! }], chosen, isNew, () => `new${++n}`).map((c) => [c.id, c.seder, c.version, c.unverified])
    const fresh = { ...pair('a', 'b'), id: 'x' }
    expect(rows(fresh, [], true)).toEqual([['x', null, undefined, false]])
    expect(rows(fresh, ['evening', 'morning'], true)).toEqual([['x', 'morning', undefined, false], ['new1', 'evening', undefined, false]])
    const old: Chavruta = { ...fresh, seder: 'noon', version: 'v1', unverified: true }
    expect(rows(old, ['morning', 'noon'], false)).toEqual([['x', 'noon', 'v1', true], ['new2', 'morning', undefined, false]])
    expect(rows(old, ['evening', 'morning'], false)).toEqual([['x', 'morning', 'v1', true], ['new3', 'evening', undefined, false]])
    expect(rows(old, [], false)).toEqual([['x', null, 'v1', true]])
    // Whoever is not one of the two: only what is new waits to be confirmed.
    const marks = (row: Chavruta, isNew: boolean) => rowsFor(row, [], ['morning', 'noon'], isNew, () => 'n', true).map((c) => c.unverified)
    expect([marks(fresh, true), marks({ ...old, unverified: false }, false)]).toEqual([[true, true], [false, true]])
  })
  test('years with a break between are a row each, and years that touch are one', () => {
    const y = (from: number, to = from) => ({ from, to })
    expect(joinYears([y(5786), y(5781, 5782), y(5783), y(5780, 5782)])).toEqual([y(5780, 5783), y(5786)])
    let n = 0
    const rows = (row: Chavruta, years: { from: number; to: number }[], chosen: Seder[], isNew: boolean) =>
      rowsFor(row, years, chosen, isNew, () => `new${++n}`).map((c) => [c.id, c.fromYear, c.toYear, c.seder, c.version])
    const fresh = { ...pair('a', 'b', null), id: 'x' }
    expect(rows(fresh, [], [], true)).toEqual([['x', null, null, null, undefined]])
    expect(rows(fresh, [y(5786), y(5783)], ['noon', 'morning'], true)).toEqual([
      ['x', 5783, 5783, 'morning', undefined], ['new1', 5783, 5783, 'noon', undefined], ['new2', 5786, 5786, 'morning', undefined], ['new3', 5786, 5786, 'noon', undefined]])
    // The edited row keeps its own years, also when an older stretch is added.
    const old: Chavruta = { ...pair('a', 'b', 5785, 5786), id: 'x', seder: 'noon', version: 'v1' }
    expect(rows(old, [y(5785, 5786), y(5780)], ['noon'], false)).toEqual([['x', 5785, 5786, 'noon', 'v1'], ['new4', 5780, 5780, 'noon', undefined]])
    expect(rows(old, [y(5780)], ['noon'], false)).toEqual([['x', 5780, 5780, 'noon', 'v1']])
    expect(rows(old, [], ['noon'], false)).toEqual([['x', null, null, 'noon', 'v1']])
  })
  test('people past the depth limit are counted', () => {
    const t = treeFrom(buildGraph(data), 'a', 1)
    expect(t.nodes.size).toBe(3)
    expect(t.hiddenCount).toBe(1)
  })
  test('year filter covers the whole range and leaves out unknown years', () => {
    const g = (y: number) => neighborsOf(buildGraph(web('abc', pair('a', 'b', 5781, 5783), pair('a', 'c', null)), y), 'a').length
    expect([5780, 5781, 5782, 5783, 5784].map(g)).toEqual([0, 1, 1, 1, 0])
  })
  test('shortest path', () => {
    const g = buildGraph(data)
    expect(shortestPath(g, 'b', 'd')).toEqual(['b', 'c', 'd'])
    expect(shortestPath(g, 'a', 'a')).toEqual(['a'])
    expect(shortestPath(g, 'a', 'e')).toEqual([])
    expect(shortestPath(g, 'a', 'nobody')).toEqual([])
  })
  test('refuses what makes no sense', () => {
    const old = [pair('a', 'b', 5781, 5783), pair('a', 'c', null)]
    const check = (c: Chavruta) => chavrutaProblem({ ...c, id: 'new' }, old, 5787)
    expect(check(pair('a', 'a'))).toBe('samePerson')
    expect(check(pair('a', 'b', 5785, 5784))).toBe('yearOrder')
    expect(check(pair('a', 'b', 5790))).toBe('yearRange')
    expect(check({ ...pair('a', 'b'), toYear: null })).toBe('halfYears')
    expect(check(pair('b', 'a', 5783, 5784))).toBe('overlap')
    expect(check(pair('a', 'c', null))).toBe('overlap')
    expect(check(pair('a', 'b', 5784))).toBeNull()
    expect(check(pair('a', 'b', null))).toBeNull()
    expect(check({ ...pair('a', 'b', 5782), seder: 'evening' })).toBeNull() // another seder, same years
    expect(chavrutaProblem(old[0]!, old, 5787)).toBeNull() // editing a row does not clash with itself
  })
})

describe('layout', () => {
  // Small repeatable random generator, so a failure can be reproduced.
  const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

  test('no two names overlap, on 150 random yeshivas', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const r = random(seed)
      const n = 2 + Math.floor(r() * 90)
      const people = Array.from({ length: n }, (_, i) => person(`p${i}`))
      const links = Array.from({ length: Math.floor(n * (0.8 + r() * 2)) }, () => [Math.floor(r() * n), Math.floor(r() * n)])
      const chavrutot = links.filter(([a, b]) => a !== b).map(([a, b]) => pair(`p${a}`, `p${b}`))
      const tree = treeFrom(buildGraph({ people, chavrutot }), 'p0', 6)
      for (const layout of [radialLayout, packedLayout]) {
      const { positions } = layout(tree)
      expect(positions.size).toBe(tree.nodes.size)
      const spots = [...positions.values()]
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i]!, b = spots[j]!
          if (Math.abs(a.x - b.x) < NODE_W && Math.abs(a.y - b.y) < NODE_H) throw new Error(`overlap, seed ${seed}`)
        }
      }
    }
  })

  test('a whole yeshiva stays compact, a small tree keeps its branches', () => {
    const chain = (n: number, step: number) => {
      const people = Array.from({ length: n }, (_, i) => person(`p${i}`))
      const chavrutot = people.slice(1).map((p, i) => pair(`p${Math.floor(i / step)}`, p.id))
      return treeFrom(buildGraph({ people, chavrutot }), 'p0', 99)
    }
    const big = chain(400, 3)
    expect(layoutTree(big).rings.at(-1)).toBeLessThan(3000)
    const small = chain(12, 3)
    expect(layoutTree(small)).toEqual(radialLayout(small))
  })
})

describe('older and younger', () => {
  test('worked out from the machzor, from each side', () => {
    const [m31, m32, unknown] = [person('a', { machzor: 31 }), person('b', { machzor: 32 }), person('c')]
    expect(ageText(m32, m31, [])).toBe('חברותא בוגרת')
    expect(ageText(m31, m32, [])).toBe('חברותא צעירה')
    expect(ageText(m31, { ...m32, machzor: 31 }, [])).toBe('')
    expect([ageText(m31, unknown, []), ageText(unknown, m31, [])]).toEqual(['', ''])
    const equals = [pair('a', 'b'), { ...pair('a', 'b', 5785), sameShiur: true }]
    expect([ageText(m31, m32, equals), ageText(m32, m31, equals)]).toEqual(['', ''])
  })
})

describe('names', () => {
  const p = person('1', { firstName: 'יונתן', lastName: 'בן-דוד', isRabbi: true })
  test('search', () => {
    for (const q of ['יונ', 'בן דוד', ' דוד  יונתן ', 'הרב יונתן', 'יוֹנָתָן']) expect(matchesName(p, q)).toBe(true)
    expect(matchesName(p, 'נתן')).toBe(false)
    expect(matchesName(person('2', { firstName: 'אורי', lastName: 'בן־דוד' }), 'בן דוד')).toBe(true) // the Hebrew hyphen
  })
  test('a name that is spelled in another way is found too, after those that are as typed', () => {
    const people = [['יהודה', 'אייזנברג'], ['יהודה', 'איזנשטיין'], ['דן', 'כהן'], ['דניאל', 'כהנא'], ['רן', 'כהן'], ['נתנאל', 'ירדני']].map(([firstName, lastName], i) => person(`${i}`, { firstName, lastName }))
    const search = (q: string) => Object.values(searchPeople(people, q)).map((list) => list.map((x: Person) => x.lastName))
    expect(search('יהודה איזנברג')).toEqual([[], ['אייזנברג']])
    expect(search('איזנבר')).toEqual([[], ['אייזנברג']]) // while still typing
    expect(search('יהודה אייזנברג')).toEqual([['אייזנברג'], []])
    expect(search('איזנ')).toEqual([['איזנשטיין'], ['אייזנברג']])
    expect(search('אייזנבר׳')).toEqual([['אייזנברג'], []])
    expect(search('נתאנל')).toEqual([[], ['ירדני']])
    expect(search('ירדנט')).toEqual([[], ['ירדני']])
    expect(search('דון')).toEqual([[], ['כהן']]) // and not everyone who starts so
    expect(search('רון כהן')).toEqual([[], ['כהן']])
    expect(search('לוי')).toEqual([[], []])
    expect(search(' ')[1]).toEqual([])
  })
  test('same name despite spelling marks', () => expect(sameName(p, 'יונתן ', 'בן דוד')).toBe(true))
})

describe('backup', () => {
  test('round trip', () => {
    const data = sampleData()
    expect(fromBackup(toBackup(data))).toEqual(data)
  })
  test('row versions stay out of the file', () => {
    const data = { people: [person('a', { version: 'v1' })], chavrutot: [] }
    expect(fromBackup(toBackup(data)).people[0]).toEqual(person('a'))
    expect(toBackup(data)).not.toContain('v1')
    const extra = { contributors: [{ id: 'u', personId: 'a' }], activity: { members: 1, contributors: 1, loaded: 0, confirmed: 0, days: [] } }
    expect(JSON.parse(toBackup(data, extra))).toMatchObject(extra)
    expect(fromBackup(toBackup(data, extra))).toEqual(fromBackup(toBackup(data)))
  })
  test('a backup from before seder existed still loads', () => {
    const data = sampleData()
    const old = { ...data, chavrutot: data.chavrutot.map(({ seder: _s, sameShiur: _e, unverified: _u, ...c }) => c) }
    const loaded = fromBackup(toBackup(old as unknown as Snapshot))
    expect(loaded.chavrutot).toEqual(data.chavrutot.map((c) => ({ ...c, seder: null, unverified: false })))
  })
  test('sample data follows the app’s own rules', () => {
    const { chavrutot } = sampleData()
    expect(chavrutot.filter((c) => chavrutaProblem(c, chavrutot, 5787))).toEqual([])
  })
  test('refuses other files and dangling rows', () => {
    expect(() => fromBackup('{"people":[]}')).toThrow()
    const data = sampleData()
    expect(() => fromBackup(toBackup({ ...data, people: data.people.slice(1) }))).toThrow()
  })
})

describe('adding a list', () => {
  const named = (id: string, firstName: string, machzor: number | null) => person(id, { firstName, machzor })
  const list: Snapshot = {
    people: [named('x', 'משה', 47), named('y', 'דוד', 48), named('z', 'יוסף', 49)],
    chavrutot: [{ ...pair('x', 'y', 5787), seder: 'morning' }, { ...pair('x', 'z', 5787), seder: 'noon' }],
  }

  test('an empty tree gets everything, and a second time nothing', () => {
    expect(onlyNew({ people: [], chavrutot: [] }, list)).toEqual(list)
    expect(onlyNew(list, list)).toEqual({ people: [], chavrutot: [] })
  })
  test('people already there are recognised by name, unless the machzor differs', () => {
    const tree = { people: [named('q', 'משה', null), named('b', 'דוד', 20)], chavrutot: [] }
    const fresh = onlyNew(tree, list)
    expect(fresh.people.map((p) => p.id)).toEqual(['y', 'z'])
    expect(fresh.chavrutot.map((c) => [c.personA, c.personB])).toEqual([['q', 'y'], ['q', 'z']])
  })
  test('a chavruta already recorded for those years is not repeated', () => {
    const people = list.people
    const kept = (c: Chavruta) => onlyNew({ people, chavrutot: [{ ...c, id: 'old' }] }, list).chavrutot.length
    expect(kept({ ...pair('x', 'y', 5786, 5788), seder: 'morning' })).toBe(1)
    expect(kept(pair('x', 'y', 5787))).toBe(1)
    expect(kept({ ...pair('x', 'y', 5787), seder: 'evening' })).toBe(2)
    expect(kept({ ...pair('x', 'y', 5785), seder: 'morning' })).toBe(2)
  })
  test('a planned pair comes in unverified, and never touches one already recorded or confirmed', () => {
    const planned = { people: list.people, chavrutot: [{ ...pair('x', 'y', 5784), seder: 'evening' as const, unverified: true }] }
    expect(readFile(JSON.stringify({ format: 'chavruta-list', ...planned })).data.chavrutot[0]!.unverified).toBe(true)
    expect(onlyNew({ people: list.people, chavrutot: [] }, planned).chavrutot[0]!.unverified).toBe(true)
    for (const old of [{ ...planned.chavrutot[0]!, unverified: false }, { ...pair('x', 'y', 5783, 5785), id: 'own' }])
      expect(onlyNew({ people: list.people, chavrutot: [old] }, planned).chavrutot).toEqual([])
  })
  test('a new row follows the pair in being of the same shiur', () => {
    const tree = { people: list.people, chavrutot: [{ ...pair('x', 'y', 5780), sameShiur: true }] }
    expect(onlyNew(tree, list).chavrutot[0]!.sameShiur).toBe(true)
  })
})

test('a loaded list is one entry in the history, a few changes are not', () => {
  const change = (id: number, at: string) => ({ id, at, by: 'x', action: 'added' as const, before: null, after: person(String(id)) })
  const loaded = Array.from({ length: 50 }, (_, i) => change(100 - i, 'noon'))
  const groups = inBatches([change(103, 'later'), change(102, 'late'), change(101, 'late'), ...loaded, change(1, 'early')])
  expect(groups.map((g) => g.length)).toEqual([1, 1, 1, 50, 1])
})

test('changes are headed by their day', () => {
  const now = new Date(2026, 11, 27, 0, 30)
  const at = (...a: [number, number, number, number]) => dayText(new Date(...a).toISOString(), now)
  expect([at(2026, 11, 27, 0), at(2026, 11, 26, 1), at(2026, 11, 25, 23)]).toEqual(['היום', 'אתמול', 'יום שישי, 25 בדצמבר 2026'])
})

test('two namesakes in a list are two people, even when one has no machzor', () => {
  const a = { ...person('a'), firstName: 'גלעד', lastName: 'וייס', machzor: 46 }
  const b = { ...a, id: 'b', machzor: null }
  expect(onlyNew({ people: [a], chavrutot: [] }, { people: [a, b], chavrutot: [] }).people).toEqual([b])
  expect(onlyNew({ people: [a], chavrutot: [] }, { people: [b], chavrutot: [] }).people).toEqual([])
})

test('the Google name picks out one person, never one of two namesakes', () => {
  const a = { ...person('a'), firstName: 'יונתן', lastName: 'כהן' }
  const b = { ...person('b'), firstName: 'משה', lastName: 'בן דוד' }
  expect(guessMe([a, b], 'משה בן דוד')).toBe('b')
  expect(guessMe([a, b, { ...a, id: 'c' }], 'יונתן כהן')).toBeNull()
  expect(guessMe([a, b], 'Moshe')).toBeNull()
  expect(guessMe([a, b], null)).toBeNull()
})

describe('kinship', () => {
  const opposite: Record<string, string> = { אבא: 'בן', סבא: 'נכד', 'סבא רבה': 'נין', 'סבא רבה־רבה': 'חימש', דוד: 'אחיין', אח: 'אח', 'בן דוד': 'בן דוד' }
  for (const [k, v] of Object.entries(opposite)) opposite[v] = k
  // Each letter's machzor. The links are along one line, from the person in the middle.
  const line = (machzorim: (number | null)[], equals: number[] = []) => {
    const ids = machzorim.map((_, i) => `p${i}`)
    const data: Snapshot = {
      people: ids.map((id, i) => ({ ...person(id), machzor: machzorim[i]! })),
      chavrutot: ids.slice(1).map((id, i) => ({ ...pair(ids[i]!, id, 5780), sameShiur: equals.includes(i) })),
    }
    const g = buildGraph(data)
    const kin = kinOf(g, 'p0', isNamed)
    // Along a chain it is the same as in the tree.
    expect(ids.slice(1).map((_, i) => kinText(kinAlong(ids.slice(0, i + 2), g)))).toEqual(ids.slice(1).map((id) => kinText(kin.get(id))))
    return ids.slice(1).map((id) => kinText(kin.get(id)))
  }
  test('in webs of every kind, the badges of two people agree', () => {
    let r = 7
    const rnd = (n: number) => (r = (r * 1103515245 + 12345) % 2147483648) % 65536 % n
    let compared = 0
    for (let i = 0; i < 1500; i++) {
      const ids = [...'abcdefg']
      const links = new Set(Array.from({ length: 9 }, () => [ids[rnd(7)]!, ids[rnd(7)]!].sort().join('')).filter((l) => l[0] !== l[1]))
      const g = buildGraph({
        people: ids.map((id) => ({ ...person(id), machzor: rnd(9) ? 45 + rnd(5) : null })),
        chavrutot: [...links].map((l) => pair(l[0]!, l[1]!, 5780)),
      })
      for (const [id, kin] of kinOf(g, 'a', isNamed)) {
        const back = kinText(kinOf(g, id, isNamed).get('a'))
        if (kinText(kin) === 'נכדוד') continue // the other side of it has no name
        compared++
        expect(back).toBe(opposite[kinText(kin)])
      }
    }
    expect(compared).toBeGreaterThan(2000)
  })
  test('with marked equals too, never is each of two the father of the other', () => {
    const ring = (ids: string[], machzorim: (number | null)[], equals: number[]) => buildGraph({
      people: ids.map((id, i) => ({ ...person(id), machzor: machzorim[i]! })),
      chavrutot: ids.map((id, i) => ({ ...pair(id, ids[(i + 1) % 6]!, 5780), sameShiur: equals.includes(i) })),
    })
    // By one way he is a father and by the other a son: the older is the father.
    const g = ring(['a', 'c', 'f', 'b', 'd', 'e'], [45, 45, 45, 40, 40, 50], [4])
    expect([kinText(kinOf(g, 'a', isNamed).get('b')), kinText(kinOf(g, 'b', isNamed).get('a'))]).toEqual(['אבא', 'בן'])
    let seed = 7
    const rnd = (n: number) => Math.floor((seed = (seed * 48271) % 2147483647) / 65536) % n
    let compared = 0
    for (let i = 0; i < 3000; i++) {
      const ids = [...'abcdef'].map((id) => [rnd(9999), id] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
      const r = ring(ids, ids.map(() => (rnd(9) ? 45 + rnd(3) : null)), ids.map((_, k) => k).filter(() => !rnd(2)))
      const [there, back] = [kinText(kinOf(r, ids[0]!, isNamed).get(ids[3]!)), kinText(kinOf(r, ids[3]!, isNamed).get(ids[0]!))]
      if (!there || there === 'נכדוד' || back === 'נכדוד') continue
      compared++
      expect(back).toBe(opposite[there])
    }
    expect(compared).toBeGreaterThan(1000)
  })
  test('of two chains as short, the badge is by the one that gives a name', () => {
    const machzorim = { a: 50, b: 45, c: 50, d: 47 }
    const g = buildGraph({
      people: Object.entries(machzorim).map(([id, machzor]) => ({ ...person(id), machzor })),
      chavrutot: [pair('a', 'b', 5780), pair('b', 'd', 5780), pair('a', 'c', 5780), pair('c', 'd', 5780)],
    })
    expect(kinText(kinOf(g, 'a', isNamed).get('d'))).toBe('אבא')
  })
  test('fathers and sons, four generations each way and no name after that', () => {
    expect(line([50, 48, 45, 40, 35, 30])).toEqual(['אבא', 'סבא', 'סבא רבה', 'סבא רבה־רבה', ''])
    expect(line([30, 35, 40, 45, 48, 50])).toEqual(['בן', 'נכד', 'נין', 'חימש', ''])
  })
  test('an equal of the father is an uncle, and his sons and grandsons', () => {
    expect(line([50, 45, 45, 48, 52])).toEqual(['אבא', 'דוד', 'בן דוד', 'נכדוד'])
    expect(line([50, 45, 40, 45, 48, 52])).toEqual(['אבא', 'סבא', 'דוד', 'בן דוד', 'נכדוד'])
  })
  test('a brother is an equal, or another son of the father', () => {
    expect(line([50, 50, 52])).toEqual(['אח', 'אחיין'])
    expect(line([50, 45, 50, 52])).toEqual(['אבא', 'אח', 'אחיין'])
    expect(line([50, 45, 40, 45, 48])).toEqual(['אבא', 'סבא', 'דוד', 'בן דוד'])
  })
  test('two sons of one father who are not of one machzor are not brothers', () => {
    expect(line([50, 45, 47, 49])).toEqual(['אבא', '', ''])
    expect(line([50, 45, 40, 46])).toEqual(['אבא', 'סבא', ''])
  })
  test('a rabbi is a father to a student, whatever the machzorim, and his students are not all brothers', () => {
    const between = (rabbi: number | null, student: number | null, sameShiur = false) => {
      const g = buildGraph({
        people: [{ ...person('s'), machzor: student }, { ...person('r'), machzor: rabbi, isRabbi: true }, { ...person('x'), machzor: 47 }, { ...person('y'), machzor: 47 }],
        chavrutot: [{ ...pair('s', 'r', 5780), sameShiur }, pair('r', 'x', 5786), pair('x', 'y', 5781)],
      })
      return ['r', 'x', 'y'].map((_, i) => kinStepsText(kinSteps(['s', 'r', 'x', 'y'].slice(0, i + 2), g, (k) => kinText(k) !== '')))
    }
    expect(between(20, 43)).toEqual(['אבא', 'בן אחר של אבא', 'בן אחר של אבא'])
    expect(between(43, 43)).toEqual(['אבא', 'בן אחר של אבא', 'בן אחר של אבא'])
    expect(between(null, null)).toEqual(['אבא', 'בן אחר של אבא', 'בן אחר של אבא'])
    expect(between(20, 47)).toEqual(['אבא', 'אח', 'אח'])
    expect(between(43, 43, true)).toEqual(['אח', 'אחיין', 'אחיין'])
  })
  test('a brother of a son, a nephew, an uncle or a cousin is one too', () => {
    expect(line([50, 55, 55, 60, 60])).toEqual(['בן', 'בן', 'נכד', 'נכד'])
    expect(line([50, 50, 50, 55, 55])).toEqual(['אח', 'אח', 'אחיין', 'אחיין'])
    expect(line([50, 45, 45, 45, 50, 50])).toEqual(['אבא', 'דוד', 'דוד', 'בן דוד', 'בן דוד'])
  })
  test('a long chain through another son has a name from both sides', () => {
    expect(line([45, 46, 47, 46, 45, 47]).at(-1)).toBe('אחיין')
    expect(line([47, 45, 46, 47, 46, 45]).at(-1)).toBe('דוד')
  })
  test('marked as equals, although their machzorim differ', () => expect(line([50, 45, 47], [1])).toEqual(['אבא', 'דוד']))
  test('no name after a missing machzor, or for whoever is no relative', () => {
    expect(line([50, null, 40])).toEqual(['', ''])
    expect(line([50, 55, 45, 60])).toEqual(['בן', '', ''])
    expect(line([50, 50, 45])).toEqual(['אח', 'אבא'])
  })
  test('a chain with no name of its own is told in the fewest names, the nearest first', () => {
    const names = (machzorim: (number | null)[]) => {
      const ids = machzorim.map((_, i) => `p${i}`)
      const g = buildGraph({
        people: ids.map((id, i) => ({ ...person(id), machzor: machzorim[i]! })),
        chavrutot: ids.slice(1).map((id, i) => pair(ids[i]!, id, 5780)),
      })
      return kinStepsText(kinSteps(ids, g, (k) => kinText(k) !== ''))
    }
    expect(names([50, 48, 48, 45, 40, 40])).toEqual('אח של סבא רבה')
    expect(names([50, 48, 45, 40, 42])).toEqual('בן אחר של סבא רבה')
    expect(names([43, 20, 47, 47])).toEqual('בן אחר של אבא')
    expect(names([50, 55, 45])).toEqual('אבא אחר של בן')
    expect(names([50, 48, 45])).toEqual('סבא')
    expect(names([50, 50, 52, 54])).toEqual('בן של אחיין') // not אח, נכד: the longer name first
    expect(names([50, 48, 46, 44, 42, 40])).toEqual('אבא של סבא רבה־רבה')
    expect(names([50, 48, null, 40])).toEqual('חברותא של חברותא של אבא') // a missing machzor: they learned, and no more is known
    expect(names([50, 48, 45, null])).toEqual('חברותא של סבא')
    expect(names([50, null])).toEqual('חברותא')
  })
  test('a brother\'s father is the father, and two fathers of one son are brothers only in one machzor', () => {
    expect(line([50, 50, 45, 40, 40])).toEqual(['אח', 'אבא', 'סבא', ''])
    expect(line([50, 45, 45, 40])).toEqual(['אבא', 'דוד', 'סבא'])
    expect(line([50, 55, 50, 45])).toEqual(['בן', 'אח', 'אבא'])
    expect(line([50, 45, 50, 45])).toEqual(['אבא', 'אח', 'דוד'])
    expect(line([50, 55, 48])).toEqual(['בן', ''])
  })
  test('no chain contradicts itself: the names both ways agree, and a father is never the younger one', () => {
    const chains = (n: number): number[][] => (n === 0 ? [[]] : chains(n - 1).flatMap((c) => [1, 2, 3, 4].map((m) => [...c, m])))
    let both = 0
    for (const machzorim of [2, 3, 4, 5].flatMap(chains)) {
      const ids = machzorim.map((_, i) => `p${i}`)
      const g = buildGraph({
        people: ids.map((id, i) => ({ ...person(id), machzor: machzorim[i]! })),
        chavrutot: ids.slice(1).map((id, i) => pair(ids[i]!, id, 5780)),
      })
      const [there, back] = [kinAlong(ids, g), kinAlong([...ids].reverse(), g)]
      const [first, last] = [machzorim[0]!, machzorim[machzorim.length - 1]!]
      if (there && back) both++
      if (there && back) expect([machzorim, back]).toEqual([machzorim, [there[1], there[0]]])
      if (there?.[1] === 0) expect([machzorim, last < first]).toEqual([machzorim, true])
      if (there?.[0] === 0) expect([machzorim, last > first]).toEqual([machzorim, true])
      if (there?.join() === '1,1') expect([machzorim, last]).toEqual([machzorim, first])
    }
    expect(both).toBeGreaterThan(300)
  })
})

test('the family by its names: everyone who has a name, once, and every name has its place', () => {
  expect(t.kins.map(([key]) => key).sort()).toEqual(Object.keys(t.kin).sort())
  const p = (id: string, machzor: number | null) => person(id, { machzor })
  const g = buildGraph({ people: [p('me', 40), p('son', 45), p('g1', 50), p('g2', 51), p('father', 30), p('brother', 40), p('unknown', null)],
    chavrutot: [pair('me', 'son'), pair('son', 'g1'), pair('son', 'g2'), pair('father', 'me'), pair('me', 'brother'), pair('me', 'unknown')] })
  const kin = kinOf(g, 'me', isNamed)
  expect(byKin(kin).map((x) => [x.name, x.ids.sort().join()])).toEqual([['אבות', 'father'], ['אחים', 'brother'], ['בנים', 'son'], ['נכדים', 'g1,g2']])
})

describe('statistics', () => {
  const p = (id: string, machzor: number | null, isRabbi = false) => ({ ...person(id), firstName: id, lastName: '', machzor, isRabbi })
  const row = (a: string, b: string, from?: number, to = from, more = {}) => ({ ...pair(a, b, from ?? 5780, to), ...(from === undefined && { fromYear: null, toYear: null }), id: `${a}${b}${from}${JSON.stringify(more)}`, seder: null, topic: '', ...more })
  // a-b-c-d-e in a line, f with a rabbi apart, and g with no one.
  const data: Snapshot = {
    people: [p('a', 40), p('b', 41), p('c', 41), p('d', 48), p('e', null), p('f', 50), p('r', 1, true), p('g', 40)],
    chavrutot: [
      row('a', 'b', 5780, 5782, { seder: 'morning', topic: 'שבת' }), row('a', 'b', 5782, 5783, { seder: 'noon', topic: 'שבת' }), row('b', 'c', 5786, 5786, { seder: 'morning', topic: 'שבת ' }),
      row('c', 'd'), row('d', 'e', 5786, 5787, { seder: 'morning' }), row('f', 'r', 5786),
    ],
  }
  const s = statistics(data)
  test('counts pairs and not rows, and nobody who has no chavruta', () => {
    expect([s.people, s.pairs]).toEqual([7, 5])
    expect(s.byYear.map((y) => [y.of, y.n])).toEqual([[5780, 1], [5781, 1], [5782, 1], [5783, 1], [5784, 0], [5785, 0], [5786, 3], [5787, 1]])
    expect(s.bySeder).toEqual([{ of: 'morning', n: 3 }, { of: 'noon', n: 1 }])
    expect(s.topics).toEqual([{ of: 'שבת', n: 2 }])
  })
  test('the highest first', () => {
    expect(s.mostChavrutot.slice(0, 4).map((r) => [r.of.id, r.n])).toEqual([['b', 2], ['c', 2], ['d', 2], ['a', 1]])
    expect(s.longest.map((r) => [r.of.map((x) => x.id).join(''), r.n])).toEqual([['ab', 4], ['de', 2]])
    expect(s.widestGap.map((r) => [r.of.map((x) => x.id).join(''), r.n])).toEqual([['cd', 7], ['ab', 1]])
    expect(s.sameMachzor).toEqual({ n: 1, of: 3 })
  })
  test('the web: who is farthest and who is in the middle, in the largest group only', () => {
    expect(s.web).toMatchObject({ people: 5, average: 2, farthest: { links: 4, pairs: 1 } })
    expect(s.web!.farthest.of.map((x) => x.id)).toEqual(['a', 'e'])
    expect(s.web!.center.map((r) => [r.of.id, r.n])).toEqual([['c', 1.5], ['b', 1.75], ['d', 1.75]])
  })
  test('those level with the last one are all shown, or none if there are many', () => {
    const rows = (...ns: number[]) => ns.map((n, of) => ({ of, n }))
    expect(top(rows(9, 8, 7, 6, 5, 5, 4), (a, b) => a - b)).toHaveLength(6)
    expect(top(rows(9, ...Array(20).fill(1)), (a, b) => a - b)).toHaveLength(1)
    expect(top(rows(...Array(20).fill(1)), (a, b) => a - b)).toHaveLength(5)
  })
  test('an empty tree has no numbers, and does not fail', () => {
    expect(statistics({ people: [p('a', 1)], chavrutot: [] })).toMatchObject({ people: 0, pairs: 0, byYear: [], mostChavrutot: [], sameMachzor: null, web: null })
  })
  test('a large tree is quick', () => {
    const people = Array.from({ length: 1200 }, (_, i) => p(`p${i}`, 40))
    const chavrutot = people.slice(1).flatMap((x, i) => [row(x.id, `p${(i * 7) % (i + 1)}`, 5780), row(x.id, `p${(i * 13) % (i + 1)}`, 5781)])
    const start = performance.now()
    expect(statistics({ people, chavrutot }).web!.people).toBe(1200)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('names that may be one person', () => {
  const like = (a: string, b: string) => {
    const name = (full: string) => ({ firstName: full.split(' ')[0]!, lastName: full.split(' ').slice(1).join(' ') })
    const [x, y] = [similarName(name(a), name(b)), similarName(name(b), name(a))]
    expect(x).toBe(y)
    return x
  }
  test('spelling, one slip, order and a middle name', () => {
    for (const [a, b] of [['נווה ארזי', 'נוה ארזי'], ['דויד סלע', 'דוד סלע'], ['יהונתן ברקאי', 'יונתן ברקאי'], ['עקיבא שדה', 'עקיבה שדה'], ['נתנאל ירדני', 'נתאנל ירדני'], ['איתמר כרמי', 'כרמי איתמר'],
      ['משה תבור', 'משה חיים תבור'], ['אורי בן דוד', 'אורי בנדוד'], ['אורי בן־דוד', 'אורי בן דוד'], ['יאיר דגן', 'יאיר דגן'], ['רועי מגן', 'רועי  מגן']] as const) expect([a, b, like(a, b)]).toEqual([a, b, true])
  })
  test('not those who are plainly others', () => {
    for (const [a, b] of [['דן כהן', 'רן כהן'], ['משה תבור', 'משה לביא'], ['משה תבור', 'יוסף תבור'], ['הלל גורן', 'גלעד גורן'], ['משה', 'משה תבור'], ['אברהם וקנין', 'אברהם ותקין שדה']] as const) expect([a, b, like(a, b)]).toEqual([a, b, false])
  })
})

test('the use of the site is along time, by days and later by weeks, and loses nothing', () => {
  const day = (d: string, n: number) => ({ day: d, joined: 1, added: n, changed: 0, deleted: 0 })
  expect(timeline([])).toEqual({ days: [], weekly: false })
  expect(timeline([day('2026-12-30', 2), day('2027-01-02', 3)]).days.map((d) => [d.day, d.added])).toEqual([['2026-12-30', 2], ['2026-12-31', 0], ['2027-01-01', 0], ['2027-01-02', 3]])
  const long = timeline([day('2026-12-25', 1), day('2026-12-31', 2), day('2027-01-01', 4), day('2027-01-22', 8)])
  expect([long.weekly, long.days.map((d) => [d.day, d.added, d.joined])]).toEqual([true, [['2026-12-25', 3, 2], ['2027-01-01', 4, 1], ['2027-01-08', 0, 0], ['2027-01-15', 0, 0], ['2027-01-22', 8, 1]]])
})
