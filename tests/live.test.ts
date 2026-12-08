import type { Editor } from 'tldraw'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { getBaseSchema } from '../src/canvas/baseSchema'
import { readSchema } from '../src/canvas/canvasToModel'
import { drawSchema } from '../src/canvas/modelToCanvas'
import { applyMigration, connect, connection } from '../src/database/database'
import { followForeignKey, getRecord, isApplied, showRecord } from '../src/database/records'
import { addRouteMaps } from '../src/map/addRouteMaps'
import { createMigration } from '../src/sql/createMigration'
import { importSql } from '../src/sql/importSql'
import { createEditor, getTable } from './helpers'

const SQL = `
  CREATE TABLE airports (id int PRIMARY KEY, city text, lat real, lng real);
  CREATE TABLE planes (id int PRIMARY KEY, tail text);
  CREATE TABLE flights (
    id int PRIMARY KEY,
    departs_from int REFERENCES airports (id),
    arrives_at int REFERENCES airports (id),
    plane_id int
  );
  INSERT INTO airports VALUES (1, 'London', 51, 0), (2, 'Dubai', 25, 55), (3, 'Paris', 49, 2);
  INSERT INTO planes VALUES (7, 'SD-HUG');
  INSERT INTO flights VALUES (1, 1, 2, 7), (2, 3, 1, 7);
`
let editor: Editor

beforeEach(async () => {
  editor = createEditor()
  drawSchema(editor, (await importSql(SQL)).schema)
  addRouteMaps(editor)
  await connect(editor, SQL)
})

afterEach(() => connection.get(editor)?.db.close())

const getRow = (table: string) => getRecord(editor, getTable(editor, table).id)?.row
const getMigration = () => createMigration(getBaseSchema(editor)!, readSchema(editor)).sql
const getMaps = () => editor.getCurrentPageShapes().filter(({ type }) => type === 'route-map')

function getRef(table: string, column: string) {
  const { id, props } = getTable(editor, table)
  return { tableId: id, columnId: props.columns.find(({ name }) => name === column)!.id }
}

function rename(table: string, from: string, to: string) {
  const { id, props } = getTable(editor, table)
  const columns = props.columns.map((column) => (column.name === from ? { ...column, name: to } : column))
  editor.markHistoryStoppingPoint()
  editor.updateShape({ id, type: 'table', props: { columns } })
}

function drawLine(from: string, to: string) {
  const [line] = editor.createShape({ type: 'relationship' }).getCurrentPageShapes().slice(-1)
  const ends = { from: from.split('.'), to: to.split('.') }
  for (const end of ['from', 'to'] as const) {
    const { tableId, columnId } = getRef(ends[end][0], ends[end][1])
    editor.createBinding({ type: 'column', fromId: line.id, toId: tableId, props: { columnId, end } })
  }
}

test('two foreign keys to the same table lead to different rows', () => {
  showRecord(editor, getTable(editor, 'flights').id, 0)
  expect(getRow('airports')?.city).toBe('London')
  followForeignKey(editor, getRef('flights', 'arrives_at'))
  expect(getRow('airports')?.city).toBe('Dubai')
  expect(getRow('flights')?.id).toBe(1)
})

test('applying a rename keeps the data, and undo offers the way back', async () => {
  rename('airports', 'city', 'town')
  await applyMigration(editor, getMigration())
  expect(getMigration()).toBe('')
  expect(getRow('airports')?.town).toBe('London')

  editor.undo()
  expect(getMigration()).toContain('RENAME COLUMN town TO city')
})

test('a new foreign key runs in Postgres, and one that breaks the data is refused', async () => {
  drawLine('flights.plane_id', 'planes.id')
  await applyMigration(editor, getMigration())
  expect(getRow('planes')?.tail).toBe('SD-HUG')

  drawLine('planes.id', 'airports.id')
  await expect(applyMigration(editor, getMigration())).rejects.toThrow('violates foreign key')
  expect(getMigration()).toContain('ADD FOREIGN KEY')
})

test('deleting a column takes its line, but the map stays', () => {
  expect(getMaps()).toHaveLength(1)
  const { id, props } = getTable(editor, 'flights')
  const columns = props.columns.filter(({ name }) => name !== 'departs_from')
  editor.updateShape({ id, type: 'table', props: { columns } })
  expect(readSchema(editor).foreignKeys).toHaveLength(1)
  expect(getMaps()).toHaveLength(1)
})

test('a foreign key on a copied table is not mistaken for the original', () => {
  const [key] = getBaseSchema(editor)!.foreignKeys
  expect(isApplied(editor, key)).toBe(true)
  expect(isApplied(editor, { ...key, from: { ...key.from, tableId: 'shape:copy' } })).toBe(false)
})

test('copied tables get their own names, and their migration runs', async () => {
  const before = getBaseSchema(editor)!
  editor.markHistoryStoppingPoint()
  editor.duplicateShapes([...editor.getCurrentPageShapeIds()])
  expect(readSchema(editor).tables.map(({ name }) => name)).toEqual(
    expect.arrayContaining(['airports', 'airports_2', 'flights', 'flights_2'])
  )
  expect(readSchema(editor).foreignKeys).toHaveLength(4)
  expect(getMigration()).not.toContain('DROP')
  expect(getMigration()).toContain('ALTER TABLE flights_2 ADD FOREIGN KEY')

  await applyMigration(editor, getMigration())
  expect(getMigration()).toBe('')
  expect(getRow('airports')?.city).toBe('London')

  editor.undo()
  expect(readSchema(editor).tables).toEqual(before.tables)
})
