import type { Editor } from 'tldraw'
import type { Schema } from '../model/schema'
import { getRelationshipBindings } from '../relationship/ColumnBindingUtil'

/** Read the schema back from the table shapes and column bindings. Positions don't matter here. */
export function readSchema(editor: Editor): Schema {
  const schema: Schema = { tables: [], foreignKeys: [] }

  for (const shape of editor.getCurrentPageShapesSorted()) {
    if (editor.isShapeOfType(shape, 'table')) {
      const { name, columns } = shape.props
      schema.tables.push({ id: shape.id, name, columns })
    } else if (editor.isShapeOfType(shape, 'relationship')) {
      const { from, to } = getRelationshipBindings(editor, shape.id)
      if (!from || !to) continue
      schema.foreignKeys.push({
        from: { tableId: from.toId, columnId: from.props.columnId },
        to: { tableId: to.toId, columnId: to.props.columnId },
      })
    }
  }

  return schema
}
