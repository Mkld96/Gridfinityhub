import { useEffect, useMemo } from 'react'
import { Edges, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import {
  PREVIEW_CORNER_RADIUS_MM,
  PREVIEW_LIP_OVERHANG_MM,
  PREVIEW_WALL_THICKNESS_MM,
} from '../../lib/gridfinity/previewBinLayout.js'
import { GRIDFINITY_UNIT_MM } from '../../lib/gridfinity/recommendGridSize.js'

const WALL_COLOR = '#4a7c9e'
const BASE_COLOR = '#2f5369'
const LIP_COLOR = '#5f9ec4'
const EDGE_COLOR = '#8ec5e8'
const SOCKET_COLOR = '#243747'

const wallMaterialProps = {
  color: WALL_COLOR,
  metalness: 0.08,
  roughness: 0.78,
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
}

function BinBottom({ width, depth, height, radius }) {
  return (
    <RoundedBox
      args={[width, height, depth]}
      radius={radius}
      smoothness={4}
      position={[0, height / 2, 0]}
    >
      <meshStandardMaterial
        color={BASE_COLOR}
        metalness={0.12}
        roughness={0.82}
        transparent
        opacity={0.88}
        depthWrite={false}
      />
      <Edges color={EDGE_COLOR} threshold={12} />
    </RoundedBox>
  )
}

function BinSocketPads({ gridX, gridY, y, gridUnitMm }) {
  const pads = useMemo(() => {
    const items = []
    const startX = (-(gridX - 1) * gridUnitMm) / 2
    const startZ = (-(gridY - 1) * gridUnitMm) / 2
    const padRadius = 3.2

    for (let xi = 0; xi < gridX; xi++) {
      for (let zi = 0; zi < gridY; zi++) {
        items.push({
          x: startX + xi * gridUnitMm,
          z: startZ + zi * gridUnitMm,
          radius: padRadius,
        })
      }
    }
    return items
  }, [gridX, gridY, gridUnitMm])

  return (
    <group>
      {pads.map((pad) => (
        <mesh
          key={`${pad.x}-${pad.z}`}
          position={[pad.x, y, pad.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[pad.radius, 20]} />
          <meshStandardMaterial
            color={SOCKET_COLOR}
            transparent
            opacity={0.45}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}

/**
 * Four overlapping wall boxes (full width / full depth on sides) — no corner gaps.
 * Open top: no lid geometry.
 */
function BinOuterWalls({ width, depth, height, baseY, wallThickness }) {
  const centerY = baseY + height / 2
  const halfW = width / 2
  const halfD = depth / 2

  return (
    <group>
      <mesh position={[0, centerY, halfD - wallThickness / 2]}>
        <boxGeometry args={[width, height, wallThickness]} />
        <meshStandardMaterial {...wallMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={12} />
      </mesh>
      <mesh position={[0, centerY, -halfD + wallThickness / 2]}>
        <boxGeometry args={[width, height, wallThickness]} />
        <meshStandardMaterial {...wallMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={12} />
      </mesh>
      <mesh position={[-halfW + wallThickness / 2, centerY, 0]}>
        <boxGeometry args={[wallThickness, height, depth]} />
        <meshStandardMaterial {...wallMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={12} />
      </mesh>
      <mesh position={[halfW - wallThickness / 2, centerY, 0]}>
        <boxGeometry args={[wallThickness, height, depth]} />
        <meshStandardMaterial {...wallMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={12} />
      </mesh>
    </group>
  )
}

function BinTopRim({
  width,
  depth,
  rimHeight,
  rimBaseY,
  overhang,
  wallThickness,
}) {
  const outerW = width + overhang
  const outerD = depth + overhang
  const centerY = rimBaseY + rimHeight / 2
  const halfW = outerW / 2
  const halfD = outerD / 2

  const lipMaterialProps = {
    color: LIP_COLOR,
    metalness: 0.1,
    roughness: 0.72,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  }

  return (
    <group>
      <mesh position={[0, centerY, halfD - wallThickness / 2]}>
        <boxGeometry args={[outerW, rimHeight, wallThickness]} />
        <meshStandardMaterial {...lipMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={10} />
      </mesh>
      <mesh position={[0, centerY, -halfD + wallThickness / 2]}>
        <boxGeometry args={[outerW, rimHeight, wallThickness]} />
        <meshStandardMaterial {...lipMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={10} />
      </mesh>
      <mesh position={[-halfW + wallThickness / 2, centerY, 0]}>
        <boxGeometry args={[wallThickness, rimHeight, outerD]} />
        <meshStandardMaterial {...lipMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={10} />
      </mesh>
      <mesh position={[halfW - wallThickness / 2, centerY, 0]}>
        <boxGeometry args={[wallThickness, rimHeight, outerD]} />
        <meshStandardMaterial {...lipMaterialProps} />
        <Edges color={EDGE_COLOR} threshold={10} />
      </mesh>
    </group>
  )
}

function BinSocketGrid({ width, depth, y, gridUnitMm }) {
  const geometry = useMemo(() => {
    const points = []
    const halfW = width / 2
    const halfD = depth / 2

    for (let x = -halfW + gridUnitMm; x < halfW; x += gridUnitMm) {
      points.push(x, y, -halfD, x, y, halfD)
    }
    for (let z = -halfD + gridUnitMm; z < halfD; z += gridUnitMm) {
      points.push(-halfW, y, z, halfW, y, z)
    }

    const nextGeometry = new THREE.BufferGeometry()
    nextGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(points), 3),
    )
    return nextGeometry
  }, [width, depth, y, gridUnitMm])

  useEffect(() => () => geometry.dispose(), [geometry])

  if (geometry.attributes.position.count === 0) {
    return null
  }

  return (
    <lineSegments geometry={geometry} renderOrder={0}>
      <lineBasicMaterial color="#6a8fa8" transparent opacity={0.35} />
    </lineSegments>
  )
}

export function buildGridfinityPreviewKey(gridX, gridY, wallHeightMm) {
  return `${gridX}x${gridY}-w${wallHeightMm.toFixed(2)}`
}

export default function GridfinityBinPreview({
  gridX,
  gridY,
  widthMm,
  depthMm,
  baseHeightMm,
  wallHeightMm,
  lipHeightMm,
}) {
  const width = widthMm
  const depth = depthMm
  const wallThickness = PREVIEW_WALL_THICKNESS_MM

  const radius = Math.min(
    PREVIEW_CORNER_RADIUS_MM,
    width * 0.08,
    depth * 0.08,
  )
  const wallBaseY = baseHeightMm
  const rimBaseY = wallBaseY + wallHeightMm
  const socketGridY = baseHeightMm + 0.15
  const socketPadY = baseHeightMm + 0.2

  return (
    <group name="gridfinity-bin-preview">
      <BinBottom
        width={width}
        depth={depth}
        height={baseHeightMm}
        radius={radius}
      />
      <BinSocketPads
        gridX={gridX}
        gridY={gridY}
        y={socketPadY}
        gridUnitMm={GRIDFINITY_UNIT_MM}
      />
      <BinSocketGrid
        width={width}
        depth={depth}
        y={socketGridY}
        gridUnitMm={GRIDFINITY_UNIT_MM}
      />
      <BinOuterWalls
        width={width}
        depth={depth}
        height={wallHeightMm}
        baseY={wallBaseY}
        wallThickness={wallThickness}
      />
      <BinTopRim
        width={width}
        depth={depth}
        rimHeight={lipHeightMm}
        rimBaseY={rimBaseY}
        overhang={PREVIEW_LIP_OVERHANG_MM}
        wallThickness={wallThickness}
      />
    </group>
  )
}
