import { useState } from 'react'
import { useValue, type Editor } from 'tldraw'
import { getBaseSchema, markAsApplied } from '../canvas/baseSchema'
import { readSchema } from '../canvas/canvasToModel'
import { applyMigration, connection } from '../database/database'
import { createMigration, type Migration } from '../sql/createMigration'
import { SqlCode } from './SqlCode'
import { Warnings } from './Warnings'

/** The SQL for everything you've changed since the last time it was applied. Updates as you edit. */
export function ChangesPanel({ editor }: { editor: Editor }) {
  const [isApplying, setIsApplying] = useState(false)
  const [failed, setFailed] = useState({ sql: '', message: '' })

  // Everything read in here is tracked, so this runs again when a table or a line changes.
  const { sql, warnings, error } = useValue('migration', () => getMigration(editor), [editor])
  const isLive = useValue('is live', () => connection.get(editor) !== null, [editor])

  async function handleApply() {
    setIsApplying(true)
    try {
      await applyMigration(editor, sql)
    } catch (error) {
      setFailed({ sql, message: error instanceof Error ? error.message : String(error) })
    }
    setIsApplying(false)
  }

  if (!sql && !error) return null
  return (
    <section className="panel changes">
      <h2>Migration</h2>
      {sql ? (
        <pre tabIndex={0}>
          <SqlCode sql={sql.trimEnd()} />
        </pre>
      ) : (
        <p className="error">{error}</p>
      )}
      <Warnings title={warnings.length === 1 ? 'change deletes data' : 'changes delete data'} items={warnings} />
      {sql && failed.sql === sql && <p className="error">{failed.message}</p>}
      {sql && (
        <footer>
          <button onClick={() => navigator.clipboard.writeText(sql)}>Copy</button>
          {isLive ? (
            <button className="primary" disabled={isApplying} onClick={handleApply}>
              Apply to database
            </button>
          ) : (
            <button className="primary" onClick={() => markAsApplied(editor)}>
              Mark as applied
            </button>
          )}
        </footer>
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
