import type { Editor } from 'tldraw'

/**
 * Removing a column changes a table, it doesn't delete one, so no delete hook runs.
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
    editor.deleteShapes(orphans.map((binding) => binding.fromId))
  })
}
