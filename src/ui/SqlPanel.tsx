import { useState, type ReactNode } from 'react'
import type { Editor } from 'tldraw'
import { readSchema } from '../canvas/canvasToModel'
import { countAttachedLines, drawSchema } from '../canvas/modelToCanvas'
import { getForeignKeyProblems } from '../model/schema'
import { exportSql } from '../sql/exportSql'
import { importSql } from '../sql/importSql'
import billingSql from '../sql/samples/billing.sql?raw'
import { MigrationPanel } from './MigrationPanel'
import { Warnings } from './Warnings'

export function SqlPanel({ editor }: { editor: Editor | null }) {
  const [sql, setSql] = useState(billingSql)
  const [status, setStatus] = useState<ReactNode>(null)
  const [isBusy, setIsBusy] = useState(false)

  async function run(action: (editor: Editor) => Promise<void>) {
    if (!editor) return
    setIsBusy(true)
    try {
      await action(editor)
    } catch (error) {
      setStatus(<p className="sql-error">{error instanceof Error ? error.message : String(error)}</p>)
    }
    setIsBusy(false)
  }

  async function handleDraw(editor: Editor) {
    const { schema, warnings } = await importSql(sql)
    if (schema.tables.length === 0) throw new Error('No CREATE TABLE statements found')

    drawSchema(editor, schema)
    editor.zoomToFit({ animation: { duration: 400 } })
    setStatus(
      <>
        <p>
          {schema.tables.length} tables, {schema.foreignKeys.length} foreign keys,{' '}
          {countAttachedLines(editor)} lines
        </p>
        <Warnings title="skipped" items={warnings} />
      </>
    )
  }

  async function handleExport(editor: Editor) {
    const schema = readSchema(editor)
    if (schema.tables.length === 0) throw new Error('There are no tables on the canvas')

    // Parse our own output before showing it, so a typo in a column type is caught here.
    const exported = exportSql(schema)
    await importSql(exported)

    const previousSql = sql
    setSql(exported)
    setStatus(
      <>
        <p>
          Exported {schema.tables.length} tables, {schema.foreignKeys.length} foreign keys.{' '}
          <button
            className="sql-link"
            onClick={() => {
              setSql(previousSql)
              setStatus(null)
            }}
          >
            Restore previous SQL
          </button>
        </p>
        <Warnings title="that Postgres may reject" items={getForeignKeyProblems(schema)} />
      </>
    )
  }

  return (
    <aside className="sql-panel">
      <label htmlFor="sql">PostgreSQL schema</label>
      <textarea
        id="sql"
        value={sql}
        onChange={(event) => setSql(event.target.value)}
        spellCheck={false}
      />
      <div className="sql-actions">
        <button onClick={() => run(handleDraw)} disabled={!editor || isBusy}>
          Draw schema
        </button>
        <button onClick={() => run(handleExport)} disabled={!editor || isBusy}>
          Export SQL
        </button>
      </div>
      <div className="sql-status" role="status">
        {status}
      </div>
      {editor && <MigrationPanel editor={editor} />}
    </aside>
  )
}
