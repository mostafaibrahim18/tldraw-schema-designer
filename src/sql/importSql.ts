import type { Constraint, Node, RangeVar, TypeName } from '@pgsql/types'
import {
  getDefaultConstraintName,
  type Column,
  type ColumnRef,
  type Schema,
  type Table,
} from '../model/schema'

export interface ImportResult {
  schema: Schema
  /** Foreign keys we couldn't draw, with the reason. */
  warnings: string[]
}

/** Parse PostgreSQL DDL into the plain model, using Postgres's own parser compiled to WebAssembly. */
export async function importSql(sql: string): Promise<ImportResult> {
  const statements = await parseStatements(sql)
  const tables: Table[] = []
  const constraints: { table: Table; constraint: Constraint; column?: string }[] = []

  // Ids are handed out once, here. From now on a name can change, but its id can't.
  let nextId = 1

  for (const statement of statements) {
    if ('CreateStmt' in statement) {
      const { relation, tableElts = [] } = statement.CreateStmt
      const table: Table = { id: `t${nextId++}`, name: getTableName(relation), columns: [] }
      tables.push(table)

      for (const element of tableElts) {
        if ('ColumnDef' in element) {
          const { colname = '', typeName, constraints: inline = [] } = element.ColumnDef
          table.columns.push({
            id: `c${nextId++}`,
            name: colname,
            type: getTypeName(typeName),
            primaryKey: false,
            notNull: false,
            unique: false,
          })
          for (const node of inline) {
            if ('Constraint' in node) {
              constraints.push({ table, constraint: node.Constraint, column: colname })
            }
          }
        } else if ('Constraint' in element) {
          constraints.push({ table, constraint: element.Constraint })
        }
      }
    } else if ('AlterTableStmt' in statement) {
      const name = getTableName(statement.AlterTableStmt.relation)
      const table = tables.find((table) => table.name === name)
      for (const node of statement.AlterTableStmt.cmds ?? []) {
        const added = 'AlterTableCmd' in node ? node.AlterTableCmd.def : undefined
        if (table && added && 'Constraint' in added) {
          constraints.push({ table, constraint: added.Constraint })
        }
      }
    }
  }

  // Constraints come second, because a foreign key can point at a table defined further down.
  // Foreign keys go last, because "REFERENCES users" needs to know the primary key of users.
  const isForeign = ({ constraint }: (typeof constraints)[number]) =>
    Number(constraint.contype === 'CONSTR_FOREIGN')
  constraints.sort((a, b) => isForeign(a) - isForeign(b))

  const schema: Schema = { tables, foreignKeys: [] }
  const warnings: string[] = []

  for (const { table, constraint, column } of constraints) {
    const keys = column ? [column] : getStrings(constraint.keys)
    const columns = table.columns.filter(({ name }) => keys.includes(name))

    switch (constraint.contype) {
      case 'CONSTR_PRIMARY':
        // A primary key is always NOT NULL, whether or not the SQL says so.
        for (const key of columns) key.primaryKey = key.notNull = true
        break
      case 'CONSTR_NOTNULL':
        for (const key of columns) key.notNull = true
        break
      case 'CONSTR_UNIQUE':
        // UNIQUE (a, b) doesn't make either column unique on its own.
        if (columns.length === 1) columns[0].unique = true
        break
      case 'CONSTR_FOREIGN': {
        const fromNames = column ? [column] : getStrings(constraint.fk_attrs)
        const targetName = getTableName(constraint.pktable)
        const label = `${table.name} (${fromNames.join(', ')}) → ${targetName}`

        if (fromNames.length > 1) {
          warnings.push(`${label}: composite foreign keys aren't supported`)
          break
        }
        const target = tables.find(({ name }) => name === targetName)
        const from = getRef(table, fromNames[0])
        const to = getRef(target, getStrings(constraint.pk_attrs)[0])
        const name = constraint.conname ?? getDefaultConstraintName(table.name, fromNames[0])
        if (from && to) schema.foreignKeys.push({ from, to, name })
        else warnings.push(`${label}: table or column not found`)
      }
    }
  }

  return { schema, warnings }

  function getRef(table: Table | undefined, name: string | undefined): ColumnRef | null {
    // "REFERENCES users" with no column means the primary key of users.
    const isMatch = (column: Column) => (name ? column.name === name : column.primaryKey)
    const column = table?.columns.find(isMatch)
    return table && column ? { tableId: table.id, columnId: column.id } : null
  }
}

async function parseStatements(sql: string): Promise<Node[]> {
  // The parser only loads the first time someone imports. Its .wasm file is served from public/.
  const { parse } = await import('libpg-query')

  // Dump files can contain psql commands like "\connect", which aren't SQL.
  const source = sql.replace(/^\\.*$/gm, '')
  if (!source.trim()) return []

  try {
    const { stmts = [] } = await parse(source)
    return stmts.flatMap(({ stmt }) => (stmt ? [stmt] : []))
  } catch (error) {
    const { message, sqlDetails } = error as Error & { sqlDetails?: { cursorPosition: number } }
    if (!sqlDetails) throw error
    const line = source.slice(0, sqlDetails.cursorPosition).split('\n').length
    throw new Error(`Line ${line}: ${message}`)
  }
}

function getTableName(relation?: RangeVar) {
  const { schemaname, relname = '' } = relation ?? {}
  return schemaname && schemaname !== 'public' ? `${schemaname}.${relname}` : relname
}

function getStrings(nodes: Node[] = []) {
  return nodes.flatMap((node) => ('String' in node ? [node.String.sval ?? ''] : []))
}

// Postgres reports its internal type names. These are the ones people write.
const FRIENDLY_TYPES: Record<string, string> = {
  int2: 'smallint',
  int4: 'integer',
  int8: 'bigint',
  float4: 'real',
  float8: 'double precision',
  bool: 'boolean',
  bpchar: 'char',
}

function getTypeName(type?: TypeName) {
  const names = getStrings(type?.names)
  const isBuiltIn = names[0] === 'pg_catalog'
  const name = isBuiltIn ? (FRIENDLY_TYPES[names[1]] ?? names[1]) : names.join('.')

  // Turns numeric plus [10, 2] into numeric(10,2). Interval encodes its fields differently.
  const modifiers = name === 'interval' ? [] : (type?.typmods ?? []).map(getModifier)
  const size = modifiers.length > 0 ? `(${modifiers.join(',')})` : ''
  return name + size + '[]'.repeat(type?.arrayBounds?.length ?? 0)
}

function getModifier(node: Node) {
  if ('A_Const' in node) return node.A_Const.sval?.sval ?? node.A_Const.ival?.ival ?? 0
  if ('ColumnRef' in node) return getStrings(node.ColumnRef.fields).join('.')
  return ''
}
