import { orderedPair } from '../domain/graph'
import type { Seder, Snapshot } from '../domain/types'

// Invented people, for trying the app. [first name, last name, machzor, rabbi]
const PEOPLE: [string, string, number | null, boolean?][] = [
  ['יונתן', 'אלמוג', 31], ['יוסף', 'ברקאי', 31], ['עקיבא', 'שדה', 32], ['דניאל', 'גלבוע', 32],
  ['אריאל', 'נחשון', 30], ['משה', 'תבור', 30], ['איתמר', 'כרמי', 33], ['נועם', 'לביא', 33],
  ['אליהו', 'צוקרמן', 29], ['שמואל', 'הדר', 29], ['בנימין', 'ארזי', 34], ['אוריה', 'סלע', 34],
  ['יאיר', 'דגן', 32], ['חיים', 'רוזנטל', null, true], ['אברהם', 'וקנין', null, true], ['מתניה', 'שקד', 35],
  ['עמיחי', 'ברוש', 35], ['אלחנן', 'פלג', 31], ['דוד', 'חרמון', 28], ['ישי', 'אשכולי', 28],
  ['נתנאל', 'ירדני', 33], ['רועי', 'מגן', 34], ['שלמה', 'זית', 30], ['הלל', 'גורן', 35],
]

// [person, person, first year, last year, topic, seder, unverified]
const PAIRS: [number, number, number | null, number | null, string?, Seder?, boolean?][] = [
  [2, 0, 5783, 5784, 'בבא קמא', 'morning'], [2, 1, 5785, 5785, 'כתובות', 'morning'], [2, 3, 5786, 5787, 'חולין', 'noon'], [2, 13, 5784, 5784, 'מוסר', 'emuna', true],
  [0, 4, 5781, 5782, 'סנהדרין', 'morning', true], [0, 17, 5785, 5786, '', 'evening'], [0, 6, 5787, 5787, 'ברכות', 'evening'], [1, 5, 5781, 5783, 'גיטין', 'morning'],
  [1, 12, 5786, 5787], [1, 17, 5784, 5784, 'קידושין'], [3, 7, 5785, 5785, 'שבת'], [3, 12, 5784, 5784], [3, 20, 5783, 5783],
  [4, 5, 5780, 5780], [4, 8, 5779, 5780, 'פסחים'], [5, 22, 5782, 5783], [6, 10, 5785, 5787, 'בבא מציעא'],
  [6, 7, 5784, 5784], [7, 11, 5786, 5787], [8, 9, 5778, 5779, 'יבמות'], [8, 18, 5777, 5777], [9, 14, 5779, 5780],
  [10, 15, 5786, 5786], [11, 16, 5787, 5787, 'סוכה'], [13, 14, null, null], [13, 9, 5778, 5778], [15, 23, 5787, 5787],
  [16, 21, 5786, 5786], [18, 19, 5776, 5778, 'נדרים'], [20, 21, 5785, 5786], [2, 0, 5787, 5787, 'נידה', 'evening'],
]

export function sampleData(): Snapshot {
  const people = PEOPLE.map(([firstName, lastName, machzor, isRabbi = false]) => ({
    id: crypto.randomUUID() as string, firstName, lastName, machzor, isRabbi, createdBy: null,
  }))
  const chavrutot = PAIRS.map(([a, b, fromYear, toYear, topic = '', seder = null, unverified = false]) => {
    const [personA, personB] = orderedPair(people[a]!.id, people[b]!.id)
    return { id: crypto.randomUUID() as string, personA, personB, fromYear, toYear, seder, sameShiur: false, topic, unverified, createdBy: null }
  })
  return { people, chavrutot }
}
