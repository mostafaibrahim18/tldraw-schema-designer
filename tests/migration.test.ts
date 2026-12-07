import { PGlite } from '@electric-sql/pglite'
import { createShapeId, type Editor } from 'tldraw'
import { beforeEach, expect, test } from 'vitest'
import { getBaseSchema, markAsApplied } from '../src/canvas/baseSchema'
import { readSchema } from '../src/canvas/canvasToModel'
import { drawSchema } from '../src/canvas/modelToCanvas'
import type { Column } from '../src/model/schema'
import { createMigration } from '../src/sql/createMigration'
import { importSql } from '../src/sql/importSql'
import billingSql from '../src/sql/samples/billing.sql?raw'
import { createEditor, getTable } from './helpers'

let editor: Editor

beforeEach(async () => {
  editor = createEditor()
  drawSchema(editor, (await importSql(billingSql)).schema)
})

const getMigration = () => createMigration(getBaseSchema(editor)!, readSchema(editor))

function editColumns(tableName: string, edit: (columns: Column[]) => Column[]) {
  const { id, props } = getTable(editor, tableName)
  editor.updateShape({ id, type: 'table', props: { columns: edit(props.columns) } })
}

const rename = (from: string, to: string) => (columns: Column[]) =>
  columns.map((column) => (column.name === from ? { ...column, name: to } : column))

const remove = (name: string) => (columns: Column[]) =>
  columns.filter((column) => column.name !== name)

const add = (name: string) => (columns: Column[]) => [
  ...columns,
  { id: name, name, type: 'bigint', primaryKey: false, notNull: false, unique: false },
]

function connect(fromTable: string, fromColumn: string, toTable: string, toColumn: string) {
  const line = createShapeId()
  editor.createShape({ id: line, type: 'relationship' })
  for (const [end, table, name] of [
    ['from', getTable(editor, fromTable), fromColumn],
    ['to', getTable(editor, toTable), toColumn],
  ] as const) {
    const columnId = table.props.columns.find((column) => column.name === name)!.id
    editor.createBinding({ type: 'column', fromId: line, toId: table.id, props: { columnId, end } })
  }
}

test('moving tables and reordering columns is not a change', () => {
  editor.updateShape({ id: getTable(editor, 'users').id, type: 'table', x: 999 })
  editColumns('users', (columns) => [...columns].reverse())
  expect(getMigration()).toEqual({ sql: '', warnings: [] })
})

test('a rename is a rename, and the data is still there afterwards', async () => {
  const db = new PGlite()
  await db.exec(billingSql)
  await db.exec(`INSERT INTO users VALUES (1, 'ada@example.com', 'Ada', now())`)

  editColumns('users', rename('email', 'work_email'))
  editColumns('plans', add('created_by'))
  connect('plans', 'created_by', 'users', 'id')

  const { sql, warnings } = getMigration()
  expect(warnings).toEqual([])
  expect(sql).toBe(`BEGIN;
ALTER TABLE users RENAME COLUMN email TO work_email;
ALTER TABLE plans ADD COLUMN created_by bigint;
ALTER TABLE plans ADD FOREIGN KEY (created_by)
  REFERENCES users (id);
COMMIT;
`)

  await db.exec(sql)
  const { rows } = await db.query('SELECT work_email FROM users')
  expect(rows).toEqual([{ work_email: 'ada@example.com' }])
}, 30_000)

test('a migration leaves alone what the canvas does not show', async () => {
  const db = new PGlite()
  const sql = `
    CREATE TABLE users (id int PRIMARY KEY, plan text DEFAULT 'free' CHECK (plan <> ''));
    CREATE TABLE posts (id int PRIMARY KEY, author int REFERENCES users ON DELETE CASCADE);
    CREATE INDEX by_plan ON users (plan);
  `
  await db.exec(sql)
  drawSchema(editor, (await importSql(sql)).schema)
  editColumns('users', rename('plan', 'tier'))
  await db.exec(getMigration().sql)

  await db.exec('INSERT INTO users (id) VALUES (1); INSERT INTO posts VALUES (1, 1);')
  expect((await db.query('SELECT tier FROM users')).rows).toEqual([{ tier: 'free' }])
  expect((await db.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'by_plan'`)).rows).toHaveLength(1)
  await db.exec('DELETE FROM users')
  expect((await db.query('SELECT * FROM posts')).rows).toEqual([])
}, 30_000)

test('a long list of edits, made over two migrations, runs in Postgres', async () => {
  const db = new PGlite()
  await db.exec(billingSql)

  // Swap two names, retype a column, and drop things other tables point at.
  editColumns('users', (columns) => rename('tmp', 'email')(rename('email', 'name')(rename('name', 'tmp')(columns))))
  editColumns('invoices', (columns) =>
    columns.map((column) => (column.name === 'amount' ? { ...column, type: 'bigint' } : column))
  )
  editColumns('memberships', remove('invited_by'))
  editor.deleteShape(getTable(editor, 'plans').id)
  editor.updateShape({ id: getTable(editor, 'organizations').id, type: 'table', props: { name: 'teams' } })

  const first = getMigration()
  expect(first.warnings).toEqual([
    'Deletes table plans and its data',
    'Deletes column memberships.invited_by and its data',
  ])
  await db.exec(first.sql)
  markAsApplied(editor)
  expect(getMigration().sql).toBe('')

  // The table is called teams now, but its constraint still has the old name.
  const owner = getTable(editor, 'teams')
  const [line] = editor
    .getBindingsToShape(owner.id, 'column')
    .filter(({ props }) => props.end === 'from')
  editor.deleteShape(line.fromId)
  const second = getMigration()
  expect(second.sql).toContain('ALTER TABLE teams DROP CONSTRAINT organizations_owner_id_fkey;')
  await db.exec(second.sql)

  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM pg_constraint WHERE contype = 'f'`
  )
  expect(rows[0].count).toBe(readSchema(editor).foreignKeys.length)
}, 30_000)

test('undo also undoes the migration', () => {
  editor.markHistoryStoppingPoint()
  editColumns('users', rename('email', 'work_email'))
  expect(getMigration().sql).not.toBe('')
  editor.undo()
  expect(getMigration().sql).toBe('')
})
