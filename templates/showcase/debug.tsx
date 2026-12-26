import type { CSSProperties } from 'react'
import type { Rect } from './camera'

/** `&debug=1`: draw every target's box with its name, and log the measured boxes. */
export const debugFromUrl = () => {
  const value = new URLSearchParams(window.location.search).get('debug')
  return value !== null && value !== '0' && value !== 'false'
}

export const roundRect = (r: Rect) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) })

const DEBUG_COLOR = '#ff2d8a'
export const DEBUG_LABEL: CSSProperties = {
  position: 'absolute',
  top: 12,
  left: 12,
  padding: '4px 8px',
  font: '12px/1.4 ui-monospace, monospace',
  color: '#fff',
  background: DEBUG_COLOR,
  borderRadius: 4,
  pointerEvents: 'none',
}

/** `&debug=1`: every target's measured box, in section coordinates, moving with the camera. */
export function DebugBoxes({ rects }: { rects: Record<string, Rect> }) {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {Object.entries(rects).map(([id, r]) => {
        const { x, y, width, height } = roundRect(r)
        return (
          <div key={id} style={{ position: 'absolute', left: x, top: y, width, height, outline: `2px ${id === 'section' ? 'dashed' : 'solid'} ${DEBUG_COLOR}`, outlineOffset: -1 }}>
            <span style={{ ...DEBUG_LABEL, top: 0, left: 0, borderRadius: 0, padding: '2px 6px', whiteSpace: 'nowrap' }}>
              {id} {x},{y} {width}×{height}
            </span>
          </div>
        )
      })}
    </div>
  )
}
