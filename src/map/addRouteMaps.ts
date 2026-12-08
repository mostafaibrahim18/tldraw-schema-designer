import { createShapeId, type Editor, type TLShapeId } from 'tldraw'
import { readSchema } from '../canvas/canvasToModel'

const GAP = 40

/** A table with two foreign keys to places, like where a flight leaves and lands, gets a map. */
export function addRouteMaps(editor: Editor) {
  const { tables, foreignKeys } = readSchema(editor)
  const isPlace = (id: string) => {
    const names = tables.find((table) => table.id === id)?.columns.map(({ name }) => name)
    return names?.includes('lat') && names.includes('lng')
  }

  for (const { id } of tables) {
    const ends = foreignKeys.filter(({ from, to }) => from.tableId === id && isPlace(to.tableId))
    if (ends.length !== 2) continue
    ends.sort((a, b) => getRow(a.from.columnId) - getRow(b.from.columnId))

    const mapId = createShapeId()
    const table = editor.getShapePageBounds(id as TLShapeId)!
    const schema = editor.getCurrentPageBounds()!
    const below = editor
      .getCurrentPageShapes()
      .filter(({ type, x }) => type === 'table' && x > table.maxX)
      .map(({ y }) => y)
    const x = below.length > 0 ? table.maxX + 90 : table.x
    const h = 285
    const w = Math.max(590, schema.maxX - x)
    const y = Math.min(...below, below.length > 0 ? Infinity : schema.minY) - GAP - h
    editor.createShape({ id: mapId, type: 'route-map', x, y, props: { w, h } })
    ends.forEach(({ from }, index) =>
      editor.createBinding({
        type: 'column',
        fromId: mapId,
        toId: id as TLShapeId,
        props: { columnId: from.columnId, end: index === 0 ? 'from' : 'to' },
      })
    )

    function getRow(columnId: string) {
      return tables.find((table) => table.id === id)!.columns.findIndex((column) => column.id === columnId)
    }
  }
}
