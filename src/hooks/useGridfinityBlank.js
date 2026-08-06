import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildGridfinityBlankJobInput } from '../lib/booleanCutout/buildGridfinityBlankJobInput.js'
import { isUsableBinGeometry } from '../lib/booleanCutout/editorBinRenderPolicy.js'
import {
  getEditorBlankRenderGeometry,
  isBlankGenerationCancelledError,
  peekEditorBlankRenderGeometry,
} from '../lib/booleanCutout/editorBlankCache.js'
import { recordBlankBuild } from '../lib/performance/editorRenderPerf.js'

/**
 * Loads real Gridfinity blank geometry for editor display.
 * Rebuilds only when blank settings change — never on object movement.
 */
export function useGridfinityBlank({
  hasCutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  devToolsEnabled,
}) {
  const [blankRenderGeometry, setBlankRenderGeometry] = useState(null)
  const [isUpdatingBlank, setIsUpdatingBlank] = useState(false)
  const [blankRequestId, setBlankRequestId] = useState(null)
  const [blankError, setBlankError] = useState(null)
  const requestIdRef = useRef(0)

  const blankJobInput = useMemo(() => {
    if (!hasCutoutObjects) {
      return null
    }

    return buildGridfinityBlankJobInput({
      gridfinitySettings,
      devToolsEnabled,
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
    hasCutoutObjects,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    gridfinitySettings.previewWallHeightMm,
    gridfinitySettings.previewClearanceMm,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    devToolsEnabled,
  ])

  useLayoutEffect(() => {
    if (!blankJobInput) {
      return
    }

    const cached = peekEditorBlankRenderGeometry(blankJobInput.block)
    if (isUsableBinGeometry(cached)) {
      setBlankRenderGeometry((previous) => previous ?? cached)
      setIsUpdatingBlank(false)
      setBlankError(null)
      return
    }

    // Mark pending before paint so diagnostics do not treat the first
    // cache-miss frame as a missing-bin violation.
    setIsUpdatingBlank(true)
    setBlankError(null)
  }, [blankJobInput?.cacheKey])

  useEffect(() => {
    if (!blankJobInput) {
      requestIdRef.current += 1
      setBlankRenderGeometry(null)
      setIsUpdatingBlank(false)
      setBlankRequestId(null)
      setBlankError(null)
      return undefined
    }

    const cached = peekEditorBlankRenderGeometry(blankJobInput.block)
    if (isUsableBinGeometry(cached)) {
      setBlankRenderGeometry((previous) =>
        previous === cached ? previous : cached,
      )
      setIsUpdatingBlank(false)
      setBlankError(null)
      return undefined
    }

    const requestId = (requestIdRef.current += 1)
    let cancelled = false

    setBlankRequestId(requestId)
    setBlankError(null)
    setIsUpdatingBlank(true)

    getEditorBlankRenderGeometry(blankJobInput.block)
      .then(({ renderGeometry, cacheHit }) => {
        if (cancelled || requestId !== requestIdRef.current) {
          return
        }

        if (!cacheHit) {
          recordBlankBuild()
        }

        setBlankRenderGeometry(renderGeometry)
        setIsUpdatingBlank(false)
        setBlankError(null)
      })
      .catch((error) => {
        if (cancelled || requestId !== requestIdRef.current) {
          return
        }
        if (isBlankGenerationCancelledError(error)) {
          if (requestId === requestIdRef.current) {
            setIsUpdatingBlank(false)
          }
          return
        }
        console.error('[gridfinity-blank]', error)
        setIsUpdatingBlank(false)
        setBlankError(
          error instanceof Error ? error.message : String(error ?? 'blank-failed'),
        )
      })

    return () => {
      cancelled = true
    }
  }, [blankJobInput?.cacheKey])

  return {
    blankRenderGeometry,
    blankCacheKey: blankJobInput?.cacheKey ?? null,
    isUpdatingBlank,
    blankRequestId,
    blankError,
  }
}
