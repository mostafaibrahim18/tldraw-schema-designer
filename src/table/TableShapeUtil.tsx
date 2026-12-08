import {
  Rectangle2d,
  ShapeUtil,
  T,
  type RecordProps,
  type TLResizeInfo,
  type TLShape,
} from 'tldraw'
import type { Column } from '../model/schema'
import { getTableHeight } from './columnPosition'
import { TableView } from './TableView'

const TABLE_TYPE = 'table'
const MIN_WIDTH = 180

declare module 'tldraw' {
  export interface TLGlobalShapePropsMap {
    [TABLE_TYPE]: { w: number; name: string; columns: Column[] }
  }
}

export type TableShape = TLShape<typeof TABLE_TYPE>

export class TableShapeUtil extends ShapeUtil<TableShape> {
  static override type = TABLE_TYPE
  static override props: RecordProps<TableShape> = {
    w: T.positiveNumber,
    name: T.string,
    columns: T.arrayOf(
      T.object({
        id: T.string,
        name: T.string,
        type: T.string,
        primaryKey: T.boolean,
        notNull: T.boolean,
        unique: T.boolean,
      })
    ),
  }

  getDefaultProps(): TableShape['props'] {
    return { w: 240, name: 'new_table', columns: [] }
  }

  override hideRotateHandle() {
    return true
  }

  getGeometry(shape: TableShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: getTableHeight(shape.props),
      isFilled: true,
    })
  }

  // Only the width can change. The height always follows the number of columns.
  override onResize(_shape: TableShape, info: TLResizeInfo<TableShape>) {
    const { initialShape, scaleX, handle } = info
    const w = Math.max(MIN_WIDTH, initialShape.props.w * scaleX)
    const shift = handle.includes('left') ? initialShape.props.w - w : 0
    return { x: initialShape.x + shift, y: initialShape.y, props: { w } }
  }

  component(shape: TableShape) {
    return <TableView shape={shape} />
  }

  getIndicatorPath(shape: TableShape) {
    const path = new Path2D()
    path.roundRect(0, 0, shape.props.w, getTableHeight(shape.props), 10)
    return path
  }
}
