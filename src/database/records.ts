import { EditorAtom, type Editor, type TLShapeId } from 'tldraw'
import { getBaseSchema } from '../canvas/baseSchema'
import type { ColumnRef } from '../model/schema'
import { getRelationshipBindings } from '../relationship/ColumnBindingUtil'
import { connection } from './database'

/** Which row each table is showing. It's only for looking, so it isn't saved in the document. */
const positions = new EditorAtom<Record<string, number>>('positions', () => ({}))

export function getRecord(editor: Editor, tableId: string) {
  const table = connection.get(editor)?.tables[tableId]
  if (!table) return null
  const index = Math.min(positions.get(editor)[tableId] ?? 0, Math.max(0, table.rows.length - 1))
  return { index, count: table.count, loaded: table.rows.length, row: table.rows[index] ?? null }
}

/** The column's name in the database. It's still the old one if you haven't applied a rename. */
export function getAppliedColumn(editor: Editor, { tableId, columnId }: ColumnRef) {
  const table = getBaseSchema(editor)?.tables.find(({ id }) => id === tableId)
  return table?.columns.find(({ id }) => id === columnId)
}

export function getValue(editor: Editor, ref: ColumnRef) {
  const name = getAppliedColumn(editor, ref)?.name
  return name === undefined ? undefined : getRecord(editor, ref.tableId)?.row?.[name]
}

/** Both ends of a line, as columns. A line that's still being drawn has no ends yet. */
export function getEnds(editor: Editor, lineId: TLShapeId) {
  const { from, to } = getRelationshipBindings(editor, lineId)
  if (!from || !to) return null
  const getRef = ({ toId, props }: typeof from): ColumnRef => ({ tableId: toId, columnId: props.columnId })
  return { from: getRef(from), to: getRef(to) }
}

/** A line lights up when the two rows on screen hold the same value, so they really are connected. */
export function getConnectedValue(editor: Editor, lineId: TLShapeId) {
  const ends = getEnds(editor, lineId)
  const value = ends && getValue(editor, ends.from)
  return value != null && String(value) === String(getValue(editor, ends!.to)) ? String(value) : null
}

// A copied table has the same column ids as the original, so check the table too.
const isSame = (a: ColumnRef, b: ColumnRef) => a.tableId === b.tableId && a.columnId === b.columnId

/** Is this foreign key in the database, or only on the canvas? */
export function isApplied(editor: Editor, { from, to }: { from: ColumnRef; to: ColumnRef }) {
  return !!getBaseSchema(editor)?.foreignKeys.some(
    (key) => isSame(key.from, from) && isSame(key.to, to)
  )
}

/** The row a foreign key points at, even if its table is showing another one. */
export function getLinkedRow(editor: Editor, ref: ColumnRef) {
  const link = getNeighbours(editor, ref.tableId).find(
    ({ here, there, isForeignKey }) =>
      isForeignKey && here.columnId === ref.columnId && isApplied(editor, { from: here, to: there })
  )
  const rows = link && connection.get(editor)?.tables[link.there.tableId]?.rows
  return rows?.[findMatch(editor, link!.here, link!.there)] ?? null
}

/** Show another row, and bring every table it's connected to along with it. */
export function showRecord(editor: Editor, tableId: string, index: number) {
  setPosition(editor, tableId, index)
  const visited = new Set([tableId])
  const queue = [tableId]
  for (const id of queue) {
    for (const { here, there } of getNeighbours(editor, id)) {
      if (visited.has(there.tableId)) continue
      if (!showMatch(editor, here, there)) continue
      visited.add(there.tableId)
      queue.push(there.tableId)
    }
  }
}

/** Start from the table with the most lines, so the first rows you see belong together. */
export function showConnectedRecords(editor: Editor) {
  const getLineCount = (id: TLShapeId) => editor.getBindingsToShape(id, 'column').length
  const [start] = editor
    .getCurrentPageShapes()
    .filter(({ type }) => type === 'table')
    .sort((a, b) => getLineCount(b.id) - getLineCount(a.id))
  if (start) showRecord(editor, start.id, 0)
}

/** Start at one column, follow its line, and show the row it points at. */
export function followForeignKey(editor: Editor, ref: ColumnRef) {
  for (const { here, there, isForeignKey } of getNeighbours(editor, ref.tableId)) {
    if (isForeignKey && here.columnId === ref.columnId) showMatch(editor, here, there)
  }
}

/** The columns at the other end of each line, in the order this table lists its own columns. */
function getNeighbours(editor: Editor, tableId: string) {
  const table = editor.getShape(tableId as TLShapeId)
  if (!table || !editor.isShapeOfType(table, 'table')) return []
  const order = table.props.columns.map(({ id }) => id)
  const getOrder = ({ here }: { here: ColumnRef }) => order.indexOf(here.columnId)

  const neighbours = editor.getBindingsToShape(table.id, 'column').flatMap((binding) => {
    // Maps are bound to columns too, but only lines are foreign keys.
    const isLine = editor.getShape(binding.fromId)?.type === 'relationship'
    const ends = isLine && getEnds(editor, binding.fromId)
    if (!ends) return []
    const isForeignKey = binding.props.end === 'from'
    const [here, there] = isForeignKey ? [ends.from, ends.to] : [ends.to, ends.from]
    return [{ here, there, isForeignKey }]
  })
  return neighbours.sort((a, b) => getOrder(a) - getOrder(b))
}

/** Find the row in `there` that has the same value as the row we're showing in `here`. */
function findMatch(editor: Editor, here: ColumnRef, there: ColumnRef) {
  const value = getValue(editor, here)
  const name = getAppliedColumn(editor, there)?.name
  const rows = connection.get(editor)?.tables[there.tableId]?.rows
  if (value == null || name === undefined || !rows) return -1
  return rows.findIndex((row) => String(row[name]) === String(value))
}

function showMatch(editor: Editor, here: ColumnRef, there: ColumnRef) {
  const index = findMatch(editor, here, there)
  if (index === -1) return false
  setPosition(editor, there.tableId, index)
  return true
}

function setPosition(editor: Editor, tableId: string, index: number) {
  positions.update(editor, (current) => ({ ...current, [tableId]: index }))
}
