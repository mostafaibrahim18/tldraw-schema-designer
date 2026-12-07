import { useState } from 'react'
import { useValue, type Editor } from 'tldraw'
import { getBaseSchema, markAsApplied } from '../canvas/baseSchema'
import { readSchema } from '../canvas/canvasToModel'
import { createMigration, type Migration } from '../sql/createMigration'
import { Warnings } from './Warnings'

/** The SQL for everything you've changed since the last draw. It updates while you edit. */
export function MigrationPanel({ editor }: { editor: Editor }) {
  const [copiedSql, setCopiedSql] = useState('')

  // Everything read in here is tracked, so this runs again when a table or a line changes.
  const { sql, warnings, error } = useValue('migration', () => getMigration(editor), [editor])

  async function handleCopy() {
    await navigator.clipboard.writeText(sql)
    setCopiedSql(sql)
  }

  return (
    <section className="migration">
      <h2>Migration</h2>
      {sql ? (
        <pre tabIndex={0}>{sql}</pre>
      ) : (
        <p className={error ? 'sql-error' : 'migration-empty'}>
          {error || 'Edit the canvas and the SQL for your change appears here.'}
        </p>
      )}
      <Warnings title={warnings.length === 1 ? 'change deletes data' : 'changes delete data'} items={warnings} />
      {sql && (
        <div className="migration-actions">
          <button className="sql-link" onClick={handleCopy}>
            {copiedSql === sql ? 'Copied' : 'Copy'}
          </button>
          <button className="sql-link" onClick={() => markAsApplied(editor)}>
            Mark as applied
          </button>
        </div>
      )}
    </section>
  )
}

function getMigration(editor: Editor): Migration & { error?: string } {
  const base = getBaseSchema(editor)
  if (!base) return { sql: '', warnings: [] }
  try {
    return createMigration(base, readSchema(editor))
  } catch (error) {
    // For example, a column with no name yet because you're still typing it.
    return { sql: '', warnings: [], error: error instanceof Error ? error.message : String(error) }
  }
}
