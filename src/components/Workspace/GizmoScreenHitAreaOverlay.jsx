import { useEffect, useReducer } from 'react'
import { gizmoScreenHitAreasRef } from '../../lib/workspace/gizmoScreenHitAreas.js'

const SHOW_GIZMO_HIT_AREAS =
  import.meta.env.DEV && import.meta.env.VITE_GRIDFINITY_SHOW_GIZMO_HIT_AREAS === '1'

/**
 * Dev-only 2D outlines for projected gizmo interaction regions.
 */
export default function GizmoScreenHitAreaOverlay() {
  const [, bump] = useReducer((value) => value + 1, 0)

  useEffect(() => {
    if (!SHOW_GIZMO_HIT_AREAS) {
      return undefined
    }

    let frame = 0
    const tick = () => {
      bump()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  if (!SHOW_GIZMO_HIT_AREAS) {
    return null
  }

  const { regions } = gizmoScreenHitAreasRef.current

  return (
    <div
      className="gizmo-screen-hit-overlay"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 9999,
      }}
    >
      {regions.map((region) => (
        <div
          key={region.axis}
          style={{
            position: 'fixed',
            left: region.minX,
            top: region.minY,
            width: Math.max(0, region.maxX - region.minX),
            height: Math.max(0, region.maxY - region.minY),
            border: '1px solid rgba(255, 220, 0, 0.85)',
            background: 'rgba(255, 220, 0, 0.08)',
            boxSizing: 'border-box',
            pointerEvents: 'none',
          }}
          title={`gizmo ${region.axis}`}
        />
      ))}
    </div>
  )
}
