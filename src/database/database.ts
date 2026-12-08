import type { PGlite, Results } from '@electric-sql/pglite'
import { EditorAtom, type Editor } from 'tldraw'
import { getBaseSchema, markAsApplied } from '../canvas/baseSchema'
import type { Schema, Table } from '../model/schema'
import { exportSql, quote, quoteTable } from '../sql/exportSql'
import { followForeignKey, showConnectedRecords } from './records'

const MAX_ROWS = 20_000

export type Row = Record<string, unknown>

export interface LiveTable {
  /** How many rows the table has. We load the first 20,000. */
  count: number
  rows: Row[]
}

interface Connection {
  db: PGlite
  version: string
  /** By table id, which is also the id of the table's shape. */
  tables: Record<string, LiveTable>
}

/** A real PostgreSQL, compiled to WebAssembly and running in this tab. */
export const connection = new EditorAtom<Connection | null>('database', () => null)

/** Start an empty database and run the SQL in it. If it can't run, you still get the diagram. */
export async function connect(editor: Editor, sql: string) {
  const schema = getBaseSchema(editor)!
  const previous = connection.get(editor)
  connection.set(editor, null)
  void previous?.db.close()

  const { PGlite } = await import('@electric-sql/pglite')
  let db = await PGlite.create()
  try {
    await db.exec(sql)
    // A dump can change the search path, which would hide the tables from us.
    await db.exec('RESET search_path')
  } catch {
    // Dumps can need users or extensions we don't have. The tables alone often still work.
    await db.close()
    db = await PGlite.create()
    await db.exec(exportSql(schema))
  }

  const { rows } = await db.query<{ server_version: string }>('SHOW server_version')
  const tables = await loadTables(db, schema)
  // You may have imported something else while this was starting.
  if (editor.isDisposed || getBaseSchema(editor) !== schema) return void db.close()
  connection.set(editor, { db, version: rows[0].server_version.split(' ')[0], tables })
  showConnectedRecords(editor)
}

/** Run a migration for real. Postgres checks it against the data, and can say no. */
export async function applyMigration(editor: Editor, sql: string) {
  const current = connection.get(editor)!
  const before = getBaseSchema(editor)!
  try {
    await current.db.exec(sql)
  } catch (error) {
    await current.db.exec('ROLLBACK')
    throw error
  }

  // The database has changed, and undo can't change it back. So this stays out of the undo history.
  editor.run(() => markAsApplied(editor), { history: 'ignore' })
  const after = getBaseSchema(editor)!
  connection.set(editor, { ...current, tables: await loadTables(current.db, after) })

  for (const { name, from } of after.foreignKeys) {
    const isNew = !before.foreignKeys.some((key) => key.name === name)
    if (isNew) followForeignKey(editor, from)
  }
}

async function loadTables(db: PGlite, { tables }: Schema) {
  const load = async (table: Table): Promise<[string, LiveTable]> => {
    const from = `FROM ${quoteTable(table.name)}`
    const keys = table.columns.filter(({ primaryKey }) => primaryKey).map(({ name }) => quote(name))
    const orderBy = keys.length > 0 ? `ORDER BY ${keys.join(', ')}` : ''
    const total: Results<{ count: number }> = await db.query(`SELECT count(*) ${from}`)
    const { rows } = await db.query<Row>(`SELECT * ${from} ${orderBy} LIMIT ${MAX_ROWS}`)
    return [table.id, { count: Number(total.rows[0].count), rows }]
  }
  return Object.fromEntries(await Promise.all(tables.map(load)))
}
