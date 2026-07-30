import { memo, useCallback } from 'react'
import { OrbitControls } from '@react-three/drei'
import { setCameraInteracting } from '../../lib/workspace/cameraInteraction.js'

function WorkspaceOrbitControls() {
  const handleStart = useCallback(() => {
    setCameraInteracting(true)
  }, [])

  const handleEnd = useCallback(() => {
    setCameraInteracting(false)
  }, [])

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={2}
      maxDistance={35}
      minPolarAngle={0}
      maxPolarAngle={Math.PI}
      onStart={handleStart}
      onEnd={handleEnd}
    />
  )
}

export default memo(WorkspaceOrbitControls)
