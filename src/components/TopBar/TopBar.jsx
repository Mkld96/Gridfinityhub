import ExportStlButton from './ExportStlButton.jsx'
import './TopBar.css'

function GridfinityMark() {
  return (
    <svg
      className="top-bar__mark"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="8" height="8" rx="1" fill="currentColor" opacity="0.9" />
      <rect x="13" y="3" width="8" height="8" rx="1" fill="currentColor" opacity="0.5" />
      <rect x="3" y="13" width="8" height="8" rx="1" fill="currentColor" opacity="0.5" />
      <rect x="13" y="13" width="8" height="8" rx="1" fill="currentColor" opacity="0.35" />
    </svg>
  )
}

export default function TopBar({
  exportDisabled,
  exportLoading,
  exportLabel,
  exportSummary,
  onExportStl,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  projectDirty,
  projectSaving,
  projectLoading,
  projectLoadLabel,
  projectFeedback,
  projectFeedbackTone,
  onSaveProject,
  onOpenProject,
  projectFileInputRef,
  onProjectFileInputChange,
}) {
  const projectBusy = projectSaving || projectLoading

  return (
    <header className="top-bar">
      <div className="top-bar__brand">
        <GridfinityMark />
        <span className="top-bar__name">GridfinityHub</span>
        {projectDirty ? (
          <span className="top-bar__dirty" aria-live="polite">
            Unsaved changes
          </span>
        ) : null}
      </div>
      <div className="top-bar__actions">
        <button
          type="button"
          className="top-bar__project-button"
          onClick={onUndo}
          disabled={!canUndo || projectBusy}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          Undo
        </button>
        <button
          type="button"
          className="top-bar__project-button"
          onClick={onRedo}
          disabled={!canRedo || projectBusy}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          Redo
        </button>
        <input
          ref={projectFileInputRef}
          type="file"
          accept=".json,.gfh.json,application/json"
          className="top-bar__file-input"
          onChange={onProjectFileInputChange}
          tabIndex={-1}
          aria-hidden="true"
        />
        <button
          type="button"
          className="top-bar__project-button"
          onClick={onOpenProject}
          disabled={projectBusy}
          aria-busy={projectLoading || undefined}
          title="Open project"
        >
          {projectLoading && projectLoadLabel ? (
            projectLoadLabel
          ) : (
            <>
              <span className="top-bar__label-long">Open project</span>
              <span className="top-bar__label-short">Open</span>
            </>
          )}
        </button>
        <button
          type="button"
          className="top-bar__project-button"
          onClick={onSaveProject}
          disabled={projectBusy}
          aria-busy={projectSaving || undefined}
          title="Save project"
        >
          {projectSaving ? (
            <>
              <span className="top-bar__label-long">Saving project…</span>
              <span className="top-bar__label-short">Saving…</span>
            </>
          ) : (
            <>
              <span className="top-bar__label-long">Save project</span>
              <span className="top-bar__label-short">Save</span>
            </>
          )}
        </button>
        <ExportStlButton
          disabled={exportDisabled || projectBusy}
          loading={exportLoading}
          label={exportLabel}
          onClick={onExportStl}
          exportSummary={exportSummary}
        />
      </div>
      {projectFeedback ? (
        <div
          className={`top-bar__feedback top-bar__feedback--${projectFeedbackTone ?? 'info'}`}
          role="status"
        >
          {projectFeedback}
        </div>
      ) : null}
    </header>
  )
}
