import { useState, type ReactNode } from 'react'
import { useValue, type Editor } from 'tldraw'
import { readSchema } from '../canvas/canvasToModel'
import { countAttachedLines } from '../canvas/modelToCanvas'
import { connection } from '../database/database'
import { getForeignKeyProblems } from '../model/schema'
import { openSql } from '../openSql'
import { exportSql } from '../sql/exportSql'
import { importSql } from '../sql/importSql'
import { ChangesPanel } from './ChangesPanel'
import { SqlDialog } from './SqlDialog'
import { TableEditor } from './TableEditor'
import { Warnings } from './Warnings'

export function Panels({ editor, sampleSql }: { editor: Editor; sampleSql: string }) {
  const [dialog, setDialog] = useState<'import' | 'export' | null>(null)
  const [sql, setSql] = useState(sampleSql)
  const [exported, setExported] = useState('')
  const [notes, setNotes] = useState<ReactNode>(null)
  const [error, setError] = useState('')

  const selected = useValue(
    'selected table',
    () => {
      const shape = editor.getOnlySelectedShape()
      return shape && editor.isShapeOfType(shape, 'table') ? shape : null
    },
    [editor]
  )

  async function handleImport() {
    try {
      const { warnings } = await openSql(editor, sql)
      setNotes(<Warnings title="skipped" items={warnings} />)
      setError('')
      setDialog(null)
    } catch (error) {
      setError(getMessage(error))
    }
  }

  async function handleExport() {
    try {
      const schema = readSchema(editor)
      if (schema.tables.length === 0) throw new Error('There are no tables on the canvas')
      // Parse our own output before showing it, so a typo in a column type is caught here.
      const result = exportSql(schema)
      await importSql(result)
      setExported(result)
      setNotes(<Warnings title="that Postgres may reject" items={getForeignKeyProblems(schema)} />)
      setDialog('export')
    } catch (error) {
      setNotes(<p className="error">{getMessage(error)}</p>)
    }
  }

  return (
    <aside className="panels">
      <ChangesPanel editor={editor} />
      <header className="panel panel-header">
        <Status editor={editor} />
        <button
          onClick={() => {
            setError('')
            setDialog('import')
          }}
        >
          Import
        </button>
        <button onClick={handleExport}>Export</button>
      </header>
      <div className="panel-notes">{notes}</div>
      {selected && (
        <section className="panel panel-table">
          <TableEditor key={selected.id} editor={editor} table={selected} />
        </section>
      )}

      {dialog === 'import' && (
        <SqlDialog title="Import PostgreSQL" sql={sql} onChange={setSql} onClose={() => setDialog(null)} error={error}>
          <button className="primary" onClick={handleImport}>
            Draw schema
          </button>
        </SqlDialog>
      )}
      {dialog === 'export' && (
        <SqlDialog title="Export PostgreSQL" sql={exported} onClose={() => setDialog(null)}>
          <button
            onClick={() => {
              setSql(exported)
              setDialog('import')
            }}
          >
            Open in import
          </button>
          <button className="primary" onClick={() => navigator.clipboard.writeText(exported)}>
            Copy
          </button>
        </SqlDialog>
      )}
    </aside>
  )
}

function Status({ editor }: { editor: Editor }) {
  const version = useValue('version', () => connection.get(editor)?.version, [editor])
  const counts = useValue(
    'counts',
    () => {
      const { tables, foreignKeys } = readSchema(editor)
      return `${tables.length} tables, ${foreignKeys.length} foreign keys, ${countAttachedLines(editor)} lines`
    },
    [editor]
  )
  return (
    <div className="status" role="status">
      <strong className={version ? 'is-online' : ''}>
        {version ? `PostgreSQL ${version}` : 'No database'}
      </strong>
      <span>{counts}</span>
    </div>
  )
}

function getMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
