import type { Editor } from 'tldraw'

/**
 * Removing a column changes a table, it doesn't delete one, so no binding hook runs.
 * This side effect finds lines that point at a column that's gone and removes them.
 */
export function registerColumnCleanup(editor: Editor) {
  return editor.sideEffects.registerAfterChangeHandler('shape', (before, after) => {
    if (!editor.isShapeOfType(before, 'table') || !editor.isShapeOfType(after, 'table')) return
    if (before.props.columns === after.props.columns) return

    const columnIds = new Set(after.props.columns.map((column) => column.id))
    const orphans = editor
      .getBindingsToShape(after.id, 'column')
      .filter((binding) => !columnIds.has(binding.props.columnId))
    if (orphans.length === 0) return

    // A map can stay without its column. A line can't, even if someone locked it.
    const lineIds = orphans
      .map((binding) => binding.fromId)
      .filter((id) => editor.getShape(id)?.type === 'relationship')
    editor.run(() => editor.deleteShapes(lineIds), { ignoreShapeLock: true })
    editor.deleteBindings(orphans)
  })
}
