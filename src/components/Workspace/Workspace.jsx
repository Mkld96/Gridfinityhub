import Scene3D from './Scene3D.jsx'
import WorkspaceUploadModal from './WorkspaceUploadModal.jsx'
import WorkspaceCutoutStatus from './WorkspaceCutoutStatus.jsx'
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
  onStlLoaded,
  showUploadedModel,
  showBinShellGuide,
  showBooleanCutoutResult,
  booleanCutoutRenderGeometry,
  cutoutStatusMessage,
  cutoutStatusTone,
  cutoutError,
}) {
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
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
        />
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
