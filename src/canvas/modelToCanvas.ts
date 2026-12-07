import { createShapeId, type Editor, type TLShapeId } from 'tldraw'
import type { ColumnRef, Schema } from '../model/schema'
import { setBaseSchema } from './baseSchema'
import { layoutSchema } from './layout'

/** Replace the schema on the canvas: one shape per table, one line per foreign key. */
export function drawSchema(editor: Editor, imported: Schema) {
  const schema = withShapeIds(imported)
  const placements = layoutSchema(schema)

  // One mark plus one transaction, so a single undo brings the old schema back.
  editor.markHistoryStoppingPoint('draw schema')
  editor.run(() => {
    editor.deleteShapes(getSchemaShapeIds(editor))

    editor.createShapes(
      schema.tables.map(({ id, name, columns }) => {
        const { x, y, w } = placements.get(id)!
        return { id: id as TLShapeId, type: 'table' as const, x, y, props: { w, name, columns } }
      })
    )

    const lineIds = schema.foreignKeys.map(({ from, to }) => {
      const lineId = createShapeId()
      editor.createShape({ id: lineId, type: 'relationship' })
      bindToColumn(lineId, from, 'from')
      bindToColumn(lineId, to, 'to')
      return lineId
    })
    // A line that crosses a table goes behind it, so the text stays readable.
    editor.sendToBack(lineIds)

    // Migrations are worked out from here.
    setBaseSchema(editor, schema)
  })

  function bindToColumn(lineId: TLShapeId, ref: ColumnRef, end: 'from' | 'to') {
    editor.createBinding({
      type: 'column',
      fromId: lineId,
      toId: ref.tableId as TLShapeId,
      props: { columnId: ref.columnId, end },
    })
  }
}

/** On the canvas, a table's id is the id of its shape. */
function withShapeIds({ tables, foreignKeys }: Schema): Schema {
  const shapeIds = new Map(tables.map(({ id }) => [id, createShapeId()]))
  const convert = (ref: ColumnRef) => ({ ...ref, tableId: shapeIds.get(ref.tableId)! })
  return {
    tables: tables.map((table) => ({ ...table, id: shapeIds.get(table.id)! })),
    foreignKeys: foreignKeys.map((key) => ({
      ...key,
      from: convert(key.from),
      to: convert(key.to),
    })),
  }
}

/** Tables and lines only. Notes and drawings you added yourself are left alone. */
function getSchemaShapeIds(editor: Editor) {
  return editor
    .getCurrentPageShapes()
    .filter((shape) => shape.type === 'table' || shape.type === 'relationship')
    .map((shape) => shape.id)
}

/** Lines with both ends attached. After an import, this should match the number of foreign keys. */
export function countAttachedLines(editor: Editor) {
  return editor
    .getCurrentPageShapes()
    .filter(
      (shape) =>
        shape.type === 'relationship' && editor.getBindingsFromShape(shape.id, 'column').length === 2
    ).length
}
