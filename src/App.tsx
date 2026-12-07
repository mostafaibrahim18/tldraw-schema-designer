import { useState } from 'react'
import { Tldraw, type Editor, type TLComponents } from 'tldraw'
import { registerColumnCleanup } from './relationship/cleanup'
import { ColumnBindingUtil } from './relationship/ColumnBindingUtil'
import { RelationshipShapeUtil } from './relationship/RelationshipShapeUtil'
import { RelationshipTool } from './relationship/RelationshipTool'
import { TableShapeUtil } from './table/TableShapeUtil'
import { ColumnEditor } from './ui/ColumnEditor'
import { SqlPanel } from './ui/SqlPanel'
import { Toolbar, uiOverrides } from './ui/Toolbar'

// Defined outside the component so their identity never changes between renders.
const shapeUtils = [TableShapeUtil, RelationshipShapeUtil]
const bindingUtils = [ColumnBindingUtil]
const tools = [RelationshipTool]
const components: TLComponents = { StylePanel: ColumnEditor, Toolbar }

export default function App() {
  const [editor, setEditor] = useState<Editor | null>(null)

  function handleMount(editor: Editor) {
    setEditor(editor)
    return registerColumnCleanup(editor)
  }

  return (
    <div className="app">
      <SqlPanel editor={editor} />
      <main className="canvas">
        <Tldraw
          shapeUtils={shapeUtils}
          bindingUtils={bindingUtils}
          tools={tools}
          overrides={uiOverrides}
          components={components}
          onMount={handleMount}
        />
      </main>
    </div>
  )
}
