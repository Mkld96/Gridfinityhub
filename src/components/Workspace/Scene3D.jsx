import { memo, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import SlicerGrid from './SlicerGrid.jsx'
import UploadedModel from './UploadedModel.jsx'
import FitCameraToModel from './FitCameraToModel.jsx'
import BooleanCutoutMesh from './BooleanCutoutMesh.jsx'
import BinShellGuide from './BinShellGuide.jsx'
import SceneEnvironment from './SceneEnvironment.jsx'
import WorkspaceOrbitControls from './WorkspaceOrbitControls.jsx'

function Scene3D({
  modelView,
  positionOffset,
  binPlacement,
  cameraFitKey = 0,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  modelTransformSelected,
  onSelectModelTransform,
  onDeselectModelTransform,
  showUploadedModel = false,
  showBinShellGuide = false,
  showBooleanCutoutResult = false,
  booleanCutoutRenderGeometry = null,
}) {
  const handlePointerMissed = useCallback(() => {
    if (modelView) {
      onDeselectModelTransform?.()
    }
  }, [modelView, onDeselectModelTransform])

  return (
    <Canvas
      className="workspace__canvas"
      camera={{ position: [4, 3.5, 4], fov: 45, near: 0.1, far: 200 }}
      gl={{ antialias: true }}
      dpr={[1, 2]}
      frameloop="always"
      onPointerMissed={handlePointerMissed}
    >
      <SceneEnvironment />
      <SlicerGrid />
      {modelView ? (
        <>
          {showBinShellGuide && binPlacement ? (
            <BinShellGuide
              widthMm={binPlacement.widthMm}
              depthMm={binPlacement.depthMm}
              heightMm={binPlacement.heightMm}
              baseHeightMm={binPlacement.baseHeightMm}
            />
          ) : null}
          {showUploadedModel ? (
            <UploadedModel
              key={`model-${modelView.modelId}`}
              modelId={modelView.modelId}
              geometry={modelView.geometry}
              autoOrientation={modelView.autoOrientation}
              userRotation={modelView.userRotation}
              positionOffset={positionOffset}
              binPlacement={binPlacement}
              onHorizontalOffsetChange={onHorizontalOffsetChange}
              onObjectRecessChange={onObjectRecessChange}
              transformSelected={modelTransformSelected}
              onSelectTransform={onSelectModelTransform}
            />
          ) : null}
          {showBooleanCutoutResult && booleanCutoutRenderGeometry ? (
            <BooleanCutoutMesh geometry={booleanCutoutRenderGeometry} />
          ) : null}
          <FitCameraToModel
            geometry={modelView.geometry}
            autoOrientation={modelView.autoOrientation}
            userRotation={modelView.userRotation}
            positionOffset={positionOffset}
            fitKey={cameraFitKey}
            binPlacement={binPlacement}
          />
        </>
      ) : null}
      <WorkspaceOrbitControls />
    </Canvas>
  )
}

export default memo(Scene3D)
