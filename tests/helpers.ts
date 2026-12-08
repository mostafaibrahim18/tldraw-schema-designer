import { createTLStore, defaultBindingUtils, defaultShapeUtils, Editor } from 'tldraw'
import type { ColumnRef, Schema } from '../src/model/schema'
import { RouteMapShapeUtil } from '../src/map/RouteMapShapeUtil'
import { registerColumnCleanup } from '../src/relationship/cleanup'
import { ColumnBindingUtil } from '../src/relationship/ColumnBindingUtil'
import { RelationshipShapeUtil } from '../src/relationship/RelationshipShapeUtil'
import { RelationshipTool } from '../src/relationship/RelationshipTool'
import { registerTableNames } from '../src/table/copies'
import { TableShapeUtil } from '../src/table/TableShapeUtil'

/** A real tldraw editor without the UI. */
export function createEditor() {
  const shapeUtils = [...defaultShapeUtils, TableShapeUtil, RelationshipShapeUtil, RouteMapShapeUtil]
  const bindingUtils = [...defaultBindingUtils, ColumnBindingUtil]
  const container = document.body.appendChild(document.createElement('div'))
  const editor = new Editor({
    store: createTLStore({ shapeUtils, bindingUtils }),
    shapeUtils,
    bindingUtils,
    tools: [RelationshipTool],
    getContainer: () => container,
  })
  registerColumnCleanup(editor)
  registerTableNames(editor)
  return editor
}

export function getTable(editor: Editor, name: string) {
  for (const shape of editor.getCurrentPageShapes()) {
    if (editor.isShapeOfType(shape, 'table') && shape.props.name === name) return shape
  }
  throw new Error(`No table called ${name}`)
}

/** A schema with the ids taken out, so two of them can be compared by what they mean. */
export function describeSchema({ tables, foreignKeys }: Schema) {
  const getPath = ({ tableId, columnId }: ColumnRef) => {
    const table = tables.find(({ id }) => id === tableId)!
    return `${table.name}.${table.columns.find(({ id }) => id === columnId)!.name}`
  }
  return {
    tables: tables.map(({ name, columns }) => ({
      name,
      columns: columns.map(({ id: _id, ...column }) => column),
    })),
    foreignKeys: foreignKeys.map(({ from, to }) => `${getPath(from)} -> ${getPath(to)}`).sort(),
  }
}
