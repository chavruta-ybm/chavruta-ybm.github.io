import { formatYears } from '../domain/hebrew'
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

/**
 * What `other` was to `person`: חברותא בוגרת or חברותא צעירה. Machzorim are numbered from the
 * yeshiva's first, so the lower number is the older one. '' for the same machzor, when one is
 * missing, or when the two are marked as equals.
 */
export function ageText(person: Person, other: Person, periods: Chavruta[]): string {
  if (periods.some((c) => c.sameShiur)) return ''
  if (person.machzor === null || other.machzor === null || person.machzor === other.machzor) return ''
  return other.machzor < person.machzor ? t.olderChavruta : t.youngerChavruta
}
