import Scene3D from './Scene3D.jsx'
import WorkspaceUploadModal from './WorkspaceUploadModal.jsx'
import WorkspaceCutoutStatus from './WorkspaceCutoutStatus.jsx'
import GizmoScreenHitAreaOverlay from './GizmoScreenHitAreaOverlay.jsx'
import { GeometryMode } from '../../lib/booleanCutout/geometryMode.js'
import { recordWorkspaceRender } from '../../lib/performance/editorRenderPerf.js'
import './Workspace.css'

export default function Workspace({
  hasModel,
  sceneObjects,
  sharedBinPlacement,
  selectedObject,
  cameraFitKey,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  onSelectObject,
  onPatchObjectPositions,
  selectedObjectIds = [],
  resolveCutoutObject = null,
  snapAlignmentEnabled = true,
  moveSelectionTogether = false,
  onStlLoaded,
  showUploadedModel,
  showBinShellGuide,
  showBooleanCutoutResult,
  booleanCutoutRenderGeometry,
  blankRenderGeometry,
  isUpdatingBlank,
  blankCacheKey = null,
  blankRequestId = null,
  blankError = null,
  blankRequestPending = false,
  showInstantCutouts = true,
  onInstantPreviewStatusChange = null,
  instantPreviewStatusByObjectId = {},
  exactCutterRefreshKey = 0,
  isCutoutStale = false,
  geometryMode = GeometryMode.INTERACTIVE,
  cutoutStatusMessage,
  cutoutStatusTone,
  cutoutError,
}) {
  recordWorkspaceRender()

  return (
    <main className="workspace" aria-label="3D workspace">
      <div className="workspace__viewport">
        <Scene3D
          sceneObjects={sceneObjects}
          sharedBinPlacement={sharedBinPlacement}
          selectedObject={selectedObject}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={onHorizontalOffsetChange}
          onObjectRecessChange={onObjectRecessChange}
          onSelectObject={onSelectObject}
          onPatchObjectPositions={onPatchObjectPositions}
          selectedObjectIds={selectedObjectIds}
          resolveCutoutObject={resolveCutoutObject}
          snapAlignmentEnabled={snapAlignmentEnabled}
          moveSelectionTogether={moveSelectionTogether}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
          blankRenderGeometry={blankRenderGeometry}
          isUpdatingBlank={isUpdatingBlank}
          blankCacheKey={blankCacheKey}
          blankRequestId={blankRequestId}
          blankError={blankError}
          blankRequestPending={blankRequestPending}
          showInstantCutouts={showInstantCutouts}
          onInstantPreviewStatusChange={onInstantPreviewStatusChange}
          instantPreviewStatusByObjectId={instantPreviewStatusByObjectId}
          exactCutterRefreshKey={exactCutterRefreshKey}
          isCutoutStale={isCutoutStale}
          geometryMode={geometryMode}
        />
        <GizmoScreenHitAreaOverlay />
        {hasModel ? (
          <WorkspaceCutoutStatus
            message={cutoutStatusMessage}
            tone={cutoutStatusTone}
            error={cutoutError}
          />
        ) : null}
        {!hasModel ? (
          <WorkspaceUploadModal onStlLoaded={onStlLoaded} />
        ) : null}
      </div>
    </main>
  )
}
