import {
  createShapeId,
  DefaultToolbar,
  DefaultToolbarContent,
  TldrawUiMenuItem,
  uniqueId,
  useIsToolSelected,
  useTools,
  type Editor,
  type TLUiOverrides,
} from 'tldraw'
import { readSchema } from '../canvas/canvasToModel'
import { getFreeName } from '../model/schema'

export const uiOverrides: TLUiOverrides = {
  tools(editor, tools) {
    return {
      ...tools,
      relationship: {
        id: 'relationship',
        label: 'Relationship',
        icon: <RelationshipIcon />,
        kbd: 'c',
        onSelect: () => editor.setCurrentTool('relationship'),
      },
      'add-table': {
        id: 'add-table',
        label: 'Add table',
        icon: <TableIcon />,
        onSelect: () => addTable(editor),
      },
    }
  },
}

export function Toolbar() {
  const { relationship, 'add-table': table } = useTools()
  const isSelected = useIsToolSelected(relationship)
  return (
    <DefaultToolbar>
      <TldrawUiMenuItem {...table} />
      <TldrawUiMenuItem {...relationship} isSelected={isSelected} />
      <DefaultToolbarContent />
    </DefaultToolbar>
  )
}

function addTable(editor: Editor) {
  const id = createShapeId()
  const { x, y } = editor.getViewportPageBounds().center
  editor.markHistoryStoppingPoint('add table')
  editor.createShape({
    id,
    type: 'table',
    x: x - 120,
    y: y - 32,
    props: {
      name: getFreeName('new_table', readSchema(editor).tables),
      columns: [
        { id: uniqueId(), name: 'id', type: 'bigint', primaryKey: true, notNull: true, unique: false },
      ],
    },
  })
  editor.setCurrentTool('select')
  editor.select(id)
}

function TableIcon() {
  return (
    <div className="toolbar-icon">
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden>
        <path d="M 2 3 H 16 V 15 H 2 Z M 2 7 H 16 M 2 11 H 16" />
      </svg>
    </div>
  )
}

// The same marks as the line itself: one on the left, many on the right.
function RelationshipIcon() {
  return (
    <div className="toolbar-icon">
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden>
        <path d="M 1 9 H 17 M 4 5 V 13 M 17 4.5 L 11.5 9 L 17 13.5" />
      </svg>
    </div>
  )
}
