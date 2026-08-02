import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../lib/gridfinity/gridfinitySettingsState.js'
import {
  buildProjectDirtyFingerprint,
  isProjectDirty,
} from '../lib/project/projectDirtyFingerprint.js'
import {
  logProjectSaveComplete,
  logProjectSaveStart,
} from '../lib/project/projectDiagnostics.js'
import { buildProjectDownloadFilename } from '../lib/project/projectFileName.js'
import { PROJECT_LOAD_PHASE } from '../lib/project/projectFormat.js'
import {
  logPreparedProjectLoadComplete,
  prepareProjectRestore,
} from '../lib/project/restoreProject.js'
import {
  serializeProjectDocument,
  serializeProjectToJson,
  computeProjectBlankFingerprint,
} from '../lib/project/serializeProject.js'
import { removeSourceGeometryForAsset } from '../lib/project/sourceGeometryCache.js'

function getProjectLoadLabel(phase, detail) {
  switch (phase) {
    case PROJECT_LOAD_PHASE.VALIDATING:
      return 'Validating project…'
    case PROJECT_LOAD_PHASE.RESTORING_BLANK:
      return 'Restoring blank…'
    case PROJECT_LOAD_PHASE.LOADING_OBJECT:
      if (detail?.index && detail?.total) {
        return `Loading object ${detail.index} of ${detail.total}…`
      }
      return 'Loading objects…'
    case PROJECT_LOAD_PHASE.RESTORING_TRANSFORMS:
      return 'Restoring transforms…'
    case PROJECT_LOAD_PHASE.REBUILDING_EDITOR:
      return 'Rebuilding editor…'
    default:
      return null
  }
}

function downloadProjectJson(text, filename) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read project file.'))
    }
    reader.onload = () => {
      resolve(String(reader.result ?? ''))
    }
    reader.readAsText(file)
  })
}

export function useProjectPersistence({
  cutoutObjects,
  gridfinitySettings,
  autoGridSizeEnabled,
  selectedObjectId,
  selectedObjectIds,
  snapAlignmentEnabled,
  moveSelectionTogether,
  accurateBackgroundModel,
  isInitializingUploadRef,
  setCutoutObjects,
  setGridfinitySettings,
  setSelectedObjectId,
  setSelectedObjectIds,
  setAutoGridSizeEnabled,
  setSnapAlignmentEnabled,
  setMoveSelectionTogether,
  setAccurateBackgroundModel,
  setCameraFitRevision,
  releaseOwnedObjectResources,
  onProjectRestored,
}) {
  const [projectSaving, setProjectSaving] = useState(false)
  const [projectLoading, setProjectLoading] = useState(false)
  const [projectProgress, setProjectProgress] = useState(null)
  const [projectFeedback, setProjectFeedback] = useState(null)
  const [projectFeedbackTone, setProjectFeedbackTone] = useState('info')
  const savedFingerprintRef = useRef(
    buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      autoGridSizeEnabled: true,
    }),
  )
  const projectFileInputRef = useRef(null)

  const currentFingerprint = useMemo(
    () =>
      buildProjectDirtyFingerprint({
        cutoutObjects,
        gridfinitySettings,
        autoGridSizeEnabled,
      }),
    [cutoutObjects, gridfinitySettings, autoGridSizeEnabled],
  )

  const projectDirty = isProjectDirty(
    currentFingerprint,
    savedFingerprintRef.current,
  )

  useEffect(() => {
    if (!projectDirty) {
      return undefined
    }

    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [projectDirty])

  const markProjectSaved = useCallback(() => {
    savedFingerprintRef.current = currentFingerprint
    setProjectFeedback(null)
  }, [currentFingerprint])

  const handleSaveProject = useCallback(async () => {
    if (projectSaving || projectLoading) {
      return
    }

    if (!cutoutObjects.length) {
      setProjectFeedback('Add at least one object before saving a project.')
      setProjectFeedbackTone('error')
      return
    }

    setProjectSaving(true)
    setProjectFeedback(null)
    const startedAt = performance.now()

    try {
      const document = serializeProjectDocument({
        cutoutObjects,
        gridfinitySettings,
        autoGridSizeEnabled,
        selectedObjectId,
        selectedObjectIds,
        snapAlignmentEnabled,
        moveSelectionTogether,
        accurateBackgroundModel,
      })

      logProjectSaveStart({
        objectCount: cutoutObjects.length,
        blankFingerprint: computeProjectBlankFingerprint({
          cutoutObjects,
          gridfinitySettings,
        }),
      })

      const json = serializeProjectToJson(document)
      const filename = buildProjectDownloadFilename()
      downloadProjectJson(json, filename)

      markProjectSaved()
      setProjectFeedback(`Saved ${filename}`)
      setProjectFeedbackTone('success')

      logProjectSaveComplete({
        objectCount: cutoutObjects.length,
        totalMs: performance.now() - startedAt,
        fileBytes: new TextEncoder().encode(json).length,
      })
    } catch (error) {
      setProjectFeedback(
        error instanceof Error ? error.message : 'Could not save project.',
      )
      setProjectFeedbackTone('error')
    } finally {
      setProjectSaving(false)
    }
  }, [
    accurateBackgroundModel,
    autoGridSizeEnabled,
    cutoutObjects,
    gridfinitySettings,
    markProjectSaved,
    moveSelectionTogether,
    projectLoading,
    projectSaving,
    selectedObjectId,
    selectedObjectIds,
    snapAlignmentEnabled,
  ])

  const commitProjectRestore = useCallback(
    (restored) => {
      isInitializingUploadRef.current = true

      releaseOwnedObjectResources()

      setCutoutObjects(restored.cutoutObjects)
      setGridfinitySettings(restored.gridfinitySettings)
      setAutoGridSizeEnabled(restored.autoGridSizeEnabled)
      setSnapAlignmentEnabled(restored.snapAlignmentEnabled)
      setMoveSelectionTogether(restored.moveSelectionTogether)
      setAccurateBackgroundModel(restored.accurateBackgroundModel)
      setSelectedObjectId(restored.selectedObjectId)
      setSelectedObjectIds(restored.selectedObjectIds)
      setCameraFitRevision((value) => value + 1)

      savedFingerprintRef.current = buildProjectDirtyFingerprint({
        cutoutObjects: restored.cutoutObjects,
        gridfinitySettings: restored.gridfinitySettings,
        autoGridSizeEnabled: restored.autoGridSizeEnabled,
      })
      onProjectRestored?.()
    },
    [
      isInitializingUploadRef,
      onProjectRestored,
      releaseOwnedObjectResources,
      setAccurateBackgroundModel,
      setAutoGridSizeEnabled,
      setCameraFitRevision,
      setCutoutObjects,
      setGridfinitySettings,
      setMoveSelectionTogether,
      setSelectedObjectId,
      setSelectedObjectIds,
      setSnapAlignmentEnabled,
    ],
  )

  const handleOpenProjectFile = useCallback(
    async (file) => {
      if (!file || projectSaving || projectLoading) {
        return
      }

      const hasCurrentWork =
        cutoutObjects.length > 0 || isProjectDirty(currentFingerprint, savedFingerprintRef.current)

      if (hasCurrentWork) {
        const confirmed = window.confirm(
          'Open project? Your current work will be replaced unless you save it first.',
        )
        if (!confirmed) {
          return
        }
      }

      setProjectLoading(true)
      setProjectFeedback(null)
      const startedAt = performance.now()

      const rollbackSnapshot = {
        cutoutObjects,
        gridfinitySettings,
        autoGridSizeEnabled,
        selectedObjectId,
        selectedObjectIds,
        snapAlignmentEnabled,
        moveSelectionTogether,
        accurateBackgroundModel,
        savedFingerprint: savedFingerprintRef.current,
      }

      try {
        const text = await readFileAsText(file)
        const restored = await prepareProjectRestore(text, {
          onProgress: (progress) => {
            setProjectProgress(progress)
          },
        })

        try {
          commitProjectRestore(restored)
        } catch (commitError) {
          isInitializingUploadRef.current = true
          releaseOwnedObjectResources()
          setCutoutObjects(rollbackSnapshot.cutoutObjects)
          setGridfinitySettings(rollbackSnapshot.gridfinitySettings)
          setAutoGridSizeEnabled(rollbackSnapshot.autoGridSizeEnabled)
          setSnapAlignmentEnabled(rollbackSnapshot.snapAlignmentEnabled)
          setMoveSelectionTogether(rollbackSnapshot.moveSelectionTogether)
          setAccurateBackgroundModel(rollbackSnapshot.accurateBackgroundModel)
          setSelectedObjectId(rollbackSnapshot.selectedObjectId)
          setSelectedObjectIds(rollbackSnapshot.selectedObjectIds)
          savedFingerprintRef.current = rollbackSnapshot.savedFingerprint
          throw commitError
        }

        setProjectProgress({ phase: PROJECT_LOAD_PHASE.COMPLETE })
        setProjectFeedback('Project loaded')
        setProjectFeedbackTone('success')
        logPreparedProjectLoadComplete({
          objectCount: restored.cutoutObjects.length,
          startedAt,
        })
      } catch (error) {
        setProjectProgress({ phase: PROJECT_LOAD_PHASE.FAILED })
        setProjectFeedback(
          error instanceof Error ? error.message : 'Could not open project.',
        )
        setProjectFeedbackTone('error')
      } finally {
        setProjectLoading(false)
        setProjectProgress(null)
      }
    },
    [
      accurateBackgroundModel,
      autoGridSizeEnabled,
      commitProjectRestore,
      currentFingerprint,
      cutoutObjects,
      gridfinitySettings,
      isInitializingUploadRef,
      moveSelectionTogether,
      projectLoading,
      projectSaving,
      releaseOwnedObjectResources,
      selectedObjectId,
      selectedObjectIds,
      setAccurateBackgroundModel,
      setAutoGridSizeEnabled,
      setCutoutObjects,
      setGridfinitySettings,
      setMoveSelectionTogether,
      setSelectedObjectId,
      setSelectedObjectIds,
      setSnapAlignmentEnabled,
      snapAlignmentEnabled,
    ],
  )

  const handleOpenProjectClick = useCallback(() => {
    projectFileInputRef.current?.click()
  }, [])

  const handleProjectFileInputChange = useCallback(
    (event) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) {
        void handleOpenProjectFile(file)
      }
    },
    [handleOpenProjectFile],
  )

  const projectLoadLabel = getProjectLoadLabel(
    projectProgress?.phase,
    projectProgress,
  )

  return {
    projectDirty,
    projectSaving,
    projectLoading,
    projectLoadLabel,
    projectFeedback,
    projectFeedbackTone,
    handleSaveProject,
    handleOpenProjectClick,
    handleProjectFileInputChange,
    projectFileInputRef,
    markProjectSaved,
  }
}
