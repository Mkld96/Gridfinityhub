import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  buildEditorBinPolicyFingerprint,
  EDITOR_BIN_BLANK_STUCK_MS,
  EditorBinPolicyState,
  resolveEditorBinTransitionLabel,
} from '../../lib/booleanCutout/editorBinRenderPolicy.js'
import { GeometryMode } from '../../lib/booleanCutout/geometryMode.js'
import { isMultiObjectEditor } from '../../lib/booleanCutout/instantCutoutPolicy.js'
import { getEditorBinRenderPolicySnapshot } from '../../lib/booleanCutout/instantCutoutMaterials.js'
import { isEditorInteracting } from '../../lib/workspace/editorInteraction.js'
import { diagnosticsEnabled } from '../../lib/diagnostics/gridfinityDiagnostics.js'

function collectSecondaryViolations(snapshot, multiObject) {
  const violations = []

  if (multiObject) {
    if (snapshot.singleExactResultVisible) {
      violations.push('singleExactResultVisible')
    }
    return violations
  }

  if (snapshot.instantCutoutMounted) {
    violations.push('instantCutoutMounted')
  }
  if (snapshot.visibleMaskCount !== 0) {
    violations.push('visibleMaskCount')
  }
  if (snapshot.visibleCavityCount !== 0) {
    violations.push('visibleCavityCount')
  }
  if (snapshot.binMaterialHasStencilState) {
    violations.push('binMaterialHasStencilState')
  }
  if (snapshot.selectedRenderSource === 'none') {
    violations.push('selectedRenderSource')
  }

  if (
    (snapshot.blankGeometryExists || snapshot.exactResultExists) &&
    snapshot.visibleBinCount === 0
  ) {
    violations.push('geometryExistsButBinHidden')
  }

  if (
    snapshot.selectedRenderSource === 'single-exact' &&
    (!snapshot.exactResultValid || snapshot.exactResultStatus === 'stale')
  ) {
    violations.push('staleExactSelectedAsCurrent')
  }

  if (
    snapshot.selectedRenderSource === 'single-exact' &&
    snapshot.exactResultGeometryUuid &&
    snapshot.editorBinGeometryUuid &&
    snapshot.exactResultGeometryUuid !== snapshot.editorBinGeometryUuid
  ) {
    violations.push('sourceGeometryMismatch')
  }

  if (
    snapshot.selectedRenderSource === 'single-blank' &&
    snapshot.blankGeometryUuid &&
    snapshot.editorBinGeometryUuid &&
    snapshot.blankGeometryUuid !== snapshot.editorBinGeometryUuid &&
    !snapshot.exactResultExists
  ) {
    violations.push('sourceGeometryMismatch')
  }

  return violations
}

/**
 * Observes editor bin visibility. Logging is fingerprint-deduplicated — never
 * emits console.warn on every animation frame for an unchanged classification.
 */
export default function EditorBinRenderPolicyDiagnostics({
  active = false,
  enabledObjectCount = 0,
  instantCutoutMounted = false,
  exactResultGeometry = null,
  blankGeometry = null,
  exactResultStale = false,
  exactResultFingerprint = null,
  currentCutoutFingerprint = null,
  geometryMode = GeometryMode.INTERACTIVE,
  blankRequestPending = false,
  blankCacheKey = null,
  blankRequestId = null,
  blankError = null,
}) {
  const { scene } = useThree()
  const lastFingerprintRef = useRef(null)
  const lastTransitionLabelRef = useRef(null)
  const transitionStartedAtRef = useRef(null)
  const loadingStartedAtRef = useRef(null)
  const stuckWarnedForKeyRef = useRef(null)

  useEffect(() => {
    return () => {
      loadingStartedAtRef.current = null
      stuckWarnedForKeyRef.current = null
      lastFingerprintRef.current = null
      lastTransitionLabelRef.current = null
      transitionStartedAtRef.current = null
    }
  }, [])

  useFrame(() => {
    if (!active || !diagnosticsEnabled || enabledObjectCount === 0) {
      loadingStartedAtRef.current = null
      return
    }

    const blankGenerationFailed = Boolean(blankError)
    const now = performance.now()

    const provisionalLoading =
      enabledObjectCount === 1 &&
      !blankGeometry &&
      !exactResultGeometry &&
      blankRequestPending &&
      !blankGenerationFailed

    if (provisionalLoading) {
      if (loadingStartedAtRef.current == null) {
        loadingStartedAtRef.current = now
      }
    } else {
      loadingStartedAtRef.current = null
      stuckWarnedForKeyRef.current = null
    }

    const loadingElapsedMs =
      loadingStartedAtRef.current == null
        ? 0
        : now - loadingStartedAtRef.current

    const snapshot = getEditorBinRenderPolicySnapshot({
      scene,
      enabledObjectCount,
      instantCutoutMounted,
      exactResultGeometry,
      blankGeometry,
      exactResultStale,
      exactResultFingerprint,
      currentCutoutFingerprint,
      isDragging: isEditorInteracting(),
      isGenerating: geometryMode === GeometryMode.GENERATING_EXACT,
      geometryMode,
      generationFailed: geometryMode === GeometryMode.ERROR,
      blankRequestPending,
      blankGenerationFailed,
      blankCacheKey,
      blankRequestId,
      blankError,
      loadingElapsedMs,
      stuckTimeoutMs: EDITOR_BIN_BLANK_STUCK_MS,
    })

    const multiObject = isMultiObjectEditor(enabledObjectCount)
    const secondaryViolations = collectSecondaryViolations(snapshot, multiObject)
    const policyIsViolation =
      snapshot.policyState === EditorBinPolicyState.VIOLATION_MISSING_BIN ||
      snapshot.policyState === EditorBinPolicyState.VIOLATION_DUPLICATE_BIN

    const violations = [
      ...(policyIsViolation ? [snapshot.policyState] : []),
      ...secondaryViolations,
    ]

    const fingerprint = buildEditorBinPolicyFingerprint({
      policyState: snapshot.policyState,
      violations,
      enabledObjectCount: snapshot.enabledObjectCount,
      selectedRenderSource: snapshot.selectedRenderSource,
      exactResultStatus: snapshot.exactResultStatus,
      exactResultExists: snapshot.exactResultExists,
      exactResultValid: snapshot.exactResultValid,
      exactResultFingerprint: snapshot.exactResultFingerprint,
      currentCutoutFingerprint: snapshot.currentCutoutFingerprint,
      exactResultGeometryUuid: snapshot.exactResultGeometryUuid,
      blankGeometryUuid: snapshot.blankGeometryUuid,
      editorBinGeometryUuid: snapshot.editorBinGeometryUuid,
      visibleBinCount: snapshot.visibleBinCount,
      blankRequestPending: snapshot.blankRequestPending,
      blankRequestId: snapshot.blankRequestId,
      blankCacheKey: snapshot.blankCacheKey,
    })

    const transitionLabel = resolveEditorBinTransitionLabel({
      policyState: snapshot.policyState,
      selectedRenderSource: snapshot.selectedRenderSource,
    })

    if (lastTransitionLabelRef.current !== transitionLabel) {
      const previous = lastTransitionLabelRef.current
      const startedAt = transitionStartedAtRef.current
      if (
        previous != null &&
        (previous === 'expected-initial-loading' ||
          previous === 'single-blank-visible' ||
          previous === 'single-retained-exact-visible' ||
          transitionLabel === 'single-blank-visible' ||
          transitionLabel === 'single-retained-exact-visible' ||
          transitionLabel === 'single-exact-visible')
      ) {
        console.info('[editor-bin-transition]', {
          from: previous,
          to: transitionLabel,
          elapsedMs: startedAt == null ? null : Math.round(now - startedAt),
        })
      }
      lastTransitionLabelRef.current = transitionLabel
      transitionStartedAtRef.current = now
    }

    if (
      enabledObjectCount === 1 &&
      snapshot.selectedRenderSource === 'single-blank' &&
      !snapshot.blankGeometryExists &&
      snapshot.visibleBinCount === 0 &&
      loadingStartedAtRef.current != null &&
      loadingElapsedMs >= EDITOR_BIN_BLANK_STUCK_MS
    ) {
      const stuckKey = `${blankCacheKey ?? 'none'}:${blankRequestId ?? 'none'}`
      if (stuckWarnedForKeyRef.current !== stuckKey) {
        stuckWarnedForKeyRef.current = stuckKey
        lastFingerprintRef.current = fingerprint
        console.warn(
          '[single-object-render-policy] blank did not become available',
          {
            ...snapshot,
            elapsedMs: Math.round(loadingElapsedMs),
            stuckTimeoutMs: EDITOR_BIN_BLANK_STUCK_MS,
          },
        )
        return
      }
    }

    if (lastFingerprintRef.current === fingerprint) {
      return
    }
    lastFingerprintRef.current = fingerprint

    const label = multiObject
      ? 'multi-object-render-policy'
      : 'single-object-render-policy'

    if (violations.length === 0) {
      if (snapshot.policyState === EditorBinPolicyState.EXPECTED_INITIAL_LOADING) {
        console.info(`[${label}]`, {
          ...snapshot,
          note: 'expected initial blank loading; visibleBinCount may be 0',
        })
        return
      }

      console.info(`[${label}]`, snapshot)
      return
    }

    console.warn(`[${label}]`, {
      ...snapshot,
      violations,
    })
  }, -1000)

  return null
}
