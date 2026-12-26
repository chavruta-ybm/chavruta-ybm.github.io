import { useId, useState } from 'react'
import { fullName } from '../domain/search'
import type { Chavruta, Person } from '../domain/types'
import { useApp } from './context'
import { Icon } from './Icon'
import { t } from './text'

/** A button that says who added this row, for every member. Nothing where that is not kept. `of`: what the row is, for screen readers. */
export function AddedBy({ row, of }: { row: Person | Chavruta; of: string }) {
  const { contributors, graph, session } = useApp()
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!contributors) return null
  const who = contributors.find((c) => c.id === row.createdBy)
  const person = who?.personId ? graph.people.get(who.personId) : undefined
  const mine = row.createdBy !== null && session.status === 'ready' && session.userId === row.createdBy
  return (
    <>
      <button className="quiet who-added" aria-expanded={open} aria-controls={id} aria-label={`${t.whoAdded} ${of}`} title={t.whoAdded} onClick={() => setOpen(!open)}>
        <Icon name="person" />
      </button>
      <span id={id} role="status" className="added-by">{open && (mine ? t.addedByMe : t.addedBy(person ? fullName(person) : who?.name || t.unknownMember))}</span>
    </>
  )
}
