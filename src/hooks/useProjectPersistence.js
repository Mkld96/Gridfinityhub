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
import { DEFAULT_PROJECT_NAME } from '../lib/project/projectName.js'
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
import { finalizeRestoredGridfinitySettings } from '../lib/project/finalizeRestoredGridfinitySettings.js'
import { beginUploadBooleanReadiness } from '../lib/booleanCutout/uploadBooleanReadiness.js'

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
  autoCutoutUpdate,
  ignoreInternalCavities = false,
  isInitializingUploadRef,
  uploadBooleanReadinessRef = null,
  projectNameRef,
  setCutoutObjects,
  setGridfinitySettings,
  setSelectedObjectId,
  setSelectedObjectIds,
  setAutoGridSizeEnabled,
  setSnapAlignmentEnabled,
  setMoveSelectionTogether,
  setAccurateBackgroundModel,
  setAutoCutoutUpdate,
  setIgnoreInternalCavities,
  setCameraFitRevision,
  releaseOwnedObjectResources,
  onProjectRestored,
  showSuccess,
  showError,
  clearStatus,
}) {
  const [projectSaving, setProjectSaving] = useState(false)
  const [projectLoading, setProjectLoading] = useState(false)
  const [projectProgress, setProjectProgress] = useState(null)
  const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME)
  const savedFingerprintRef = useRef(
    buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      autoGridSizeEnabled: true,
      projectName: DEFAULT_PROJECT_NAME,
    }),
  )
  const projectFileInputRef = useRef(null)

  projectNameRef.current = projectName

  const currentFingerprint = useMemo(
    () =>
      buildProjectDirtyFingerprint({
        cutoutObjects,
        gridfinitySettings,
        autoGridSizeEnabled,
        projectName,
      }),
    [cutoutObjects, gridfinitySettings, autoGridSizeEnabled, projectName],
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
  }, [currentFingerprint])

  const commitProjectName = useCallback((nextName) => {
    setProjectName((current) => (nextName === current ? current : nextName))
  }, [])

  const handleSaveProject = useCallback(async () => {
    if (projectSaving || projectLoading) {
      return
    }

    if (!cutoutObjects.length) {
      showError('Add at least one object before saving a project.')
      return
    }

    setProjectSaving(true)
    clearStatus()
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
        autoCutoutUpdate,
        ignoreInternalCavities,
        projectName,
      })

      logProjectSaveStart({
        objectCount: cutoutObjects.length,
        blankFingerprint: computeProjectBlankFingerprint({
          cutoutObjects,
          gridfinitySettings,
        }),
      })

      const json = serializeProjectToJson(document)
      const filename = buildProjectDownloadFilename(projectName)
      downloadProjectJson(json, filename)

      markProjectSaved()
      showSuccess('Project saved')

      logProjectSaveComplete({
        objectCount: cutoutObjects.length,
        totalMs: performance.now() - startedAt,
        fileBytes: new TextEncoder().encode(json).length,
      })
    } catch (error) {
      showError(
        error instanceof Error ? error.message : 'Could not save project.',
      )
    } finally {
      setProjectSaving(false)
    }
  }, [
    accurateBackgroundModel,
    autoCutoutUpdate,
    ignoreInternalCavities,
    autoGridSizeEnabled,
    clearStatus,
    cutoutObjects,
    gridfinitySettings,
    markProjectSaved,
    moveSelectionTogether,
    projectLoading,
    projectName,
    projectSaving,
    selectedObjectId,
    selectedObjectIds,
    showError,
    showSuccess,
    snapAlignmentEnabled,
  ])

  const commitProjectRestore = useCallback(
    (restored) => {
      isInitializingUploadRef.current = true
      uploadBooleanReadinessRef?.current &&
        beginUploadBooleanReadiness(uploadBooleanReadinessRef.current)

      releaseOwnedObjectResources()

      setCutoutObjects(restored.cutoutObjects)
      const gridfinitySettings = finalizeRestoredGridfinitySettings(
        restored.gridfinitySettings,
        restored.cutoutObjects,
        restored.selectedObjectId,
      )
      setGridfinitySettings(gridfinitySettings)
      setAutoGridSizeEnabled(restored.autoGridSizeEnabled)
      setSnapAlignmentEnabled(restored.snapAlignmentEnabled)
      setMoveSelectionTogether(restored.moveSelectionTogether)
      setAccurateBackgroundModel(restored.accurateBackgroundModel)
      setAutoCutoutUpdate(restored.autoCutoutUpdate)
      setIgnoreInternalCavities(restored.ignoreInternalCavities)
      setSelectedObjectId(restored.selectedObjectId)
      setSelectedObjectIds(restored.selectedObjectIds)
      setCameraFitRevision((value) => value + 1)
      setProjectName(restored.projectName ?? DEFAULT_PROJECT_NAME)

      savedFingerprintRef.current = buildProjectDirtyFingerprint({
        cutoutObjects: restored.cutoutObjects,
        gridfinitySettings,
        autoGridSizeEnabled: restored.autoGridSizeEnabled,
        projectName: restored.projectName ?? DEFAULT_PROJECT_NAME,
      })
      onProjectRestored?.()
    },
    [
      isInitializingUploadRef,
      uploadBooleanReadinessRef,
      onProjectRestored,
      releaseOwnedObjectResources,
      setAccurateBackgroundModel,
      setAutoCutoutUpdate,
      setIgnoreInternalCavities,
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
      clearStatus()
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
        autoCutoutUpdate,
        ignoreInternalCavities,
        projectName,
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
          setAutoCutoutUpdate(rollbackSnapshot.autoCutoutUpdate)
          setIgnoreInternalCavities(rollbackSnapshot.ignoreInternalCavities)
          setSelectedObjectId(rollbackSnapshot.selectedObjectId)
          setSelectedObjectIds(rollbackSnapshot.selectedObjectIds)
          setProjectName(rollbackSnapshot.projectName)
          savedFingerprintRef.current = rollbackSnapshot.savedFingerprint
          throw commitError
        }

        setProjectProgress({ phase: PROJECT_LOAD_PHASE.COMPLETE })
        showSuccess('Project opened')
        logPreparedProjectLoadComplete({
          objectCount: restored.cutoutObjects.length,
          startedAt,
        })
      } catch (error) {
        setProjectProgress({ phase: PROJECT_LOAD_PHASE.FAILED })
        showError(
          error instanceof Error ? error.message : 'Could not open project.',
        )
      } finally {
        setProjectLoading(false)
        setProjectProgress(null)
      }
    },
    [
      accurateBackgroundModel,
      autoCutoutUpdate,
      ignoreInternalCavities,
      autoGridSizeEnabled,
      clearStatus,
      commitProjectRestore,
      currentFingerprint,
      cutoutObjects,
      gridfinitySettings,
      isInitializingUploadRef,
      moveSelectionTogether,
      projectLoading,
      projectName,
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
      showError,
      showSuccess,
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
    projectName,
    commitProjectName,
    handleSaveProject,
    handleOpenProjectClick,
    handleProjectFileInputChange,
    projectFileInputRef,
    markProjectSaved,
  }
}
