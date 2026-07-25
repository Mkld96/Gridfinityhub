import { useMemo } from 'react'
import { Edges, RoundedBox } from '@react-three/drei'
import { GRIDFINITY_UNIT_MM } from '../../../lib/gridfinity/recommendGridSize.js'
import {
  PREVIEW_EDGE,
  PREVIEW_INSERT_BASE,
  PREVIEW_SOCKET,
} from '../../../lib/gridfinity/previewInsertVisual.js'

/**
 * Visual Gridfinity socket base: one cell module per grid unit (42 mm pitch).
 * Approximate preview only — no magnet or screw holes.
 */
export default function GridfinityBasePreview({
  gridX,
  gridY,
  gridUnitMm = GRIDFINITY_UNIT_MM,
  plateHeightMm = 7,
}) {
  const cells = useMemo(() => {
    const items = []
    const startX = (-(gridX - 1) * gridUnitMm) / 2
    const startZ = (-(gridY - 1) * gridUnitMm) / 2
    const cellSize = Math.min(gridUnitMm - 1.5, 40)
    const padRadius = 3.2

    for (let xi = 0; xi < gridX; xi += 1) {
      for (let zi = 0; zi < gridY; zi += 1) {
        const x = startX + xi * gridUnitMm
        const z = startZ + zi * gridUnitMm
        items.push({ key: `${xi}-${zi}`, x, z, cellSize, padRadius })
      }
    }
    return items
  }, [gridX, gridY, gridUnitMm])

  return (
    <group name="gridfinity-base-preview">
      <RoundedBox
        args={[gridX * gridUnitMm, plateHeightMm, gridY * gridUnitMm]}
        radius={3}
        smoothness={3}
        position={[0, plateHeightMm / 2, 0]}
      >
        <meshStandardMaterial {...PREVIEW_INSERT_BASE} />
        <Edges color={PREVIEW_EDGE} threshold={14} />
      </RoundedBox>
      {cells.map((cell) => (
        <group key={cell.key} position={[cell.x, plateHeightMm, cell.z]}>
          <RoundedBox
            args={[cell.cellSize, 2.2, cell.cellSize]}
            radius={2}
            smoothness={2}
            position={[0, 1.1, 0]}
          >
            <meshStandardMaterial {...PREVIEW_INSERT_BASE} />
            <Edges color={PREVIEW_EDGE} threshold={18} />
          </RoundedBox>
          <mesh position={[0, 2.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[cell.padRadius, 20]} />
            <meshStandardMaterial
              color={PREVIEW_SOCKET}
              transparent
              opacity={0.5}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}
