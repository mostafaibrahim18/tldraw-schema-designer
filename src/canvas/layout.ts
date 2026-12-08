import dagre from '@dagrejs/dagre'
import type { Schema, Table } from '../model/schema'
import { getTableHeight } from '../table/columnPosition'

const GAP = 56
const MAX_STACKED = 2

interface Placement {
  x: number
  y: number
  w: number
}

/** Place tables left to right, so a referenced table sits to the left of the tables that use it. */
export function layoutSchema({ tables, foreignKeys }: Schema) {
  const placements = new Map<string, Placement>()
  const links = foreignKeys.filter(({ from, to }) => from.tableId !== to.tableId)
  const linkedIds = new Set(links.flatMap(({ from, to }) => [from.tableId, to.tableId]))
  const unlinked = tables.filter((table) => !linkedIds.has(table.id))
  if (unlinked.length <= MAX_STACKED) unlinked.forEach((table) => linkedIds.add(table.id))

  const graph = new dagre.graphlib.Graph()
  // A wide edgesep leaves room for lines that skip past a column of tables.
  graph.setGraph({ rankdir: 'LR', nodesep: GAP, edgesep: 100, ranksep: 90 })
  graph.setDefaultEdgeLabel(() => ({}))
  for (const table of tables) {
    if (linkedIds.has(table.id)) {
      graph.setNode(table.id, { width: getTableWidth(table), height: getTableHeight(table) })
    }
  }
  for (const { from, to } of links) graph.setEdge(to.tableId, from.tableId)
  dagre.layout(graph)

  // dagre returns centre points. tldraw positions shapes by their top-left corner.
  let bottom = 0
  for (const id of graph.nodes()) {
    const { x, y, width, height } = graph.node(id)
    placements.set(id, { x: x - width / 2, y: y - height / 2, w: width })
    bottom = Math.max(bottom, y + height / 2 + GAP * 2)
  }

  // One or two tables with no relationships can go in the first column. More than that would make it
  // too tall, so they go in rows underneath.
  const loose = tables.filter((table) => !linkedIds.has(table.id))
  const perRow = Math.ceil(Math.sqrt(loose.length))
  for (let i = 0; i < loose.length; i += perRow) {
    const row = loose.slice(i, i + perRow)
    let x = 0
    for (const table of row) {
      const w = getTableWidth(table)
      placements.set(table.id, { x, y: bottom, w })
      x += w + GAP
    }
    bottom += Math.max(...row.map(getTableHeight)) + GAP
  }

  return placements
}

/** A rough text measurement, good enough to stop long column names from being cut off. */
function getTableWidth({ name, columns }: Table) {
  const rows = columns.map((column) => 72 + column.name.length * 7.5 + column.type.length * 7)
  return Math.ceil(Math.min(420, Math.max(258, name.length * 9 + 130, ...rows)))
}
