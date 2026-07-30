import { memo } from 'react'

const WORKSPACE_BG = '#18191c'

function SceneEnvironment() {
  return (
    <>
      <color attach="background" args={[WORKSPACE_BG]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#8b8fa3', '#1a1b1e', 0.4]} />
      <directionalLight position={[6, 10, 4]} intensity={1} />
    </>
  )
}

export default memo(SceneEnvironment)
