export const MULTI_MODEL_STATUS_TOOLTIP =
  'In the editor, blue objects are placement guides on an uncut blank. Export still generates exact cutouts for all enabled models.'

/**
 * Single right-side status channel:
 * errors beat transient success, success beats multi-model hint, multi-model beats dirty hint.
 */
export function resolveTopBarStatus({
  statusMessage = null,
  statusTone = null,
  projectDirty = false,
  multiModelEditing = false,
}) {
  if (statusMessage && statusTone === 'error') {
    return {
      kind: 'message',
      message: statusMessage,
      tone: 'error',
      ariaLive: 'assertive',
      role: 'alert',
    }
  }

  if (statusMessage) {
    return {
      kind: 'message',
      message: statusMessage,
      tone: statusTone ?? 'success',
      ariaLive: 'polite',
      role: 'status',
    }
  }

  if (multiModelEditing) {
    return {
      kind: 'multi-model',
      primary: 'Multi-model editing',
      secondary: 'Exact cutouts will be generated during export',
      tone: 'info',
      ariaLive: 'polite',
      role: 'status',
      tooltip: MULTI_MODEL_STATUS_TOOLTIP,
    }
  }

  if (projectDirty) {
    return {
      kind: 'message',
      message: 'Unsaved changes',
      tone: 'muted',
      ariaLive: 'polite',
      role: 'status',
    }
  }

  return null
}
