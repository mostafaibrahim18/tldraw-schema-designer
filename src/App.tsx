import { useState } from 'react'
import { Tldraw, type Editor, type TLComponents } from 'tldraw'
import { Background } from './canvas/Background'
import { RouteMapShapeUtil } from './map/RouteMapShapeUtil'
import { openSql } from './openSql'
import { registerColumnCleanup } from './relationship/cleanup'
import { ColumnBindingUtil } from './relationship/ColumnBindingUtil'
import { RelationshipShapeUtil } from './relationship/RelationshipShapeUtil'
import { RelationshipTool } from './relationship/RelationshipTool'
import airlineDataSql from './sql/samples/airline-data.sql?raw'
import airlineSql from './sql/samples/airline.sql?raw'
import { registerTableNames } from './table/copies'
import { TableShapeUtil } from './table/TableShapeUtil'
import { Panels } from './ui/Panels'
import { StylePanel } from './ui/StylePanel'
import { Toolbar, uiOverrides } from './ui/Toolbar'

// Defined outside the component so their identity never changes between renders.
const shapeUtils = [TableShapeUtil, RelationshipShapeUtil, RouteMapShapeUtil]
const bindingUtils = [ColumnBindingUtil]
const tools = [RelationshipTool]
const components: TLComponents = { Background, StylePanel, Toolbar }
// One database, one page. A table moved to a second page would look like a deleted one.
const options = { maxPages: 1 }

export default function App() {
  const [editor, setEditor] = useState<Editor | null>(null)

  function handleMount(editor: Editor) {
    setEditor(editor)
    void openSql(editor, airlineSql, airlineDataSql)
    const stopCleanup = registerColumnCleanup(editor)
    const stopNames = registerTableNames(editor)
    return () => {
      stopCleanup()
      stopNames()
    }
  }

  return (
    <div className="app">
      <main className="canvas">
        <Tldraw
          shapeUtils={shapeUtils}
          bindingUtils={bindingUtils}
          tools={tools}
          overrides={uiOverrides}
          components={components}
          options={options}
          licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
          onMount={handleMount}
        />
      </main>
      {editor && <Panels editor={editor} sampleSql={airlineSql} />}
    </div>
  )
}
