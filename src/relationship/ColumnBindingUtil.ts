import {
  BindingUtil,
  T,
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

  // One hook covers two cases: the table is being deleted, or the line is being copied without it.
  override onBeforeIsolateFromShape({ binding }: BindingOnShapeIsolateOptions<ColumnBinding>) {
    this.editor.run(() => this.editor.deleteShapes([binding.fromId]), { ignoreShapeLock: true })
  }
}

export function getRelationshipBindings(editor: Editor, relationshipId: TLShapeId) {
  const bindings = editor.getBindingsFromShape(relationshipId, COLUMN_TYPE)
  return {
    from: bindings.find((binding) => binding.props.end === 'from'),
    to: bindings.find((binding) => binding.props.end === 'to'),
  }
}
