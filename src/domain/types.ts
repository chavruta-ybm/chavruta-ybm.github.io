/** Someone who learned (or teaches) at the yeshiva. */
export interface Person {
  id: string
  firstName: string
  lastName: string
  isRabbi: boolean
  /** Cohort number, e.g. 35 for מחזור ל״ה. Null when unknown or not applicable. */
  machzor: number | null
  /** Account that added the row. Null in single-device mode. */
  createdBy: string | null
  /** Shared mode: when the row was last changed, as loaded. Saving over a newer one is refused. Absent on new rows. */
  version?: string
}

/** Part of the day, in order, or the emuna seder. The database has the same list in a check constraint. */
export const SEDARIM = ['morning', 'lunch', 'noon', 'evening', 'emuna'] as const
export type Seder = (typeof SEDARIM)[number]

/**
 * One period in which two people learned together. The relationship is symmetric, so it is
 * stored once, with personA < personB (see `orderedPair`). A pair that stopped and later
 * started again has two rows, and so does one that learned in two sedarim.
 *
 * Years are Hebrew years (5784). Both are null when nobody remembers when it was.
 */
export interface Chavruta {
  id: string
  personA: string
  personB: string
  fromYear: number | null
  toYear: number | null
  /** Null when not recorded. */
  seder: Seder | null
  /** Learn as equals although their machzorim differ, in the same shiur or not, so neither is called older or younger. Same on all rows of a pair. */
  sameShiur: boolean
  /** What they learned. Optional free text, '' when not given. */
  topic: string
  /** From a list of planned pairs, and nobody has confirmed yet that it happened. */
  unverified: boolean
  createdBy: string | null
  version?: string
}

export interface Snapshot {
  people: Person[]
  chavrutot: Chavruta[]
}
