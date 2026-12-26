import { useId, useState } from 'react'
import { degree } from '../domain/graph'
import { compareNames, fullName, matchesName, similarName } from '../domain/search'
import type { Person } from '../domain/types'
import { useApp } from './context'
import { t } from './text'

interface Props {
  label: string
  value: string | null
  onChange(id: string | null): void
  /** When given, a name that is not in the list can be added as a new person. */
  onCreate?(typed: string): void
}

const SHOWN = 8

/** Search-as-you-type list. Arrow keys and Enter work; few are shown at once, so no library. */
export function PersonPicker({ label, value, onChange, onCreate }: Props) {
  const { data, graph } = useApp()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()
  const chosen = value ? graph.people.get(value) : undefined

  if (chosen)
    return (
      <div className="field">
        <span className="label">{label}</span>
        <div className="chosen">
          <strong>{fullName(chosen)}</strong>
          <button type="button" className="quiet" aria-label={`${t.change}: ${label}`} onClick={() => { setQuery(''); onChange(null) }}>
            {t.change}
          </button>
        </div>
      </div>
    )

  const typed = query.trim()
  const found = data.people.filter((p) => matchesName(p, query))
  const matches = found
    .sort((a, b) => (typed ? 0 : degree(graph, b.id) - degree(graph, a.id)) || compareNames(a, b))
    .slice(0, SHOWN)
  const options: { key: string; text: string; detail?: string; pick(): void }[] = matches.map((p: Person) => ({
    key: p.id,
    text: fullName(p),
    detail: p.machzor ? t.machzorN(p.machzor) : undefined,
    pick: () => onChange(p.id),
  }))
  // Before a new person: whoever is here under a name that is alike, which the search itself does not find.
  if (onCreate && typed)
    for (const p of data.people.filter((p) => !found.includes(p) && similarName(p, { firstName: typed, lastName: '' })).slice(0, 4))
      options.push({ key: p.id, text: t.didYouMean(fullName(p)), detail: p.machzor ? t.machzorN(p.machzor) : undefined, pick: () => onChange(p.id) })
  if (onCreate && typed) options.push({ key: 'new', text: t.addNew(typed), pick: () => onCreate(typed) })
  const current = Math.min(active, options.length - 1)

  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <input
        id={id} value={query} placeholder={t.choosePerson} autoComplete="off"
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && current >= 0 ? `${id}-${current}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) setOpen(true)
          else if (e.key === 'ArrowDown') setActive(Math.min(current + 1, options.length - 1))
          else if (e.key === 'ArrowUp') setActive(Math.max(current - 1, 0))
          else if (e.key === 'Enter' && open) options[current]?.pick()
          else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          else return
          e.preventDefault()
        }}
      />
      {open && (
        <ul className="options" role="listbox" id={`${id}-list`}>
          {options.map((o, i) => (
            <li key={o.key} id={`${id}-${i}`} role="option" aria-selected={i === current}
              className={o.key === 'new' ? 'new' : undefined}
              onPointerDown={(e) => e.preventDefault() /* keep focus, so the click lands */}
              onClick={o.pick}>
              {o.text} {o.detail && <span className="muted">{o.detail}</span>}
            </li>
          ))}
          {found.length > SHOWN && <li className="muted">{t.moreMatches(found.length - SHOWN)}</li>}
          {options.length === 0 && <li className="muted">{t.nobodyFound}</li>}
        </ul>
      )}
    </div>
  )
}
