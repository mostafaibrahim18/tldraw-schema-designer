import type { Editor } from 'tldraw'
import { readSchema } from '../canvas/canvasToModel'
import { getFreeName } from '../model/schema'

/** A copied table gets its own name, like flights_2. PostgreSQL won't take two with the same one. */
export function registerTableNames(editor: Editor) {
  return editor.sideEffects.registerBeforeCreateHandler('shape', (shape) => {
    if (!editor.isShapeOfType(shape, 'table')) return shape
    const name = getFreeName(shape.props.name, readSchema(editor).tables)
    return name === shape.props.name ? shape : { ...shape, props: { ...shape.props, name } }
  })
}
