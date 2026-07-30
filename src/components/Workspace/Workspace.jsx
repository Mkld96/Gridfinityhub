import Scene3D from './Scene3D.jsx'
import WorkspaceUploadModal from './WorkspaceUploadModal.jsx'
import WorkspaceCutoutStatus from './WorkspaceCutoutStatus.jsx'
import './Workspace.css'

export default function Workspace({
  modelView,
  positionOffset,
  binPlacement,
  cameraFitKey,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  onStlLoaded,
  modelTransformSelected,
  onSelectModelTransform,
  onDeselectModelTransform,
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
          modelView={modelView}
          positionOffset={positionOffset}
          binPlacement={binPlacement}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={onHorizontalOffsetChange}
          onObjectRecessChange={onObjectRecessChange}
          modelTransformSelected={modelTransformSelected}
          onSelectModelTransform={onSelectModelTransform}
          onDeselectModelTransform={onDeselectModelTransform}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
        />
        {modelView ? (
          <WorkspaceCutoutStatus
            message={cutoutStatusMessage}
            tone={cutoutStatusTone}
            error={cutoutError}
          />
        ) : null}
        {!modelView ? (
          <WorkspaceUploadModal onStlLoaded={onStlLoaded} />
        ) : null}
      </div>
    </main>
  )
}
