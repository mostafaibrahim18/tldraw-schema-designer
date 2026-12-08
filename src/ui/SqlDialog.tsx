import { useEffect, useRef, type ReactNode } from 'react'
import { SqlCode } from './SqlCode'

interface SqlDialogProps {
  title: string
  sql: string
  /** Leave this out to make the SQL read-only. */
  onChange?(sql: string): void
  onClose(): void
  error?: string
  children: ReactNode
}

export function SqlDialog({ title, sql, onChange, onClose, error, children }: SqlDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const codeRef = useRef<HTMLPreElement>(null)
  useEffect(() => dialogRef.current?.showModal(), [])

  return (
    <dialog ref={dialogRef} className="dialog" aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {/* The textarea's own text is see-through. The coloured copy sits behind it and scrolls along. */}
      <div className="sql-editor">
        <pre ref={codeRef} aria-hidden>
          <SqlCode sql={sql + '\n'} />
        </pre>
        <textarea
          aria-label="SQL"
          value={sql}
          readOnly={!onChange}
          onChange={(event) => onChange?.(event.target.value)}
          onScroll={({ currentTarget: { scrollLeft, scrollTop } }) =>
            codeRef.current?.scrollTo(scrollLeft, scrollTop)
          }
          spellCheck={false}
        />
      </div>
      {error && <p className="error">{error}</p>}
      <footer>
        <button onClick={onClose}>Cancel</button>
        {children}
      </footer>
    </dialog>
  )
}
