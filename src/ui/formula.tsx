import { createElement, type HTMLAttributes, type Key, type ReactNode } from 'react'

// React draws MathML, but its types leave it out.
type MathElement = HTMLAttributes<MathMLElement> & { key?: Key; mathvariant?: 'normal'; stretchy?: 'false'; lspace?: '0'; rspace?: '0'; width?: string; display?: 'block' }
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements { math: MathElement; mi: MathElement; mn: MathElement; mo: MathElement; mspace: MathElement }
  }
}

/** A part of a formula. A text is read letter by letter: letters, numbers and signs, and the words below as one. */
export type Part = ReactNode

const WORDS = /(deg|diam|rad|ecc|ln|corr|max|min|mod|\d[\d.,]*|\s+|.)/gu
const el = (tag: string, ...parts: Part[]) => createElement(tag, null, ...parts)

function read(text: string): ReactNode[] {
  // A word stands apart from what it is about, unless that is in brackets.
  const parts = (text.match(WORDS) ?? []).filter((w, i, all) => w.trim() || /^\p{L}{2,}$/u.test(all[i - 1] ?? ''))
  return parts.map((w, i) =>
    !w.trim() ? <mspace key={i} width="0.2em" /> : /^\d/.test(w) ? <mn key={i}>{w}</mn> : /^\p{L}/u.test(w) ? <mi key={i} mathvariant={w.length > 1 ? 'normal' : undefined}>{w}</mi>
      // A bar would stretch to the height of the whole line.
      : w === '|' ? <mo key={i} stretchy="false" lspace="0" rspace="0">{w}</mo> : <mo key={i} stretchy="false">{w}</mo>)
}
const part = (p: Part): Part => (typeof p === 'number' ? <mn>{p}</mn> : typeof p === 'string' ? el('mrow', ...read(p)) : p)

export const row = (...parts: Part[]) => el('mrow', ...parts.map(part))
export const frac = (over: Part, under: Part) => el('mfrac', row(over), row(under))
export const sub = (base: Part, below: Part) => el('msub', row(base), row(below))
export const sup = (base: Part, above: Part) => el('msup', row(base), row(above))
/** A sign with what it goes over written below it: a sum, a maximum. */
export const over = (sign: 'Σ' | 'max' | 'min', below: Part) => el('munder', sign === 'Σ' ? <mo>∑</mo> : <mo>{sign}</mo>, row(below))
export const choose = (n: Part, k: Part) => row('(', createElement('mfrac', { linethickness: 0 }, row(n), row(k)), ')')
export const mean = (x: Part) => el('mover', row(x), <mo>¯</mo>)

/** Each part is a line of its own. */
export function Formula({ lines }: { lines: Part[] }) {
  return <div className="formula" dir="ltr">{lines.map((line, i) => <math key={i} display="block">{part(line)}</math>)}</div>
}
