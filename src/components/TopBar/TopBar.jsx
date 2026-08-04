import ExportStlButton from './ExportStlButton.jsx'
import ProjectNameField from './ProjectNameField.jsx'
import { resolveTopBarStatus } from './resolveTopBarStatus.js'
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
  projectName,
  onCommitProjectName,
  statusMessage,
  statusTone,
  multiModelEditing = false,
  onSaveProject,
  onOpenProject,
  projectFileInputRef,
  onProjectFileInputChange,
}) {
  const projectBusy = projectSaving || projectLoading
  const resolvedStatus = resolveTopBarStatus({
    statusMessage,
    statusTone,
    projectDirty,
    multiModelEditing,
  })

  return (
    <header className="top-bar">
      <div className="top-bar__brand">
        <GridfinityMark />
        <span className="top-bar__name">GridfinityHub</span>
      </div>
      <div className="top-bar__right">
        <div className="top-bar__meta">
          <ProjectNameField
            projectName={projectName}
            onCommitProjectName={onCommitProjectName}
            disabled={projectBusy}
          />
          {resolvedStatus ? (
            resolvedStatus.kind === 'multi-model' ? (
              <span
                className={`top-bar__status top-bar__status--${resolvedStatus.tone} top-bar__status--stacked`}
                aria-live={resolvedStatus.ariaLive}
                role={resolvedStatus.role}
              >
                <span className="top-bar__status-lines">
                  <span className="top-bar__status-primary">{resolvedStatus.primary}</span>
                  <span className="top-bar__status-secondary">{resolvedStatus.secondary}</span>
                </span>
                <span
                  className="top-bar__status-info"
                  title={resolvedStatus.tooltip}
                  aria-label={resolvedStatus.tooltip}
                  role="img"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <circle cx="6" cy="6" r="5.25" fill="none" stroke="currentColor" strokeWidth="1" />
                    <rect x="5.25" y="5" width="1.5" height="4" rx="0.5" fill="currentColor" />
                    <circle cx="6" cy="3.25" r="0.85" fill="currentColor" />
                  </svg>
                </span>
              </span>
            ) : (
              <span
                className={`top-bar__status top-bar__status--${resolvedStatus.tone}`}
                aria-live={resolvedStatus.ariaLive}
                role={resolvedStatus.role}
              >
                {resolvedStatus.message}
              </span>
            )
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
      </div>
    </header>
  )
}
