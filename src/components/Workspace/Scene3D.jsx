import { memo, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import SlicerGrid from './SlicerGrid.jsx'
import UploadedModel from './UploadedModel.jsx'
import FitCameraToModel from './FitCameraToModel.jsx'
import BooleanCutoutMesh from './BooleanCutoutMesh.jsx'
import BinShellGuide from './BinShellGuide.jsx'
import SceneEnvironment from './SceneEnvironment.jsx'
import WorkspaceOrbitControls from './WorkspaceOrbitControls.jsx'
import { cutoutObjectToModelView } from '../../lib/cutoutObjects/cutoutObjectState.js'

function Scene3D({
  sceneObjects = [],
  sharedBinPlacement,
  selectedObject,
  cameraFitKey = 0,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  onSelectObject,
  showUploadedModel = false,
  showBinShellGuide = false,
  showBooleanCutoutResult = false,
  booleanCutoutRenderGeometry = null,
}) {
  const handlePointerMissed = useCallback(() => {}, [])

  const selectedModelView = selectedObject
    ? cutoutObjectToModelView(selectedObject)
    : null
  const selectedSceneEntry = sceneObjects.find((entry) => entry.isSelected)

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
      {sceneObjects.length > 0 ? (
        <>
          {showBinShellGuide && sharedBinPlacement ? (
            <BinShellGuide
              widthMm={sharedBinPlacement.widthMm}
              depthMm={sharedBinPlacement.depthMm}
              heightMm={sharedBinPlacement.heightMm}
              baseHeightMm={sharedBinPlacement.baseHeightMm}
            />
          ) : null}
          {showUploadedModel
            ? sceneObjects.map(({ object, binPlacement, positionOffset, isSelected, guideVisible }) => (
                <UploadedModel
                  key={`model-${object.id}`}
                  modelId={object.id}
                  geometry={object.geometry}
                  autoOrientation={object.autoOrientation}
                  userRotation={object.userRotation}
                  positionOffset={positionOffset}
                  binPlacement={binPlacement}
                  onHorizontalOffsetChange={onHorizontalOffsetChange}
                  onObjectRecessChange={onObjectRecessChange}
                  isSelected={isSelected}
                  guideVisible={guideVisible}
                  onSelect={() => onSelectObject?.(object.id)}
                />
              ))
            : null}
          {showBooleanCutoutResult && booleanCutoutRenderGeometry ? (
            <BooleanCutoutMesh geometry={booleanCutoutRenderGeometry} />
          ) : null}
          {selectedModelView && selectedSceneEntry ? (
            <FitCameraToModel
              geometry={selectedModelView.geometry}
              autoOrientation={selectedModelView.autoOrientation}
              userRotation={selectedModelView.userRotation}
              positionOffset={selectedSceneEntry.positionOffset}
              fitKey={cameraFitKey}
              binPlacement={sharedBinPlacement}
            />
          ) : null}
        </>
      ) : null}
      <WorkspaceOrbitControls />
    </Canvas>
  )
}

export default memo(Scene3D)
