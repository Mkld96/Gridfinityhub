import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import SlicerGrid from './SlicerGrid.jsx'
import UploadedModel from './UploadedModel.jsx'
import FitCameraToModel from './FitCameraToModel.jsx'
import GridfinityBinPreview, {
  buildGridfinityPreviewKey,
} from './GridfinityBinPreview.jsx'

const WORKSPACE_BG = '#18191c'

function TestObject() {
  return (
    <mesh position={[0, 0.5, 0]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#3b82f6" metalness={0.15} roughness={0.45} />
    </mesh>
  )
}

export default function Scene3D({
  modelView,
  positionOffset,
  binPreview,
  cameraFitKey = 0,
  onHorizontalOffsetChange,
  onPreviewObjectRecessChange,
}) {
  return (
    <Canvas
      className="workspace__canvas"
      camera={{ position: [4, 3.5, 4], fov: 45, near: 0.1, far: 200 }}
      gl={{ antialias: true }}
      dpr={[1, 2]}
    >
      <color attach="background" args={[WORKSPACE_BG]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#8b8fa3', '#1a1b1e', 0.4]} />
      <directionalLight position={[6, 10, 4]} intensity={1} />
      <SlicerGrid />
      {modelView ? (
        <>
          {binPreview?.visible ? (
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
          />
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
      ) : (
        <TestObject />
      )}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minDistance={2}
        maxDistance={35}
        maxPolarAngle={Math.PI / 2 - 0.05}
      />
    </Canvas>
  )
}
