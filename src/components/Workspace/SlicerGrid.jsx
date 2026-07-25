import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { GRIDFINITY_UNIT_MM } from '../../lib/gridfinity/recommendGridSize.js'

/** Half-extent of build plate (mm); ~8 Gridfinity units from center. */
const PLATE_HALF_MM = GRIDFINITY_UNIT_MM * 8
const PLATE_THICKNESS_MM = 1.2
const MINOR_STEP_MM = 7
const GRID_LIFT_MM = 0.08

const PLATE_COLOR = '#14161b'
const MINOR_COLOR = '#2c2f38'
const MAJOR_COLOR = '#3d4350'
const AXIS_COLOR = '#5c6578'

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

  return new Float32Array(points)
}

function buildAxisLines(halfExtent, y) {
  const points = []
  appendLine(points, -halfExtent, y, 0, halfExtent, y, 0)
  appendLine(points, 0, y, -halfExtent, 0, y, halfExtent)
  return new Float32Array(points)
}

function GridLines({ positions, color, opacity = 1 }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [positions])

  useEffect(() => {
    return () => geometry.dispose()
  }, [geometry])

  return (
    <lineSegments geometry={geometry} raycast={noopRaycast} renderOrder={0}>
      <lineBasicMaterial
        color={color}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={false}
      />
    </lineSegments>
  )
}

/**
 * Slicer-style build plate: solid bed + 7 mm minor / 42 mm major grid at world origin.
 * Visual only; does not receive pointer hits (TransformControls pass through).
 */
export default function SlicerGrid() {
  const y = GRID_LIFT_MM

  const minorPositions = useMemo(
    () => buildParallelLines(PLATE_HALF_MM, MINOR_STEP_MM, y, 'x'),
    [y],
  )
  const minorPositionsZ = useMemo(
    () => buildParallelLines(PLATE_HALF_MM, MINOR_STEP_MM, y, 'z'),
    [y],
  )
  const majorPositions = useMemo(
    () => buildParallelLines(PLATE_HALF_MM, GRIDFINITY_UNIT_MM, y, 'x'),
    [y],
  )
  const majorPositionsZ = useMemo(
    () => buildParallelLines(PLATE_HALF_MM, GRIDFINITY_UNIT_MM, y, 'z'),
    [y],
  )
  const axisPositions = useMemo(() => buildAxisLines(PLATE_HALF_MM, y), [y])

  return (
    <group name="slicer-build-plate">
      <mesh
        position={[0, -PLATE_THICKNESS_MM / 2, 0]}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry
          args={[PLATE_HALF_MM * 2, PLATE_THICKNESS_MM, PLATE_HALF_MM * 2]}
        />
        <meshStandardMaterial
          color={PLATE_COLOR}
          metalness={0.06}
          roughness={0.92}
          side={THREE.DoubleSide}
          transparent
          opacity={0.38}
          depthWrite={false}
        />
      </mesh>
      <GridLines positions={minorPositions} color={MINOR_COLOR} opacity={0.32} />
      <GridLines positions={minorPositionsZ} color={MINOR_COLOR} opacity={0.32} />
      <GridLines positions={majorPositions} color={MAJOR_COLOR} opacity={0.48} />
      <GridLines positions={majorPositionsZ} color={MAJOR_COLOR} opacity={0.48} />
      <GridLines positions={axisPositions} color={AXIS_COLOR} opacity={0.55} />
    </group>
  )
}
