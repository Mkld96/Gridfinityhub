import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'
export {
  computeFullBinCamera,
  computeFullBinCompareCamera,
  computeLipOnlyCamera,
  PROTOTYPE_PRODUCTION_VIEW_DIRECTION,
} from './prototypeOrientationDiagnostics.js'

export const PROTOTYPE_BIN_WALL_THICKNESS_MM = 1.2
export const PROTOTYPE_BIN_BASE_HEIGHT_MM = 7

/** Match production SlicerGrid — grid sits slightly above y=0 build origin. */
export const PROTOTYPE_GRID_LIFT_MM = 0.35

export const PROTOTYPE_PREVIEW_MODES = [
  { id: 'lip-only', label: 'Lip only' },
  { id: 'full-bin', label: 'Full bin' },
]

export const PROTOTYPE_BIN_GRID_OPTIONS = [
  { id: '1x1', label: '1×1', gridX: 1, gridY: 1 },
  { id: '2x2', label: '2×2', gridX: 2, gridY: 2 },
]

export const PROTOTYPE_BIN_HEIGHT_PRESETS = {
  short: { id: 'short', label: 'Short', wallHeightMm: 14 },
  medium: { id: 'medium', label: 'Medium', wallHeightMm: 21 },
  tall: { id: 'tall', label: 'Tall', wallHeightMm: 28 },
}

export const PROTOTYPE_BIN_HEIGHT_OPTIONS = [
  PROTOTYPE_BIN_HEIGHT_PRESETS.short,
  PROTOTYPE_BIN_HEIGHT_PRESETS.medium,
  PROTOTYPE_BIN_HEIGHT_PRESETS.tall,
]

export const PROTOTYPE_BIN_COMPARE_GAP_MM = 12

export function getPrototypeBinDimensions(gridX, gridY, wallHeightMm) {
  const pitch = GRIDFINITY_UNIT_MM
  return {
    gridX,
    gridY,
    pitchMm: pitch,
    widthMm: gridX * pitch,
    depthMm: gridY * pitch,
    baseHeightMm: PROTOTYPE_BIN_BASE_HEIGHT_MM,
    wallHeightMm,
    floorY: PROTOTYPE_BIN_BASE_HEIGHT_MM,
    wallTopY: PROTOTYPE_BIN_BASE_HEIGHT_MM + wallHeightMm,
  }
}
