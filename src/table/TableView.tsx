import { useMemo } from 'react'
import { HTMLContainer, useEditor, useValue } from 'tldraw'
import { connection } from '../database/database'
import { followForeignKey, getAppliedColumn, getRecord, showRecord } from '../database/records'
import { getInitials, getLinkedName } from '../database/labels'
import { formatValue, getLabelIndex } from '../database/Value'
import { canReference, type Column } from '../model/schema'
import { drawingFrom } from '../relationship/RelationshipTool'
import { HEADER_HEIGHT, ROW_HEIGHT } from './columnPosition'
import { TableIcon } from './TableIcon'
import type { TableShape } from './TableShapeUtil'

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact' })
const FAR_ZOOM = 0.5

export function TableView({ shape }: { shape: TableShape }) {
  const editor = useEditor()
  const { id } = shape
  const { name, columns } = shape.props

  // "Is this a foreign key?" isn't stored on the column. It's read from the bindings.
  const foreignKeyIds = useValue(
    'foreign key columns',
    () =>
      new Set(
        editor
          .getBindingsToShape(id, 'column')
          .filter((binding) => binding.props.end === 'from')
          .map((binding) => binding.props.columnId)
      ),
    [editor, id]
  )

  // While a relationship is being drawn, fade every column it can't connect to.
  const source = useValue('drawing from', () => drawingFrom.get(editor), [editor])
  const isFaded = (column: Column) =>
    source !== null &&
    !(source.tableId === id && source.column.id === column.id) &&
    !canReference(source.column, column, columns)

  const record = useValue('record', () => getRecord(editor, id), [editor, id])

  // Zoomed out, the rows are too small to read. Show the name instead.
  const isFar = useValue('is far away', () => editor.getEfficientZoomLevel() < FAR_ZOOM, [editor])

  // With any other tool, a press on a button belongs to the canvas: start a line, or draw on top.
  const isClickable = useValue('is clickable', () => editor.isIn('select'), [editor])

  // The table behind the map gets the map's dark header, so you can see they belong together.
  const hasMap = useValue(
    'has map',
    () =>
      editor
        .getBindingsToShape(id, 'column')
        .some(({ fromId }) => editor.getShape(fromId)?.type === 'route-map'),
    [editor, id]
  )

  return (
    <HTMLContainer className={`table-shape ${isFar ? 'is-far' : ''} ${hasMap ? 'has-map' : ''} ${isClickable ? 'is-clickable' : ''}`}>
      <div className="table-cover" aria-hidden>
        <strong>{name}</strong>
        {record && <span>{record.count.toLocaleString('en')} rows</span>}
      </div>
      <div className="table-header" style={{ height: HEADER_HEIGHT }}>
        <TableIcon name={name} />
        <span className="table-name">{name}</span>
        {record && record.count > 0 && (
          <Pager {...record} onChange={(index) => showRecord(editor, id, index)} />
        )}
      </div>
      {columns.map((column) => (
        <div
          key={column.id}
          className={isFaded(column) ? 'table-row is-faded' : 'table-row'}
          style={{ height: ROW_HEIGHT }}
        >
          <ColumnName tableId={id} column={column} isForeignKey={foreignKeyIds.has(column.id)} />
          <ColumnValue tableId={id} column={column} isForeignKey={foreignKeyIds.has(column.id)} />
        </div>
      ))}
    </HTMLContainer>
  )
}

interface ColumnProps {
  tableId: string
  column: Column
  isForeignKey: boolean
}

function ColumnName({ tableId, column, isForeignKey }: ColumnProps) {
  const editor = useEditor()
  const ref = { tableId, columnId: column.id }
  const applied = useValue('applied', () => getAppliedColumn(editor, ref), [editor, tableId, column.id])
  const isChanged = !applied || applied.name !== column.name || applied.type !== column.type
  return (
    <span className={isChanged ? 'table-column-name is-changed' : 'table-column-name'}>
      {column.name}
      {column.primaryKey && <b>PK</b>}
      {isForeignKey && <b>FK</b>}
    </span>
  )
}

/** The value in the database. Without a database, or for a column it doesn't have yet, the type. */
function ColumnValue({ tableId, column, isForeignKey }: ColumnProps) {
  const editor = useEditor()
  const ref = { tableId, columnId: column.id }
  const name = useValue('name', () => getAppliedColumn(editor, ref)?.name, [editor, tableId, column.id])
  const row = useValue('row', () => getRecord(editor, tableId)?.row, [editor, tableId])
  const rows = useValue('rows', () => connection.get(editor)?.tables[tableId]?.rows, [editor, tableId])
  const linkedName = useValue('linked name', () => getLinkedName(editor, ref), [editor, tableId, column.id])
  const getLabel = useMemo(() => (rows && name ? getLabelIndex(rows, name) : null), [rows, name])

  if (!row || name === undefined) return <span className="table-column-type">{column.type}</span>

  const value = row[name]
  const text = formatValue(value)
  if (isForeignKey && value != null) {
    return (
      <button
        key={`${text} ${linkedName}`}
        className="table-value table-link"
        title="Follow this foreign key"
        onPointerDown={editor.markEventAsHandled}
        onClick={() => followForeignKey(editor, ref)}
      >
        {linkedName ? (
          <>
            {linkedName} {text.length < 3 && <small>{text}</small>}
          </>
        ) : (
          text
        )}
      </button>
    )
  }
  const initials = name === 'name' && 'email' in row ? getInitials(text) : null
  const label = getLabel ? `table-label label-${getLabel(value)}` : ''
  return (
    <span key={text} className={`table-value ${label} ${value == null ? 'is-null' : ''}`}>
      {initials && <i className="table-avatar">{initials}</i>}
      {text}
    </span>
  )
}

interface PagerProps {
  index: number
  count: number
  loaded: number
  onChange(index: number): void
}

function Pager({ index, count, loaded, onChange }: PagerProps) {
  const editor = useEditor()
  return (
    <span className="table-pager" onPointerDown={editor.markEventAsHandled}>
      <button aria-label="Previous row" disabled={index === 0} onClick={() => onChange(index - 1)}>
        <Chevron d="M 7 2.5 L 3.5 6 L 7 9.5" />
      </button>
      <span>
        {(index + 1).toLocaleString('en')} / {COMPACT.format(count)}
      </span>
      <button aria-label="Next row" disabled={index >= loaded - 1} onClick={() => onChange(index + 1)}>
        <Chevron d="M 5 2.5 L 8.5 6 L 5 9.5" />
      </button>
    </span>
  )
}

function Chevron({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
      <path d={d} />
    </svg>
  )
}
