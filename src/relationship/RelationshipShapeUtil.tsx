import {
  Box,
  CubicBezier2d,
  ShapeUtil,
  SVGContainer,
  useEditor,
  useValue,
  Vec,
  vecModelValidator,
  type Editor,
  type RecordProps,
  type TLShape,
  type TLShapeUtilCanBindOpts,
  type VecModel,
} from 'tldraw'
import { getColumnPoint, type Side } from '../table/columnPosition'
import { getRelationshipBindings, type ColumnBinding } from './ColumnBindingUtil'

const RELATIONSHIP_TYPE = 'relationship'
const MARKER = 12

declare module 'tldraw' {
  export interface TLGlobalShapePropsMap {
    // Only used for an end that isn't bound yet, while a new line is being drawn.
    [RELATIONSHIP_TYPE]: { from: VecModel; to: VecModel }
  }
}

export type RelationshipShape = TLShape<typeof RELATIONSHIP_TYPE>

export class RelationshipShapeUtil extends ShapeUtil<RelationshipShape> {
  static override type = RELATIONSHIP_TYPE
  static override props: RecordProps<RelationshipShape> = {
    from: vecModelValidator,
    to: vecModelValidator,
  }

  getDefaultProps(): RelationshipShape['props'] {
    return { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } }
  }

  // If canBind returns false, tldraw skips the binding without an error.
  override canBind({ bindingType }: TLShapeUtilCanBindOpts) {
    return bindingType === 'column'
  }
  override canResize() {
    return false
  }
  override canSnap() {
    return false
  }
  override hideResizeHandles() {
    return true
  }
  override hideRotateHandle() {
    return true
  }
  override hideSelectionBoundsBg() {
    return true
  }
  override hideSelectionBoundsFg() {
    return true
  }

  getGeometry(shape: RelationshipShape) {
    const { start, cp1, cp2, end } = getCurve(this.editor, shape)
    return new CubicBezier2d({ start, cp1, cp2, end })
  }

  component(shape: RelationshipShape) {
    return <RelationshipView shape={shape} />
  }

  getIndicatorPath(shape: RelationshipShape) {
    return new Path2D(getCurvePath(getCurve(this.editor, shape)))
  }
}

function RelationshipView({ shape }: { shape: RelationshipShape }) {
  const editor = useEditor()
  const curve = useValue('curve', () => getCurve(editor, shape), [editor, shape])
  const { start, end, startDir, endDir } = curve

  // Crow's foot on the foreign key side (many), a single bar on the referenced side (one).
  const foot = start.x + startDir * MARKER
  const bar = end.x + endDir * MARKER
  return (
    <SVGContainer className="relationship-shape">
      <path d={getCurvePath(curve)} />
      <path d={`M ${start.x} ${start.y - 6} L ${foot} ${start.y} L ${start.x} ${start.y + 6}`} />
      <path d={`M ${bar} ${end.y - 6} L ${bar} ${end.y + 6}`} />
    </SVGContainer>
  )
}

/** Work out the line from its two bindings. This runs again whenever either table changes. */
function getCurve(editor: Editor, shape: RelationshipShape) {
  const bindings = getRelationshipBindings(editor, shape.id)
  const toPage = editor.getShapePageTransform(shape)
  const toLocal = toPage.clone().invert()

  // While a line is being drawn, its loose end follows the pointer.
  const pointer = Box.FromPoints([toPage.applyToPoint(shape.props.to)])
  const sides = getSides(
    bindings.from && editor.getShapePageBounds(bindings.from.toId),
    bindings.to ? editor.getShapePageBounds(bindings.to.toId) : pointer
  )
  const fromPoint = getBoundPoint(editor, bindings.from, sides.from)
  const toPoint = getBoundPoint(editor, bindings.to, sides.to)
  const start = fromPoint ? toLocal.applyToPoint(fromPoint) : Vec.From(shape.props.from)
  const end = toPoint ? toLocal.applyToPoint(toPoint) : Vec.From(shape.props.to)

  const startDir = sides.from === 'right' ? 1 : -1
  const endDir = sides.to === 'right' ? 1 : -1
  const bend = Math.min(120, Math.max(40, Math.abs(end.x - start.x) / 2))

  return {
    start,
    end,
    startDir,
    endDir,
    cp1: new Vec(start.x + startDir * bend, start.y),
    cp2: new Vec(end.x + endDir * bend, end.y),
  }
}

/** Column id to page position: find the row, then apply the table's page transform. */
function getBoundPoint(editor: Editor, binding: ColumnBinding | undefined, side: Side) {
  const table = binding && editor.getShape(binding.toId)
  if (!table || !editor.isShapeOfType(table, 'table')) return null
  const point = getColumnPoint(table.props, binding.props.columnId, side)
  return point && editor.getShapePageTransform(table).applyToPoint(point)
}

/** Leave from the edges that face each other. Stacked or self-referencing tables use the right. */
function getSides(from?: Box, to?: Box): { from: Side; to: Side } {
  if (!from || !to || from.maxX < to.minX) return { from: 'right', to: 'left' }
  if (to.maxX < from.minX) return { from: 'left', to: 'right' }
  return { from: 'right', to: 'right' }
}

function getCurvePath({ start, cp1, cp2, end }: { start: Vec; cp1: Vec; cp2: Vec; end: Vec }) {
  return `M ${start.x} ${start.y} C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${end.x} ${end.y}`
}
