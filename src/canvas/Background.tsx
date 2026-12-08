import { useEditor, useValue } from 'tldraw'

const DOT_GAP = 28

/** A dot grid that pans and zooms with the canvas. */
export function Background() {
  const editor = useEditor()
  const { x, y, z } = useValue('camera', () => editor.getCamera(), [editor])
  const size = DOT_GAP * z * (z < 0.5 ? 2 : 1)
  return (
    <div
      className="canvas-background"
      style={{ backgroundSize: `${size}px ${size}px`, backgroundPosition: `${x * z}px ${y * z}px` }}
    />
  )
}
