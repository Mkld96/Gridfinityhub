import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinity/gridfinitySettingsState.js'
import { PROJECT_LOAD_PHASE } from './projectFormat.js'
import { parseProjectJsonText } from './validateProjectFile.js'
import {
  createCutoutObjectFromProjectEntry,
  remapUiSelectionIds,
  resolveUniqueObjectIds,
} from './createCutoutObjectFromProject.js'
import {
  logProjectLoadComplete,
  logProjectLoadFailed,
  logProjectLoadObject,
  logProjectLoadStart,
} from './projectDiagnostics.js'

function yieldToUi() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve)
  })
}

/**
 * Validate and decode a project file into an in-memory restore bundle.
 * Does not mutate React state.
 */
export async function prepareProjectRestore(text, { onProgress } = {}) {
  onProgress?.({ phase: PROJECT_LOAD_PHASE.VALIDATING })
  await yieldToUi()

  const parsed = parseProjectJsonText(text)
  logProjectLoadStart({
    objectCount: parsed.objects.length,
    version: parsed.version,
  })

  onProgress?.({ phase: PROJECT_LOAD_PHASE.RESTORING_BLANK })
  await yieldToUi()

  const blankSettings = {
    ...DEFAULT_GRIDFINITY_SETTINGS,
    ...parsed.blankSettings,
  }

  const idMap = resolveUniqueObjectIds(parsed.objects)
  const objects = []
  const total = parsed.objects.length

  for (let index = 0; index < total; index += 1) {
    const entry = parsed.objects[index]
    onProgress?.({
      phase: PROJECT_LOAD_PHASE.LOADING_OBJECT,
      index: index + 1,
      total,
      objectName: entry.name,
    })
    await yieldToUi()

    try {
      const remapId = idMap.get(entry.id)
      const object = createCutoutObjectFromProjectEntry(entry, { remapId })
      objects.push(object)
      logProjectLoadObject({
        objectId: object.id,
        index: index + 1,
        total,
        status: 'ok',
      })
    } catch (error) {
      logProjectLoadFailed({
        reason: error?.message ?? 'decode-failed',
        objectName: entry.name,
        objectIndex: index + 1,
      })
      throw new Error(
        `Failed to load object ${index + 1}${entry.name ? ` (${entry.name})` : ''}: ${error?.message ?? 'Unknown error'}`,
      )
    }
  }

  onProgress?.({ phase: PROJECT_LOAD_PHASE.RESTORING_TRANSFORMS })
  await yieldToUi()

  const selection = remapUiSelectionIds(parsed.uiState, idMap)
  if (!selection.selectedObjectId && objects.length > 0) {
    selection.selectedObjectId = objects[0].id
    selection.selectedObjectIds = [objects[0].id]
  }

  onProgress?.({ phase: PROJECT_LOAD_PHASE.REBUILDING_EDITOR })
  await yieldToUi()

  return {
    cutoutObjects: objects,
    gridfinitySettings: blankSettings,
    autoGridSizeEnabled: parsed.uiState?.autoGridSizeEnabled !== false,
    snapAlignmentEnabled: parsed.uiState?.snapAlignmentEnabled !== false,
    moveSelectionTogether: parsed.uiState?.moveSelectionTogether === true,
    accurateBackgroundModel: parsed.uiState?.accurateBackgroundModel !== false,
    autoCutoutUpdate: parsed.uiState?.autoCutoutUpdate !== false,
    ignoreInternalCavities: parsed.uiState?.ignoreInternalCavities === true,
    selectedObjectId: selection.selectedObjectId,
    selectedObjectIds: selection.selectedObjectIds,
    projectName: parsed.projectName,
    savedAt: parsed.savedAt,
  }
}

export function logPreparedProjectLoadComplete({ objectCount, startedAt }) {
  logProjectLoadComplete({
    objectCount,
    totalMs: performance.now() - startedAt,
  })
}
