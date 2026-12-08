import type { Editor } from 'tldraw'
import type { ColumnRef } from '../model/schema'
import type { Row } from './database'
import { getLinkedRow } from './records'

const NAME_COLUMNS = ['name', 'title', 'city', 'number', 'tail']

/** What a person would call this row: "London", not 4. */
export function getRowName(row: Row | null | undefined) {
  const column = row && NAME_COLUMNS.find((name) => typeof row[name] === 'string')
  return column ? String(row[column]) : null
}

/** The name of the row a foreign key points at. */
export function getLinkedName(editor: Editor, ref: ColumnRef) {
  return getRowName(getLinkedRow(editor, ref))
}

export function getInitials(name: string) {
  const words = name.split(' ')
  return words.length === 2 ? words.map((word) => word[0]).join('') : null
}
