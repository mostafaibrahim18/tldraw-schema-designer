import { PGlite } from '@electric-sql/pglite'
import { createShapeId } from 'tldraw'
import { expect, test } from 'vitest'
import { readSchema } from '../src/canvas/canvasToModel'
import { drawSchema } from '../src/canvas/modelToCanvas'
import { getForeignKeyProblems } from '../src/model/schema'
import { exportSql } from '../src/sql/exportSql'
import { importSql } from '../src/sql/importSql'
import billingSql from '../src/sql/samples/billing.sql?raw'
import chinookSql from '../src/sql/samples/chinook.sql?raw'
import { createEditor, describeSchema, getTable } from './helpers'

test('SQL -> canvas -> SQL keeps every table, column and foreign key', async () => {
  for (const [sql, tables, foreignKeys] of [
    [billingSql, 6, 7],
    [chinookSql, 11, 11],
  ] as const) {
    const editor = createEditor()
    const { schema } = await importSql(sql)
    drawSchema(editor, schema)

    const exported = exportSql(readSchema(editor))
    const { schema: reimported } = await importSql(exported)

    expect(schema.tables).toHaveLength(tables)
    expect(schema.foreignKeys).toHaveLength(foreignKeys)
    expect(describeSchema(reimported)).toEqual(describeSchema(schema))
  }
})

test('edits made on the canvas survive the round trip, and the SQL runs in Postgres', async () => {
  const editor = createEditor()
  drawSchema(editor, (await importSql(billingSql)).schema)

  // Remove a column that holds a foreign key.
  const memberships = getTable(editor, 'memberships')
  editor.updateShape({
    id: memberships.id,
    type: 'table',
    props: { columns: memberships.props.columns.filter(({ name }) => name !== 'invited_by') },
  })

  // Add a column and draw a relationship from it: invoices.paid_by -> users.id.
  const invoices = getTable(editor, 'invoices')
  const users = getTable(editor, 'users')
  const paidBy = { ...invoices.props.columns[1], id: 'paid_by', name: 'paid_by' }
  const line = createShapeId()
  editor.updateShape({
    id: invoices.id,
    type: 'table',
    props: { columns: [...invoices.props.columns, paidBy] },
  })
  editor.createShape({ id: line, type: 'relationship' })
  editor.createBindings([
    { type: 'column', fromId: line, toId: invoices.id, props: { columnId: paidBy.id, end: 'from' } },
    { type: 'column', fromId: line, toId: users.id, props: { columnId: users.props.columns[0].id, end: 'to' } },
  ])

  const onCanvas = describeSchema(readSchema(editor))
  expect(onCanvas.foreignKeys).toContain('invoices.paid_by -> users.id')
  expect(onCanvas.foreignKeys).not.toContain('memberships.invited_by -> users.id')

  const exported = exportSql(readSchema(editor))
  expect(describeSchema((await importSql(exported)).schema)).toEqual(onCanvas)

  // PGlite is PostgreSQL compiled to WebAssembly, so this is the real database accepting the file.
  const db = new PGlite()
  await db.exec(exported)
  const { rows } = await db.query(`SELECT conname FROM pg_constraint WHERE contype = 'f'`)
  expect(rows).toHaveLength(7)
}, 30_000)

test('names that need quotes are quoted', async () => {
  const sql = `
    CREATE TABLE "order" (id int PRIMARY KEY, "Total Price" numeric(10, 2), "select" text);
    CREATE TABLE line (order_id int REFERENCES "order", sku text, PRIMARY KEY (order_id, sku));
  `
  const { schema } = await importSql(sql)
  const exported = exportSql(schema)
  expect(describeSchema((await importSql(exported)).schema)).toEqual(describeSchema(schema))
  await new PGlite().exec(exported)
}, 30_000)

test('time zones are kept, and composite foreign keys are reported', async () => {
  const { schema, warnings } = await importSql(`
    CREATE TABLE a (x int, y timestamp(3) with time zone, PRIMARY KEY (x, y));
    CREATE TABLE b (x int, y timestamptz, FOREIGN KEY (x, y) REFERENCES a (x, y));
  `)
  expect(schema.tables[0].columns[1].type).toBe('timestamptz(3)')
  expect(schema.foreignKeys).toHaveLength(0)
  expect(warnings).toEqual(["b (x, y) → a: composite foreign keys aren't supported"])
})

test('two tables with the same name are refused', async () => {
  const { schema } = await importSql('CREATE TABLE a (id int);')
  expect(() => exportSql({ tables: [...schema.tables, ...schema.tables], foreignKeys: [] })).toThrow(
    'Two tables are called "a"'
  )
})

test('a foreign key that Postgres would reject is reported', async () => {
  const { schema } = await importSql(billingSql)
  expect(getForeignKeyProblems(schema)).toEqual([])

  const plans = schema.tables.find(({ name }) => name === 'plans')!
  plans.columns[0].type = 'text'
  expect(getForeignKeyProblems(schema)).toEqual([
    "subscriptions.plan_id → plans.id: bigint can't reference text",
  ])
})
