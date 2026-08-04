export const MULTI_MODEL_STATUS_TOOLTIP =
  'In the editor, blue objects are placement guides on an uncut blank. Export still generates exact cutouts for all enabled models.'

const DUPLICATE_SAVED_MESSAGES = new Set(['project saved'])

function isDuplicateSavedStatusMessage(statusMessage, statusTone, projectDirty) {
  if (statusTone !== 'success' || projectDirty || !statusMessage) {
    return false
  }
  return DUPLICATE_SAVED_MESSAGES.has(statusMessage.trim().toLowerCase())
}

/**
 * Supplemental Status rows (project/temporary/multi-model).
 * Persistent model-analysis rows are appended separately in ModelAnalysisStatus.
 */
export function buildSupplementalStatusRows({
  statusMessage = null,
  statusTone = null,
  projectDirty = false,
  multiModelEditing = false,
}) {
  const rows = []

  if (statusMessage && statusTone === 'error') {
    rows.push({
      message: statusMessage,
      variant: 'error',
      ariaLive: 'assertive',
      role: 'alert',
      temporary: false,
    })
  } else if (
    statusMessage &&
    !isDuplicateSavedStatusMessage(statusMessage, statusTone, projectDirty)
  ) {
    rows.push({
      message: statusMessage,
      variant: 'ok',
      ariaLive: 'polite',
      role: 'status',
      temporary: true,
    })
  }

  if (projectDirty) {
    rows.push({
      message: 'Unsaved changes',
      variant: 'warning',
      ariaLive: 'polite',
      role: 'status',
    })
  } else {
    rows.push({
      message: 'Saved',
      variant: 'ok',
      ariaLive: 'polite',
      role: 'status',
    })
  }

  if (multiModelEditing) {
    rows.push({
      message: 'Multi-model editing',
      variant: 'info',
      ariaLive: 'polite',
      role: 'status',
      title: MULTI_MODEL_STATUS_TOOLTIP,
    })
    rows.push({
      message: 'Exact cutouts will be generated during export',
      variant: 'muted',
      ariaLive: 'polite',
      role: 'status',
    })
  }

  return rows
}

/** Persistent model-analysis rows from pre-UI-change Status section (a757ac6^). */
export function buildPersistentModelStatusRows(hasModel) {
  if (!hasModel) {
    return [
      {
        message: 'Waiting for an STL upload.',
        variant: 'idle',
        ariaLive: 'polite',
        role: 'status',
      },
    ]
  }

  return [
    {
      message: 'Model loaded and oriented on the build plate',
      variant: 'ok',
    },
    {
      message: 'Measurements and grid suggestion updated',
      variant: 'ok',
    },
  ]
}
