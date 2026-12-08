import {
  Box,
  CubicBezier2d,
  Polyline2d,
  ShapeUtil,
  SVGContainer,
  useEditor,
  useValue,
  Vec,
  vecModelValidator,
  type Editor,
  type RecordProps,
  type TLShape,
  type TLShapeId,
  type TLShapeUtilCanBindOpts,
  type VecModel,
} from 'tldraw'
import { getConnectedValue, getEnds, isApplied } from '../database/records'
import { isUnique } from '../model/schema'
import { getColumnPoint, type Side } from '../table/columnPosition'
import { getRelationshipBindings, type ColumnBinding } from './ColumnBindingUtil'

const RELATIONSHIP_TYPE = 'relationship'
const MARKER = 12
// Lines leave a table straight and only curve after the marker, so the marker sits square on the line.
const STRAIGHT = 20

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
    const { start, bendStart, cp1, cp2, bendEnd, end } = getCurve(this.editor, shape)
    const curve = new CubicBezier2d({ start: bendStart, cp1, cp2, end: bendEnd })
    return new Polyline2d({ points: [start, ...curve.vertices, end] })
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
  const value = useValue('value', () => getConnectedValue(editor, shape.id), [editor, shape.id])
  // Drawn on the canvas, but not in the database yet.
  const isNew = useValue(
    'is new',
    () => {
      const ends = getEnds(editor, shape.id)
      return !ends || !isApplied(editor, ends)
    },
    [editor, shape.id]
  )
  const { start, end, startDir, endDir } = curve
  const state = isNew ? 'is-new' : value !== null ? 'is-live' : ''

  // A foreign key on a unique column is one-to-one, so its side gets a bar too.
  const isOne = useValue('is one', () => isOneToOne(editor, shape.id), [editor, shape.id])

  // Otherwise: a crow's foot on the foreign key side (many), a bar on the referenced side (one).
  const foot = start.x + startDir * MARKER
  const bar = end.x + endDir * MARKER
  return (
    <SVGContainer className={`relationship-shape ${state}`}>
      <path className="relationship-line" d={getCurvePath(curve)} />
      {state === 'is-live' && (
        <g key={value}>
          <path className="relationship-pulse" pathLength={1} d={getCurvePath(curve)} />
          <circle
            className="relationship-dot"
            r={5}
            style={{ offsetPath: `path("${getCurvePath(curve)}")` }}
          />
        </g>
      )}
      <path
        d={
          isOne
            ? `M ${foot} ${start.y - 6} L ${foot} ${start.y + 6}`
            : `M ${start.x} ${start.y - 6} L ${foot} ${start.y} L ${start.x} ${start.y + 6}`
        }
      />
      <path d={`M ${bar} ${end.y - 6} L ${bar} ${end.y + 6}`} />
    </SVGContainer>
  )
}

function isOneToOne(editor: Editor, lineId: TLShapeId) {
  const { from } = getRelationshipBindings(editor, lineId)
  const table = from && editor.getShape(from.toId)
  if (!table || !editor.isShapeOfType(table, 'table')) return false
  const column = table.props.columns.find(({ id }) => id === from.props.columnId)
  return column !== undefined && isUnique(column, table.props.columns)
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
  const bendStart = new Vec(start.x + startDir * STRAIGHT, start.y)
  const bendEnd = new Vec(end.x + endDir * STRAIGHT, end.y)
  const bend = Math.min(120, Math.max(24, Math.abs(bendEnd.x - bendStart.x) / 2))

  return {
    start,
    end,
    startDir,
    endDir,
    bendStart,
    bendEnd,
    cp1: new Vec(bendStart.x + startDir * bend, start.y),
    cp2: new Vec(bendEnd.x + endDir * bend, end.y),
  }
}

/** Column id to page position: find the row, then apply the table's page transform. */
export function getBoundPoint(editor: Editor, binding: ColumnBinding | undefined, side: Side) {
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

function getCurvePath({ start, bendStart, cp1, cp2, bendEnd, end }: ReturnType<typeof getCurve>) {
  const points = [cp1, cp2, bendEnd].map(({ x, y }) => `${x} ${y}`).join(' ')
  return `M ${start.x} ${start.y} L ${bendStart.x} ${bendStart.y} C ${points} L ${end.x} ${end.y}`
}
