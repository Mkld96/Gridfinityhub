import { memo, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import SlicerGrid from './SlicerGrid.jsx'
import UploadedModel from './UploadedModel.jsx'
import FitCameraToModel from './FitCameraToModel.jsx'
import EditorBinMesh from './EditorBinMesh.jsx'
import ModelDisplayErrorBoundary from './ModelDisplayErrorBoundary.jsx'
import AlignmentGuides from './AlignmentGuides.jsx'
import SceneEnvironment from './SceneEnvironment.jsx'
import WorkspaceOrbitControls from './WorkspaceOrbitControls.jsx'
import TransformInteractionRecovery from './TransformInteractionRecovery.jsx'
import WorkspacePointerRouter from './WorkspacePointerRouter.jsx'
import GizmoScreenHitAreaTracker from './GizmoScreenHitAreaTracker.jsx'
import { cutoutObjectToModelView } from '../../lib/cutoutObjects/cutoutObjectState.js'
import {
  canRenderInstantCutouts,
  isMultiObjectEditor,
  shouldMountInstantCutouts,
  shouldShowInstantCutouts,
} from '../../lib/booleanCutout/instantCutoutPolicy.js'
import { isStencilBufferSupported, logStencilBufferAvailability } from '../../lib/booleanCutout/instantCutoutMaterials.js'
import {
  getStencilBufferSupported,
  setStencilBufferSupported,
} from '../../lib/booleanCutout/stencilSupport.js'
import InstantCutoutVolumePass from './InstantCutoutVolumePass.jsx'
import InstantCutoutPassDiagnostics from './InstantCutoutPassDiagnostics.jsx'
import InstantCutoutExperimentalCleanup from './InstantCutoutExperimentalCleanup.jsx'
import WorkspaceRenderOwnerDiagnostics from './WorkspaceRenderOwnerDiagnostics.jsx'
import EditorBinRenderPolicyDiagnostics from './EditorBinRenderPolicyDiagnostics.jsx'
import {
  computeExactResultIsCurrent,
} from '../../lib/booleanCutout/editorBinRenderPolicy.js'
import { GeometryMode } from '../../lib/booleanCutout/geometryMode.js'
import { diagnosticsEnabled } from '../../lib/diagnostics/gridfinityDiagnostics.js'

function Scene3D({
  sceneObjects = [],
  sharedBinPlacement,
  selectedObject,
  cameraFitKey = 0,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  onSelectObject,
  onPatchObjectPositions,
  onTransformTransactionStart,
  onTransformDragCommit,
  selectedObjectIds = [],
  resolveCutoutObject = null,
  snapAlignmentEnabled = true,
  moveSelectionTogether = false,
  showUploadedModel = false,
  showEditorBlank = false,
  showBinShellGuide = false,
  showBooleanCutoutResult = false,
  booleanCutoutRenderGeometry = null,
  exactResultFingerprint = null,
  currentCutoutFingerprint = null,
  blankRenderGeometry = null,
  isUpdatingBlank = false,
  blankCacheKey = null,
  blankRequestId = null,
  blankError = null,
  blankRequestPending = false,
  showInstantCutouts = true,
  onInstantPreviewStatusChange = null,
  instantPreviewStatusByObjectId = {},
  exactCutterRefreshKey = 0,
  isCutoutStale = false,
  cutoutRequired = true,
  geometryMode = GeometryMode.INTERACTIVE,
}) {
  const [stencilSupported, setStencilSupportedState] = useState(
    getStencilBufferSupported(),
  )

  const selectedModelView = selectedObject
    ? cutoutObjectToModelView(selectedObject)
    : null
  const selectedSceneEntry = sceneObjects.find((entry) => entry.isSelected)

  const showBlankLayer = showEditorBlank || showBinShellGuide
  const hasEditorBin = Boolean(sharedBinPlacement) && sceneObjects.length > 0

  const enabledObjectCount = useMemo(
    () => sceneObjects.filter((entry) => entry.cutoutEnabled).length,
    [sceneObjects],
  )

  const multiObjectEditor = isMultiObjectEditor(enabledObjectCount)

  const enabledObjectIds = useMemo(
    () =>
      sceneObjects
        .filter((entry) => entry.cutoutEnabled)
        .map((entry) => entry.object.id),
    [sceneObjects],
  )

  const closedProxyCount = useMemo(() => {
    return enabledObjectIds.filter((objectId) => {
      const status = instantPreviewStatusByObjectId[objectId]
      return (
        status &&
        status.displayProxyStatus === 'ready' &&
        status.unavailable !== true
      )
    }).length
  }, [enabledObjectIds, instantPreviewStatusByObjectId])

  const showInstantCutoutsActive = useMemo(
    () =>
      shouldShowInstantCutouts({
        showInstantCutoutsSetting: showInstantCutouts,
        enabledObjectCount,
        hasCutoutObjects: sceneObjects.length > 0,
        stencilSupported,
      }),
    [
      showInstantCutouts,
      enabledObjectCount,
      sceneObjects.length,
      stencilSupported,
    ],
  )

  const shouldMountInstantCutoutsActive = useMemo(
    () =>
      shouldMountInstantCutouts({
        isMultiObjectEditor: multiObjectEditor,
        stencilAvailable: stencilSupported,
      }) && showInstantCutoutsActive,
    [multiObjectEditor, stencilSupported, showInstantCutoutsActive],
  )

  const canRenderInstantCutoutsActive = useMemo(
    () =>
      canRenderInstantCutouts({
        isMultiObjectEditor: multiObjectEditor,
        stencilAvailable: stencilSupported,
        closedProxyCount,
      }) && showInstantCutoutsActive,
    [multiObjectEditor, stencilSupported, closedProxyCount, showInstantCutoutsActive],
  )

  const exactResultIsCurrent = useMemo(
    () =>
      computeExactResultIsCurrent({
        exactResultGeometry: booleanCutoutRenderGeometry,
        exactResultFingerprint,
        currentCutoutFingerprint,
        exactResultStale: isCutoutStale,
      }),
    [
      booleanCutoutRenderGeometry,
      exactResultFingerprint,
      currentCutoutFingerprint,
      isCutoutStale,
    ],
  )

  return (
    <Canvas
      className="workspace__canvas"
      camera={{ position: [4, 3.5, 4], fov: 45, near: 0.1, far: 200 }}
      gl={{ antialias: true, stencil: true }}
      dpr={[1, 2]}
      frameloop="always"
      onCreated={({ gl, raycaster }) => {
        raycaster.params.Line = { threshold: 4 }
        raycaster.params.Points = { threshold: 4 }

        const supported = isStencilBufferSupported(gl)
        setStencilBufferSupported(supported)
        setStencilSupportedState(supported)
        logStencilBufferAvailability(gl)
        if (!supported && diagnosticsEnabled) {
          console.warn(
            '[instant-cutout] stencil buffer unsupported; display holes disabled',
          )
        }
      }}
    >
      <SceneEnvironment />
      <SlicerGrid />
      <InstantCutoutExperimentalCleanup />
      {hasEditorBin ? (
        <>
          <EditorBinRenderPolicyDiagnostics
            active={hasEditorBin && showUploadedModel}
            enabledObjectCount={enabledObjectCount}
            instantCutoutMounted={shouldMountInstantCutoutsActive}
            exactResultGeometry={booleanCutoutRenderGeometry}
            blankGeometry={blankRenderGeometry}
            exactResultStale={isCutoutStale}
            exactResultFingerprint={exactResultFingerprint}
            currentCutoutFingerprint={currentCutoutFingerprint}
            geometryMode={geometryMode}
            blankRequestPending={blankRequestPending || isUpdatingBlank}
            blankCacheKey={blankCacheKey}
            blankRequestId={blankRequestId}
            blankError={blankError}
          />
          <WorkspaceRenderOwnerDiagnostics
            enabledObjectCount={enabledObjectCount}
            instantCutoutOwnerMounted={shouldMountInstantCutoutsActive}
          />
          {shouldMountInstantCutoutsActive ? (
            <>
              <InstantCutoutVolumePass
                enabledObjectCount={enabledObjectCount}
                masksReady={canRenderInstantCutoutsActive}
              />
              <InstantCutoutPassDiagnostics
                enabledObjectCount={enabledObjectCount}
                enabledObjectIds={enabledObjectIds}
                closedProxyCount={closedProxyCount}
                componentMounted
                eligibleObjectCount={enabledObjectIds.length}
                masksReady={canRenderInstantCutoutsActive}
              />
            </>
          ) : null}
          <group name="cutout-objects">
            {showUploadedModel
              ? sceneObjects.map(
                  ({
                    object,
                    binPlacement,
                    positionOffset,
                    isSelected,
                    isMultiSelected,
                    guideVisible,
                    cutoutEnabled,
                  }) => (
                  <ModelDisplayErrorBoundary
                    key={object.id}
                    modelId={object.id}
                    modelName={object.name}
                  >
                  <UploadedModel
                    modelId={object.id}
                    geometry={object.geometry}
                    meshRevision={object.meshRevision ?? 0}
                    viewRevision={object.viewRevision ?? 0}
                    assetId={object.assetId ?? null}
                    modelName={object.name}
                    autoOrientation={object.autoOrientation}
                    userRotation={object.userRotation}
                    objectScale={object.scale}
                    positionOffset={positionOffset}
                    binPlacement={binPlacement}
                    onHorizontalOffsetChange={onHorizontalOffsetChange}
                    onObjectRecessChange={onObjectRecessChange}
                    onPatchObjectPositions={onPatchObjectPositions}
                    onTransformTransactionStart={onTransformTransactionStart}
                    onTransformDragCommit={onTransformDragCommit}
                    isSelected={isSelected}
                    isMultiSelected={isMultiSelected}
                    selectedObjectIds={selectedObjectIds}
                    sceneObjects={sceneObjects}
                    sharedBinPlacement={sharedBinPlacement}
                    snapAlignmentEnabled={snapAlignmentEnabled}
                    moveSelectionTogether={moveSelectionTogether}
                    guideVisible={guideVisible}
                    cutoutEnabled={cutoutEnabled}
                    isMultiObjectEditor={multiObjectEditor}
                    showInstantCutouts={shouldMountInstantCutoutsActive}
                    onInstantPreviewStatusChange={onInstantPreviewStatusChange}
                    exactCutterRefreshKey={exactCutterRefreshKey}
                  />
                  </ModelDisplayErrorBoundary>
                ))
              : null}
          </group>
          <group name="gridfinity-editor">
            <EditorBinMesh
              enabledObjectCount={enabledObjectCount}
              blankGeometry={blankRenderGeometry}
              exactGeometry={booleanCutoutRenderGeometry}
              exactResultFingerprint={exactResultFingerprint}
              currentCutoutFingerprint={currentCutoutFingerprint}
              exactResultIsCurrent={exactResultIsCurrent}
              exactResultStale={isCutoutStale}
              isGenerating={geometryMode === GeometryMode.GENERATING_EXACT}
              isUpdatingBlank={isUpdatingBlank}
              useInstantCutoutMask={shouldMountInstantCutoutsActive}
              cutoutRequired={cutoutRequired}
            />
          </group>
          <AlignmentGuides />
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
      <GizmoScreenHitAreaTracker selectedObjectId={selectedObject?.id ?? null} />
      <WorkspacePointerRouter
        selectedObjectId={selectedObject?.id ?? null}
        selectedObjectIds={selectedObjectIds}
        onSelectObject={onSelectObject}
        resolveCutoutObject={resolveCutoutObject}
      />
      <TransformInteractionRecovery />
    </Canvas>
  )
}

export default memo(Scene3D)
