import { Edges } from '@react-three/drei'
import { GRIDFINITY_UNIT_MM } from '../../lib/gridfinity/recommendGridSize.js'

export default function GridfinityBinPreview({ gridX, gridY, heightMm }) {
  const width = gridX * GRIDFINITY_UNIT_MM
  const depth = gridY * GRIDFINITY_UNIT_MM
  const height = heightMm

  return (
    <group position={[0, height / 2, 0]}>
      <mesh renderOrder={0}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color="#5b9bd5"
          transparent
          opacity={0.12}
          depthWrite={false}
          metalness={0.05}
          roughness={0.9}
        />
        <Edges color="#7eb8e8" threshold={12} />
      </mesh>
    </group>
  )
}
