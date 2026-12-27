import { useState } from 'react'
import { degree } from '../domain/graph'
import { fullName, searchPeople } from '../domain/search'
import { useApp } from './context'
import { Dialog } from './Dialog'
import { go, to } from './router'
import { Icon } from './Icon'
import { t } from './text'

const SHOWN = 20

/** Finds a person from any screen and opens the tree on them. */
export function SearchButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="search-open" aria-label={t.searchPeople} title={t.searchPeople} onClick={() => setOpen(true)}>
        <Icon name="search" />
      </button>
      {open && <Search onClose={() => setOpen(false)} />}
    </>
  )
}

function Search({ onClose }: { onClose(): void }) {
  const { data, graph } = useApp()
  const [query, setQuery] = useState('')
  const typed = query.trim() !== ''
  const { found: exact, alike } = typed ? searchPeople(data.people, query) : { found: [], alike: [] }
  const found = [...exact, ...alike]
  return (
    <Dialog title={t.searchPeople} onClose={onClose}>
      <form className="find" onSubmit={(e) => {
        e.preventDefault()
        if (!found[0]) return
        go(to.tree(found[0].id))
        onClose()
      }}>
        <input type="search" enterKeyHint="search" autoComplete="off" value={query} placeholder={t.choosePerson} aria-label={t.search}
          onChange={(e) => setQuery(e.target.value)} />
        <div aria-live="polite">
          {!typed && <p className="muted">{t.searchHint}</p>}
          {typed && found.length === 0 && <p className="muted">{t.nobodyFound}</p>}
          {alike.length > 0 && exact.length === 0 && <p className="muted">{t.onlyAlike}</p>}
        </div>
        <ul>
          {found.slice(0, SHOWN).map((p) => (
            <li key={p.id}>
              <a href={to.tree(p.id)} onClick={onClose}>
                <strong>{fullName(p)}</strong>
                <span className="muted">{[p.machzor && t.machzorN(p.machzor), t.count(degree(graph, p.id))].filter(Boolean).join(' · ')}</span>
              </a>
            </li>
          ))}
          {found.length > SHOWN && <li className="muted">{t.moreMatches(found.length - SHOWN)}</li>}
        </ul>
        <div className="dialog-actions"><button type="button" onClick={onClose}>{t.close}</button></div>
      </form>
    </Dialog>
  )
}
