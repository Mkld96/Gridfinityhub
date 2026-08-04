import { useLayoutEffect, useRef } from 'react'
import ExportStlButton from './ExportStlButton.jsx'
import ProjectNameField from './ProjectNameField.jsx'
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
  projectSaving,
  projectLoading,
  projectLoadLabel,
  projectName,
  onCommitProjectName,
  onSaveProject,
  onOpenProject,
  projectFileInputRef,
  onProjectFileInputChange,
}) {
  const projectBusy = projectSaving || projectLoading
  const topBarRef = useRef(null)
  const projectNameRef = useRef(null)
  const loggedLayoutRef = useRef(false)

  useLayoutEffect(() => {
    if (!import.meta.env.DEV || loggedLayoutRef.current) {
      return
    }

    const topBar = topBarRef.current
    const projectNameInput = projectNameRef.current
    const leftGroup = topBar?.querySelector('.top-bar__brand')
    const rightGroup = topBar?.querySelector('.top-bar__right')

    if (!topBar || !projectNameInput || !leftGroup || !rightGroup) {
      return
    }

    loggedLayoutRef.current = true
    const topBarRect = topBar.getBoundingClientRect()
    const projectNameRect = projectNameInput.getBoundingClientRect()

    console.info('[topbar-layout]', {
      projectNameParentClass: projectNameInput.parentElement?.className ?? null,
      leftGroupContainsProjectName: leftGroup.contains(projectNameInput),
      rightGroupContainsProjectName: rightGroup.contains(projectNameInput),
      projectNameRect: {
        left: projectNameRect.left,
        right: projectNameRect.right,
        width: projectNameRect.width,
      },
      topBarRect: {
        left: topBarRect.left,
        right: topBarRect.right,
        width: topBarRect.width,
      },
      projectNameInLeftHalf:
        projectNameRect.left < topBarRect.left + topBarRect.width / 2,
    })
  }, [])

  return (
    <header className="top-bar" ref={topBarRef}>
      <div className="top-bar__brand">
        <GridfinityMark />
        <span className="top-bar__name">GridfinityHub</span>
        <ProjectNameField
          ref={projectNameRef}
          projectName={projectName}
          onCommitProjectName={onCommitProjectName}
          disabled={projectBusy}
        />
      </div>
      <div className="top-bar__right">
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
