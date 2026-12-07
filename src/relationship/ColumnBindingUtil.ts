import {
  BindingUtil,
  T,
  type BindingOnShapeDeleteOptions,
  type BindingOnShapeIsolateOptions,
  type Editor,
  type RecordProps,
  type TLBinding,
  type TLShapeId,
} from 'tldraw'

const COLUMN_TYPE = 'column'

declare module 'tldraw' {
  export interface TLGlobalBindingPropsMap {
    [COLUMN_TYPE]: { columnId: string; end: 'from' | 'to' }
  }
}

/** Ties one end of a relationship line to one column of a table. No coordinates are stored. */
export type ColumnBinding = TLBinding<typeof COLUMN_TYPE>

export class ColumnBindingUtil extends BindingUtil<ColumnBinding> {
  static override type = COLUMN_TYPE
  static override props: RecordProps<ColumnBinding> = {
    columnId: T.string,
    end: T.literalEnum('from', 'to'),
  }

  getDefaultProps() {
    return {}
  }

  // The table is being deleted, so its relationships go with it.
  override onBeforeDeleteToShape({ binding }: BindingOnShapeDeleteOptions<ColumnBinding>) {
    this.editor.deleteShapes([binding.fromId])
  }

  // A table is being copied without the line, or a line without its table.
  // Either way, drop the line from the copy so it's never left half attached.
  override onBeforeIsolateToShape({ binding }: BindingOnShapeIsolateOptions<ColumnBinding>) {
    this.editor.deleteShapes([binding.fromId])
  }

  override onBeforeIsolateFromShape({ binding }: BindingOnShapeIsolateOptions<ColumnBinding>) {
    this.editor.deleteShapes([binding.fromId])
  }
}

export function getRelationshipBindings(editor: Editor, relationshipId: TLShapeId) {
  const bindings = editor.getBindingsFromShape(relationshipId, COLUMN_TYPE)
  return {
    from: bindings.find((binding) => binding.props.end === 'from'),
    to: bindings.find((binding) => binding.props.end === 'to'),
  }
}
