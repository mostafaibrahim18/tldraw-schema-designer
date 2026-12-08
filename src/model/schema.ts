// The plain model that sits between SQL and the canvas. Nothing in here knows about tldraw.

export interface Column {
  /** Stays the same when the column is renamed or reordered. Relationships point at this. */
  id: string
  name: string
  type: string
  primaryKey: boolean
  notNull: boolean
  unique: boolean
}

export interface Table {
  id: string
  name: string
  columns: Column[]
}

export interface ColumnRef {
  tableId: string
  columnId: string
}

/** `from` is the column that holds the foreign key. `to` is the column it references. */
export interface ForeignKey {
  from: ColumnRef
  to: ColumnRef
  /** What the database calls this constraint. You need it to drop one. */
  name?: string
}

export interface Schema {
  tables: Table[]
  foreignKeys: ForeignKey[]
}

/** Postgres only lets a foreign key point at a key column of a compatible type. */
export function canReference(from: Column, target: Column, targetColumns: Column[]) {
  return isUnique(target, targetColumns) && getTypeFamily(from) === getTypeFamily(target)
}

/** One half of a two-column primary key isn't unique on its own. */
export function isUnique(column: Column, columns: Column[]) {
  return column.unique || (column.primaryKey && columns.filter((other) => other.primaryKey).length === 1)
}

/** Foreign keys that Postgres may reject, for example after a column's type was changed. */
export function getForeignKeyProblems({ tables, foreignKeys }: Schema) {
  return foreignKeys.flatMap(({ from, to }) => {
    const fromTable = tables.find(({ id }) => id === from.tableId)!
    const toTable = tables.find(({ id }) => id === to.tableId)!
    const source = fromTable.columns.find(({ id }) => id === from.columnId)!
    const target = toTable.columns.find(({ id }) => id === to.columnId)!
    if (canReference(source, target, toTable.columns)) return []

    const label = `${fromTable.name}.${source.name} → ${toTable.name}.${target.name}`
    return getTypeFamily(source) === getTypeFamily(target)
      ? [`${label}: ${target.name} isn't a primary key or unique`]
      : [`${label}: ${source.type} can't reference ${target.type}`]
  })
}

function getTypeFamily({ type }: Column) {
  const name = type.toLowerCase().replace(/\(.*\)/, '').trim()
  if (/^(small|big)?(int|integer|serial)$|^int[248]$/.test(name)) return 'integer'
  if (/^(text|varchar|character varying)$/.test(name)) return 'text'
  return name
}

export function getFreeName(base: string, taken: { name: string }[]) {
  let name = base
  for (let i = 2; taken.some((item) => item.name === name); i++) name = `${base}_${i}`
  return name
}

/** The name Postgres picks when a foreign key isn't given one, cut to its 63 character limit. */
export function getDefaultConstraintName(tableName: string, columnName: string) {
  let table = tableName.split('.').at(-1)!
  let column = columnName
  while (table.length + column.length > 63 - '__fkey'.length) {
    if (table.length > column.length) table = table.slice(0, -1)
    else column = column.slice(0, -1)
  }
  return `${table}_${column}_fkey`
}
