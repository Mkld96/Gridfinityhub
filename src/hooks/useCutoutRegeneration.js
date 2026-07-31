import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  buildBooleanCutoutGenerationFingerprint,
  isBooleanCutoutResultStale,
} from '../lib/booleanCutout/booleanCutoutGenerationFingerprint.js'
import {
  CUTOUT_REGEN_DEBOUNCE_MS,
  CUTOUT_REGEN_DISCRETE_DEBOUNCE_MS,
  CUTOUT_REGEN_SLIDER_DEBOUNCE_MS,
  CUTOUT_REGEN_TRANSFORM_DEBOUNCE_MS,
  CutoutLifecycleState,
} from '../lib/booleanCutout/cutoutRegenerationConstants.js'
import { CutoutResultCache } from '../lib/booleanCutout/cutoutResultCache.js'
import { disposeBooleanCutoutGeometryPair } from '../lib/booleanCutout/manifoldToThreeGeometry.js'
import {
  cancelActiveBooleanCutout,
  isBooleanCutoutCancelledError,
  runBooleanCutoutJob,
} from '../lib/booleanCutout/runBooleanCutoutJob.js'
import { clearNormalizedCutterCacheForModel } from '../lib/booleanCutout/normalizedCutterCache.js'
import { formatBooleanCutoutFailure } from '../lib/booleanCutout/formatBooleanCutoutFailure.js'
import { exportBooleanCutoutStl } from '../lib/booleanCutout/exportBooleanCutoutStl.js'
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
} from '../lib/workspace/cameraInteraction.js'
import {
  logScheduleCutout,
  logSkippedDuplicateBooleanRequest,
  logUploadPerfSummary,
  perfMark,
  recordBooleanRequestStarted,
  recordBooleanRequestSuperseded,
} from '../lib/performance/uploadCutoutPerf.js'
import {
  computeHasValidCutoutResult,
  computeIsCutoutStale,
} from './cutoutRegenerationDerived.js'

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
}) {
  const [cutoutState, setCutoutState] = useState(CutoutLifecycleState.PREVIEW)
  const [booleanCutoutRenderGeometry, setBooleanCutoutRenderGeometry] =
    useState(null)
  const [cutoutSessionKey, setCutoutSessionKey] = useState(null)
  const [cutoutError, setCutoutError] = useState(null)
  const [exportPhase, setExportPhase] = useState(ExportPhase.IDLE)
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
    return buildBooleanCutoutGenerationFingerprint({
      cutoutObjects,
      gridfinitySettings,
      devUndersideStyle: devToolsEnabled ? devUndersideStyle : null,
      devExteriorFootprintProfile: devToolsEnabled
        ? devExteriorFootprintProfile
        : null,
      devUndersideHeightScale: devToolsEnabled ? devUndersideHeightScale : null,
      devUndersideVerticalDistribution: devToolsEnabled
        ? devUndersideVerticalDistribution
        : null,
      devSlopeInsetPerSide: devToolsEnabled ? devSlopeInsetPerSide : null,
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
        storedFingerprint: storedFingerprintRef.current,
        hasAuthoritativeGeometry: Boolean(authoritativeRef.current),
      }),
    [
      cutoutObjects,
      generationFingerprint,
      cutoutState,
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
    storedFingerprintRef.current = null
    pendingApplyRef.current = null
    activeFingerprintRef.current = null
    pendingFingerprintRef.current = null
  }, [])

  const applyGenerationResult = useCallback(
    (requestId, fingerprint, result, sessionKey) => {
      if (requestId !== latestRequestIdRef.current) {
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

      disposeBooleanCutoutGeometryPair({
        authoritativeGeometry: authoritativeRef.current,
        renderGeometry: renderGeometryRef.current,
      })

      authoritativeRef.current = result.authoritativeGeometry
      renderGeometryRef.current = result.renderGeometry
      storedFingerprintRef.current = fingerprint
      activeFingerprintRef.current = fingerprint
      setBooleanCutoutRenderGeometry(result.renderGeometry)
      setCutoutSessionKey(sessionKey)
      setCutoutError(null)
      setCutoutState(CutoutLifecycleState.READY)
      setDevUndersideFlushDiagnostics(
        devToolsEnabled ? result.blankDiagnostics?.undersideFlush ?? null : null,
      )

      cacheRef.current.set(fingerprint, {
        authoritativeGeometry: result.authoritativeGeometry,
        renderGeometry: result.renderGeometry,
      })

      activeRequestIdRef.current = null
      perfMark('upload.cutout.ready')
      logUploadPerfSummary()

      return true
    },
    [devToolsEnabled],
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
    )
  }, [applyGenerationResult])

  const tryApplyGenerationResult = useCallback(
    (requestId, fingerprint, result, sessionKey) => {
      if (isCameraInteracting()) {
        pendingApplyRef.current = { requestId, fingerprint, result, sessionKey }
        return true
      }
      return applyGenerationResult(requestId, fingerprint, result, sessionKey)
    },
    [applyGenerationResult],
  )

  const runGeneration = useCallback(
    async (requestId, fingerprint, trigger) => {
      if (!cutoutObjects?.length || !fingerprint) {
        return false
      }

      const sessionKey = getCutoutObjectsSignature(cutoutObjects)

      if (fingerprint === storedFingerprintRef.current && authoritativeRef.current) {
        logSkippedDuplicateBooleanRequest('matches-completed-result')
        activeRequestIdRef.current = null
        return true
      }

      recordBooleanRequestStarted({ trigger, requestId, fingerprint })
      activeFingerprintRef.current = fingerprint

      const cached = cacheRef.current.clone(fingerprint)
      if (cached) {
        activeRequestIdRef.current = null
        if (requestId !== latestRequestIdRef.current) {
          recordBooleanRequestSuperseded({
            requestId,
            reason: 'stale-before-cache-apply',
          })
          disposeBooleanCutoutGeometryPair(cached)
          return false
        }
        return tryApplyGenerationResult(requestId, fingerprint, {
          ...cached,
          blankDiagnostics: null,
        }, sessionKey)
      }

      setCutoutState(CutoutLifecycleState.GENERATING)
      activeRequestIdRef.current = requestId

      try {
        perfMark('upload.cutout.worker.start')
        const result = await runBooleanCutoutJob(
          buildJobParams({
            cutoutObjects,
            gridfinitySettings,
            devUndersideStyle: devToolsEnabled ? devUndersideStyle : undefined,
            devExteriorFootprintProfile: devToolsEnabled
              ? devExteriorFootprintProfile
              : undefined,
            devUndersideHeightScale: devToolsEnabled
              ? devUndersideHeightScale
              : undefined,
            devUndersideVerticalDistribution: devToolsEnabled
              ? devUndersideVerticalDistribution
              : undefined,
            devSlopeInsetPerSide: devToolsEnabled
              ? devSlopeInsetPerSide
              : undefined,
          }),
        )
        perfMark('upload.cutout.worker.end')

        activeRequestIdRef.current = null

        if (requestId !== latestRequestIdRef.current) {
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
        setCutoutState(
          authoritativeRef.current
            ? CutoutLifecycleState.READY
            : CutoutLifecycleState.ERROR,
        )
        return false
      }
    },
    [
      tryApplyGenerationResult,
      devExteriorFootprintProfile,
      devSlopeInsetPerSide,
      devToolsEnabled,
      devUndersideHeightScale,
      devUndersideStyle,
      devUndersideVerticalDistribution,
      gridfinitySettings,
      cutoutObjects,
    ],
  )

  const cancelPendingDebounce = useCallback(() => {
    if (debounceTimerRef.current != null) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    pendingFingerprintRef.current = null
  }, [])

  const markActiveJobStale = useCallback((reason) => {
    if (activeRequestIdRef.current != null) {
      recordBooleanRequestSuperseded({
        requestId: activeRequestIdRef.current,
        reason,
      })
      cancelActiveBooleanCutout(reason)
      activeRequestIdRef.current = null
      activeFingerprintRef.current = null
    }
  }, [])

  const startGenerationNow = useCallback(
    (trigger, fingerprint) => {
      if (!cutoutObjects?.length || !fingerprint) {
        return
      }

      if (isInitializingUploadRef?.current) {
        logScheduleCutout({
          trigger,
          skipped: 'initializing-upload',
          fingerprint,
        })
        return
      }

      if (isCameraInteracting()) {
        cancelPendingDebounce()
        debounceTimerRef.current = setTimeout(() => {
          debounceTimerRef.current = null
          startGenerationNow(trigger, generationFingerprintRef.current)
        }, 100)
        return
      }

      if (
        fingerprint === storedFingerprintRef.current &&
        authoritativeRef.current
      ) {
        logSkippedDuplicateBooleanRequest('matches-completed-at-start')
        return
      }

      if (
        fingerprint === pendingFingerprintRef.current &&
        activeRequestIdRef.current != null
      ) {
        logSkippedDuplicateBooleanRequest('already-active-same-fingerprint')
        return
      }

      markActiveJobStale('superseded-by-new-start')
      latestRequestIdRef.current += 1
      const requestId = latestRequestIdRef.current
      void runGeneration(requestId, fingerprint, trigger)
    },
    [cancelPendingDebounce, isInitializingUploadRef, markActiveJobStale, cutoutObjects, runGeneration],
  )

  const scheduleCutoutRegeneration = useCallback(
    (trigger, { debounceMs = debounceMsRef.current } = {}) => {
      const fingerprint = generationFingerprintRef.current
      if (!cutoutObjects?.length || !fingerprint) {
        return
      }

      if (isInitializingUploadRef?.current) {
        logScheduleCutout({
          trigger,
          skipped: 'initializing-upload',
          fingerprint,
          debounceMs,
        })
        return
      }

      if (
        fingerprint === storedFingerprintRef.current &&
        authoritativeRef.current
      ) {
        logSkippedDuplicateBooleanRequest('matches-completed-at-schedule')
        logScheduleCutout({
          trigger,
          skipped: 'duplicate-completed',
          fingerprint,
          debounceMs,
        })
        return
      }

      if (
        fingerprint === pendingFingerprintRef.current &&
        debounceTimerRef.current != null
      ) {
        logScheduleCutout({
          trigger,
          skipped: 'duplicate-pending-debounce',
          fingerprint,
          debounceMs,
        })
        cancelPendingDebounce()
      } else {
        cancelPendingDebounce()
      }

      logScheduleCutout({
        trigger,
        requestId: latestRequestIdRef.current + 1,
        fingerprint,
        debounceMs,
      })

      pendingFingerprintRef.current = fingerprint

      if (debounceMs <= 0) {
        startGenerationNow(trigger, fingerprint)
        pendingFingerprintRef.current = null
        return
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null
        pendingFingerprintRef.current = null
        startGenerationNow(trigger, fingerprint)
      }, debounceMs)
    },
    [
      cancelPendingDebounce,
      isInitializingUploadRef,
      markActiveJobStale,
      cutoutObjects,
      startGenerationNow,
    ],
  )

  const completeUploadInitialization = useCallback(() => {
    if (uploadInitCompletedRef.current) {
      return
    }
    uploadInitCompletedRef.current = true
    if (isInitializingUploadRef) {
      isInitializingUploadRef.current = false
    }
    prevFingerprintRef.current = generationFingerprintRef.current
    scheduleCutoutRegeneration('upload-init-complete', { debounceMs: 0 })
  }, [isInitializingUploadRef, scheduleCutoutRegeneration])

  useEffect(() => {
    if (isInitializingUploadRef?.current || !generationFingerprint) {
      return
    }
    if (!uploadInitCompletedRef.current) {
      return
    }
    if (generationFingerprint === prevFingerprintRef.current) {
      return
    }
    prevFingerprintRef.current = generationFingerprint
    scheduleCutoutRegeneration('fingerprint-change')
  }, [
    generationFingerprint,
    isInitializingUploadRef,
    scheduleCutoutRegeneration,
  ])

  const regenerateCutoutNow = useCallback(async () => {
    const fingerprint = generationFingerprintRef.current
    if (!cutoutObjects?.length || !fingerprint) {
      return false
    }

    cancelPendingDebounce()
    markActiveJobStale('export-immediate')
    latestRequestIdRef.current += 1
    const requestId = latestRequestIdRef.current
    return runGeneration(requestId, fingerprint, 'export-immediate')
  }, [cancelPendingDebounce, markActiveJobStale, cutoutObjects, runGeneration])

  const resetForNewModel = useCallback(() => {
    cancelPendingDebounce()
    markActiveJobStale('new-model')
    latestRequestIdRef.current += 1
    uploadInitCompletedRef.current = false
    cacheRef.current.clear()
    disposeCurrentResult()
    setExportPhase(ExportPhase.IDLE)
    setExportFeedback(null)
    setCutoutState(CutoutLifecycleState.PREVIEW)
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
      setCutoutState(CutoutLifecycleState.PREVIEW)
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
        }
      }
      objectsSignatureRef.current = signature
    }
  }, [cutoutObjects, cancelPendingDebounce, disposeCurrentResult, markActiveJobStale])

  useEffect(() => {
    return onCameraInteractionEnd(() => {
      flushPendingApply()
    })
  }, [flushPendingApply])

  const showUploadedModel = cutoutObjects?.length > 0
  const showBinShellGuide =
    cutoutObjects?.length > 0 && (!hasValidCutoutResult || isCutoutStale)
  const showBooleanCutoutResult = hasValidCutoutResult

  const cutoutStatusMessage = useMemo(() => {
    if (cutoutState === CutoutLifecycleState.ERROR) {
      return 'Cutout failed'
    }
    if (cutoutState === CutoutLifecycleState.GENERATING) {
      return hasValidCutoutResult ? 'Updating cutout…' : 'Preparing cutout…'
    }
    if (
      cutoutState === CutoutLifecycleState.PREVIEW &&
      !hasValidCutoutResult
    ) {
      return 'Preparing cutout…'
    }
    if (isCutoutStale) {
      return 'Updating cutout…'
    }
    if (cutoutState === CutoutLifecycleState.READY && !isCutoutStale) {
      return 'Cutout ready'
    }
    return null
  }, [cutoutState, hasValidCutoutResult, isCutoutStale])

  useEffect(() => {
    if (exportInFlightRef.current) {
      return
    }
    setExportPhase(ExportPhase.IDLE)
  }, [generationFingerprint])

  const exportCutoutStatusLabel = useMemo(() => {
    if (cutoutState === CutoutLifecycleState.ERROR) {
      return 'Failed'
    }
    if (cutoutState === CutoutLifecycleState.GENERATING || isCutoutStale) {
      return 'Updating…'
    }
    if (cutoutState === CutoutLifecycleState.READY && !isCutoutStale) {
      return 'Ready'
    }
    return 'Preparing…'
  }, [cutoutState, isCutoutStale])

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
      cutoutStatusLabel: exportCutoutStatusLabel,
      sourceFileName: primaryObject.sourceFileName,
      enabledObjectCount: enabledObjects.length,
    })
  }, [
    cutoutObjects,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    exportCutoutStatusLabel,
    booleanCutoutRenderGeometry,
    cutoutState,
    isCutoutStale,
  ])

  const handleExportStl = useCallback(async () => {
    if (!cutoutObjects?.length || exportInFlightRef.current) {
      return
    }

    const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
    const primaryObject = enabledObjects[0] ?? cutoutObjects[0]

    exportInFlightRef.current = true
    setExportFeedback(null)

    try {
      const needsFreshCutout =
        isCutoutStale ||
        cutoutState === CutoutLifecycleState.GENERATING ||
        cutoutState === CutoutLifecycleState.PREVIEW ||
        cutoutState === CutoutLifecycleState.ERROR ||
        !authoritativeRef.current

      if (needsFreshCutout) {
        setExportPhase(ExportPhase.PREPARING)
        const ok = await regenerateCutoutNow()
        if (!ok || !authoritativeRef.current) {
          setExportPhase(ExportPhase.FAILED)
          setExportFeedback(
            cutoutError?.primary ??
              'Could not prepare the latest cutout for export.',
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
        setExportFeedback('The cutout is still updating. Try again in a moment.')
        setExportFeedbackTone('error')
        return
      }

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

      setExportPhase(ExportPhase.EXPORTING)

      const { filename } = exportBooleanCutoutStl({
        authoritativeGeometry: authoritativeRef.current,
        sourceFileName: primaryObject.sourceFileName,
        gridX: gridfinitySettings.gridX,
        gridY: gridfinitySettings.gridY,
        multiObject: enabledObjects.length > 1,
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
        error instanceof Error
          ? error.message
          : 'Export failed — Try again',
      )
      setExportFeedbackTone('error')
    } finally {
      exportInFlightRef.current = false
    }
  }, [
    cutoutError,
    cutoutState,
    generationFingerprint,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    isCutoutStale,
    regenerateCutoutNow,
    cutoutObjects,
  ])

  const exportStlDisabled =
    !cutoutObjects?.length || isExportInProgress(exportPhase)

  const exportStlLabel = getExportButtonLabel(exportPhase)
  const exportLoading = isExportInProgress(exportPhase)

  return {
    cutoutState,
    isCutoutStale,
    cutoutStatusMessage,
    cutoutError,
    booleanCutoutRenderGeometry,
    showBooleanCutoutResult,
    showUploadedModel,
    showBinShellGuide,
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
    scheduleCutoutRegeneration,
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
