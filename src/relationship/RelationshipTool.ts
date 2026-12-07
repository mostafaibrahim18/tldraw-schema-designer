import { createShapeId, EditorAtom, StateNode, type TLShapeId } from 'tldraw'
import { canReference, type Column } from '../model/schema'
import { getColumnAtHeight } from '../table/columnPosition'
import { getRelationshipBindings } from './ColumnBindingUtil'

/** The column a new line is being drawn from, so tables can show where it's allowed to land. */
export const drawingFrom = new EditorAtom<Source | null>('drawing from', () => null)

interface Source {
  tableId: TLShapeId
  column: Column
}

/** Drag from a foreign key column to the column it references. */
export class RelationshipTool extends StateNode {
  static override id = 'relationship'

  private lineId: TLShapeId | null = null
  private mark = ''

  override onEnter() {
    this.editor.selectNone()
    this.editor.setCursor({ type: 'cross', rotation: 0 })
  }

  override onPointerDown() {
    const hit = this.getColumnUnderPointer()
    if (!hit) return

    this.mark = this.editor.markHistoryStoppingPoint('draw relationship')
    this.lineId = createShapeId()
    this.editor.createShape({
      id: this.lineId,
      type: 'relationship',
      parentId: this.editor.getCurrentPageId(),
      props: { to: this.editor.inputs.getCurrentPagePoint().toJson() },
    })
    this.editor.createBinding({
      type: 'column',
      fromId: this.lineId,
      toId: hit.table.id,
      props: { columnId: hit.column.id, end: 'from' },
    })
    drawingFrom.set(this.editor, { tableId: hit.table.id, column: hit.column })
  }

  override onPointerMove() {
    const source = drawingFrom.get(this.editor)
    if (!this.lineId || !source) return

    // Start each move with a loose end, then attach it if there's a valid column under the pointer.
    const bindings = this.editor.getBindingsFromShape(this.lineId, 'column')
    this.editor.deleteBindings(bindings.filter((binding) => binding.props.end === 'to'))
    this.editor.updateShape({
      id: this.lineId,
      type: 'relationship',
      props: { to: this.editor.inputs.getCurrentPagePoint().toJson() },
    })

    const hit = this.getColumnUnderPointer()
    if (!hit || (hit.table.id === source.tableId && hit.column.id === source.column.id)) return
    if (!canReference(source.column, hit.column, hit.table.props.columns)) return
    if (this.isAlreadyDrawn(source, hit.table.id, hit.column.id)) return
    this.editor.createBinding({
      type: 'column',
      fromId: this.lineId,
      toId: hit.table.id,
      props: { columnId: hit.column.id, end: 'to' },
    })
  }

  override onPointerUp() {
    if (!this.lineId) return
    if (this.editor.getBindingsFromShape(this.lineId, 'column').length === 2) {
      // Attached at both ends, so keep it. Moving every line to the back together keeps their
      // order, so the new foreign key comes last in the exported SQL.
      const lines = this.editor.getCurrentPageShapes().filter(({ type }) => type === 'relationship')
      this.editor.sendToBack(lines)
      this.lineId = null
    }
    this.editor.setCurrentTool('select')
  }

  override onCancel() {
    this.editor.setCurrentTool('select')
  }

  // Leaving the tool halfway through a drag throws the unfinished line away.
  override onExit() {
    if (this.lineId) this.editor.bailToMark(this.mark)
    this.lineId = null
    drawingFrom.set(this.editor, null)
  }

  private isAlreadyDrawn(source: Source, tableId: TLShapeId, columnId: string) {
    return this.editor.getBindingsToShape(source.tableId, 'column').some((binding) => {
      if (binding.props.end !== 'from' || binding.props.columnId !== source.column.id) return false
      const { to } = getRelationshipBindings(this.editor, binding.fromId)
      return to?.toId === tableId && to.props.columnId === columnId
    })
  }

  private getColumnUnderPointer() {
    const point = this.editor.inputs.getCurrentPagePoint()
    const table = this.editor.getShapeAtPoint(point, {
      hitInside: true,
      filter: (shape) => shape.type === 'table',
    })
    if (!table || !this.editor.isShapeOfType(table, 'table')) return null

    const { y } = this.editor.getPointInShapeSpace(table, point)
    const column = getColumnAtHeight(table.props.columns, y)
    return column ? { table, column } : null
  }
}
