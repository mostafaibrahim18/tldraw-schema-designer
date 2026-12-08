import type { Row } from './database'

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })

export function formatValue(value: unknown) {
  if (value === null || value === undefined) return 'null'
  if (value instanceof Date) return `${DATE.format(value)}, ${TIME.format(value)}`
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** Text that keeps repeating, like a status, gets a coloured label. Returns its place in the list. */
export function getLabelIndex(rows: Row[], name: string) {
  if (rows.length < 20) return null
  const options = new Set<unknown>()
  for (const row of rows) {
    if (typeof row[name] !== 'string') return null
    options.add(row[name])
    if (options.size > 5) return null
  }
  return (value: unknown) => [...options].indexOf(value)
}
