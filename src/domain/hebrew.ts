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

const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const bare = (text: string) => text.replace(/["'`׳״’‘“”\s]/g, '').replace(/[ךםןףץ]/g, (c) => FINALS[c]!)

/** Reads 1..999 typed as digits or as letters, with or without gershayim: 35, לה, ל״ה. Null if it is neither. */
export function parseNumeral(text: string): number | null {
  const typed = bare(text)
  if (/^\d+$/.test(typed)) return Number(typed) >= 1 && Number(typed) <= 999 ? Number(typed) : null
  if (typed === 'יה' || typed === 'יו') return typed === 'יה' ? 15 : 16
  let sum = 0
  for (const c of typed) {
    const i = LETTERS.indexOf(c)
    if (i < 0) return null
    sum += i < 9 ? i + 1 : i < 18 ? (i - 8) * 10 : (i - 17) * 100
  }
  // Only the usual spelling counts, so that a name typed here by mistake is not taken for a number.
  return sum <= 999 && bare(gematria(sum)) === typed ? sum : null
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
