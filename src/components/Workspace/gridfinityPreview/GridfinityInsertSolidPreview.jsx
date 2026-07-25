import { Edges } from '@react-three/drei'
import {
  PREVIEW_LIP_OVERHANG_MM,
  PREVIEW_WALL_THICKNESS_MM,
} from '../../../lib/gridfinity/previewBinLayout.js'
import {
  PREVIEW_CAVITY_VOID,
  PREVIEW_EDGE,
  PREVIEW_INSERT_LIP,
  PREVIEW_INSERT_SOLID,
} from '../../../lib/gridfinity/previewInsertVisual.js'

/**
 * Solid insert body + top frame + approximate cavity void (visual preview, not CSG export).
 */
export default function GridfinityInsertSolidPreview({
  widthMm,
  depthMm,
  baseHeightMm,
  wallHeightMm,
  lipHeightMm,
  wallThickness = PREVIEW_WALL_THICKNESS_MM,
  lipOverhang = PREVIEW_LIP_OVERHANG_MM,
}) {
  const halfW = widthMm / 2
  const halfD = depthMm / 2
  const innerW = Math.max(0, widthMm - wallThickness * 2)
  const innerD = Math.max(0, depthMm - wallThickness * 2)
  const wallCenterY = baseHeightMm + wallHeightMm / 2
  const cavityCenterY = baseHeightMm + wallHeightMm / 2
  const rimBaseY = baseHeightMm + wallHeightMm
  const rimCenterY = rimBaseY + lipHeightMm / 2
  const outerW = widthMm + lipOverhang
  const outerD = depthMm + lipOverhang
  const outerHalfW = outerW / 2
  const outerHalfD = outerD / 2

  return (
    <group name="gridfinity-insert-solid-preview">
      <mesh position={[0, wallCenterY, halfD - wallThickness / 2]}>
        <boxGeometry args={[widthMm, wallHeightMm, wallThickness]} />
        <meshStandardMaterial {...PREVIEW_INSERT_SOLID} />
        <Edges color={PREVIEW_EDGE} threshold={12} />
      </mesh>
      <mesh position={[0, wallCenterY, -halfD + wallThickness / 2]}>
        <boxGeometry args={[widthMm, wallHeightMm, wallThickness]} />
        <meshStandardMaterial {...PREVIEW_INSERT_SOLID} />
        <Edges color={PREVIEW_EDGE} threshold={12} />
      </mesh>
      <mesh position={[-halfW + wallThickness / 2, wallCenterY, 0]}>
        <boxGeometry args={[wallThickness, wallHeightMm, depthMm]} />
        <meshStandardMaterial {...PREVIEW_INSERT_SOLID} />
        <Edges color={PREVIEW_EDGE} threshold={12} />
      </mesh>
      <mesh position={[halfW - wallThickness / 2, wallCenterY, 0]}>
        <boxGeometry args={[wallThickness, wallHeightMm, depthMm]} />
        <meshStandardMaterial {...PREVIEW_INSERT_SOLID} />
        <Edges color={PREVIEW_EDGE} threshold={12} />
      </mesh>

      {innerW > 0 && innerD > 0 && wallHeightMm > 0 ? (
        <mesh position={[0, cavityCenterY, 0]} renderOrder={1}>
          <boxGeometry args={[innerW, wallHeightMm, innerD]} />
          <meshStandardMaterial {...PREVIEW_CAVITY_VOID} />
        </mesh>
      ) : null}

      <mesh position={[0, rimCenterY, outerHalfD - wallThickness / 2]}>
        <boxGeometry args={[outerW, lipHeightMm, wallThickness]} />
        <meshStandardMaterial {...PREVIEW_INSERT_LIP} />
        <Edges color={PREVIEW_EDGE} threshold={10} />
      </mesh>
      <mesh position={[0, rimCenterY, -outerHalfD + wallThickness / 2]}>
        <boxGeometry args={[outerW, lipHeightMm, wallThickness]} />
        <meshStandardMaterial {...PREVIEW_INSERT_LIP} />
        <Edges color={PREVIEW_EDGE} threshold={10} />
      </mesh>
      <mesh position={[-outerHalfW + wallThickness / 2, rimCenterY, 0]}>
        <boxGeometry args={[wallThickness, lipHeightMm, outerD]} />
        <meshStandardMaterial {...PREVIEW_INSERT_LIP} />
        <Edges color={PREVIEW_EDGE} threshold={10} />
      </mesh>
      <mesh position={[outerHalfW - wallThickness / 2, rimCenterY, 0]}>
        <boxGeometry args={[wallThickness, lipHeightMm, outerD]} />
        <meshStandardMaterial {...PREVIEW_INSERT_LIP} />
        <Edges color={PREVIEW_EDGE} threshold={10} />
      </mesh>
    </group>
  )
}
