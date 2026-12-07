import { DefaultStylePanel, uniqueId, useEditor, useValue, type TLUiStylePanelProps } from 'tldraw'
import { getFreeName, type Column } from '../model/schema'
import type { TableShape } from '../table/TableShapeUtil'

/** Takes the style panel's place while a single table is selected. */
export function ColumnEditor(props: TLUiStylePanelProps) {
  const editor = useEditor()
  const table = useValue(
    'selected table',
    () => {
      const shape = editor.getOnlySelectedShape()
      return shape && editor.isShapeOfType(shape, 'table') ? shape : null
    },
    [editor]
  )
  // With nothing selected, the panel would only cover up part of the schema.
  const isIdle = useValue(
    'nothing to style',
    () => editor.isInAny('select', 'relationship') && editor.getSelectedShapeIds().length === 0,
    [editor]
  )

  if (isIdle) return null
  if (!table) return <DefaultStylePanel {...props} />
  return <TableEditor key={table.id} table={table} />
}

function TableEditor({ table }: { table: TableShape }) {
  const editor = useEditor()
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
    <div className="column-editor">
      <input
        className="column-editor-title"
        aria-label="Table name"
        value={name}
        onFocus={startEdit}
        onChange={(event) => update({ name: event.target.value })}
      />
      {columns.map((column, index) => (
        <div key={column.id} className="column-editor-row">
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
            ↑
          </button>
          <button
            aria-label={`Move ${column.name} down`}
            disabled={index === columns.length - 1}
            onClick={() => moveColumn(index, index + 1)}
          >
            ↓
          </button>
          <button aria-label={`Delete ${column.name}`} onClick={() => deleteColumn(column.id)}>
            ×
          </button>
        </div>
      ))}
      <button className="column-editor-add" onClick={addColumn}>
        Add column
      </button>
    </div>
  )
}
