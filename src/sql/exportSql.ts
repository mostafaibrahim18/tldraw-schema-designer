import type { Column, ColumnRef, Schema, Table } from '../model/schema'

/** Write the model as PostgreSQL. Foreign keys go last, so the order of the tables never matters. */
export function exportSql({ tables, foreignKeys }: Schema) {
  checkSchemaNames(tables)

  const addForeignKeys = foreignKeys.map(({ from, to }) => {
    const [source, target] = [getNames(from), getNames(to)]
    return [
      `ALTER TABLE ${source.table}`,
      `  ADD FOREIGN KEY (${source.column}) REFERENCES ${target.table} (${target.column});`,
    ].join('\n')
  })

  return [...tables.map(getTableSql), ...addForeignKeys].join('\n\n') + '\n'

  function getNames({ tableId, columnId }: ColumnRef) {
    const table = tables.find(({ id }) => id === tableId)!
    const column = table.columns.find(({ id }) => id === columnId)!
    return { table: quoteTable(table.name), column: quote(column.name) }
  }
}

export function getTableSql({ name, columns }: Table) {
  const primaryKeys = columns.filter((column) => column.primaryKey)
  const lines = columns.map((column) => `  ${getColumnSql(column, primaryKeys.length === 1)}`)
  if (primaryKeys.length > 1) {
    lines.push(`  PRIMARY KEY (${primaryKeys.map(({ name }) => quote(name)).join(', ')})`)
  }
  return `CREATE TABLE ${quoteTable(name)} (\n${lines.join(',\n')}\n);`
}

export function getColumnSql(column: Column, inlinePrimaryKey: boolean) {
  const parts = [quote(column.name), column.type]
  if (column.primaryKey && inlinePrimaryKey) parts.push('PRIMARY KEY')
  else if (column.notNull && !column.primaryKey) parts.push('NOT NULL')
  if (column.unique) parts.push('UNIQUE')
  return parts.join(' ')
}

/** Catch empty and duplicate names here, with a clearer message than the database would give. */
export function checkSchemaNames(tables: Table[]) {
  checkNames('tables', tables)
  for (const table of tables) checkNames(`columns in ${table.name}`, table.columns)
}

function checkNames(label: string, items: { name: string }[]) {
  const seen = new Set<string>()
  for (const { name } of items) {
    if (!name.trim()) throw new Error(`One of the ${label} has no name`)
    if (seen.has(name)) throw new Error(`Two ${label} are called "${name}"`)
    seen.add(name)
  }
}

/** "billing.invoices" is a schema and a table, so each part is quoted on its own. */
export function quoteTable(name: string) {
  return name.split('.').map(quote).join('.')
}

/** Only quote names that need it: capitals, spaces, or words that mean something in SQL. */
export function quote(name: string) {
  const isPlain = /^[a-z_][a-z0-9_]*$/.test(name) && !RESERVED_WORDS.has(name)
  return isPlain ? name : `"${name.replaceAll('"', '""')}"`
}

const RESERVED_WORDS = new Set(
  `all analyse analyze and any array as asc asymmetric authorization binary both case cast check
  collate collation column concurrently constraint create cross current_catalog current_date
  current_role current_schema current_time current_timestamp current_user default deferrable desc
  distinct do else end except false fetch for foreign freeze from full grant group having ilike in
  initially inner intersect into is isnull join lateral leading left like limit localtime
  localtimestamp natural not notnull null offset on only or order outer overlaps placing primary
  references returning right select session_user similar some symmetric system_user table
  tablesample then to trailing true union unique user using variadic verbose when where window
  with`.split(/\s+/)
)
