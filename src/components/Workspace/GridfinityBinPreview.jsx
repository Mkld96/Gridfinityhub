import { memo } from 'react'
import GridfinityBasePreview from './gridfinityPreview/GridfinityBasePreview.jsx'
import GridfinityInsertSolidPreview from './gridfinityPreview/GridfinityInsertSolidPreview.jsx'
import { PREVIEW_WALL_THICKNESS_MM } from '../../lib/gridfinity/previewBinLayout.js'

/**
 * Gridfinity bin preview (visual only — approximate insert, not export-ready mesh).
 *
 * Components:
 * - GridfinityBasePreview: per-cell 42 mm socket base at world origin
 * - GridfinityInsertSolidPreview: solid walls, top lip frame, inner cavity void hint
 *
 * Object STL and yellow clearance shell are rendered separately in UploadedModel.
 * Cavity shape is not boolean-cut; clearance shell shows the intended cutout volume.
 */
export function buildGridfinityPreviewKey(gridX, gridY, wallHeightMm) {
  return `${gridX}x${gridY}-w${wallHeightMm.toFixed(2)}`
}

function GridfinityBinPreview({
  gridX,
  gridY,
  widthMm,
  depthMm,
  baseHeightMm,
  wallHeightMm,
  lipHeightMm,
}) {
  return (
    <group name="gridfinity-bin-preview" raycast={() => null}>
      <GridfinityBasePreview
        gridX={gridX}
        gridY={gridY}
        plateHeightMm={baseHeightMm}
      />
      <GridfinityInsertSolidPreview
        widthMm={widthMm}
        depthMm={depthMm}
        baseHeightMm={baseHeightMm}
        wallHeightMm={wallHeightMm}
        lipHeightMm={lipHeightMm}
        wallThickness={PREVIEW_WALL_THICKNESS_MM}
      />
    </group>
  )
}

export default memo(GridfinityBinPreview)
