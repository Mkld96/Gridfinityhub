import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  buildPersistentModelStatusRows,
  buildSupplementalStatusRows,
} from './buildSidebarStatusRows.js'
import './ModelAnalysisStatus.css'

function StatusRow({ row }) {
  return (
    <li
      className={`model-analysis-status__item model-analysis-status__item--${row.variant}`}
      aria-live={row.ariaLive}
      role={row.role}
      title={row.title}
    >
      {row.message}
    </li>
  )
}

export default function ModelAnalysisStatus({
  hasModel,
  statusMessage = null,
  statusTone = null,
  projectDirty = false,
  multiModelEditing = false,
}) {
  const supplementalRows = useMemo(
    () =>
      buildSupplementalStatusRows({
        statusMessage,
        statusTone,
        projectDirty,
        multiModelEditing,
      }),
    [statusMessage, statusTone, projectDirty, multiModelEditing],
  )

  const persistentRows = useMemo(
    () => buildPersistentModelStatusRows(hasModel),
    [hasModel],
  )

  const loggedRef = useRef(false)
  useLayoutEffect(() => {
    if (!import.meta.env.DEV || loggedRef.current) {
      return
    }
    loggedRef.current = true
    const allRows = [...supplementalRows, ...persistentRows]
    console.info('[status-panel-restored]', {
      hasSuccessDot: allRows.some((row) => row.variant === 'ok'),
      hasErrorDot: allRows.some((row) => row.variant === 'error'),
      persistentRowCount: persistentRows.length,
      hasUnsavedRow: allRows.some((row) => row.message === 'Unsaved changes'),
      temporaryMessageVisible: Boolean(statusMessage),
    })
  }, [persistentRows, supplementalRows, statusMessage])

  const idleOnly =
    !hasModel &&
    supplementalRows.length === 0 &&
    persistentRows.length === 1 &&
    persistentRows[0]?.variant === 'idle'

  if (idleOnly) {
    return (
      <p
        className="model-analysis-status model-analysis-status--idle"
        aria-live={persistentRows[0].ariaLive}
        role={persistentRows[0].role}
      >
        {persistentRows[0].message}
      </p>
    )
  }

  const displayRows = [
    ...supplementalRows,
    ...persistentRows.map((row) =>
      row.variant === 'idle' ? { ...row, variant: 'muted' } : row,
    ),
  ]

  return (
    <ul className="model-analysis-status">
      {displayRows.map((row) => (
        <StatusRow key={`${row.variant}:${row.message}`} row={row} />
      ))}
    </ul>
  )
}
