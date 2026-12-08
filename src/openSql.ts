import type { Editor } from 'tldraw'
import { drawSchema } from './canvas/modelToCanvas'
import { connect } from './database/database'
import { addRouteMaps } from './map/addRouteMaps'
import { importSql } from './sql/importSql'

/** Parse the SQL, draw it, then start a database that runs the same SQL. */
export async function openSql(editor: Editor, sql: string, dataSql = '') {
  const { schema, warnings } = await importSql(sql)
  if (schema.tables.length === 0) throw new Error('No CREATE TABLE statements found')

  drawSchema(editor, schema)
  addRouteMaps(editor)
  editor.selectNone()
  editor.zoomToFit({ animation: { duration: 400 } })
  // Undo can't bring back the database you had before, so it starts again from here.
  editor.clearHistory()

  // The diagram is already there, so don't make anyone wait for the database.
  connect(editor, `${sql}\n${dataSql}`).catch((error) => console.warn('No database:', error))
  return { warnings }
}
