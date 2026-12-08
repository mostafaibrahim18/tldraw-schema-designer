import type { Editor } from 'tldraw'
import { beforeEach, expect, test } from 'vitest'
import { drawSchema } from '../src/canvas/modelToCanvas'
import { importSql } from '../src/sql/importSql'
import { getColumnPoint } from '../src/table/columnPosition'
import { createEditor, getTable } from './helpers'

let editor: Editor

beforeEach(async () => {
  editor = createEditor()
  const { schema } = await importSql(`
    CREATE TABLE users (id int PRIMARY KEY, email text);
    CREATE TABLE posts (id int PRIMARY KEY, author_id int REFERENCES users (id), title text);
  `)
  drawSchema(editor, schema)
})

const getLines = () => editor.getCurrentPageShapes().filter(({ type }) => type === 'relationship')

/** Where the line starts, and where the author_id row is, both in page space. */
function getEnds() {
  const [line] = getLines()
  const posts = getTable(editor, 'posts')
  const { id } = posts.props.columns.find(({ name }) => name === 'author_id')!
  const start = editor.getShapeGeometry(line).getVertices({ includeLabels: true, includeInternal: true })[0]
  return {
    line: editor.getShapePageTransform(line).applyToPoint(start).toJson(),
    row: editor.getShapePageTransform(posts).applyToPoint(getColumnPoint(posts.props, id, 'left')!).toJson(),
  }
}

test('the line follows its column when the table moves, resizes and reorders', () => {
  const posts = getTable(editor, 'posts')
  const before = getEnds()
  expect(before.line).toEqual(before.row)

  editor.updateShape({ id: posts.id, type: 'table', x: posts.x + 200, y: posts.y + 90 })
  editor.updateShape({ id: posts.id, type: 'table', props: { w: 400 } })
  editor.updateShape({
    id: posts.id,
    type: 'table',
    props: { columns: [...posts.props.columns].reverse() },
  })

  const after = getEnds()
  expect(after.line).toEqual(after.row)
  expect(after.line).not.toEqual(before.line)
})

test('renaming a column keeps its line', () => {
  const users = getTable(editor, 'users')
  const columns = users.props.columns.map((column) => ({ ...column, name: `${column.name}_new` }))
  editor.updateShape({ id: users.id, type: 'table', props: { columns } })
  expect(getLines()).toHaveLength(1)
})

test('deleting a column removes its line, and one undo brings both back', () => {
  const posts = getTable(editor, 'posts')
  const columns = posts.props.columns.filter(({ name }) => name !== 'author_id')
  editor.markHistoryStoppingPoint()
  editor.updateShape({ id: posts.id, type: 'table', props: { columns } })
  expect(getLines()).toHaveLength(0)

  editor.undo()
  expect(getTable(editor, 'posts').props.columns).toHaveLength(3)
  expect(getLines()).toHaveLength(1)
  expect(editor.getBindingsFromShape(getLines()[0], 'column')).toHaveLength(2)
})

test('deleting a table removes its lines', () => {
  editor.deleteShape(getTable(editor, 'users').id)
  expect(getLines()).toHaveLength(0)
})

test('a locked line still goes when its column or table does', () => {
  const lock = () => editor.updateShape({ id: getLines()[0].id, type: 'relationship', isLocked: true })
  lock()
  const { id, props } = getTable(editor, 'posts')
  const columns = props.columns.filter(({ name }) => name !== 'author_id')
  editor.markHistoryStoppingPoint()
  editor.updateShape({ id, type: 'table', props: { columns } })
  expect(getLines()).toHaveLength(0)

  editor.undo()
  expect(getLines()).toHaveLength(1)
  editor.deleteShape(getTable(editor, 'users').id)
  expect(getLines()).toHaveLength(0)
})

test('copies are never left half attached', () => {
  editor.duplicateShapes([getTable(editor, 'posts').id])
  expect(getLines()).toHaveLength(1)

  editor.duplicateShapes([getLines()[0].id])
  expect(getLines()).toHaveLength(1)

  editor.duplicateShapes([...editor.getCurrentPageShapeIds()])
  expect(getLines()).toHaveLength(2)
})
