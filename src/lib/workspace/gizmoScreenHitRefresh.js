import {
  clearGizmoScreenHitAreas,
  updateGizmoScreenHitAreas,
} from './gizmoScreenHitAreas.js'
import { getActiveSelectedObjectId } from './transformControlsRegistry.js'

/** @type {{
 *   camera: import('three').Camera,
 *   canvas: HTMLCanvasElement,
 *   getSelectedObjectId: () => string | null,
 * } | null} */
let refreshContext = null

export function registerGizmoScreenHitRefreshContext(camera, canvas, getSelectedObjectId) {
  if (camera && canvas) {
    refreshContext = {
      camera,
      canvas,
      getSelectedObjectId: getSelectedObjectId ?? (() => getActiveSelectedObjectId()),
    }
  } else {
    refreshContext = null
  }
}

export function refreshGizmoScreenHitAreas(selectedObjectId) {
  if (!refreshContext) {
    return []
  }

  const resolvedSelectedObjectId =
    selectedObjectId ?? refreshContext.getSelectedObjectId?.() ?? getActiveSelectedObjectId()

  return updateGizmoScreenHitAreas({
    camera: refreshContext.camera,
    canvas: refreshContext.canvas,
    selectedObjectId: resolvedSelectedObjectId,
  })
}

export { clearGizmoScreenHitAreas }
