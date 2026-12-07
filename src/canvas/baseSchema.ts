import type { Editor, JsonObject } from 'tldraw'
import { getDefaultConstraintName, type ForeignKey, type Schema } from '../model/schema'
import { readSchema } from './canvasToModel'

/**
 * The schema your database has now. Migrations are the difference between this and the canvas.
 * It's saved on the page, so undo and redo cover it too.
 */
export function getBaseSchema(editor: Editor) {
  return (editor.getCurrentPage().meta.baseSchema as unknown as Schema | undefined) ?? null
}

export function setBaseSchema(editor: Editor, schema: Schema) {
  const page = editor.getCurrentPage()
  const meta = { ...page.meta, baseSchema: schema as unknown as JsonObject }
  editor.updatePage({ id: page.id, meta })
}

/** You ran the migration, so what's on the canvas is now what your database has. */
export function markAsApplied(editor: Editor) {
  const base = getBaseSchema(editor)
  const { tables, foreignKeys } = readSchema(editor)

  // Renaming a table doesn't rename its constraints, so existing ones keep the name they had.
  const getName = ({ from, to }: ForeignKey) => {
    const existing = base?.foreignKeys.find(
      (key) =>
        key.from.tableId === from.tableId &&
        key.from.columnId === from.columnId &&
        key.to.tableId === to.tableId &&
        key.to.columnId === to.columnId
    )
    if (existing?.name) return existing.name
    const table = tables.find(({ id }) => id === from.tableId)!
    const column = table.columns.find(({ id }) => id === from.columnId)!
    return getDefaultConstraintName(table.name, column.name)
  }

  editor.markHistoryStoppingPoint('mark as applied')
  setBaseSchema(editor, {
    tables,
    foreignKeys: foreignKeys.map((key) => ({ ...key, name: getName(key) })),
  })
}
