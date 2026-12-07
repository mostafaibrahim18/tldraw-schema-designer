import type { Column, ColumnRef, ForeignKey, Schema } from '../model/schema'
import { checkSchemaNames, getColumnSql, getTableSql, quote, quoteTable } from './exportSql'

export interface Migration {
  /** Empty when nothing changed. */
  sql: string
  /** Changes that delete data, so nobody runs one by accident. */
  warnings: string[]
}

/**
 * Compare two versions of a schema and write the SQL that turns one into the other.
 * Tables and columns are matched by id, so a new name is a rename, not a delete and an add.
 */
export function createMigration(before: Schema, after: Schema): Migration {
  checkSchemaNames(after.tables)

  const statements: string[] = []
  const warnings: string[] = []

  // 1. Drop foreign keys. Dropping the column they're on does it for us, if their target stays.
  for (const key of before.foreignKeys) {
    if (hasForeignKey(after, key)) continue
    if (!findColumn(after, key.from) && findColumn(after, key.to)) continue
    const table = quoteTable(findTable(before, key.from.tableId)!.name)
    statements.push(`ALTER TABLE ${table} DROP CONSTRAINT ${quote(key.name!)};`)
  }

  // 2. Drop tables, then rename the ones that stay.
  for (const { id, name } of before.tables) {
    if (findTable(after, id)) continue
    statements.push(`DROP TABLE ${quoteTable(name)};`)
    warnings.push(`Deletes table ${name} and its data`)
  }
  for (const [from, to] of getRenames(before.tables, after.tables)) {
    const [schema, newName] = splitName(to)
    if (splitName(from)[0] !== schema) {
      throw new Error(`Moving ${from} to another schema isn't supported`)
    }
    statements.push(`ALTER TABLE ${quoteTable(from)} RENAME TO ${quote(newName)};`)
  }

  // 3. Change columns. Deletes come first, so their names are free to be used again.
  for (const { id, name, columns } of after.tables) {
    const old = findTable(before, id)
    if (!old) continue
    const alter = `ALTER TABLE ${quoteTable(name)}`
    const dropped = old.columns.filter((column) => !hasId(columns, column.id))

    for (const column of dropped) {
      statements.push(`${alter} DROP COLUMN ${quote(column.name)};`)
      warnings.push(`Deletes column ${name}.${column.name} and its data`)
    }
    for (const [from, to] of getRenames(old.columns, columns)) {
      statements.push(`${alter} RENAME COLUMN ${quote(from)} TO ${quote(to)};`)
    }
    for (const column of columns) {
      const previous = old.columns.find(({ id }) => id === column.id)
      if (!previous) {
        statements.push(`${alter} ADD COLUMN ${getColumnSql(column, true)};`)
      } else if (getStoredType(previous) !== getStoredType(column)) {
        const [target, type] = [quote(column.name), getStoredType(column)]
        statements.push(`${alter} ALTER COLUMN ${target} TYPE ${type} USING ${target}::${type};`)
      }
    }

    // Dropping part of a primary key drops all of it, so put back what's left.
    const primaryKeys = columns.filter((column) => column.primaryKey)
    if (dropped.some((column) => column.primaryKey) && primaryKeys.length > 0) {
      const names = primaryKeys.map((column) => quote(column.name)).join(', ')
      statements.push(`${alter} ADD PRIMARY KEY (${names});`)
    }
  }

  // 4. Add tables, then foreign keys, once everything they point at exists.
  for (const table of after.tables) {
    if (!findTable(before, table.id)) statements.push(getTableSql(table))
  }
  for (const key of after.foreignKeys) {
    if (hasForeignKey(before, key)) continue
    const [source, target] = [key.from, key.to].map((ref) => ({
      table: quoteTable(findTable(after, ref.tableId)!.name),
      column: quote(findColumn(after, ref)!.name),
    }))
    statements.push(
      `ALTER TABLE ${source.table} ADD FOREIGN KEY (${source.column})\n` +
        `  REFERENCES ${target.table} (${target.column});`
    )
  }

  // One transaction: either every change is made, or none of them are.
  const sql = statements.length > 0 ? ['BEGIN;', ...statements, 'COMMIT;'].join('\n') + '\n' : ''
  return { sql, warnings }
}

/** Pairs of [old name, new name], ordered so that a name is always free before it's taken. */
function getRenames(before: Named[], after: Named[]) {
  const aside: [string, string][] = []
  const direct: [string, string][] = []
  const final: [string, string][] = []

  for (const { id, name } of before) {
    const newName = after.find((item) => item.id === id)?.name
    if (newName === undefined || newName === name) continue

    // If something else still has the new name, as in a swap, wait under a temporary one.
    if (before.some((item) => item.name === newName && hasId(after, item.id))) {
      aside.push([name, `${newName}__new`])
      final.push([`${newName}__new`, newName])
    } else {
      direct.push([name, newName])
    }
  }
  return [...aside, ...direct, ...final]
}

interface Named {
  id: string
  name: string
}

/** serial is shorthand for an integer with a default, so you can't change a column to it. */
function getStoredType({ type }: Column) {
  return type.trim().replace(/^(small|big)?serial$/i, (_match, size = '') => {
    return size ? `${size.toLowerCase()}int` : 'integer'
  })
}

function splitName(name: string): [schema: string, table: string] {
  const parts = name.split('.')
  return [parts.slice(0, -1).join('.'), parts.at(-1)!]
}

function hasId(items: Named[], id: string) {
  return items.some((item) => item.id === id)
}

function findTable(schema: Schema, tableId: string) {
  return schema.tables.find(({ id }) => id === tableId)
}

function findColumn(schema: Schema, { tableId, columnId }: ColumnRef) {
  return findTable(schema, tableId)?.columns.find(({ id }) => id === columnId)
}

function hasForeignKey(schema: Schema, { from, to }: ForeignKey) {
  const isSame = (a: ColumnRef, b: ColumnRef) =>
    a.tableId === b.tableId && a.columnId === b.columnId
  return schema.foreignKeys.some((key) => isSame(key.from, from) && isSame(key.to, to))
}
