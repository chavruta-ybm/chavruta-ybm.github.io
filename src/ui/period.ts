import { formatYears } from '../domain/hebrew'
import { isAnother, relation, type Kin } from '../domain/kinship'
import type { Chavruta, Person } from '../domain/types'
import { fullName } from '../domain/search'
import { t } from './text'

/** A person's own details in one line. */
export function detailsText(p: Person): string {
  return [fullName(p), p.machzor && t.machzorN(p.machzor)].filter(Boolean).join(' · ')
}

/** "תשפ״ד · סדר בוקר", leaving out what is not known. */
export function whenText(c: Chavruta): string {
  return [formatYears(c.fromYear, c.toYear) || t.unknownYears, c.seder && t.sederNames[c.seder]].filter(Boolean).join(' · ')
}

/** חברותא בוגרת or חברותא צעירה, or '' when neither is known to be the older. */
export function ageText(person: Person, other: Person, periods: Chavruta[]): string {
  const is = relation(person, other, periods)
  return is === 'older' ? t.olderChavruta : is === 'younger' ? t.youngerChavruta : ''
}

/** "אבא", "סבא", "דוד"…, or '' for whoever has no such name. */
export function kinText(kin: Kin | undefined): string {
  return (kin && t.kin[kin.join('-')]) ?? ''
}

/** Whoever has a name, by the name: the grandsons together, and so on. In the order of `t.kins`, only those that there are. */
export function byKin(kin: Map<string, Kin>): { name: string; ids: string[] }[] {
  return t.kins.map(([key, name]) => ({ name, ids: [...kin].filter(([, k]) => k.join('-') === key).map(([id]) => id) })).filter((g) => g.ids.length > 0)
}

export const isNamed = (kin: Kin): boolean => kinText(kin) !== ''

/** "אח של סבא של דוד", from the nearest first. */
export function kinStepsText(steps: (Kin | null)[]): string {
  return steps.map((kin, i) => {
    const name = kin ? kinText(kin) : t.kinUnknown
    return isAnother(kin, steps[i - 1]) ? t.another(name) : name
  }).reverse().join(t.kinOf)
}
