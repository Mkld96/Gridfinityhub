import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { GRIDFINITY_UNIT_MM } from '../../lib/gridfinity/recommendGridSize.js'

/** Half-extent of build plate (mm); ~6 Gridfinity units from center. */
const PLATE_HALF_MM = GRIDFINITY_UNIT_MM * 6
/** Build plate top sits below world y=0 so bin/boolean bottoms at y=0 do not z-fight. */
const PLATE_TOP_BELOW_ORIGIN_MM = 0.2
/** Grid lines sit above y=0, not on the model/build origin plane. */
const GRID_LIFT_MM = 0.35
const PLATE_THICKNESS_MM = 1.2
const MINOR_STEP_MM = 7

const PLATE_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#14161b',
  metalness: 0.06,
  roughness: 0.92,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
})

const MINOR_LINE_MATERIAL = new THREE.LineBasicMaterial({
  color: '#2c2f38',
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
})

const MAJOR_LINE_MATERIAL = new THREE.LineBasicMaterial({
  color: '#3d4350',
  transparent: true,
  opacity: 0.48,
  depthWrite: false,
})

const AXIS_LINE_MATERIAL = new THREE.LineBasicMaterial({
  color: '#5c6578',
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
})

const PLATE_GEOMETRY = new THREE.BoxGeometry(
  PLATE_HALF_MM * 2,
  PLATE_THICKNESS_MM,
  PLATE_HALF_MM * 2,
)

function noopRaycast() {}

function appendLine(points, x0, y0, z0, x1, y1, z1) {
  points.push(x0, y0, z0, x1, y1, z1)
}

function buildParallelLines(halfExtent, step, y, axis) {
  const points = []
  const start = -halfExtent
  const end = halfExtent
  const count = Math.round((halfExtent * 2) / step)

  for (let i = 0; i <= count; i += 1) {
    const t = start + i * step
    if (Math.abs(t) > halfExtent + 0.001) {
      continue
    }
    if (axis === 'x') {
      appendLine(points, start, y, t, end, y, t)
    } else {
      appendLine(points, t, y, start, t, y, end)
    }
  }

  return points
}

function buildAxisLines(halfExtent, y) {
  const points = []
  appendLine(points, -halfExtent, y, 0, halfExtent, y, 0)
  appendLine(points, 0, y, -halfExtent, 0, y, halfExtent)
  return points
}

function concatLinePoints(...chunks) {
  return new Float32Array(chunks.flat())
}

function useLineGeometry(positions) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [positions])

  useEffect(() => {
    return () => geometry.dispose()
  }, [geometry])

  return geometry
}

function BatchedGridLines({ positions, material }) {
  const geometry = useLineGeometry(positions)
  return (
    <lineSegments geometry={geometry} material={material} raycast={noopRaycast} />
  )
}

/**
 * Slicer-style build plate: solid bed + 7 mm minor / 42 mm major grid at world origin.
 * Visual only; does not receive pointer hits (TransformControls pass through).
 */
function SlicerGrid() {
  const y = GRID_LIFT_MM

  const minorPositions = useMemo(() => {
    const xLines = buildParallelLines(PLATE_HALF_MM, MINOR_STEP_MM, y, 'x')
    const zLines = buildParallelLines(PLATE_HALF_MM, MINOR_STEP_MM, y, 'z')
    return concatLinePoints(xLines, zLines)
  }, [y])

  const majorPositions = useMemo(() => {
    const xLines = buildParallelLines(PLATE_HALF_MM, GRIDFINITY_UNIT_MM, y, 'x')
    const zLines = buildParallelLines(PLATE_HALF_MM, GRIDFINITY_UNIT_MM, y, 'z')
    return concatLinePoints(xLines, zLines)
  }, [y])

  const axisPositions = useMemo(
    () => new Float32Array(buildAxisLines(PLATE_HALF_MM, y)),
    [y],
  )

  return (
    <group name="slicer-build-plate">
      <mesh
        position={[
          0,
          -PLATE_TOP_BELOW_ORIGIN_MM - PLATE_THICKNESS_MM / 2,
          0,
        ]}
        geometry={PLATE_GEOMETRY}
        material={PLATE_MATERIAL}
        receiveShadow
        raycast={noopRaycast}
      />
      <BatchedGridLines positions={minorPositions} material={MINOR_LINE_MATERIAL} />
      <BatchedGridLines positions={majorPositions} material={MAJOR_LINE_MATERIAL} />
      <BatchedGridLines positions={axisPositions} material={AXIS_LINE_MATERIAL} />
    </group>
  )
}

export default memo(SlicerGrid)
