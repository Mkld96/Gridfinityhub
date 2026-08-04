import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  buildBooleanCutoutGenerationFingerprint,
  buildCutoutGenerationFingerprintContext,
  isBooleanCutoutResultStale,
} from '../lib/booleanCutout/booleanCutoutGenerationFingerprint.js'
import {
  CUTOUT_REGEN_DEBOUNCE_MS,
  CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS,
  CUTOUT_REGEN_SLIDER_DEBOUNCE_MS,
  CUTOUT_REGEN_TRANSFORM_DEBOUNCE_MS,
} from '../lib/booleanCutout/cutoutRegenerationConstants.js'
import { CutoutResultCache } from '../lib/booleanCutout/cutoutResultCache.js'
import { disposeBooleanCutoutGeometryPair } from '../lib/booleanCutout/manifoldToThreeGeometry.js'
import {
  cancelActiveBooleanCutout,
  isBooleanCutoutCancelledError,
  runBooleanCutoutJob,
  buildBooleanCutoutJobInput,
} from '../lib/booleanCutout/runBooleanCutoutJob.js'
import { clearNormalizedCutterCacheForModel } from '../lib/booleanCutout/normalizedCutterCache.js'
import { clearDisplayCutterGeometryForModel } from '../lib/booleanCutout/displayCutterGeometry.js'
import { clearDisplayGeometryCacheForModel } from '../lib/modelOrientation/displayGeometryCache.js'
import { formatBooleanCutoutFailure } from '../lib/booleanCutout/formatBooleanCutoutFailure.js'
import { exportBooleanCutoutStl } from '../lib/booleanCutout/exportBooleanCutoutStl.js'
import { formatExportCutterFailure } from '../lib/booleanCutout/formatExportCutterFailure.js'
import { buildMultiObjectExportSnapshot } from '../lib/booleanCutout/buildMultiObjectExportSnapshot.js'
import {
  logMultiExportComplete,
  logMultiExportCutter,
  logMultiExportStart,
} from '../lib/booleanCutout/multiObjectExportDiagnostics.js'
import { runExactExportJob } from '../lib/booleanCutout/runExactExportJob.js'
import {
  buildExportSummary,
  ExportPhase,
  getExportButtonLabel,
  isExportInProgress,
} from '../lib/booleanCutout/exportUiState.js'
import {
  formatExportValidationUserMessage,
  logExportValidationDiagnostics,
} from '../lib/booleanCutout/formatExportValidationUserMessage.js'
import { validateBooleanCutoutForExport } from '../lib/booleanCutout/validateBooleanCutoutExport.js'
import {
  getCutoutObjectsSignature,
  getEnabledCutoutObjects,
} from '../lib/cutoutObjects/cutoutObjectState.js'
import {
  isCameraInteracting,
  onCameraInteractionEnd,
  isEditorInteracting,
  onEditorInteractingChange,
} from '../lib/workspace/editorInteraction.js'
import {
  GeometryMode,
  getBackgroundExactDebounceMs,
  getEditorStatusLabel,
} from '../lib/booleanCutout/geometryMode.js'
import {
  CutoutRequestType,
  isHistoryExactScheduleTrigger,
  isInitialExactScheduleTrigger,
  resolveEditorSceneVisibility,
  resolveExactScheduleSkipReason,
  shouldRunBackgroundExactGeneration,
} from '../lib/booleanCutout/cutoutRegenerationPolicy.js'
import {
  logCutoutResultDiscarded,
  logHistoryCutoutRegeneration,
  logHistoryCutoutSync,
} from '../lib/booleanCutout/cutoutHistoryDiagnostics.js'
import {
  logCenterModelDebounce,
  logCenterModelRegeneration,
  logCenterModelResult,
  logCenterModelSchedule,
  logCenterModelFingerprint,
} from '../lib/project/centerModelDiagnostics.js'
import {
  logCenterTraceFailed,
  logCenterTraceRenderPolicy,
  logCenterTraceSchedule,
  logCenterTraceStateCommitted,
  logCenterTraceWorkerResult,
  logCenterTraceWorkerStart,
  resolveCenterTraceRenderSource,
} from '../lib/project/centerModelTrace.js'
import { extractObjectTransformFields } from '../lib/project/transformHistory.js'
import {
  beginInteractionRegenerationSession,
  getEditorRenderPerfCounters,
  logInteractionRegenerationTimings,
  logSingleObjectRegeneration,
  recordInteractionBooleanRequestStart,
  recordInteractionBufferGeometryApplied,
  recordInteractionExactVisible,
  recordInteractionSchedule,
  recordInteractionWorkerComplete,
  recordSingleObjectSchedule,
} from '../lib/performance/editorRenderPerf.js'
import {
  getInitialPhase,
  logScheduleCutout,
  logSkippedDuplicateBooleanRequest,
  logUploadPerfSummary,
  markInitialExactScheduleAccepted,
  markInitialPhaseComplete,
  perfMark,
  recordBooleanCacheReplay,
  recordBooleanRequestStarted,
  recordBooleanRequestSuperseded,
  releaseExactGenerationStart,
  shouldSkipDuplicateInitialExactSchedule,
  shouldSuppressUploadSettlingFingerprintChange,
  tryClaimExactGenerationStart,
  tryClaimUploadInitSchedule,
  classifyBooleanRequest,
  clearInitialExactScheduleAcceptance,
} from '../lib/performance/uploadCutoutPerf.js'
import {
  computeHasValidCutoutResult,
  computeIsCutoutStale,
} from './cutoutRegenerationDerived.js'
import {
  consumeFirstUploadSchedule,
  createUploadInitScheduleState,
  markFirstUploadScheduleQueued,
  markUploadInitReady,
  shouldQueueFirstUploadSchedule,
} from '../lib/booleanCutout/uploadInitSchedule.js'
import { isUploadBooleanReady } from '../lib/booleanCutout/uploadBooleanReadiness.js'
import { computeCutoutOverlapSummary } from '../lib/booleanCutout/cutoutOverlapSummary.js'
import {
  buildInitialVsTransformCutoutPayload,
  logCutoutOverlapSummary,
  logInitialVsTransformCutout,
} from '../lib/booleanCutout/initialCutoutDiagnostics.js'
import { useGridfinityBlank } from './useGridfinityBlank.js'

function buildJobParams({
  cutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  return {
    cutoutObjects,
    gridfinitySettings,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  }
}

/**
 * Automatic debounced boolean cutout regeneration — latest-request-only, no job queue.
 */
export function useCutoutRegeneration({
  cutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  devToolsEnabled,
  isInitializingUploadRef,
  uploadBooleanReadinessRef = null,
  accurateBackgroundModel = true,
  historyCutoutSyncRef = null,
  centerModelRegenerationRef = null,
  pendingCenterOperationRef = null,
  projectNameRef = null,
}) {
  const [geometryMode, setGeometryMode] = useState(GeometryMode.INTERACTIVE)
  const [booleanCutoutRenderGeometry, setBooleanCutoutRenderGeometry] =
    useState(null)
  const [cutoutSessionKey, setCutoutSessionKey] = useState(null)
  const [cutoutError, setCutoutError] = useState(null)
  const [exactResultFingerprint, setExactResultFingerprint] = useState(null)
  const [exportPhase, setExportPhase] = useState(ExportPhase.IDLE)
  const [exportProgressDetail, setExportProgressDetail] = useState(null)
  const [exportFeedback, setExportFeedback] = useState(null)
  const [exportFeedbackTone, setExportFeedbackTone] = useState('info')
  const exportInFlightRef = useRef(false)
  const [devUndersideFlushDiagnostics, setDevUndersideFlushDiagnostics] =
    useState(null)

  const authoritativeRef = useRef(null)
  const renderGeometryRef = useRef(null)
  const storedFingerprintRef = useRef(null)
  const latestRequestIdRef = useRef(0)
  const activeRequestIdRef = useRef(null)
  const debounceTimerRef = useRef(null)
  const cacheRef = useRef(new CutoutResultCache())
  const objectsSignatureRef = useRef(null)
  const pendingApplyRef = useRef(null)
  const debounceMsRef = useRef(CUTOUT_REGEN_DEBOUNCE_MS)
  const generationFingerprintRef = useRef(null)
  const pendingFingerprintRef = useRef(null)
  const activeFingerprintRef = useRef(null)
  const uploadInitCompletedRef = useRef(false)
  const prevFingerprintRef = useRef(null)
  const deferredRegenerationRef = useRef(null)
  const wasEditorInteractingRef = useRef(isEditorInteracting())
  const booleansStartedDuringInteractionRef = useRef(0)
  const cutoutObjectsRef = useRef(cutoutObjects)
  const gridfinitySettingsRef = useRef(gridfinitySettings)
  const accurateBackgroundModelRef = useRef(accurateBackgroundModel)
  const cutoutSessionKeyRef = useRef(cutoutSessionKey)
  const enabledObjectCountRef = useRef(0)
  const previousEnabledObjectCountRef = useRef(0)
  const prevAccurateBackgroundModelRef = useRef(accurateBackgroundModel)
  const scheduleBackgroundExactGenerationRef = useRef(null)
  const consumedHistoryRevisionRef = useRef(0)
  const historyRegenerationContextRef = useRef(null)
  const pendingFirstUploadScheduleRef = useRef(createUploadInitScheduleState())
  const pendingScheduleAttemptIdRef = useRef(null)
  const uploadCutoutDiagnosticRef = useRef({
    initialLogged: false,
    transformLogged: false,
    initialFingerprint: null,
  })

  cutoutObjectsRef.current = cutoutObjects
  gridfinitySettingsRef.current = gridfinitySettings
  accurateBackgroundModelRef.current = accurateBackgroundModel
  cutoutSessionKeyRef.current = cutoutSessionKey

  const setRegenDebounceKind = useCallback((kind) => {
    const map = {
      default: CUTOUT_REGEN_DEBOUNCE_MS,
      slider: CUTOUT_REGEN_SLIDER_DEBOUNCE_MS,
      transform: CUTOUT_REGEN_TRANSFORM_DEBOUNCE_MS,
      discrete: CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS,
    }
    debounceMsRef.current = map[kind] ?? CUTOUT_REGEN_DEBOUNCE_MS
  }, [])

  const generationFingerprint = useMemo(() => {
    if (!cutoutObjects?.length) {
      return null
    }
    return buildCutoutGenerationFingerprintContext({
      cutoutObjects,
      gridfinitySettings,
      devToolsEnabled,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
    })
  }, [
    cutoutObjects,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    gridfinitySettings.previewWallHeightMm,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    devToolsEnabled,
  ])

  generationFingerprintRef.current = generationFingerprint

  const isCutoutStale = useMemo(
    () =>
      computeIsCutoutStale({
        cutoutObjects,
        generationFingerprint,
        storedFingerprint:
          exactResultFingerprint ?? storedFingerprintRef.current,
        hasAuthoritativeGeometry: Boolean(authoritativeRef.current),
      }),
    [
      cutoutObjects,
      generationFingerprint,
      exactResultFingerprint,
      geometryMode,
      booleanCutoutRenderGeometry,
      cutoutSessionKey,
    ],
  )

  const hasValidCutoutResult = useMemo(
    () =>
      computeHasValidCutoutResult({
        booleanCutoutRenderGeometry,
        cutoutSessionKey,
        cutoutObjects,
        isCutoutStale,
      }),
    [
      booleanCutoutRenderGeometry,
      cutoutSessionKey,
      cutoutObjects,
      isCutoutStale,
    ],
  )

  const disposeCurrentResult = useCallback(() => {
    disposeBooleanCutoutGeometryPair({
      authoritativeGeometry: authoritativeRef.current,
      renderGeometry: renderGeometryRef.current,
    })
    authoritativeRef.current = null
    renderGeometryRef.current = null
    setBooleanCutoutRenderGeometry(null)
    setCutoutSessionKey(null)
    setExactResultFingerprint(null)
    storedFingerprintRef.current = null
    pendingApplyRef.current = null
    activeFingerprintRef.current = null
    pendingFingerprintRef.current = null
  }, [])

  const logCenterModelRequestIfNeeded = useCallback((fingerprint, requestId) => {
    const centerContext = centerModelRegenerationRef?.current
    if (
      !centerContext ||
      centerContext.fingerprint !== fingerprint ||
      centerContext.requestCount > 0
    ) {
      return
    }
    centerContext.requestCount += 1
    if (centerContext.centerOperationId) {
      logCenterTraceWorkerStart({
        centerOperationId: centerContext.centerOperationId,
        requestId,
        fingerprint,
      })
    }
    logCenterModelRegeneration({
      objectId: centerContext.objectId,
      fingerprint,
      requestId,
      requestCount: centerContext.requestCount,
    })
  }, [centerModelRegenerationRef])

  const traceCenterModelScheduleIfNeeded = useCallback(
    (fingerprint, outcome) => {
      const centerContext = centerModelRegenerationRef?.current
      if (
        !centerContext?.centerOperationId ||
        centerContext.fingerprint !== fingerprint
      ) {
        return
      }
      logCenterTraceSchedule({
        centerOperationId: centerContext.centerOperationId,
        fingerprint,
        attempted: outcome.attempted ?? true,
        accepted: outcome.accepted ?? false,
        deduplicated: outcome.deduplicated ?? false,
        suppressionReason: outcome.reason ?? outcome.suppressionReason ?? null,
        pendingFingerprint: pendingFingerprintRef.current,
        activeFingerprint: activeFingerprintRef.current,
        cachedFingerprint: cacheRef.current.peek(fingerprint) ? fingerprint : null,
      })
    },
    [centerModelRegenerationRef],
  )

  const clearPendingCenterOperation = useCallback(
    (reason = 'completed') => {
      if (pendingCenterOperationRef?.current) {
        pendingCenterOperationRef.current = null
      }
      if (reason === 'completed') {
        return
      }
    },
    [pendingCenterOperationRef],
  )

  const failPendingCenterOperation = useCallback(
    (stage, reason) => {
      const pending = pendingCenterOperationRef?.current
      if (!pending?.centerOperationId) {
        return
      }
      logCenterTraceFailed({
        centerOperationId: pending.centerOperationId,
        objectId: pending.objectId,
        stage,
        reason,
      })
      pendingCenterOperationRef.current = null
      centerModelRegenerationRef.current = null
    },
    [centerModelRegenerationRef, pendingCenterOperationRef],
  )

  const commitPendingCenterOperation = useCallback(
    (generationFingerprint) => {
      const pending = pendingCenterOperationRef?.current
      if (!pending || pending.stateCommitted) {
        return false
      }

      const enabledObjects = getEnabledCutoutObjects(cutoutObjectsRef.current)
      const centeredObject =
        enabledObjects.find((object) => object.id === pending.objectId) ?? null
      if (!centeredObject) {
        failPendingCenterOperation(
          'authoritative-transform-not-updated',
          'centered-object-missing',
        )
        return false
      }

      const authoritativeTransform = extractObjectTransformFields(centeredObject)
      const fingerprintAfter = generationFingerprint
      const fingerprintsDiffer =
        pending.fingerprintBefore != null &&
        pending.fingerprintBefore !== fingerprintAfter

      if (!fingerprintsDiffer && pending.fingerprintsDiffer) {
        failPendingCenterOperation(
          'fingerprint-unchanged',
          'authoritative-fingerprint-matches-before',
        )
        return false
      }

      logCenterModelFingerprint({
        objectId: pending.objectId,
        transformBefore: pending.transformBefore,
        transformAfter: pending.transformAfter,
        fingerprintBefore: pending.fingerprintBefore,
        fingerprintAfter,
        fingerprintsDiffer,
      })

      logCenterTraceStateCommitted({
        centerOperationId: pending.centerOperationId,
        objectId: pending.objectId,
        transformAfter: pending.transformAfter,
        authoritativeTransform,
        fingerprintBefore: pending.fingerprintBefore,
        fingerprintAfter,
        fingerprintsDiffer,
      })

      pending.stateCommitted = true
      pending.fingerprintAfter = fingerprintAfter
      pending.fingerprintsDiffer = fingerprintsDiffer

      centerModelRegenerationRef.current = {
        centerOperationId: pending.centerOperationId,
        objectId: pending.objectId,
        fingerprint: fingerprintAfter,
        fingerprintBefore: pending.fingerprintBefore,
        fingerprintAfter,
        fingerprintsDiffer,
        transformBefore: pending.transformBefore,
        transformAfter: pending.transformAfter,
        requestCount: 0,
        fingerprintLogged: true,
      }

      return true
    },
    [centerModelRegenerationRef, failPendingCenterOperation, pendingCenterOperationRef],
  )

  const logCenterModelScheduleOutcome = useCallback(
    (fingerprint, outcome) => {
      const centerContext = centerModelRegenerationRef?.current
      if (!centerContext || centerContext.fingerprint !== fingerprint) {
        return
      }
      traceCenterModelScheduleIfNeeded(fingerprint, outcome)
      logCenterModelSchedule({
        objectId: centerContext.objectId,
        fingerprint,
        scheduleAttempted: true,
        accepted: outcome.accepted,
        deduplicated: outcome.deduplicated,
        reason: outcome.reason,
      })
    },
    [centerModelRegenerationRef, traceCenterModelScheduleIfNeeded],
  )

  const logCenterModelApplyOutcome = useCallback(
    (requestId, resultFingerprint, accepted, rejectionReason = null) => {
      const centerContext = centerModelRegenerationRef?.current
      if (!centerContext || centerContext.fingerprint !== resultFingerprint) {
        return
      }
      if (centerContext.centerOperationId) {
        logCenterTraceWorkerResult({
          centerOperationId: centerContext.centerOperationId,
          requestId,
          resultFingerprint,
          currentFingerprint: generationFingerprintRef.current,
          accepted,
          rejectionReason,
        })
      }
      logCenterModelResult({
        requestId,
        resultFingerprint,
        currentFingerprint: generationFingerprintRef.current,
        accepted,
        rejectionReason,
      })
      if (accepted) {
        clearPendingCenterOperation('completed')
        centerModelRegenerationRef.current = null
      }
    },
    [centerModelRegenerationRef, clearPendingCenterOperation],
  )

  const traceCenterModelRenderPolicyIfNeeded = useCallback(
    ({
      fingerprint,
      exactResultExists,
      exactResultValid,
      exactResultFingerprint,
      showExactInEditor,
      enabledCount,
      geometryMode,
    }) => {
      const centerContext = centerModelRegenerationRef?.current
      if (
        !centerContext?.centerOperationId ||
        centerContext.fingerprint !== fingerprint
      ) {
        return
      }
      logCenterTraceRenderPolicy({
        centerOperationId: centerContext.centerOperationId,
        exactResultExists,
        exactResultValid,
        exactResultFingerprint,
        currentFingerprint: generationFingerprintRef.current,
        selectedRenderSource: resolveCenterTraceRenderSource({
          enabledObjectCount: enabledCount,
          showExactInEditor,
          geometryMode,
        }),
      })
    },
    [centerModelRegenerationRef],
  )

  const hideStaleExactEditorDisplay = useCallback(() => {
    const stored =
      exactResultFingerprint ?? storedFingerprintRef.current ?? null
    const current = generationFingerprintRef.current
    if (!current || !stored || stored === current) {
      return
    }
    if (!renderGeometryRef.current && !booleanCutoutRenderGeometry) {
      return
    }
    renderGeometryRef.current = null
    setBooleanCutoutRenderGeometry(null)
    setGeometryMode((mode) =>
      mode === GeometryMode.GENERATING_EXACT ? mode : GeometryMode.INTERACTIVE,
    )
    const centerContext = centerModelRegenerationRef?.current
    if (centerContext?.centerOperationId && centerContext.fingerprint === current) {
      traceCenterModelRenderPolicyIfNeeded({
        fingerprint: current,
        exactResultExists: Boolean(authoritativeRef.current),
        exactResultValid: false,
        exactResultFingerprint: stored,
        showExactInEditor: false,
        enabledCount: getEnabledCutoutObjects(cutoutObjectsRef.current).length,
        geometryMode: GeometryMode.INTERACTIVE,
      })
    }
  }, [
    booleanCutoutRenderGeometry,
    exactResultFingerprint,
    centerModelRegenerationRef,
    traceCenterModelRenderPolicyIfNeeded,
  ])

  useLayoutEffect(() => {
    hideStaleExactEditorDisplay()
  }, [generationFingerprint, hideStaleExactEditorDisplay])

  const enabledObjectCount = useMemo(
    () => getEnabledCutoutObjects(cutoutObjects).length,
    [cutoutObjects],
  )
  enabledObjectCountRef.current = enabledObjectCount

  const hasCutoutObjects = cutoutObjects?.length > 0

  const {
    blankRenderGeometry,
    isUpdatingBlank,
    blankCacheKey,
    blankRequestId,
    blankError,
  } = useGridfinityBlank({
    hasCutoutObjects,
    gridfinitySettings,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    devToolsEnabled,
  })

  const deferCutoutUntilInteractionEnds = useCallback((trigger, fingerprint) => {
    deferredRegenerationRef.current = {
      geometryKey: fingerprint,
      sessionId: cutoutSessionKeyRef.current,
      trigger,
    }
    if (import.meta.env?.DEV) {
      console.info('[cutout-followup] deferred', {
        trigger,
        sessionId: cutoutSessionKeyRef.current,
        geometryKey: fingerprint,
        editorInteracting: isEditorInteracting(),
      })
    }
  }, [])

  const clearDeferredCutout = useCallback((reason = 'cleared') => {
    if (!deferredRegenerationRef.current) {
      return
    }
    deferredRegenerationRef.current = null
    if (import.meta.env?.DEV) {
      console.info('[cutout-followup] cleared', { reason })
    }
  }, [])

  const applyGenerationResult = useCallback(
    (requestId, fingerprint, result, sessionKey, requestType) => {
      const currentFingerprint = generationFingerprintRef.current
      const enabledCount = getEnabledCutoutObjects(cutoutObjectsRef.current).length

      if (requestId !== latestRequestIdRef.current) {
        logCutoutResultDiscarded({
          requestId,
          resultFingerprint: fingerprint,
          currentFingerprint,
          reason: 'superseded-request',
        })
        logCenterModelApplyOutcome(
          requestId,
          fingerprint,
          false,
          'superseded-request',
        )
        recordBooleanRequestSuperseded({
          requestId,
          reason: 'stale-request-id-on-apply',
        })
        disposeBooleanCutoutGeometryPair({
          authoritativeGeometry: result.authoritativeGeometry,
          renderGeometry: result.renderGeometry,
        })
        return false
      }

      if (fingerprint !== currentFingerprint) {
        logCutoutResultDiscarded({
          requestId,
          resultFingerprint: fingerprint,
          currentFingerprint,
          reason: 'stale-fingerprint',
        })
        logCenterModelApplyOutcome(
          requestId,
          fingerprint,
          false,
          'stale-fingerprint',
        )
        recordBooleanRequestSuperseded({
          requestId,
          reason: 'stale-fingerprint-on-apply',
        })
        disposeBooleanCutoutGeometryPair({
          authoritativeGeometry: result.authoritativeGeometry,
          renderGeometry: result.renderGeometry,
        })
        return false
      }

      if (
        requestType === CutoutRequestType.SINGLE_BACKGROUND &&
        enabledCount !== 1
      ) {
        logCutoutResultDiscarded({
          requestId,
          resultFingerprint: fingerprint,
          currentFingerprint,
          reason: 'mode-changed',
        })
        logCenterModelApplyOutcome(
          requestId,
          fingerprint,
          false,
          'mode-changed',
        )
        recordBooleanRequestSuperseded({
          requestId,
          reason: 'single-background-with-multi-object',
        })
        disposeBooleanCutoutGeometryPair({
          authoritativeGeometry: result.authoritativeGeometry,
          renderGeometry: result.renderGeometry,
        })
        return false
      }

      disposeBooleanCutoutGeometryPair({
        authoritativeGeometry: authoritativeRef.current,
        renderGeometry: renderGeometryRef.current,
      })

      authoritativeRef.current = result.authoritativeGeometry
      storedFingerprintRef.current = fingerprint
      setExactResultFingerprint(fingerprint)
      activeFingerprintRef.current = fingerprint
      setCutoutError(null)
      setDevUndersideFlushDiagnostics(
        devToolsEnabled ? result.blankDiagnostics?.undersideFlush ?? null : null,
      )

      cacheRef.current.set(fingerprint, {
        authoritativeGeometry: result.authoritativeGeometry,
        renderGeometry: result.renderGeometry,
      })

      const showExactInEditor =
        requestType === CutoutRequestType.SINGLE_BACKGROUND && enabledCount === 1

      if (showExactInEditor) {
        renderGeometryRef.current = result.renderGeometry
        setBooleanCutoutRenderGeometry(result.renderGeometry)
        setCutoutSessionKey(sessionKey)
        setGeometryMode(GeometryMode.EXACT_READY)
        recordInteractionBufferGeometryApplied()
        recordInteractionExactVisible()
        logInteractionRegenerationTimings()
      } else {
        if (result.renderGeometry) {
          disposeBooleanCutoutGeometryPair({
            renderGeometry: result.renderGeometry,
          })
        }
        renderGeometryRef.current = null
        setBooleanCutoutRenderGeometry(null)
        setCutoutSessionKey(sessionKey)
        setGeometryMode(
          enabledCount >= 2 ? GeometryMode.INTERACTIVE : GeometryMode.EXACT_READY,
        )
      }

      activeRequestIdRef.current = null
      perfMark('upload.cutout.ready')
      logUploadPerfSummary({
        objectCount: enabledCount,
        requestType,
      })

      const historyContext = historyRegenerationContextRef.current
      if (historyContext?.fingerprint === fingerprint) {
        logHistoryCutoutRegeneration({
          direction: historyContext.direction,
          objectId: historyContext.objectId,
          fingerprint,
          requestId,
          reusedCache: historyContext.reusedCache,
          oldResultHidden: historyContext.oldResultHidden,
          completed: true,
        })
        historyRegenerationContextRef.current = null
      }

      logCenterModelApplyOutcome(requestId, fingerprint, true, null)

      if (getInitialPhase() === 'pending') {
        markInitialPhaseComplete(fingerprint)
      }

      traceCenterModelRenderPolicyIfNeeded({
        fingerprint,
        exactResultExists: true,
        exactResultValid: true,
        exactResultFingerprint: fingerprint,
        showExactInEditor,
        enabledCount,
        geometryMode: showExactInEditor
          ? GeometryMode.EXACT_READY
          : enabledCount >= 2
            ? GeometryMode.INTERACTIVE
            : GeometryMode.EXACT_READY,
      })

      return true
    },
    [devToolsEnabled, logCenterModelApplyOutcome, traceCenterModelRenderPolicyIfNeeded],
  )

  const flushPendingApply = useCallback(() => {
    const pending = pendingApplyRef.current
    if (!pending) {
      return
    }
    pendingApplyRef.current = null
    applyGenerationResult(
      pending.requestId,
      pending.fingerprint,
      pending.result,
      pending.sessionKey,
      pending.requestType,
    )
  }, [applyGenerationResult])

  const tryApplyGenerationResult = useCallback(
    (requestId, fingerprint, result, sessionKey, requestType) => {
      if (isCameraInteracting()) {
        pendingApplyRef.current = {
          requestId,
          fingerprint,
          result,
          sessionKey,
          requestType,
        }
        return true
      }
      return applyGenerationResult(
        requestId,
        fingerprint,
        result,
        sessionKey,
        requestType,
      )
    },
    [applyGenerationResult],
  )

  const buildAuthoritativeJobParams = useCallback(() => {
    return buildJobParams({
      cutoutObjects: cutoutObjectsRef.current,
      gridfinitySettings: gridfinitySettingsRef.current,
      devUndersideStyle: devToolsEnabled ? devUndersideStyle : undefined,
      devExteriorFootprintProfile: devToolsEnabled
        ? devExteriorFootprintProfile
        : undefined,
      devUndersideHeightScale: devToolsEnabled ? devUndersideHeightScale : undefined,
      devUndersideVerticalDistribution: devToolsEnabled
        ? devUndersideVerticalDistribution
        : undefined,
      devSlopeInsetPerSide: devToolsEnabled ? devSlopeInsetPerSide : undefined,
    })
  }, [
    devExteriorFootprintProfile,
    devSlopeInsetPerSide,
    devToolsEnabled,
    devUndersideHeightScale,
    devUndersideStyle,
    devUndersideVerticalDistribution,
  ])

  const runGeneration = useCallback(
    async (requestId, fingerprint, trigger, requestType, scheduleAttemptId = null) => {
      const objects = cutoutObjectsRef.current
      if (!objects?.length || !fingerprint) {
        return false
      }

      const sessionKey = getCutoutObjectsSignature(objects)

      if (fingerprint === storedFingerprintRef.current && authoritativeRef.current) {
        logSkippedDuplicateBooleanRequest('matches-completed-result')
        activeRequestIdRef.current = null
        return true
      }

      const cached = cacheRef.current.clone(fingerprint)
      if (cached) {
        if (requestId !== latestRequestIdRef.current) {
          logCutoutResultDiscarded({
            requestId,
            resultFingerprint: fingerprint,
            currentFingerprint: generationFingerprintRef.current,
            reason: 'superseded-request',
          })
          recordBooleanRequestSuperseded({
            requestId,
            reason: 'stale-before-cache-apply',
          })
          disposeBooleanCutoutGeometryPair(cached)
          return false
        }
        recordBooleanRequestStarted({
          trigger,
          requestId,
          fingerprint,
          requestType,
          objectCount: getEnabledCutoutObjects(objects).length,
          scheduleAttemptId,
          acceptedSchedule: scheduleAttemptId != null,
          isCenterModel:
            centerModelRegenerationRef?.current?.fingerprint === fingerprint,
          workerStarted: false,
        })
        activeRequestIdRef.current = null
        activeFingerprintRef.current = fingerprint
        const historyContext = historyRegenerationContextRef.current
        if (historyContext?.fingerprint === fingerprint) {
          historyContext.reusedCache = true
        }
        return tryApplyGenerationResult(
          requestId,
          fingerprint,
          {
            ...cached,
            blankDiagnostics: null,
          },
          sessionKey,
          requestType,
        )
      }

      const jobParams = buildAuthoritativeJobParams()
      let jobInput = null
      let overlapSummary = null
      try {
        jobInput = buildBooleanCutoutJobInput(jobParams)
        overlapSummary = computeCutoutOverlapSummary(jobInput)
      } catch (prepError) {
        setGeometryMode(GeometryMode.ERROR)
        setCutoutError(
          prepError instanceof Error
            ? prepError.message
            : 'Could not prepare boolean cutout input.',
        )
        return false
      }

      const diagnosticPayload = buildInitialVsTransformCutoutPayload({
        phase: 'initial',
        requestId,
        cutoutObjects: objects,
        trigger,
        fingerprint,
        jobInput,
        sourceGeometryReady: Boolean(objects[0]?.geometry),
      })
      const diagnostics = uploadCutoutDiagnosticRef.current
      if (trigger === 'upload-init-complete' && !diagnostics.initialLogged) {
        logInitialVsTransformCutout({ ...diagnosticPayload, phase: 'initial' })
        diagnostics.initialLogged = true
        diagnostics.initialFingerprint = fingerprint
      } else if (
        !diagnostics.transformLogged &&
        diagnostics.initialLogged &&
        fingerprint !== diagnostics.initialFingerprint &&
        (trigger === 'deferred-after-interaction' ||
          trigger === 'fingerprint-change')
      ) {
        logInitialVsTransformCutout({
          ...diagnosticPayload,
          phase: 'after-transform',
        })
        diagnostics.transformLogged = true
      }

      logCutoutOverlapSummary({
        requestId,
        phase:
          trigger === 'upload-init-complete'
            ? 'initial'
            : classifyBooleanRequest(trigger) === 'transform'
              ? 'after-transform'
              : trigger,
        boundsOverlap: overlapSummary.boundsOverlap,
        intersectionVolume: overlapSummary.intersectionVolume,
        removedVolume: overlapSummary.removedVolume,
      })

      if (
        trigger === 'upload-init-complete' &&
        overlapSummary &&
        !overlapSummary.boundsOverlap
      ) {
        clearInitialExactScheduleAcceptance()
        recordBooleanRequestSuperseded({
          requestId,
          reason: 'initial-cutter-blank-no-overlap',
        })
        return false
      }

      recordBooleanRequestStarted({
        trigger,
        requestId,
        fingerprint,
        requestType,
        objectCount: getEnabledCutoutObjects(objects).length,
        scheduleAttemptId,
        acceptedSchedule: scheduleAttemptId != null,
        isCenterModel:
          centerModelRegenerationRef?.current?.fingerprint === fingerprint,
        workerStarted: true,
      })
      if (trigger === 'deferred-after-interaction') {
        recordInteractionBooleanRequestStart()
      }
      activeFingerprintRef.current = fingerprint

      setGeometryMode(GeometryMode.GENERATING_EXACT)
      activeRequestIdRef.current = requestId

      try {
        perfMark('upload.cutout.worker.start')
        const result = await runBooleanCutoutJob(jobParams)
        perfMark('upload.cutout.worker.end')
        recordInteractionWorkerComplete()

        activeRequestIdRef.current = null

        if (requestId !== latestRequestIdRef.current) {
          logCutoutResultDiscarded({
            requestId,
            resultFingerprint: fingerprint,
            currentFingerprint: generationFingerprintRef.current,
            reason: 'superseded-request',
          })
          recordBooleanRequestSuperseded({
            requestId,
            reason: 'stale-after-worker',
          })
          disposeBooleanCutoutGeometryPair({
            authoritativeGeometry: result.authoritativeGeometry,
            renderGeometry: result.renderGeometry,
          })
          return false
        }

        return tryApplyGenerationResult(
          requestId,
          fingerprint,
          result,
          sessionKey,
          requestType,
        )
      } catch (error) {
        activeRequestIdRef.current = null

        if (isBooleanCutoutCancelledError(error)) {
          recordBooleanRequestSuperseded({
            requestId,
            reason: 'worker-cancelled',
          })
          return false
        }

        if (requestId !== latestRequestIdRef.current) {
          return false
        }

        const failure = formatBooleanCutoutFailure(error, error.diagnostics)
        if (error?.objectName) {
          failure.primary = `Cutout failed for ${error.objectName}`
        }
        setCutoutError(failure)
        setDevUndersideFlushDiagnostics(null)
        setGeometryMode(
          authoritativeRef.current
            ? GeometryMode.EXACT_READY
            : GeometryMode.ERROR,
        )
        return false
      }
    },
    [
      buildAuthoritativeJobParams,
      centerModelRegenerationRef,
      tryApplyGenerationResult,
    ],
  )

  const cancelPendingDebounce = useCallback(() => {
    const hadTimer = debounceTimerRef.current != null
    const pendingFingerprint = pendingFingerprintRef.current
    if (debounceTimerRef.current != null) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (hadTimer && pendingFingerprint) {
      const centerContext = centerModelRegenerationRef?.current
      if (centerContext?.fingerprint === pendingFingerprint) {
        logCenterModelDebounce({
          objectId: centerContext.objectId,
          fingerprint: pendingFingerprint,
          scheduled: false,
          cancelled: true,
          fired: false,
        })
      }
    }
    pendingFingerprintRef.current = null
  }, [centerModelRegenerationRef])

  const markActiveJobStale = useCallback((reason) => {
    if (activeRequestIdRef.current != null) {
      releaseExactGenerationStart(activeFingerprintRef.current)
      recordBooleanRequestSuperseded({
        requestId: activeRequestIdRef.current,
        reason,
      })
      cancelActiveBooleanCutout(reason)
      activeRequestIdRef.current = null
      activeFingerprintRef.current = null
    }
  }, [])

  const enterInteractiveMode = useCallback(() => {
    if (exportInFlightRef.current) {
      return
    }

    const fingerprint = generationFingerprintRef.current
    if (
      fingerprint &&
      fingerprint === storedFingerprintRef.current &&
      authoritativeRef.current
    ) {
      setGeometryMode(GeometryMode.EXACT_READY)
      return
    }

    setGeometryMode((current) =>
      current === GeometryMode.ERROR && !authoritativeRef.current
        ? GeometryMode.ERROR
        : GeometryMode.INTERACTIVE,
    )
  }, [])

  const applyCachedExactGeneration = useCallback(
    (fingerprint, trigger) => {
      const objects = cutoutObjectsRef.current
      if (!objects?.length || !fingerprint) {
        return { applied: false, reason: 'missing-input' }
      }

      const cached = cacheRef.current.clone(fingerprint)
      if (!cached) {
        return { applied: false, reason: 'no-cache' }
      }

      latestRequestIdRef.current += 1
      const requestId = latestRequestIdRef.current
      logCenterModelRequestIfNeeded(fingerprint, requestId)

      recordBooleanCacheReplay({
        trigger,
        requestId,
        fingerprint,
        isCenterModel:
          centerModelRegenerationRef?.current?.fingerprint === fingerprint,
      })

      activeFingerprintRef.current = fingerprint
      activeRequestIdRef.current = null

      const sessionKey = getCutoutObjectsSignature(objects)
      const applied = tryApplyGenerationResult(
        requestId,
        fingerprint,
        {
          ...cached,
          blankDiagnostics: null,
        },
        sessionKey,
        CutoutRequestType.SINGLE_BACKGROUND,
      )

      if (!applied) {
        return { applied: false, reason: 'apply-rejected', requestId }
      }

      if (getInitialPhase() === 'pending') {
        markInitialPhaseComplete(fingerprint)
      }

      return { applied: true, reason: 'cache-reused', requestId }
    },
    [
      centerModelRegenerationRef,
      logCenterModelRequestIfNeeded,
      tryApplyGenerationResult,
    ],
  )

  const startExactGenerationNow = useCallback(
    (trigger, fingerprint, caller = trigger) => {
      const objects = cutoutObjectsRef.current
      if (!objects?.length || !fingerprint) {
        return
      }

      const enabledCount = getEnabledCutoutObjects(objects).length
      const accurateBackground = accurateBackgroundModelRef.current
      const skipReason = resolveExactScheduleSkipReason({
        fingerprint,
        trigger,
        storedFingerprint: storedFingerprintRef.current,
        hasAuthoritativeGeometry: Boolean(authoritativeRef.current),
        pendingFingerprint: pendingFingerprintRef.current,
        activeFingerprint: activeFingerprintRef.current,
        activeRequestId: activeRequestIdRef.current,
        debouncePending: false,
        isInitializingUpload: Boolean(isInitializingUploadRef?.current),
        enabledObjectCount: enabledCount,
        accurateBackgroundModel: accurateBackground,
        editorInteracting: isEditorInteracting(),
      })

      if (skipReason === 'already-authoritative') {
        logSkippedDuplicateBooleanRequest('matches-completed-at-start')
        setGeometryMode(GeometryMode.EXACT_READY)
        return
      }

      if (skipReason === 'already-active-same-fingerprint') {
        logSkippedDuplicateBooleanRequest('already-active-same-fingerprint')
        return
      }

      if (skipReason === 'editor-interacting') {
        deferCutoutUntilInteractionEnds(trigger, fingerprint)
        logScheduleCutout({
          trigger,
          caller,
          fingerprint,
          skipped: skipReason,
          enabledObjectCount: enabledCount,
          isInitializingUpload: Boolean(isInitializingUploadRef?.current),
          activeRequestId: activeRequestIdRef.current,
          pendingFingerprint: pendingFingerprintRef.current,
          storedFingerprint: storedFingerprintRef.current,
        })
        return
      }

      if (
        skipReason === 'initializing-upload' ||
        skipReason === 'multi-object-no-background' ||
        skipReason === 'accurate-background-disabled' ||
        skipReason === 'missing-fingerprint'
      ) {
        if (skipReason) {
          logScheduleCutout({
            trigger,
            caller,
            fingerprint,
            skipped: skipReason,
            enabledObjectCount: enabledCount,
            isInitializingUpload: Boolean(isInitializingUploadRef?.current),
            activeRequestId: activeRequestIdRef.current,
            pendingFingerprint: pendingFingerprintRef.current,
            storedFingerprint: storedFingerprintRef.current,
          })
        }
        return
      }

      if (
        trigger !== 'export-immediate' &&
        !shouldRunBackgroundExactGeneration(enabledCount, accurateBackground)
      ) {
        return
      }

      if (
        activeRequestIdRef.current != null &&
        activeFingerprintRef.current !== fingerprint
      ) {
        markActiveJobStale('superseded-by-new-start')
      }

      if (!tryClaimExactGenerationStart(fingerprint)) {
        return
      }

      latestRequestIdRef.current += 1
      const requestId = latestRequestIdRef.current
      logCenterModelRequestIfNeeded(fingerprint, requestId)
      const historyContext = historyRegenerationContextRef.current
      if (historyContext?.fingerprint === fingerprint) {
        historyContext.requestId = requestId
      }
      const resolvedRequestType =
        trigger === 'export-immediate'
          ? CutoutRequestType.EXPORT_EXACT
          : CutoutRequestType.SINGLE_BACKGROUND
      const scheduleAttemptId = pendingScheduleAttemptIdRef.current
      pendingScheduleAttemptIdRef.current = null
      void runGeneration(
        requestId,
        fingerprint,
        trigger,
        resolvedRequestType,
        scheduleAttemptId,
      ).finally(() => {
        releaseExactGenerationStart(fingerprint)
      })
    },
    [
      isInitializingUploadRef,
      logCenterModelRequestIfNeeded,
      markActiveJobStale,
      runGeneration,
      deferCutoutUntilInteractionEnds,
    ],
  )

  const scheduleBackgroundExactGeneration = useCallback(
    (trigger, caller = trigger) => {
      const fingerprint = generationFingerprintRef.current
      const objects = cutoutObjectsRef.current
      if (!objects?.length || !fingerprint) {
        return
      }

      const enabledCount = getEnabledCutoutObjects(objects).length
      const accurateBackground = accurateBackgroundModelRef.current
      const logBase = {
        trigger,
        caller,
        fingerprint,
        enabledObjectCount: enabledCount,
        isInitializingUpload: Boolean(isInitializingUploadRef?.current),
        activeRequestId: activeRequestIdRef.current,
        pendingFingerprint: pendingFingerprintRef.current,
        storedFingerprint: storedFingerprintRef.current,
      }

      const skipReason = resolveExactScheduleSkipReason({
        fingerprint,
        trigger,
        storedFingerprint: storedFingerprintRef.current,
        hasAuthoritativeGeometry: Boolean(authoritativeRef.current),
        pendingFingerprint: pendingFingerprintRef.current,
        activeFingerprint: activeFingerprintRef.current,
        activeRequestId: activeRequestIdRef.current,
        debouncePending: debounceTimerRef.current != null,
        isInitializingUpload: Boolean(isInitializingUploadRef?.current),
        enabledObjectCount: enabledCount,
        accurateBackgroundModel: accurateBackground,
        editorInteracting: isEditorInteracting(),
      })

      if (skipReason === 'no-enabled-objects') {
        enterInteractiveMode()
        return
      }

      if (skipReason === 'multi-object-no-background') {
        cancelPendingDebounce()
        if (
          activeRequestIdRef.current != null &&
          activeFingerprintRef.current !== fingerprint
        ) {
          markActiveJobStale('multi-object-editing')
        }
        clearDeferredCutout('multi-object-no-background')
        enterInteractiveMode()
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: false,
          reason: skipReason,
        })
        logScheduleCutout({ ...logBase, skipped: skipReason })
        return
      }

      if (skipReason === 'accurate-background-disabled') {
        enterInteractiveMode()
        return
      }

      if (skipReason === 'already-authoritative') {
        const historyContext = historyRegenerationContextRef.current
        if (historyContext?.fingerprint === fingerprint) {
          logHistoryCutoutRegeneration({
            direction: historyContext.direction,
            objectId: historyContext.objectId,
            fingerprint,
            requestId: activeRequestIdRef.current ?? latestRequestIdRef.current,
            reusedCache: true,
            oldResultHidden: historyContext.oldResultHidden,
            completed: true,
          })
          historyRegenerationContextRef.current = null
        }
        setGeometryMode(GeometryMode.EXACT_READY)
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: true,
          reason: skipReason,
        })
        logScheduleCutout({ ...logBase, skipped: skipReason })
        return
      }

      if (
        skipReason === 'already-active-same-fingerprint' ||
        skipReason === 'already-scheduled-same-fingerprint' ||
        skipReason === 'initializing-upload'
      ) {
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: true,
          reason: skipReason,
        })
        logScheduleCutout({ ...logBase, skipped: skipReason })
        return
      }

      if (
        cacheRef.current.peek(fingerprint) &&
        trigger !== 'export-immediate'
      ) {
        const cacheOutcome = applyCachedExactGeneration(fingerprint, trigger)
        logScheduleCutout({
          ...logBase,
          skipped: cacheOutcome.applied
            ? 'cache-reused'
            : 'cache-reuse-failed',
        })
        logCenterModelScheduleOutcome(fingerprint, {
          accepted: cacheOutcome.applied,
          deduplicated: cacheOutcome.applied,
          reason: cacheOutcome.reason,
        })
        if (cacheOutcome.applied) {
          return
        }
      }

      if (
        isInitialExactScheduleTrigger(trigger) &&
        shouldSkipDuplicateInitialExactSchedule(fingerprint)
      ) {
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: true,
          reason: 'already-initial-scheduled-same-fingerprint',
        })
        logScheduleCutout({
          ...logBase,
          skipped: 'already-initial-scheduled-same-fingerprint',
        })
        return
      }

      if (skipReason === 'editor-interacting') {
        deferCutoutUntilInteractionEnds(trigger, fingerprint)
        logScheduleCutout({ ...logBase, skipped: skipReason })
        logCenterModelScheduleOutcome(fingerprint, {
          accepted: false,
          deduplicated: false,
          reason: skipReason,
        })
        return
      }

      cancelPendingDebounce()
      enterInteractiveMode()

      if (
        activeRequestIdRef.current != null &&
        activeFingerprintRef.current !== fingerprint
      ) {
        markActiveJobStale('geometry-change')
      }

      const debounceMs = isHistoryExactScheduleTrigger(trigger)
        ? CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS
        : debounceMsRef.current

      clearDeferredCutout('scheduled-directly')

      const scheduleAttemptId = logScheduleCutout({
        ...logBase,
        requestId: latestRequestIdRef.current + 1,
        debounceMs,
        skipped: null,
      })
      pendingScheduleAttemptIdRef.current = scheduleAttemptId

      logCenterModelScheduleOutcome(fingerprint, {
        accepted: true,
        deduplicated: false,
        reason: 'debounce-scheduled',
      })

      if (isInitialExactScheduleTrigger(trigger)) {
        markInitialExactScheduleAccepted(fingerprint)
      }

      recordSingleObjectSchedule()
      if (trigger === 'deferred-after-interaction') {
        recordInteractionSchedule()
      }

      if (import.meta.env.DEV && trigger === 'deferred-after-interaction') {
        const counters = getEditorRenderPerfCounters()
        logSingleObjectRegeneration({
          sessionScheduleCount: counters.singleObjectScheduleCount,
          interactionScheduleCount: counters.interactionScheduleCount,
          booleanRequestCount: counters.booleanRequestCount,
          interactionBooleanRequestCount: counters.interactionBooleanRequestCount,
          debounceMs,
          displayProxyBuildCount: counters.displayCutterGeometryBuildCount,
        })
      }

      pendingFingerprintRef.current = fingerprint

      const centerContextAtSchedule = centerModelRegenerationRef?.current
      if (centerContextAtSchedule?.fingerprint === fingerprint) {
        logCenterModelDebounce({
          objectId: centerContextAtSchedule.objectId,
          fingerprint,
          scheduled: true,
          cancelled: false,
          fired: false,
        })
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null
        pendingFingerprintRef.current = null
        const currentFingerprint = generationFingerprintRef.current
        const centerContext = centerModelRegenerationRef?.current
        if (centerContext?.fingerprint === currentFingerprint) {
          logCenterModelDebounce({
            objectId: centerContext.objectId,
            fingerprint: currentFingerprint,
            scheduled: false,
            cancelled: false,
            fired: true,
          })
        }
        if (isEditorInteracting()) {
          deferCutoutUntilInteractionEnds(
            trigger,
            currentFingerprint,
          )
          logCenterModelScheduleOutcome(currentFingerprint, {
            accepted: false,
            deduplicated: false,
            reason: 'editor-interacting-at-debounce-fire',
          })
          return
        }
        startExactGenerationNow(
          trigger,
          currentFingerprint,
          `${caller}:debounce`,
        )
      }, debounceMs)
    },
    [
      applyCachedExactGeneration,
      cancelPendingDebounce,
      clearDeferredCutout,
      deferCutoutUntilInteractionEnds,
      enterInteractiveMode,
      centerModelRegenerationRef,
      isInitializingUploadRef,
      logCenterModelScheduleOutcome,
      markActiveJobStale,
      startExactGenerationNow,
      traceCenterModelScheduleIfNeeded,
    ],
  )

  const queueFirstUploadExactSchedule = useCallback(() => {
    if (
      uploadBooleanReadinessRef?.current &&
      !isUploadBooleanReady(uploadBooleanReadinessRef.current)
    ) {
      return
    }
    const uploadScheduleState = pendingFirstUploadScheduleRef.current
    if (!shouldQueueFirstUploadSchedule(uploadScheduleState)) {
      return
    }
    markFirstUploadScheduleQueued(uploadScheduleState)
    queueMicrotask(() => {
      if (!consumeFirstUploadSchedule(uploadScheduleState)) {
        return
      }
      const fingerprint = generationFingerprintRef.current
      if (!fingerprint) {
        return
      }
      prevFingerprintRef.current = fingerprint
      scheduleBackgroundExactGeneration(
        'upload-init-complete',
        'fingerprint-effect:upload-first',
      )
    })
  }, [scheduleBackgroundExactGeneration, uploadBooleanReadinessRef])

  const completeUploadInitialization = useCallback(() => {
    if (uploadInitCompletedRef.current) {
      return
    }
    if (
      uploadBooleanReadinessRef?.current &&
      !isUploadBooleanReady(uploadBooleanReadinessRef.current)
    ) {
      return
    }
    if (!tryClaimUploadInitSchedule()) {
      return
    }
    uploadInitCompletedRef.current = true
    if (isInitializingUploadRef) {
      isInitializingUploadRef.current = false
    }
    pendingFirstUploadScheduleRef.current = createUploadInitScheduleState()
    markUploadInitReady(pendingFirstUploadScheduleRef.current)
    queueFirstUploadExactSchedule()
  }, [
    isInitializingUploadRef,
    queueFirstUploadExactSchedule,
    uploadBooleanReadinessRef,
  ])

  useEffect(() => {
    if (isInitializingUploadRef?.current || !generationFingerprint) {
      return
    }
    if (!uploadInitCompletedRef.current) {
      return
    }

    if (pendingFirstUploadScheduleRef.current.pendingFirstUpload) {
      prevFingerprintRef.current = generationFingerprint
      queueFirstUploadExactSchedule()
      return
    }

    const fingerprintChanged =
      generationFingerprint !== prevFingerprintRef.current
    const pendingCenter = pendingCenterOperationRef?.current

    if (pendingCenter && !pendingCenter.stateCommitted) {
      if (fingerprintChanged) {
        commitPendingCenterOperation(generationFingerprint)
      } else {
        failPendingCenterOperation(
          'fingerprint-unchanged',
          'generation-fingerprint-matches-previous',
        )
        return
      }
    }

    if (!fingerprintChanged) {
      return
    }

    prevFingerprintRef.current = generationFingerprint
    const sync = historyCutoutSyncRef?.current

    const historyJustApplied =
      sync &&
      sync.revision > consumedHistoryRevisionRef.current &&
      (sync.direction === 'undo' || sync.direction === 'redo')

    let trigger = 'fingerprint-change'
    if (historyJustApplied) {
      consumedHistoryRevisionRef.current = sync.revision
      trigger = sync.direction === 'redo' ? 'history-redo' : 'history-undo'

      const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
      const primaryObject = enabledObjects[0] ?? null
      const transform = extractObjectTransformFields(primaryObject)
      const fingerprintsDiffer =
        storedFingerprintRef.current != null &&
        storedFingerprintRef.current !== generationFingerprint

      logHistoryCutoutSync({
        objectId: primaryObject?.id ?? null,
        historyDirection: sync.direction,
        guideTransform: transform,
        authoritativeTransform: transform,
        previousFingerprint: storedFingerprintRef.current,
        restoredFingerprint: generationFingerprint,
        fingerprintsDiffer,
      })

      if (enabledObjects.length === 1 && fingerprintsDiffer) {
        historyRegenerationContextRef.current = {
          direction: sync.direction,
          objectId: primaryObject?.id ?? null,
          fingerprint: generationFingerprint,
          reusedCache: false,
          oldResultHidden: Boolean(booleanCutoutRenderGeometry),
        }
      }
    } else if (
      storedFingerprintRef.current != null &&
      storedFingerprintRef.current !== generationFingerprint
    ) {
      if (
        activeRequestIdRef.current != null &&
        activeFingerprintRef.current !== generationFingerprint
      ) {
        markActiveJobStale('fingerprint-changed')
      }
    }

    const isCenterModelRequest =
      centerModelRegenerationRef?.current?.fingerprint === generationFingerprint
    if (
      trigger === 'fingerprint-change' &&
      shouldSuppressUploadSettlingFingerprintChange(trigger) &&
      !isCenterModelRequest
    ) {
      return
    }

    scheduleBackgroundExactGeneration(trigger, 'fingerprint-effect')
  }, [
    booleanCutoutRenderGeometry,
    cutoutObjects,
    commitPendingCenterOperation,
    failPendingCenterOperation,
    generationFingerprint,
    historyCutoutSyncRef,
    isInitializingUploadRef,
    centerModelRegenerationRef,
    markActiveJobStale,
    pendingCenterOperationRef,
    queueFirstUploadExactSchedule,
    scheduleBackgroundExactGeneration,
  ])

  const regenerateCutoutNow = useCallback(async () => {
    const fingerprint = generationFingerprintRef.current
    if (!cutoutObjects?.length || !fingerprint) {
      return false
    }

    if (!tryClaimExactGenerationStart(fingerprint)) {
      return false
    }

    cancelPendingDebounce()
    markActiveJobStale('export-immediate')
    latestRequestIdRef.current += 1
    const requestId = latestRequestIdRef.current
    try {
      return await runGeneration(
        requestId,
        fingerprint,
        'export-immediate',
        CutoutRequestType.EXPORT_EXACT,
      )
    } finally {
      releaseExactGenerationStart(fingerprint)
    }
  }, [cancelPendingDebounce, markActiveJobStale, cutoutObjects, runGeneration])

  const resetForNewModel = useCallback(() => {
    cancelPendingDebounce()
    markActiveJobStale('new-model')
    latestRequestIdRef.current += 1
    uploadInitCompletedRef.current = false
    uploadCutoutDiagnosticRef.current = {
      initialLogged: false,
      transformLogged: false,
      initialFingerprint: null,
    }
    cacheRef.current.clear()
    disposeCurrentResult()
    setExportPhase(ExportPhase.IDLE)
    setExportFeedback(null)
    setGeometryMode(GeometryMode.INTERACTIVE)
    setCutoutError(null)
    setDevUndersideFlushDiagnostics(null)
  }, [cancelPendingDebounce, disposeCurrentResult, markActiveJobStale])

  useLayoutEffect(() => {
    const signature = getCutoutObjectsSignature(cutoutObjects)
    if (!cutoutObjects?.length) {
      objectsSignatureRef.current = null
      cancelPendingDebounce()
      markActiveJobStale('objects-cleared')
      latestRequestIdRef.current += 1
      uploadInitCompletedRef.current = false
      uploadCutoutDiagnosticRef.current = {
        initialLogged: false,
        transformLogged: false,
        initialFingerprint: null,
      }
      cacheRef.current.clear()
      disposeCurrentResult()
      setGeometryMode(GeometryMode.INTERACTIVE)
      setCutoutError(null)
      setExportPhase(ExportPhase.IDLE)
      setExportFeedback(null)
      setDevUndersideFlushDiagnostics(null)
      return
    }

    if (signature !== objectsSignatureRef.current) {
      const previousIds =
        objectsSignatureRef.current?.split(',').filter(Boolean) ?? []
      const nextIds = signature.split(',').filter(Boolean)
      for (const id of previousIds) {
        if (!nextIds.includes(id)) {
          clearNormalizedCutterCacheForModel(id)
          clearDisplayCutterGeometryForModel(id)
          clearDisplayGeometryCacheForModel(id)
        }
      }
      objectsSignatureRef.current = signature
    }
  }, [cutoutObjects, cancelPendingDebounce, disposeCurrentResult, markActiveJobStale])

  useEffect(() => {
    const previousAccurateBackgroundModel = prevAccurateBackgroundModelRef.current
    prevAccurateBackgroundModelRef.current = accurateBackgroundModel

    if (!accurateBackgroundModel) {
      cancelPendingDebounce()
      markActiveJobStale('accurate-background-disabled')
      enterInteractiveMode()
      return
    }

    if (!uploadInitCompletedRef.current) {
      return
    }

    if (previousAccurateBackgroundModel === accurateBackgroundModel) {
      return
    }

    scheduleBackgroundExactGeneration(
      'accurate-background-enabled',
      'accurate-background-effect',
    )
  }, [
    accurateBackgroundModel,
    cancelPendingDebounce,
    enterInteractiveMode,
    markActiveJobStale,
    scheduleBackgroundExactGeneration,
  ])

  scheduleBackgroundExactGenerationRef.current = scheduleBackgroundExactGeneration

  useEffect(() => {
    return onCameraInteractionEnd(() => {
      flushPendingApply()
    })
  }, [flushPendingApply])

  useEffect(() => {
    return onEditorInteractingChange((interacting) => {
      const wasInteracting = wasEditorInteractingRef.current
      wasEditorInteractingRef.current = interacting

      if (!(wasInteracting === true && interacting === false)) {
        return
      }

      const enabledCount = enabledObjectCountRef.current
      const deferred = deferredRegenerationRef.current

      if (import.meta.env?.DEV) {
        console.info('[cutout-followup] interaction-ended', {
          hasDeferred: Boolean(deferred),
          enabledObjectCount: enabledCount,
        })
      }

      if (!deferred) {
        return
      }

      if (enabledCount !== 1) {
        clearDeferredCutout('interaction-ended-not-single-object')
        return
      }

      if (!accurateBackgroundModelRef.current) {
        clearDeferredCutout('interaction-ended-accurate-disabled')
        return
      }

      const geometryKey =
        generationFingerprintRef.current ?? deferred.geometryKey

      deferredRegenerationRef.current = null

      if (import.meta.env?.DEV) {
        console.info('[cutout-followup] scheduling', {
          trigger: 'deferred-after-interaction',
          sessionId: cutoutSessionKeyRef.current,
          geometryKey,
          priorTrigger: deferred.trigger,
        })
        console.info('[cutout-followup] cleared', {
          reason: 'consumed-for-deferred-schedule',
        })
      }

      beginInteractionRegenerationSession()

      scheduleBackgroundExactGenerationRef.current?.(
        'deferred-after-interaction',
        'editor-interaction-ended',
      )
    })
  }, [clearDeferredCutout])

  useEffect(() => {
    if (exportInFlightRef.current) {
      previousEnabledObjectCountRef.current = enabledObjectCount
      return
    }

    const previousEnabledCount = previousEnabledObjectCountRef.current
    previousEnabledObjectCountRef.current = enabledObjectCount

    if (enabledObjectCount >= 2) {
      cancelPendingDebounce()
      markActiveJobStale('multi-object-enabled')
      clearDeferredCutout('multi-object-enabled')
      enterInteractiveMode()
      return
    }

    if (
      enabledObjectCount === 1 &&
      previousEnabledCount >= 2 &&
      uploadInitCompletedRef.current
    ) {
      scheduleBackgroundExactGeneration(
        'single-object-restored',
        'enabled-object-count-effect',
      )
    }
  }, [
    enabledObjectCount,
    cancelPendingDebounce,
    clearDeferredCutout,
    markActiveJobStale,
    enterInteractiveMode,
    scheduleBackgroundExactGeneration,
  ])

  const editorSceneVisibility = useMemo(
    () =>
      resolveEditorSceneVisibility({
        hasCutoutObjects: cutoutObjects?.length > 0,
        enabledObjectCount,
        hasExactCutoutGeometry: Boolean(booleanCutoutRenderGeometry),
        exportInFlight: isExportInProgress(exportPhase),
        isExactAuthoritative: !isCutoutStale,
      }),
    [
      cutoutObjects?.length,
      enabledObjectCount,
      booleanCutoutRenderGeometry,
      exportPhase,
      isCutoutStale,
    ],
  )

  const showEditorBlank = editorSceneVisibility.showEditorBlank
  const showUploadedModel = cutoutObjects?.length > 0
  const showBooleanCutoutResult = editorSceneVisibility.showExactCutout

  const cutoutStatusMessage = useMemo(() => {
    if (geometryMode === GeometryMode.ERROR && cutoutError?.primary) {
      return cutoutError.primary
    }
    if (isUpdatingBlank && showEditorBlank) {
      return 'Updating bin…'
    }
    return getEditorStatusLabel(geometryMode, isCutoutStale, enabledObjectCount)
  }, [
    geometryMode,
    isCutoutStale,
    cutoutError?.primary,
    enabledObjectCount,
    isUpdatingBlank,
    showEditorBlank,
  ])

  useEffect(() => {
    if (exportInFlightRef.current) {
      return
    }
    setExportPhase(ExportPhase.IDLE)
  }, [generationFingerprint])

  const exportSummary = useMemo(() => {
    if (!cutoutObjects?.length) {
      return null
    }

    const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
    const primaryObject = enabledObjects[0] ?? cutoutObjects[0]

    return buildExportSummary({
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      authoritativeGeometry: authoritativeRef.current,
      geometryMode,
      isExactStale: isCutoutStale,
      sourceFileName: primaryObject.sourceFileName,
      enabledObjectCount: enabledObjects.length,
      projectName: projectNameRef?.current ?? null,
    })
  }, [
    cutoutObjects,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    geometryMode,
    booleanCutoutRenderGeometry,
    isCutoutStale,
    projectNameRef,
  ])

  const handleExportStl = useCallback(async () => {
    if (!cutoutObjects?.length || exportInFlightRef.current) {
      return
    }

    const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
    const primaryObject = enabledObjects[0] ?? cutoutObjects[0]
    const isMultiObjectExport = enabledObjects.length >= 2

    exportInFlightRef.current = true
    setExportFeedback(null)
    setExportProgressDetail(null)
    cancelPendingDebounce()
    markActiveJobStale('export-start')

    const exportStartedAt = performance.now()
    const devExportTimeoutId =
      import.meta.env.DEV &&
      setTimeout(() => {
        console.warn('[export] exact generation exceeded dev timeout', {
          objectCount: enabledObjects.length,
          requestType: CutoutRequestType.EXPORT_EXACT,
          elapsedMs: performance.now() - exportStartedAt,
        })
      }, 120_000)

    let exportGeometryToDispose = null

    try {
      if (isMultiObjectExport) {
        const snapshot = buildMultiObjectExportSnapshot({
          cutoutObjects,
          gridfinitySettings,
          devUndersideStyle: devToolsEnabled ? devUndersideStyle : null,
          devExteriorFootprintProfile: devToolsEnabled
            ? devExteriorFootprintProfile
            : null,
          devUndersideHeightScale: devToolsEnabled
            ? devUndersideHeightScale
            : null,
          devUndersideVerticalDistribution: devToolsEnabled
            ? devUndersideVerticalDistribution
            : null,
          devSlopeInsetPerSide: devToolsEnabled ? devSlopeInsetPerSide : null,
        })

        logMultiExportStart(snapshot)
        setExportPhase(ExportPhase.PREPARING_BLANK)

        const exportResult = await runExactExportJob(snapshot, {
          onProgress: ({ phase }) => {
            switch (phase) {
              case 'preparing-blank':
                setExportPhase(ExportPhase.PREPARING_BLANK)
                setExportProgressDetail(null)
                break
              case 'combining-cutters':
                setExportPhase(ExportPhase.COMBINING_CUTTERS)
                setExportProgressDetail(null)
                break
              case 'subtracting-cutouts':
                setExportPhase(ExportPhase.SUBTRACTING_CUTOUTS)
                setExportProgressDetail(null)
                break
              default:
                break
            }
          },
          onCutterProgress: ({ index, total }) => {
            setExportPhase(ExportPhase.PREPARING_CUTTER)
            setExportProgressDetail({
              cutterIndex: index,
              cutterTotal: total,
            })
          },
          onCutterPrepared: (info) => {
            logMultiExportCutter(info)
          },
        })

        exportGeometryToDispose = exportResult
        const authoritativeGeometry = exportResult.authoritativeGeometry

        setExportPhase(ExportPhase.VALIDATING)
        const validation = validateBooleanCutoutForExport(authoritativeGeometry)
        if (!validation.ok) {
          logExportValidationDiagnostics(validation, 'export')
          setExportPhase(ExportPhase.FAILED)
          setExportFeedback(formatExportValidationUserMessage(validation))
          setExportFeedbackTone('error')
          return
        }

        setExportPhase(ExportPhase.BUILDING_STL)
        setExportProgressDetail(null)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        setExportPhase(ExportPhase.DOWNLOADING)

        const { filename, outputByteLength } = exportBooleanCutoutStl({
          authoritativeGeometry,
          sourceFileName: primaryObject.sourceFileName,
          gridX: snapshot.gridfinitySettings.gridX,
          gridY: snapshot.gridfinitySettings.gridY,
          multiObject: true,
          projectName: projectNameRef?.current ?? null,
        })

        logMultiExportComplete({
          exportKey: snapshot.fingerprint,
          cutterCount: snapshot.enabledObjectCount,
          totalMs: performance.now() - exportStartedAt,
          outputTriangleCount: validation.triangleCount,
          outputByteLength,
        })

        setExportPhase(ExportPhase.COMPLETE)
        setExportFeedback(`Saved ${filename}`)
        setExportFeedbackTone('success')
        return
      }

      const needsFreshCutout =
        isCutoutStale ||
        geometryMode === GeometryMode.GENERATING_EXACT ||
        geometryMode === GeometryMode.INTERACTIVE ||
        geometryMode === GeometryMode.ERROR ||
        !authoritativeRef.current

      if (needsFreshCutout) {
        setExportPhase(ExportPhase.PREPARING_CUTTERS)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        setExportPhase(ExportPhase.COMBINING_CUTTERS)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        setExportPhase(ExportPhase.GENERATING_MODEL)
        const ok = await regenerateCutoutNow()
        if (import.meta.env.DEV) {
          console.info('[export] exact generation finished', {
            objectCount: enabledObjects.length,
            requestType: CutoutRequestType.EXPORT_EXACT,
            totalMs: performance.now() - exportStartedAt,
          })
        }
        if (!ok || !authoritativeRef.current) {
          setExportPhase(ExportPhase.FAILED)
          setExportFeedback(
            cutoutError?.primary ??
              'Could not prepare the latest model for export.',
          )
          setExportFeedbackTone('error')
          return
        }
      }

      if (
        isBooleanCutoutResultStale(
          storedFingerprintRef.current,
          generationFingerprint,
        )
      ) {
        setExportPhase(ExportPhase.FAILED)
        setExportFeedback('The model is still updating. Try again in a moment.')
        setExportFeedbackTone('error')
        return
      }

      setExportPhase(ExportPhase.VALIDATING)
      const validation = validateBooleanCutoutForExport(
        authoritativeRef.current,
      )
      if (!validation.ok) {
        logExportValidationDiagnostics(validation, 'export')
        setExportPhase(ExportPhase.FAILED)
        setExportFeedback(formatExportValidationUserMessage(validation))
        setExportFeedbackTone('error')
        return
      }

      setExportPhase(ExportPhase.BUILDING_STL)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      setExportPhase(ExportPhase.DOWNLOADING)

      const { filename } = exportBooleanCutoutStl({
        authoritativeGeometry: authoritativeRef.current,
        sourceFileName: primaryObject.sourceFileName,
        gridX: gridfinitySettings.gridX,
        gridY: gridfinitySettings.gridY,
        multiObject: enabledObjects.length > 1,
        projectName: projectNameRef?.current ?? null,
      })

      setExportPhase(ExportPhase.COMPLETE)
      setExportFeedback(`Saved ${filename}`)
      setExportFeedbackTone('success')
    } catch (error) {
      if (error?.validation) {
        logExportValidationDiagnostics(error.validation, 'export')
      }
      setExportPhase(ExportPhase.FAILED)
      setExportFeedback(
        error?.objectId
          ? formatExportCutterFailure(error)
          : error instanceof Error
            ? error.message
            : 'Export failed — Try again',
      )
      setExportFeedbackTone('error')
    } finally {
      if (exportGeometryToDispose) {
        disposeBooleanCutoutGeometryPair(exportGeometryToDispose)
      }
      setExportProgressDetail(null)
      if (devExportTimeoutId) {
        clearTimeout(devExportTimeoutId)
      }
      exportInFlightRef.current = false
    }
  }, [
    cutoutError,
    devExteriorFootprintProfile,
    devSlopeInsetPerSide,
    devToolsEnabled,
    devUndersideHeightScale,
    devUndersideStyle,
    devUndersideVerticalDistribution,
    geometryMode,
    generationFingerprint,
    gridfinitySettings,
    isCutoutStale,
    regenerateCutoutNow,
    cutoutObjects,
    cancelPendingDebounce,
    markActiveJobStale,
  ])

  useEffect(() => {
    return () => {
      cancelPendingDebounce()
    }
  }, [cancelPendingDebounce])

  const exportStlDisabled =
    !cutoutObjects?.length || isExportInProgress(exportPhase)

  const exportStlLabel = getExportButtonLabel(exportPhase, exportProgressDetail)
  const exportLoading = isExportInProgress(exportPhase)

  return {
    geometryMode,
    isCutoutStale,
    hasValidCutoutResult,
    cutoutStatusMessage,
    cutoutError,
    booleanCutoutRenderGeometry,
    exactResultFingerprint,
    currentCutoutFingerprint: generationFingerprint,
    showBooleanCutoutResult,
    showEditorBlank,
    showUploadedModel,
    showBinShellGuide: showEditorBlank,
    blankRenderGeometry,
    isUpdatingBlank,
    blankCacheKey,
    blankRequestId,
    blankError,
    blankRequestPending: isUpdatingBlank,
    devUndersideFlushDiagnostics,
    exportPhase,
    exportLoading,
    exportFeedback,
    exportFeedbackTone,
    exportSummary,
    exportStlDisabled,
    exportStlLabel,
    handleExportStl,
    regenerateCutoutNow,
    scheduleBackgroundExactGeneration,
    completeUploadInitialization,
    setRegenDebounceKind,
    debounceKinds: {
      default: CUTOUT_REGEN_DEBOUNCE_MS,
      slider: CUTOUT_REGEN_SLIDER_DEBOUNCE_MS,
      transform: CUTOUT_REGEN_TRANSFORM_DEBOUNCE_MS,
      discrete: CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS,
    },
  }
}
