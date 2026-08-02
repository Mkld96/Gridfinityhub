import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { getEditorBlankGeometries } from '../../lib/booleanCutout/editorBlankCache.js'

const SHELL_MATERIAL = new THREE.LineBasicMaterial({
  color: '#6a7a94',
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
})

const WALL_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#c8d4e0',
  metalness: 0.02,
  roughness: 0.88,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
})

const BASE_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#2a2f3a',
  metalness: 0.05,
  roughness: 0.9,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
})

function noopRaycast() {}

/**
 * Immediate lightweight editor blank — no Manifold, updates with grid dimensions only.
 */
function EditorBlankMesh({ widthMm, depthMm, heightMm, baseHeightMm = 7 }) {
  const { shellEdges, wall, base, cacheHit } = useMemo(
    () => getEditorBlankGeometries(widthMm, depthMm, heightMm, baseHeightMm),
    [widthMm, depthMm, heightMm, baseHeightMm],
  )

  useEffect(() => {
    if (import.meta.env.DEV && import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE === '1') {
      console.info('[editor-blank]', {
        widthMm,
        depthMm,
        heightMm,
        cacheHit,
        cacheKey: `${widthMm}:${depthMm}:${heightMm}:${baseHeightMm}`,
      })
    }
  }, [widthMm, depthMm, heightMm, baseHeightMm, cacheHit])

  const shellCenterY = heightMm / 2
  const wallCenterY = baseHeightMm + Math.max(0, heightMm - baseHeightMm) / 2
  const baseCenterY = baseHeightMm / 2

  return (
    <group name="editor-blank-mesh" raycast={noopRaycast} renderOrder={0}>
      <mesh
        geometry={wall}
        material={WALL_MATERIAL}
        position={[0, wallCenterY, 0]}
        raycast={noopRaycast}
        renderOrder={0}
      />
      <mesh
        geometry={base}
        material={BASE_MATERIAL}
        position={[0, baseCenterY, 0]}
        raycast={noopRaycast}
        renderOrder={0}
      />
      <lineSegments
        geometry={shellEdges}
        material={SHELL_MATERIAL}
        position={[0, shellCenterY, 0]}
        raycast={noopRaycast}
        renderOrder={1}
      />
    </group>
  )
}

export default memo(EditorBlankMesh)
