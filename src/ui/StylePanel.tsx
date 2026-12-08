import { DefaultStylePanel, useEditor, useValue, type TLUiStylePanelProps } from 'tldraw'

/** tldraw's style panel is for notes and drawings. Tables and lines have nothing to style. */
export function StylePanel(props: TLUiStylePanelProps) {
  const editor = useEditor()
  const isHidden = useValue(
    'nothing to style',
    () =>
      editor.isInAny('select', 'relationship') &&
      editor.getSelectedShapes().every(({ type }) => type === 'table' || type === 'relationship'),
    [editor]
  )
  return isHidden ? null : <DefaultStylePanel {...props} />
}
