import type { Column } from '../model/schema'

export const HEADER_HEIGHT = 44
export const ROW_HEIGHT = 32

export type Side = 'left' | 'right'

interface TableBox {
  w: number
  columns: Column[]
}

/** A table is exactly as tall as its rows, so height is computed and never stored. */
export function getTableHeight(table: Pick<TableBox, 'columns'>) {
  return HEADER_HEIGHT + table.columns.length * ROW_HEIGHT
}

/** Turn a column id into a point on the table's edge, in the table's own coordinates. */
export function getColumnPoint(table: TableBox, columnId: string, side: Side) {
  const row = table.columns.findIndex((column) => column.id === columnId)
  if (row === -1) return null
  return {
    x: side === 'left' ? 0 : table.w,
    y: HEADER_HEIGHT + (row + 0.5) * ROW_HEIGHT,
  }
}

/** The reverse: find the column at a height inside the table. The header returns undefined. */
export function getColumnAtHeight(columns: Column[], y: number): Column | undefined {
  return columns[Math.floor((y - HEADER_HEIGHT) / ROW_HEIGHT)]
}
