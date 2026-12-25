const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']

/** 1..999 in Hebrew letters, with geresh/gershayim: 35 → ל״ה, 5 → ה׳, 15 → ט״ו. */
export function gematria(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) return String(n)
  const rest = n % 100
  // 15 and 16 are written 9+6 and 9+7, to avoid spelling a divine name.
  const tail = rest === 15 ? 'טו' : rest === 16 ? 'טז' : TENS[Math.floor(rest / 10)]! + ONES[rest % 10]!
  const letters = HUNDREDS[Math.floor(n / 100)]! + tail
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`
}

/** 5784 → תשפ״ד. The thousands are dropped, as in everyday use. */
export function hebrewYear(year: number): string {
  return year % 1000 === 0 ? String(year) : gematria(year % 1000)
}

/** The Hebrew year on the given date, using the browser's own Hebrew calendar. */
export function currentHebrewYear(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-u-ca-hebrew', { year: 'numeric' }).formatToParts(now)
  return Number(parts.find((p) => p.type === 'year')?.value)
}

/** "תשפ״ג–תשפ״ה", a single year when both ends match, '' when unknown. */
export function formatYears(from: number | null, to: number | null): string {
  if (from === null || to === null) return ''
  return from === to ? hebrewYear(from) : `${hebrewYear(from)}–${hebrewYear(to)}`
}
