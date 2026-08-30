import Scene3D from './Scene3D.jsx'
import WorkspaceUploadModal from './WorkspaceUploadModal.jsx'
import WorkspaceCutoutStatus from './WorkspaceCutoutStatus.jsx'
import GizmoScreenHitAreaOverlay from './GizmoScreenHitAreaOverlay.jsx'
import SidebarToggle from './SidebarToggle.jsx'
import { GeometryMode } from '../../lib/booleanCutout/geometryMode.js'
import { recordWorkspaceRender } from '../../lib/performance/editorRenderPerf.js'
import './Workspace.css'

export default function Workspace({
  leftSidebarOpen = true,
  onToggleLeftSidebar,
  hasModel,
  sceneObjects,
  sharedBinPlacement,
  selectedObject,
  cameraFitKey,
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
  onStlLoaded,
  showUploadedModel,
  showBinShellGuide,
  showBooleanCutoutResult,
  booleanCutoutRenderGeometry,
  exactResultFingerprint = null,
  currentCutoutFingerprint = null,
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
  cutoutRequired = true,
  geometryMode = GeometryMode.INTERACTIVE,
  cutoutStatusMessage,
  cutoutStatusTone,
  cutoutError,
}) {
  recordWorkspaceRender()

  return (
    <main className="workspace" aria-label="3D workspace">
      <div className="workspace__viewport">
        {onToggleLeftSidebar ? (
          <SidebarToggle
            isOpen={leftSidebarOpen}
            onToggle={onToggleLeftSidebar}
          />
        ) : null}
        <Scene3D
          sceneObjects={sceneObjects}
          sharedBinPlacement={sharedBinPlacement}
          selectedObject={selectedObject}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={onHorizontalOffsetChange}
          onObjectRecessChange={onObjectRecessChange}
          onSelectObject={onSelectObject}
          onPatchObjectPositions={onPatchObjectPositions}
          onTransformTransactionStart={onTransformTransactionStart}
          onTransformDragCommit={onTransformDragCommit}
          selectedObjectIds={selectedObjectIds}
          resolveCutoutObject={resolveCutoutObject}
          snapAlignmentEnabled={snapAlignmentEnabled}
          moveSelectionTogether={moveSelectionTogether}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
          exactResultFingerprint={exactResultFingerprint}
          currentCutoutFingerprint={currentCutoutFingerprint}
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
          cutoutRequired={cutoutRequired}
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
