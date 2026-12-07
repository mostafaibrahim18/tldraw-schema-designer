import {
  HTMLContainer,
  Rectangle2d,
  ShapeUtil,
  T,
  useEditor,
  useValue,
  type RecordProps,
  type TLResizeInfo,
  type TLShape,
} from 'tldraw'
import { canReference, type Column } from '../model/schema'
import { drawingFrom } from '../relationship/RelationshipTool'
import { getTableHeight, HEADER_HEIGHT, ROW_HEIGHT } from './columnPosition'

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
    path.roundRect(0, 0, shape.props.w, getTableHeight(shape.props), 8)
    return path
  }
}

function TableView({ shape }: { shape: TableShape }) {
  const editor = useEditor()

  // "Is this a foreign key?" isn't stored on the column. It's read from the bindings.
  const foreignKeyIds = useValue(
    'foreign key columns',
    () =>
      new Set(
        editor
          .getBindingsToShape(shape.id, 'column')
          .filter((binding) => binding.props.end === 'from')
          .map((binding) => binding.props.columnId)
      ),
    [editor, shape.id]
  )

  // While a relationship is being drawn, fade every column it can't connect to.
  const source = useValue('drawing from', () => drawingFrom.get(editor), [editor])
  const isFaded = (column: Column) =>
    source !== null &&
    !(source.tableId === shape.id && source.column.id === column.id) &&
    !canReference(source.column, column, shape.props.columns)

  return (
    <HTMLContainer className="table-shape">
      <div className="table-header" style={{ height: HEADER_HEIGHT }}>
        {shape.props.name}
      </div>
      {shape.props.columns.map((column) => (
        <div
          key={column.id}
          className={isFaded(column) ? 'table-row table-row-faded' : 'table-row'}
          style={{ height: ROW_HEIGHT }}
        >
          <span className="table-keys">
            {column.primaryKey && <b className="key-pk">PK</b>}
            {foreignKeyIds.has(column.id) && <b className="key-fk">FK</b>}
          </span>
          <span className="table-column-name">{column.name}</span>
          <span className="table-column-type">{column.type}</span>
        </div>
      ))}
    </HTMLContainer>
  )
}
