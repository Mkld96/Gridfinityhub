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
import { logProdCutoutFailed } from '../lib/booleanCutout/prodCutoutDiagnostics.js'
import { clearNormalizedCutterCacheForModel } from '../lib/booleanCutout/normalizedCutterCache.js'
import { clearDisplayCutterGeometryForModel } from '../lib/booleanCutout/displayCutterGeometry.js'
import { clearDisplayGeometryCacheForModel } from '../lib/modelOrientation/displayGeometryCache.js'
import { formatBooleanCutoutFailure } from '../lib/booleanCutout/formatBooleanCutoutFailure.js'
import { CutterPreparationErrorCode } from '../lib/booleanCutout/cutterPreparationErrors.js'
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
  getObjectRotation,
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
  shouldAllowAutomaticExactSchedule,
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
  hasInitialBooleanWorkerStarted,
} from '../lib/performance/uploadCutoutPerf.js'
import {
  computeCutoutNeedsUpdate,
  computeHasValidCutoutResult,
  computeIsCutoutStale,
} from './cutoutRegenerationDerived.js'
import { computeCutoutRequired } from '../lib/booleanCutout/computeCutoutRequired.js'
import {
  consumeFirstUploadSchedule,
  createUploadInitScheduleState,
  markFirstUploadScheduleQueued,
  markUploadInitReady,
  shouldQueueFirstUploadSchedule,
} from '../lib/booleanCutout/uploadInitSchedule.js'
import { isUploadBooleanReady } from '../lib/booleanCutout/uploadBooleanReadiness.js'
import {
  hasCompletedCutoutForFingerprint,
  shouldRecoverStaleActiveFingerprint,
} from '../lib/booleanCutout/cutoutActiveRequestState.js'
import { computeCutoutOverlapSummary } from '../lib/booleanCutout/cutoutOverlapSummary.js'
import {
  classifyBooleanSubtractionNoOp,
  inspectBooleanSubtraction,
  mapBooleanSubtractionNoOpReason,
} from '../lib/booleanCutout/booleanSubtractionInspection.js'
import {
  buildAuthoritativeGuideWorkerTransform,
  buildInitialVsMovedSubtractionSnapshot,
  logBooleanSubtractionInspection,
  logBooleanSubtractionInspectionMissing,
  logBooleanSubtractionNoOp,
  logGuideWorkerCutoutTransform,
  logInitialVsMovedSubtraction,
  resolveSubtractionPhase,
} from '../lib/booleanCutout/booleanSubtractionDiagnostics.js'
import { logBooleanJobFailed } from '../lib/booleanCutout/booleanJobDiagnostics.js'
import { buildBlankBodyCacheKey } from '../lib/booleanCutout/blankBodyCacheKey.js'
import { logInitialUploadRegression } from '../lib/booleanCutout/initialUploadRegressionDiagnostics.js'
import {
  observeInitialUploadFingerprint,
  recordInitialUploadDebounceCancelled,
  recordInitialUploadSchedulingEffectCleanup,
  recordInitialUploadSessionReset,
  recordInitialUploadUserInteraction,
  syncInitialUploadLifecycleSnapshot,
} from '../lib/booleanCutout/initialUploadTimelineDiagnostics.js'
import {
  clearPendingRotationOperation,
  getPendingRotationOperation,
  logRotationOverlapCheck,
  logRotationRegenerationResult,
  logRotationWorkerOrientation,
} from '../lib/booleanCutout/rotationBooleanDiagnostics.js'
import { computeObjectBinPlacement, computeSharedBinPlacement } from '../lib/cutoutObjects/combinedObjectBounds.js'
import { useGridfinityBlank } from './useGridfinityBlank.js'

function buildJobParams({
  cutoutObjects,
  gridfinitySettings,
  devToolsEnabled,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  ignoreInternalCavities = false,
}) {
  return {
    cutoutObjects,
    gridfinitySettings,
    devToolsEnabled,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    ignoreInternalCavities,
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
  autoCutoutUpdate = true,
  ignoreInternalCavities = false,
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
  const trackedUploadSessionRef = useRef(0)
  const deferredRegenerationRef = useRef(null)
  const wasEditorInteractingRef = useRef(isEditorInteracting())
  const booleansStartedDuringInteractionRef = useRef(0)
  const cutoutObjectsRef = useRef(cutoutObjects)
  const gridfinitySettingsRef = useRef(gridfinitySettings)
  const accurateBackgroundModelRef = useRef(accurateBackgroundModel)
  const autoCutoutUpdateRef = useRef(autoCutoutUpdate)
  const prevAutoCutoutUpdateRef = useRef(autoCutoutUpdate)
  const ignoreInternalCavitiesRef = useRef(ignoreInternalCavities)
  const cutoutSessionKeyRef = useRef(cutoutSessionKey)
  const enabledObjectCountRef = useRef(0)
  const previousEnabledObjectCountRef = useRef(0)
  const prevAccurateBackgroundModelRef = useRef(accurateBackgroundModel)
  const scheduleBackgroundExactGenerationRef = useRef(null)
  const applyNoCutoutRequiredStateRef = useRef(() => {})
  const consumedHistoryRevisionRef = useRef(0)
  const historyRegenerationContextRef = useRef(null)
  const pendingFirstUploadScheduleRef = useRef(createUploadInitScheduleState())
  const pendingScheduleAttemptIdRef = useRef(null)
  const queueFirstUploadExactScheduleRef = useRef(null)

  const recoverStaleActiveRequestState = useCallback((fingerprint = null) => {
    const activeFingerprint = activeFingerprintRef.current
    const activeRequestId = activeRequestIdRef.current
    if (
      !shouldRecoverStaleActiveFingerprint({
        activeFingerprint,
        activeRequestId,
        storedFingerprint: storedFingerprintRef.current,
        authoritativeGeometry: authoritativeRef.current,
      })
    ) {
      return false
    }

    activeFingerprintRef.current = null
    if (
      fingerprint &&
      prevFingerprintRef.current === fingerprint &&
      !hasCompletedCutoutForFingerprint(fingerprint, {
        storedFingerprint: storedFingerprintRef.current,
        authoritativeGeometry: authoritativeRef.current,
      })
    ) {
      prevFingerprintRef.current = storedFingerprintRef.current
    }
    return true
  }, [])

  const syncLifecycleSnapshot = useCallback((partial = {}) => {
    const objects = cutoutObjectsRef.current
    const primaryObject = objects?.[0] ?? null
    const enabledCount = getEnabledCutoutObjects(objects ?? []).length
    syncInitialUploadLifecycleSnapshot(partial, {
      objectId: primaryObject?.id ?? null,
      assetId: primaryObject?.assetId ?? null,
      meshRevision: primaryObject?.meshRevision ?? 0,
      fingerprint: generationFingerprintRef.current,
      activeRequestId: activeRequestIdRef.current,
      activeRequestFingerprint: activeFingerprintRef.current,
      uploadBooleanReadiness: uploadBooleanReadinessRef?.current ?? null,
      uploadInitCompleted: uploadInitCompletedRef.current,
      geometryReady: Boolean(primaryObject?.geometry),
      orientationReady: Boolean(primaryObject?.autoOrientation),
      placementReady: Boolean(uploadBooleanReadinessRef?.current?.layoutSettled),
      settingsReady: Boolean(uploadBooleanReadinessRef?.current?.settingsMerged),
      renderSource: resolveCenterTraceRenderSource({
        enabledObjectCount: enabledCount,
        showExactInEditor: Boolean(
          booleanCutoutRenderGeometry &&
            exactResultFingerprint === generationFingerprintRef.current,
        ),
        geometryMode,
      }),
    })
  }, [
    booleanCutoutRenderGeometry,
    exactResultFingerprint,
    geometryMode,
    uploadBooleanReadinessRef,
  ])

  cutoutObjectsRef.current = cutoutObjects
  gridfinitySettingsRef.current = gridfinitySettings
  accurateBackgroundModelRef.current = accurateBackgroundModel
  autoCutoutUpdateRef.current = autoCutoutUpdate
  ignoreInternalCavitiesRef.current = ignoreInternalCavities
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
      ignoreInternalCavities,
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
    ignoreInternalCavities,
  ])

  generationFingerprintRef.current = generationFingerprint

  const cutoutRequired = useMemo(() => {
    if (getEnabledCutoutObjects(cutoutObjects).length !== 1) {
      return true
    }
    return computeCutoutRequired({
      cutoutObjects,
      gridfinitySettings,
      devToolsEnabled,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
      ignoreInternalCavities,
    })
  }, [
    cutoutObjects,
    gridfinitySettings,
    devToolsEnabled,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    ignoreInternalCavities,
  ])

  const isCutoutStale = useMemo(
    () =>
      computeIsCutoutStale({
        cutoutObjects,
        generationFingerprint,
        storedFingerprint:
          exactResultFingerprint ?? storedFingerprintRef.current,
        hasAuthoritativeGeometry: Boolean(authoritativeRef.current),
        cutoutRequired,
      }),
    [
      cutoutObjects,
      generationFingerprint,
      exactResultFingerprint,
      geometryMode,
      booleanCutoutRenderGeometry,
      cutoutSessionKey,
      cutoutRequired,
    ],
  )

  const cutoutNeedsUpdate = useMemo(
    () =>
      computeCutoutNeedsUpdate({
        isCutoutStale,
        cutoutRequired,
      }),
    [isCutoutStale, cutoutRequired],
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
    prevFingerprintRef.current = null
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
    const centerContext = centerModelRegenerationRef?.current
    if (centerContext?.centerOperationId && centerContext.fingerprint === current) {
      traceCenterModelRenderPolicyIfNeeded({
        fingerprint: current,
        exactResultExists: Boolean(authoritativeRef.current),
        exactResultValid: false,
        exactResultFingerprint: stored,
        showExactInEditor: Boolean(booleanCutoutRenderGeometry),
        enabledCount: getEnabledCutoutObjects(cutoutObjectsRef.current).length,
        geometryMode: GeometryMode.GENERATING_EXACT,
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

      const rejectRotationResult = (rejectionReason) => {
        const rotationOp = getPendingRotationOperation()
        if (!rotationOp) {
          return
        }
        logRotationRegenerationResult({
          operationId: rotationOp.operationId,
          fingerprintBefore: rotationOp.fingerprintBefore,
          fingerprintAfter: fingerprint,
          requestId,
          acceptedSchedule: true,
          workerCompleted: true,
          resultAccepted: false,
          rejectionReason,
        })
        clearPendingRotationOperation()
      }

      if (requestId !== latestRequestIdRef.current) {
        logCutoutResultDiscarded({
          requestId,
          resultFingerprint: fingerprint,
          currentFingerprint,
          reason: 'superseded-request',
        })
        syncLifecycleSnapshot({
          resultAccepted: false,
          resultRejectedReason: 'superseded-request',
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
        clearInitialExactScheduleAcceptance()
        prevFingerprintRef.current = storedFingerprintRef.current
        rejectRotationResult('superseded-request')
        return false
      }

      if (fingerprint !== currentFingerprint) {
        logCutoutResultDiscarded({
          requestId,
          resultFingerprint: fingerprint,
          currentFingerprint,
          reason: 'stale-fingerprint',
        })
        syncLifecycleSnapshot({
          resultAccepted: false,
          resultRejectedReason: 'stale-fingerprint',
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
        clearInitialExactScheduleAcceptance()
        prevFingerprintRef.current = storedFingerprintRef.current
        logInitialUploadRegression({
          phase: 'fresh-upload',
          trigger: requestType,
          requestId,
          object: getEnabledCutoutObjects(cutoutObjectsRef.current)[0] ?? null,
          fingerprint,
          resultAccepted: false,
          rejectionReason: 'stale-fingerprint',
        })
        rejectRotationResult('stale-fingerprint')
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
        syncLifecycleSnapshot({
          resultAccepted: false,
          resultRejectedReason: 'mode-changed',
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
        rejectRotationResult('mode-changed')
        return false
      }

      const previousAuthoritative = authoritativeRef.current
      const previousRender = renderGeometryRef.current

      authoritativeRef.current = result.authoritativeGeometry
      storedFingerprintRef.current = fingerprint
      setExactResultFingerprint(fingerprint)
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

      if (
        previousAuthoritative &&
        previousAuthoritative !== result.authoritativeGeometry
      ) {
        disposeBooleanCutoutGeometryPair({
          authoritativeGeometry: previousAuthoritative,
        })
      }
      if (
        previousRender &&
        previousRender !== result.renderGeometry &&
        previousRender !== renderGeometryRef.current
      ) {
        disposeBooleanCutoutGeometryPair({
          renderGeometry: previousRender,
        })
      }

      activeRequestIdRef.current = null
      activeFingerprintRef.current = null
      prevFingerprintRef.current = fingerprint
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

      syncLifecycleSnapshot({
        resultAccepted: true,
        resultRejectedReason: null,
        exactResultExists: true,
        exactResultValid: true,
        renderSource: resolveCenterTraceRenderSource({
          enabledObjectCount: enabledCount,
          showExactInEditor,
          geometryMode: showExactInEditor
            ? GeometryMode.EXACT_READY
            : enabledCount >= 2
              ? GeometryMode.INTERACTIVE
              : GeometryMode.EXACT_READY,
        }),
      })

      const rotationOp = getPendingRotationOperation()
      if (rotationOp) {
        logRotationRegenerationResult({
          operationId: rotationOp.operationId,
          fingerprintBefore: rotationOp.fingerprintBefore,
          fingerprintAfter: fingerprint,
          requestId,
          acceptedSchedule: true,
          workerCompleted: true,
          resultAccepted: true,
        })
        clearPendingRotationOperation()
      }

      logInitialUploadRegression({
        phase: 'fresh-upload',
        trigger: requestType,
        requestId,
        object: getEnabledCutoutObjects(cutoutObjectsRef.current)[0] ?? null,
        fingerprint,
        resultAccepted: true,
      })

      return true
    },
    [devToolsEnabled, logCenterModelApplyOutcome, syncLifecycleSnapshot, traceCenterModelRenderPolicyIfNeeded],
  )

  const flushPendingApply = useCallback(() => {
    const pending = pendingApplyRef.current
    if (!pending) {
      return
    }
    pendingApplyRef.current = null
    const applied = applyGenerationResult(
      pending.requestId,
      pending.fingerprint,
      pending.result,
      pending.sessionKey,
      pending.requestType,
    )
    if (!applied && pending.fingerprint !== generationFingerprintRef.current) {
      clearInitialExactScheduleAcceptance()
      prevFingerprintRef.current = storedFingerprintRef.current
      logInitialUploadRegression({
        phase: 'fresh-upload',
        trigger: pending.requestType,
        requestId: pending.requestId,
        object: getEnabledCutoutObjects(cutoutObjectsRef.current)[0] ?? null,
        fingerprint: pending.fingerprint,
        resultAccepted: false,
        rejectionReason: 'pending-apply-stale-recovery',
      })
      scheduleBackgroundExactGenerationRef.current?.(
        'fingerprint-change',
        'pending-apply-stale-recovery',
      )
    }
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
      devToolsEnabled,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
      ignoreInternalCavities: ignoreInternalCavitiesRef.current,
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
        activeRequestIdRef.current = requestId
        activeFingerprintRef.current = fingerprint
        const historyContext = historyRegenerationContextRef.current
        if (historyContext?.fingerprint === fingerprint) {
          historyContext.reusedCache = true
        }
        const applied = tryApplyGenerationResult(
          requestId,
          fingerprint,
          {
            ...cached,
            blankDiagnostics: null,
          },
          sessionKey,
          requestType,
        )
        if (!applied) {
          activeRequestIdRef.current = null
          activeFingerprintRef.current = null
        }
        return applied
      }

      const jobParams = buildAuthoritativeJobParams()
      let jobInput = null
      let overlapSummary = null
      try {
        jobInput = buildBooleanCutoutJobInput(jobParams)
        overlapSummary = computeCutoutOverlapSummary(jobInput)
      } catch (prepError) {
        activeRequestIdRef.current = null
        activeFingerprintRef.current = null
        pendingFingerprintRef.current = null
        clearInitialExactScheduleAcceptance()

        const failure = formatBooleanCutoutFailure(prepError, prepError?.diagnostics)
        logProdCutoutFailed({
          requestId,
          stage: 'main-thread-prep',
          error: prepError,
        })
        logBooleanJobFailed({
          requestId,
          trigger,
          stage: 'main-thread-prep',
          error: prepError,
          objectId: getEnabledCutoutObjects(objects)[0]?.id ?? null,
        })
        setCutoutError(failure)
        setDevUndersideFlushDiagnostics(null)
        setGeometryMode(
          prepError?.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX ||
            authoritativeRef.current
            ? GeometryMode.INTERACTIVE
            : GeometryMode.ERROR,
        )
        syncLifecycleSnapshot({
          resultAccepted: false,
          resultRejectedReason: 'main-thread-prep-failed',
          exactResultExists: Boolean(authoritativeRef.current),
          exactResultValid: false,
          stopReason: 'main-thread-prep-failed',
        })
        return false
      }

      const primaryObject = getEnabledCutoutObjects(objects)[0] ?? objects[0] ?? null
      const blankCacheKey = buildBlankBodyCacheKey(jobInput.block)
      const jobTrace = {
        requestId,
        trigger,
        fingerprint,
        blankCacheKey,
        objectId: primaryObject?.id ?? null,
      }
      const sharedPlacement = computeSharedBinPlacement(
        objects,
        gridfinitySettingsRef.current,
      )
      const objectBinPlacement =
        primaryObject && sharedPlacement
          ? computeObjectBinPlacement(sharedPlacement, primaryObject)
          : null
      const primaryCutter = jobInput?.cutters?.[0] ?? null
      const subtractionPhase = resolveSubtractionPhase(trigger)
      const authoritativeTransform =
        primaryObject && objectBinPlacement
          ? buildAuthoritativeGuideWorkerTransform({
              geometry: primaryObject.geometry,
              quaternion: getObjectRotation(primaryObject),
              positionOffset: primaryObject.position,
              binPreview: objectBinPlacement,
              workerCutter: primaryCutter,
            })
          : null

      if (primaryObject && authoritativeTransform) {
        logGuideWorkerCutoutTransform({
          phase: subtractionPhase,
          objectId: primaryObject.id,
          transform: authoritativeTransform,
          requestId,
          trigger,
        })
      }

      const transformMatch = authoritativeTransform
        ? {
            positionMatches: authoritativeTransform.worldBoundsMatch,
          }
        : null

      const rotationOp = getPendingRotationOperation()
      if (rotationOp && primaryObject?.id === rotationOp.objectId) {
        if (!rotationOp.fingerprintBefore) {
          rotationOp.fingerprintBefore =
            prevFingerprintRef.current ?? storedFingerprintRef.current ?? null
        }
        rotationOp.fingerprintAfter = fingerprint
        logRotationOverlapCheck({
          operationId: rotationOp.operationId,
          objectId: primaryObject.id,
          shapeLabel: primaryObject.name ?? primaryObject.sourceFileName ?? null,
          jobInput,
        })
        const primaryCutter = jobInput?.cutters?.[0] ?? null
        if (primaryCutter) {
          logRotationWorkerOrientation({
            operationId: rotationOp.operationId,
            object: primaryObject,
            binPreview: objectBinPlacement,
            cutter: primaryCutter,
          })
        }
      }

      if (
        overlapSummary &&
        !overlapSummary.boundsOverlap
      ) {
        if (trigger === 'export-immediate') {
          activeRequestIdRef.current = null
          activeFingerprintRef.current = null
          pendingFingerprintRef.current = null
          return false
        }

        logBooleanJobFailed({
          requestId,
          trigger,
          stage: 'overlap-check',
          errorName: 'CutterBlankNoOverlap',
          errorMessage: 'Cutter and blank bounds do not overlap.',
          blankCacheKey,
          objectId: primaryObject?.id ?? null,
        })
        clearInitialExactScheduleAcceptance()
        recordBooleanRequestSuperseded({
          requestId,
          reason: 'cutter-blank-no-overlap',
        })
        applyNoCutoutRequiredStateRef.current()
        if (trigger === 'upload-init-complete') {
          logInitialUploadRegression({
            phase: 'fresh-upload',
            trigger,
            requestId,
            object: primaryObject,
            binPreview: objectBinPlacement,
            jobInput,
            fingerprint,
            scheduleAttempted: true,
            scheduleAccepted: false,
            workerStarted: false,
            resultAccepted: false,
            rejectionReason: 'cutter-blank-no-overlap',
          })
        }
        return true
      }

      if (trigger === 'upload-init-complete') {
        logInitialUploadRegression({
          phase: 'fresh-upload',
          trigger,
          requestId,
          object: primaryObject,
          binPreview: objectBinPlacement,
          jobInput,
          fingerprint,
          scheduleAttempted: true,
          scheduleAccepted: true,
          workerStarted: true,
        })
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
      if (isInitialExactScheduleTrigger(trigger)) {
        markInitialExactScheduleAccepted(fingerprint)
      }
      syncLifecycleSnapshot({ workerStarted: true, requestId })
      if (trigger === 'deferred-after-interaction') {
        recordInteractionBooleanRequestStart()
      }
      activeFingerprintRef.current = fingerprint

      setGeometryMode(GeometryMode.GENERATING_EXACT)
      setCutoutError(null)
      activeRequestIdRef.current = requestId

      try {
        perfMark('upload.cutout.worker.start')
        const result = await runBooleanCutoutJob({
          ...jobParams,
          trace: jobTrace,
        })
        perfMark('upload.cutout.worker.end')
        recordInteractionWorkerComplete()
        syncLifecycleSnapshot({ workerCompleted: true, requestId })

        activeRequestIdRef.current = null
        activeFingerprintRef.current = null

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

        const inspection = result.subtractionInspection

        if (inspection) {
          logBooleanSubtractionInspection({
            requestId,
            trigger,
            objectId: primaryObject?.id ?? null,
            ...inspection,
          })

          const movedSnapshot = buildInitialVsMovedSubtractionSnapshot({
            phase: subtractionPhase,
            requestId,
            trigger,
            object: primaryObject,
            binPreview: objectBinPlacement,
            inspection,
            overlapSummary,
          })
          logInitialVsMovedSubtraction(movedSnapshot)
        }

        if (
          trigger === 'upload-init-complete' &&
          !inspection
        ) {
          logBooleanSubtractionInspectionMissing({ requestId, trigger })
        }

        if (inspection && !inspection.subtractionChangedVolume) {
          const noOpReason = mapBooleanSubtractionNoOpReason({
            ...inspection,
            transformMismatch: authoritativeTransform
              ? !authoritativeTransform.worldBoundsMatch
              : false,
            worldBoundsMismatch: authoritativeTransform
              ? !authoritativeTransform.worldBoundsMatch
              : false,
          }) ?? classifyBooleanSubtractionNoOp({
            ...inspection,
            transformMismatch: authoritativeTransform
              ? !authoritativeTransform.worldBoundsMatch
              : false,
          })

          logBooleanSubtractionNoOp({
            requestId,
            reason: noOpReason,
            blankVolume: inspection.blankVolume,
            cutterVolume: inspection.cutterVolume,
            intersectionVolume: inspection.intersectionVolume,
            removedVolume: inspection.removedVolume,
          })

          logBooleanJobFailed({
            requestId,
            trigger,
            stage: 'result-validation',
            errorName: 'BooleanSubtractionNoOp',
            errorMessage: `Subtraction produced no volume change (${noOpReason}).`,
            blankCacheKey,
            objectId: primaryObject?.id ?? null,
          })

          recordBooleanRequestSuperseded({
            requestId,
            reason: `boolean-subtraction-no-op:${noOpReason}`,
          })
          disposeBooleanCutoutGeometryPair({
            authoritativeGeometry: result.authoritativeGeometry,
            renderGeometry: result.renderGeometry,
          })
          clearInitialExactScheduleAcceptance()
          prevFingerprintRef.current = storedFingerprintRef.current
          setGeometryMode(GeometryMode.INTERACTIVE)
          syncLifecycleSnapshot({
            resultAccepted: false,
            resultRejectedReason: noOpReason,
            exactResultExists: false,
            exactResultValid: false,
            stopReason: `boolean-subtraction-no-op:${noOpReason}`,
          })
          return false
        }

        if (
          inspection &&
          !inspection.subtractionChangedTriangles &&
          inspection.subtractionChangedVolume
        ) {
          logBooleanSubtractionNoOp({
            requestId,
            reason: 'result-equals-blank',
            blankVolume: inspection.blankVolume,
            cutterVolume: inspection.cutterVolume,
            intersectionVolume: inspection.intersectionVolume,
            removedVolume: inspection.removedVolume,
          })
          recordBooleanRequestSuperseded({
            requestId,
            reason: 'boolean-subtraction-no-op:result-equals-blank',
          })
          disposeBooleanCutoutGeometryPair({
            authoritativeGeometry: result.authoritativeGeometry,
            renderGeometry: result.renderGeometry,
          })
          clearInitialExactScheduleAcceptance()
          prevFingerprintRef.current = storedFingerprintRef.current
          setGeometryMode(GeometryMode.INTERACTIVE)
          syncLifecycleSnapshot({
            resultAccepted: false,
            resultRejectedReason: 'result-equals-blank',
            exactResultExists: false,
            exactResultValid: false,
            stopReason: 'boolean-subtraction-no-op:result-equals-blank',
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
        activeFingerprintRef.current = null
        clearInitialExactScheduleAcceptance()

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
        logProdCutoutFailed({
          requestId,
          stage: error?.workerStage ?? 'main-thread-result-processing',
          error,
        })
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
        syncLifecycleSnapshot({
          resultAccepted: false,
          resultRejectedReason: failure.primary ?? error?.message ?? 'worker-failed',
          exactResultExists: false,
          exactResultValid: false,
          stopReason: error?.workerStage ?? 'worker-failed',
        })
        return false
      }
    },
    [
      buildAuthoritativeJobParams,
      centerModelRegenerationRef,
      syncLifecycleSnapshot,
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
    if (hadTimer) {
      recordInitialUploadDebounceCancelled('cancel-pending-debounce')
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
    if (
      hadTimer &&
      uploadInitCompletedRef.current &&
      !hasInitialBooleanWorkerStarted() &&
      getInitialPhase() === 'open'
    ) {
      pendingFirstUploadScheduleRef.current = createUploadInitScheduleState()
      markUploadInitReady(pendingFirstUploadScheduleRef.current)
      queueMicrotask(() => {
        if (
          uploadInitCompletedRef.current &&
          !hasInitialBooleanWorkerStarted() &&
          getInitialPhase() === 'open'
        ) {
          queueFirstUploadExactScheduleRef.current?.()
        }
      })
    }
    if (
      hadTimer &&
      pendingFingerprint &&
      prevFingerprintRef.current === pendingFingerprint &&
      !hasCompletedCutoutForFingerprint(pendingFingerprint, {
        storedFingerprint: storedFingerprintRef.current,
        authoritativeGeometry: authoritativeRef.current,
      })
    ) {
      prevFingerprintRef.current = storedFingerprintRef.current
      clearInitialExactScheduleAcceptance()
    }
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

  const applyNoCutoutRequiredState = useCallback(() => {
    cancelPendingDebounce()
    clearDeferredCutout('no-cutout-required')
    markActiveJobStale('no-cutout-required')
    pendingFingerprintRef.current = null

    if (authoritativeRef.current || renderGeometryRef.current) {
      disposeCurrentResult()
    }

    enterInteractiveMode()
    setCutoutError(null)
    syncLifecycleSnapshot({
      scheduleAttempted: true,
      scheduleAccepted: false,
      scheduleSkippedReason: 'no-cutout-required',
      stopReason: 'no-cutout-required',
      exactResultExists: false,
      exactResultValid: false,
      resultAccepted: false,
      resultRejectedReason: 'no-cutout-required',
    })
  }, [
    cancelPendingDebounce,
    clearDeferredCutout,
    disposeCurrentResult,
    enterInteractiveMode,
    markActiveJobStale,
    syncLifecycleSnapshot,
  ])

  applyNoCutoutRequiredStateRef.current = applyNoCutoutRequiredState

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

      activeRequestIdRef.current = requestId
      activeFingerprintRef.current = fingerprint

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
        activeRequestIdRef.current = null
        activeFingerprintRef.current = null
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

      recoverStaleActiveRequestState(fingerprint)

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
        prevFingerprintRef.current = fingerprint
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
        if (isInitialExactScheduleTrigger(trigger)) {
          clearInitialExactScheduleAcceptance()
        }
        return
      }

      if (
        activeRequestIdRef.current != null &&
        activeFingerprintRef.current !== fingerprint
      ) {
        markActiveJobStale('superseded-by-new-start')
      }

      if (!tryClaimExactGenerationStart(fingerprint)) {
        if (isInitialExactScheduleTrigger(trigger)) {
          clearInitialExactScheduleAcceptance()
        }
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
      deferCutoutUntilInteractionEnds,
      isInitializingUploadRef,
      logCenterModelRequestIfNeeded,
      markActiveJobStale,
      recoverStaleActiveRequestState,
      runGeneration,
    ],
  )

  const scheduleBackgroundExactGeneration = useCallback(
    (trigger, caller = trigger) => {
      const fingerprint = generationFingerprintRef.current
      const objects = cutoutObjectsRef.current
      recoverStaleActiveRequestState(fingerprint)
      if (!objects?.length || !fingerprint) {
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: 'missing-objects-or-fingerprint',
          stopReason: 'missing-objects-or-fingerprint',
        })
        return
      }

      const enabledCount = getEnabledCutoutObjects(objects).length
      const accurateBackground = accurateBackgroundModelRef.current
      const cutoutRequiredNow =
        enabledCount === 1
          ? computeCutoutRequired({
              cutoutObjects: objects,
              gridfinitySettings: gridfinitySettingsRef.current,
              devToolsEnabled,
              devUndersideStyle,
              devExteriorFootprintProfile,
              devUndersideHeightScale,
              devUndersideVerticalDistribution,
              devSlopeInsetPerSide,
              ignoreInternalCavities: ignoreInternalCavitiesRef.current,
            })
          : true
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
        cutoutRequired: cutoutRequiredNow,
      })
      if (skipReason === 'no-cutout-required') {
        applyNoCutoutRequiredState()
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: false,
          reason: skipReason,
        })
        logScheduleCutout({ ...logBase, skipped: skipReason })
        return
      }
      if (skipReason === 'no-enabled-objects') {
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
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
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
        return
      }

      if (skipReason === 'accurate-background-disabled') {
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
        enterInteractiveMode()
        return
      }

      if (
        !shouldAllowAutomaticExactSchedule(
          autoCutoutUpdateRef.current,
          trigger,
        )
      ) {
        traceCenterModelScheduleIfNeeded(fingerprint, {
          accepted: false,
          deduplicated: false,
          reason: 'auto-cutout-update-disabled',
        })
        logScheduleCutout({
          ...logBase,
          skipped: 'auto-cutout-update-disabled',
        })
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: 'auto-cutout-update-disabled',
          stopReason: 'auto-cutout-update-disabled',
        })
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
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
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
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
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
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: cacheOutcome.applied
            ? 'cache-reused'
            : 'cache-reuse-failed',
          stopReason: cacheOutcome.applied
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
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: 'already-initial-scheduled-same-fingerprint',
          stopReason: 'already-initial-scheduled-same-fingerprint',
        })
        return
      }

      if (skipReason === 'editor-interacting') {
        deferCutoutUntilInteractionEnds(trigger, fingerprint)
        logScheduleCutout({ ...logBase, skipped: skipReason })
        syncLifecycleSnapshot({
          scheduleAttempted: true,
          scheduleAccepted: false,
          scheduleSkippedReason: skipReason,
          stopReason: skipReason,
        })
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
      syncLifecycleSnapshot({
        scheduleAttempted: true,
        scheduleAccepted: true,
        scheduleSkippedReason: null,
        stopReason: null,
        fingerprint,
        requestId: latestRequestIdRef.current + 1,
      })

      if (trigger === 'upload-init-complete' || trigger === 'manual-update') {
        prevFingerprintRef.current = fingerprint
        pendingFingerprintRef.current = fingerprint
        recordSingleObjectSchedule()
        logCenterModelScheduleOutcome(fingerprint, {
          accepted: true,
          deduplicated: false,
          reason:
            trigger === 'manual-update'
              ? 'manual-immediate-start'
              : 'initial-immediate-start',
        })
        startExactGenerationNow(trigger, fingerprint, `${caller}:immediate`)
        return
      }

      logCenterModelScheduleOutcome(fingerprint, {
        accepted: true,
        deduplicated: false,
        reason: 'debounce-scheduled',
      })

      recordSingleObjectSchedule()
      if (trigger === 'deferred-after-interaction') {
        recordInteractionSchedule()
      }

      prevFingerprintRef.current = fingerprint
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
          syncLifecycleSnapshot({
            scheduleAttempted: true,
            scheduleAccepted: false,
            scheduleSkippedReason: 'editor-interacting-at-debounce-fire',
            stopReason: 'editor-interacting-at-debounce-fire',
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
      applyNoCutoutRequiredState,
      cancelPendingDebounce,
      clearDeferredCutout,
      deferCutoutUntilInteractionEnds,
      enterInteractiveMode,
      centerModelRegenerationRef,
      devExteriorFootprintProfile,
      devSlopeInsetPerSide,
      devToolsEnabled,
      devUndersideHeightScale,
      devUndersideStyle,
      devUndersideVerticalDistribution,
      isInitializingUploadRef,
      logCenterModelScheduleOutcome,
      markActiveJobStale,
      recoverStaleActiveRequestState,
      startExactGenerationNow,
      syncLifecycleSnapshot,
      traceCenterModelScheduleIfNeeded,
    ],
  )

  const queueFirstUploadExactSchedule = useCallback(() => {
    if (
      uploadBooleanReadinessRef?.current &&
      !isUploadBooleanReady(uploadBooleanReadinessRef.current)
    ) {
      syncLifecycleSnapshot({
        stopReason: 'first-upload-schedule-readiness-incomplete',
      })
      return
    }
    const uploadScheduleState = pendingFirstUploadScheduleRef.current
    if (!shouldQueueFirstUploadSchedule(uploadScheduleState)) {
      syncLifecycleSnapshot({
        stopReason: 'first-upload-schedule-not-queueable',
      })
      return
    }
    markFirstUploadScheduleQueued(uploadScheduleState)
    queueMicrotask(() => {
      if (!consumeFirstUploadSchedule(uploadScheduleState)) {
        syncLifecycleSnapshot({
          stopReason: 'first-upload-schedule-not-consumed',
        })
        return
      }
      const fingerprint = generationFingerprintRef.current
      if (!fingerprint) {
        syncLifecycleSnapshot({
          stopReason: 'first-upload-schedule-no-fingerprint',
        })
        return
      }
      scheduleBackgroundExactGeneration(
        'upload-init-complete',
        'fingerprint-effect:upload-first',
      )
    })
  }, [scheduleBackgroundExactGeneration, syncLifecycleSnapshot, uploadBooleanReadinessRef])

  const completeUploadInitialization = useCallback(() => {
    if (
      uploadInitCompletedRef.current &&
      !isInitializingUploadRef?.current
    ) {
      if (
        !hasInitialBooleanWorkerStarted() &&
        getInitialPhase() === 'open'
      ) {
        pendingFirstUploadScheduleRef.current = createUploadInitScheduleState()
        markUploadInitReady(pendingFirstUploadScheduleRef.current)
        queueFirstUploadExactSchedule()
        return
      }
      syncLifecycleSnapshot({ stopReason: 'upload-init-already-completed' })
      return
    }
    if (
      uploadBooleanReadinessRef?.current &&
      !isUploadBooleanReady(uploadBooleanReadinessRef.current)
    ) {
      syncLifecycleSnapshot({ stopReason: 'upload-init-readiness-incomplete' })
      return
    }
    if (!tryClaimUploadInitSchedule()) {
      syncLifecycleSnapshot({ stopReason: 'upload-init-schedule-claim-failed' })
      return
    }
    uploadInitCompletedRef.current = true
    if (isInitializingUploadRef) {
      isInitializingUploadRef.current = false
    }
    pendingFirstUploadScheduleRef.current = createUploadInitScheduleState()
    markUploadInitReady(pendingFirstUploadScheduleRef.current)
    syncLifecycleSnapshot({ uploadInitCompleted: true, stopReason: null })
    queueFirstUploadExactSchedule()
  }, [
    isInitializingUploadRef,
    queueFirstUploadExactSchedule,
    syncLifecycleSnapshot,
    uploadBooleanReadinessRef,
  ])

  useEffect(() => {
    syncLifecycleSnapshot({ regenerationEffectRan: true })

    if (isInitializingUploadRef?.current) {
      syncLifecycleSnapshot({
        stopReason: 'fingerprint-effect-initializing-upload',
      })
      return () => {
        recordInitialUploadSchedulingEffectCleanup('fingerprint-regeneration-effect')
      }
    }
    if (!generationFingerprint) {
      syncLifecycleSnapshot({ stopReason: 'fingerprint-effect-no-fingerprint' })
      return () => {
        recordInitialUploadSchedulingEffectCleanup('fingerprint-regeneration-effect')
      }
    }
    if (!uploadInitCompletedRef.current) {
      syncLifecycleSnapshot({
        stopReason: 'fingerprint-effect-upload-init-incomplete',
      })
      return () => {
        recordInitialUploadSchedulingEffectCleanup('fingerprint-regeneration-effect')
      }
    }

    if (generationFingerprint) {
      observeInitialUploadFingerprint({
        fingerprint: generationFingerprint,
        previousFingerprint: prevFingerprintRef.current,
        activeRequestFingerprint: activeFingerprintRef.current,
        source: 'fingerprint-effect',
      })
    }

    if (pendingFirstUploadScheduleRef.current.pendingFirstUpload) {
      queueFirstUploadExactSchedule()
      return
    }

    recoverStaleActiveRequestState(generationFingerprint)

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
        syncLifecycleSnapshot({
          stopReason: 'fingerprint-effect-pending-center-unchanged',
        })
        return
      }
    }

    if (!fingerprintChanged) {
      if (
        hasCompletedCutoutForFingerprint(generationFingerprint, {
          storedFingerprint: storedFingerprintRef.current,
          authoritativeGeometry: authoritativeRef.current,
        })
      ) {
        syncLifecycleSnapshot({ stopReason: 'fingerprint-effect-unchanged' })
        return
      }

      scheduleBackgroundExactGeneration(
        'upload-init-complete',
        'fingerprint-effect:retry-missing-result',
      )
      return
    }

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
      syncLifecycleSnapshot({
        stopReason: 'fingerprint-effect-upload-settling-suppressed',
      })
      return
    }

    scheduleBackgroundExactGeneration(trigger, 'fingerprint-effect')

    return () => {
      recordInitialUploadSchedulingEffectCleanup('fingerprint-regeneration-effect')
    }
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
    recoverStaleActiveRequestState,
    scheduleBackgroundExactGeneration,
    syncLifecycleSnapshot,
  ])

  useEffect(() => {
    const session = uploadBooleanReadinessRef?.current?.session ?? 0
    if (!session || session === trackedUploadSessionRef.current) {
      return
    }
    const previousSession = trackedUploadSessionRef.current
    trackedUploadSessionRef.current = session

    if (previousSession === 0) {
      return
    }

    uploadInitCompletedRef.current = false
    prevFingerprintRef.current = null
    pendingFirstUploadScheduleRef.current = createUploadInitScheduleState()
    recoverStaleActiveRequestState()
    clearInitialExactScheduleAcceptance()
    recordInitialUploadSessionReset({
      previousSession,
      nextSession: session,
      uploadInitCompletedReset: true,
      prevFingerprintReset: true,
    })
  }, [
    cutoutObjects,
    recoverStaleActiveRequestState,
    uploadBooleanReadinessRef,
  ])

  queueFirstUploadExactScheduleRef.current = queueFirstUploadExactSchedule

  useEffect(() => {
    syncLifecycleSnapshot()
  }, [
    booleanCutoutRenderGeometry,
    enabledObjectCount,
    generationFingerprint,
    geometryMode,
    syncLifecycleSnapshot,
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

  const requestManualCutoutUpdate = useCallback(() => {
    const fingerprint = generationFingerprintRef.current
    const objects = cutoutObjectsRef.current
    const enabledCount = getEnabledCutoutObjects(objects ?? []).length
    if (enabledCount !== 1 || !fingerprint) {
      return
    }
    scheduleBackgroundExactGeneration('manual-update', 'manual-update-button')
  }, [scheduleBackgroundExactGeneration])

  const resetForNewModel = useCallback(() => {
    cancelPendingDebounce()
    markActiveJobStale('new-model')
    latestRequestIdRef.current += 1
    uploadInitCompletedRef.current = false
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
    const previousAutoCutoutUpdate = prevAutoCutoutUpdateRef.current
    prevAutoCutoutUpdateRef.current = autoCutoutUpdate

    if (previousAutoCutoutUpdate === autoCutoutUpdate) {
      return
    }

    if (previousAutoCutoutUpdate === false && autoCutoutUpdate === true) {
      if (!uploadInitCompletedRef.current) {
        return
      }
      scheduleBackgroundExactGeneration(
        'fingerprint-change',
        'auto-cutout-update-enabled',
      )
    }
  }, [autoCutoutUpdate, scheduleBackgroundExactGeneration])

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
      if (interacting) {
        recordInitialUploadUserInteraction('editor-interacting')
      }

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

      if (!autoCutoutUpdateRef.current) {
        clearDeferredCutout('interaction-ended-auto-cutout-update-disabled')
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
        cutoutRequired,
      }),
    [
      cutoutObjects?.length,
      enabledObjectCount,
      booleanCutoutRenderGeometry,
      exportPhase,
      isCutoutStale,
      cutoutRequired,
    ],
  )

  const showEditorBlank = editorSceneVisibility.showEditorBlank
  const showUploadedModel = cutoutObjects?.length > 0
  const showBooleanCutoutResult = editorSceneVisibility.showExactCutout

  const cutoutStatusMessage = useMemo(() => {
    if (cutoutError?.primary) {
      return cutoutError.guidance
        ? `${cutoutError.primary} ${cutoutError.guidance}`
        : cutoutError.primary
    }
    if (geometryMode === GeometryMode.ERROR) {
      return null
    }
    if (isUpdatingBlank && showEditorBlank) {
      return 'Updating bin…'
    }
    return getEditorStatusLabel(geometryMode, isCutoutStale, enabledObjectCount)
  }, [
    geometryMode,
    isCutoutStale,
    cutoutError?.primary,
    cutoutError?.guidance,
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
      const cutoutRequiredForExport =
        enabledObjects.length === 1
          ? computeCutoutRequired({
              cutoutObjects,
              gridfinitySettings,
              devToolsEnabled,
              devUndersideStyle,
              devExteriorFootprintProfile,
              devUndersideHeightScale,
              devUndersideVerticalDistribution,
              devSlopeInsetPerSide,
              ignoreInternalCavities: ignoreInternalCavitiesRef.current,
            })
          : true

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
          ignoreInternalCavities: ignoreInternalCavitiesRef.current,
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
        cutoutRequiredForExport &&
        (isCutoutStale ||
          geometryMode === GeometryMode.GENERATING_EXACT ||
          geometryMode === GeometryMode.INTERACTIVE ||
          geometryMode === GeometryMode.ERROR ||
          !authoritativeRef.current)

      if (!cutoutRequiredForExport) {
        if (!blankRenderGeometry) {
          setExportPhase(ExportPhase.FAILED)
          setExportFeedback('The bin blank is not ready yet. Try again in a moment.')
          setExportFeedbackTone('error')
          return
        }

        setExportPhase(ExportPhase.VALIDATING)
        const blankValidation = validateBooleanCutoutForExport(blankRenderGeometry)
        if (!blankValidation.ok) {
          logExportValidationDiagnostics(blankValidation, 'export')
          setExportPhase(ExportPhase.FAILED)
          setExportFeedback(formatExportValidationUserMessage(blankValidation))
          setExportFeedbackTone('error')
          return
        }

        setExportPhase(ExportPhase.BUILDING_STL)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        setExportPhase(ExportPhase.DOWNLOADING)

        const { filename } = exportBooleanCutoutStl({
          authoritativeGeometry: blankRenderGeometry,
          sourceFileName: primaryObject.sourceFileName,
          gridX: gridfinitySettings.gridX,
          gridY: gridfinitySettings.gridY,
          multiObject: false,
          projectName: projectNameRef?.current ?? null,
        })

        setExportPhase(ExportPhase.COMPLETE)
        setExportFeedback(`Saved ${filename}`)
        setExportFeedbackTone('success')
        return
      }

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
    blankRenderGeometry,
    cancelPendingDebounce,
    markActiveJobStale,
  ])

  useEffect(() => {
    if (enabledObjectCount !== 1 || cutoutRequired) {
      return
    }
    applyNoCutoutRequiredState()
  }, [
    cutoutRequired,
    enabledObjectCount,
    generationFingerprint,
    applyNoCutoutRequiredState,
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
    cutoutNeedsUpdate,
    cutoutRequired,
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
    requestManualCutoutUpdate,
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
