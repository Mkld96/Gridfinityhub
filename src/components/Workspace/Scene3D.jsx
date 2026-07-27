import { memo, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import SlicerGrid from './SlicerGrid.jsx'
import UploadedModel from './UploadedModel.jsx'
import FitCameraToModel from './FitCameraToModel.jsx'
import GridfinityBinPreview, {
  buildGridfinityPreviewKey,
} from './GridfinityBinPreview.jsx'
import BooleanCutoutMesh from './BooleanCutoutMesh.jsx'

const WORKSPACE_BG = '#18191c'

function Scene3D({
  modelView,
  positionOffset,
  binPreview,
  cameraFitKey = 0,
  onHorizontalOffsetChange,
  onPreviewObjectRecessChange,
  modelTransformSelected,
  onSelectModelTransform,
  onDeselectModelTransform,
  showBooleanCutoutResult = false,
  booleanCutoutRenderGeometry = null,
}) {
  const showNormalPreview = !showBooleanCutoutResult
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
      onPointerMissed={handlePointerMissed}
    >
      <color attach="background" args={[WORKSPACE_BG]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#8b8fa3', '#1a1b1e', 0.4]} />
      <directionalLight position={[6, 10, 4]} intensity={1} />
      {!showBooleanCutoutResult ? <SlicerGrid /> : null}
      {modelView ? (
        <>
          {showNormalPreview && binPreview?.visible ? (
            <GridfinityBinPreview
              key={buildGridfinityPreviewKey(
                binPreview.gridX,
                binPreview.gridY,
                binPreview.wallHeightMm,
              )}
              gridX={binPreview.gridX}
              gridY={binPreview.gridY}
              widthMm={binPreview.widthMm}
              depthMm={binPreview.depthMm}
              baseHeightMm={binPreview.baseHeightMm}
              wallHeightMm={binPreview.wallHeightMm}
              lipHeightMm={binPreview.lipHeightMm}
            />
          ) : null}
          {showNormalPreview ? (
            <UploadedModel
              key={`model-${modelView.modelId}`}
              modelId={modelView.modelId}
              geometry={modelView.geometry}
              autoOrientation={modelView.autoOrientation}
              userRotation={modelView.userRotation}
              positionOffset={positionOffset}
              binPreview={binPreview}
              previewClearanceMm={binPreview?.previewClearanceMm ?? 0}
              onHorizontalOffsetChange={onHorizontalOffsetChange}
              onPreviewObjectRecessChange={onPreviewObjectRecessChange}
              transformSelected={modelTransformSelected}
              onSelectTransform={onSelectModelTransform}
            />
          ) : null}
          {showBooleanCutoutResult && booleanCutoutRenderGeometry ? (
            <BooleanCutoutMesh geometry={booleanCutoutRenderGeometry} />
          ) : null}
          <FitCameraToModel
            key={`camera-${modelView.modelId}`}
            geometry={modelView.geometry}
            autoOrientation={modelView.autoOrientation}
            userRotation={modelView.userRotation}
            positionOffset={positionOffset}
            fitKey={cameraFitKey}
            binPreview={binPreview}
          />
        </>
      ) : null}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minDistance={2}
        maxDistance={35}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
      />
    </Canvas>
  )
}

export default memo(Scene3D)
