import { uniqueId, type Editor } from 'tldraw'
import { getFreeName, type Column } from '../model/schema'
import type { TableShape } from '../table/TableShapeUtil'

/** Rename, retype, reorder, add and delete columns. Every edit goes through tldraw, so undo works. */
export function TableEditor({ editor, table }: { editor: Editor; table: TableShape }) {
  const { name, columns } = table.props

  // One undo step per field you edit, not one per keystroke.
  const startEdit = () => editor.markHistoryStoppingPoint('edit table')

  function update(props: Partial<TableShape['props']>) {
    editor.updateShape({ id: table.id, type: 'table', props })
  }

  function updateColumn(id: string, changes: Partial<Column>) {
    update({ columns: columns.map((column) => (column.id === id ? { ...column, ...changes } : column)) })
  }

  function moveColumn(from: number, to: number) {
    startEdit()
    const next = [...columns]
    next.splice(to, 0, ...next.splice(from, 1))
    update({ columns: next })
  }

  function deleteColumn(id: string) {
    startEdit()
    update({ columns: columns.filter((column) => column.id !== id) })
  }

  function addColumn() {
    startEdit()
    const column: Column = {
      id: uniqueId(),
      name: getFreeName('new_column', columns),
      type: 'bigint',
      primaryKey: false,
      notNull: false,
      unique: false,
    }
    update({ columns: [...columns, column] })
  }

  return (
    <div className="table-editor">
      <input
        className="table-editor-title"
        aria-label="Table name"
        value={name}
        onFocus={startEdit}
        onChange={(event) => update({ name: event.target.value })}
      />
      {columns.map((column, index) => (
        <div key={column.id} className="table-editor-row">
          <input
            aria-label={`Name of ${column.name}`}
            value={column.name}
            onFocus={startEdit}
            onChange={(event) => updateColumn(column.id, { name: event.target.value })}
          />
          <input
            aria-label={`Type of ${column.name}`}
            value={column.type}
            onFocus={startEdit}
            onChange={(event) => updateColumn(column.id, { type: event.target.value })}
          />
          <button
            aria-label={`Move ${column.name} up`}
            disabled={index === 0}
            onClick={() => moveColumn(index, index - 1)}
          >
            <Icon d="M 8 12.5 V 4 M 4.5 7.5 L 8 4 L 11.5 7.5" />
          </button>
          <button
            aria-label={`Move ${column.name} down`}
            disabled={index === columns.length - 1}
            onClick={() => moveColumn(index, index + 1)}
          >
            <Icon d="M 8 3.5 V 12 M 4.5 8.5 L 8 12 L 11.5 8.5" />
          </button>
          <button aria-label={`Delete ${column.name}`} onClick={() => deleteColumn(column.id)}>
            <Icon d="M 4.5 4.5 L 11.5 11.5 M 11.5 4.5 L 4.5 11.5" />
          </button>
        </div>
      ))}
      <button className="table-editor-add" onClick={addColumn}>
        Add column
      </button>
    </div>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
      <path d={d} />
    </svg>
  )
}
