import { OrientationStrategy } from './constants.js'
import { computeAutoOrientationQuaternion } from './computeAutoOrientation.js'

/**
 * @param {import('three').BufferGeometry} geometry
 * @param {import('./constants.js').OrientationStrategy} [strategy]
 * @returns {import('three').Quaternion}
 */
export function computeAutoOrientation(
  geometry,
  strategy = OrientationStrategy.FLAT_ON_BED,
) {
  switch (strategy) {
    case OrientationStrategy.FLAT_ON_BED:
      return computeAutoOrientationQuaternion(geometry)
    case OrientationStrategy.NONE:
    default:
      return new THREE.Quaternion()
  }
}

export { OrientationStrategy } from './constants.js'
export { computeAutoOrientationQuaternion } from './computeAutoOrientation.js'
export {
  createModelViewState,
  resetModelRotation,
  getCombinedRotation,
  computePlacementPosition,
  computeWorldBoundingBox,
} from './modelView.js'
