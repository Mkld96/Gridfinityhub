import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { applyingHistoryTransformRef } from '../lib/project/applyingHistoryTransform.js'
import {
  logHistoryPush,
  logHistoryRedo,
  logHistoryTransactionCommit,
  logHistoryTransactionStart,
  logHistoryUndo,
} from '../lib/project/historyDiagnostics.js'
import {
  createProjectHistorySnapshot,
  DEFAULT_HISTORY_LIMIT,
  ProjectHistoryManager,
} from '../lib/project/projectHistory.js'
import { reconcileSelectionAfterHistory } from '../lib/project/reconcileSelectionAfterHistory.js'
import {
  extractObjectTransformFields,
  objectTransformFieldsEqual,
} from '../lib/project/transformHistory.js'
import {
  logHistoryTransformApply,
  logHistoryTransformCommit,
} from '../lib/project/transformHistoryDiagnostics.js'

function logTransformApplyForSnapshot(direction, fromSnapshot, toSnapshot) {
  const fromById = new Map(
    (fromSnapshot?.cutoutObjects ?? []).map((object) => [object.id, object]),
  )

  for (const object of toSnapshot?.cutoutObjects ?? []) {
    const previous = fromById.get(object.id)
    const previousTransform = extractObjectTransformFields(previous)
    const nextTransform = extractObjectTransformFields(object)
    if (objectTransformFieldsEqual(previousTransform, nextTransform)) {
      continue
    }
    logHistoryTransformApply({
      direction,
      objectId: object.id,
      transform: nextTransform,
    })
  }
}

export function useProjectHistory({
  cutoutObjects,
  gridfinitySettings,
  autoGridSizeEnabled,
  selectedObjectId,
  selectedObjectIds,
  setCutoutObjects,
  setGridfinitySettings,
  setAutoGridSizeEnabled,
  setSelectedObjectId,
  setSelectedObjectIds,
  limit = DEFAULT_HISTORY_LIMIT,
  historyCutoutSyncRef = null,
}) {
  const managerRef = useRef(null)
  if (!managerRef.current) {
    managerRef.current = new ProjectHistoryManager(limit)
  }

  const stateRef = useRef({
    cutoutObjects,
    gridfinitySettings,
    autoGridSizeEnabled,
    selectedObjectId,
    selectedObjectIds,
  })

  stateRef.current = {
    cutoutObjects,
    gridfinitySettings,
    autoGridSizeEnabled,
    selectedObjectId,
    selectedObjectIds,
  }

  const [historyRevision, setHistoryRevision] = useState(0)
  const bumpHistory = useCallback(() => {
    setHistoryRevision((value) => value + 1)
  }, [])

  const createCurrentSnapshot = useCallback(() => {
    const state = stateRef.current
    return createProjectHistorySnapshot({
      cutoutObjects: state.cutoutObjects,
      gridfinitySettings: state.gridfinitySettings,
      autoGridSizeEnabled: state.autoGridSizeEnabled,
    })
  }, [])

  const applySnapshot = useCallback(
    (snapshot, { direction = null } = {}) => {
      const currentSnapshot = createCurrentSnapshot()
      if (direction) {
        logTransformApplyForSnapshot(direction, currentSnapshot, snapshot)
        if (historyCutoutSyncRef) {
          historyCutoutSyncRef.current = {
            revision: (historyCutoutSyncRef.current?.revision ?? 0) + 1,
            direction,
          }
        }
      }

      applyingHistoryTransformRef.current = true
      setCutoutObjects(snapshot.cutoutObjects)
      setGridfinitySettings(snapshot.gridfinitySettings)
      setAutoGridSizeEnabled(snapshot.autoGridSizeEnabled)

      const selection = reconcileSelectionAfterHistory({
        cutoutObjects: snapshot.cutoutObjects,
        selectedObjectId: stateRef.current.selectedObjectId,
        selectedObjectIds: stateRef.current.selectedObjectIds,
      })
      setSelectedObjectId(selection.selectedObjectId)
      setSelectedObjectIds(selection.selectedObjectIds)

      queueMicrotask(() => {
        applyingHistoryTransformRef.current = false
      })
    },
    [
      createCurrentSnapshot,
      historyCutoutSyncRef,
      setAutoGridSizeEnabled,
      setCutoutObjects,
      setGridfinitySettings,
      setSelectedObjectId,
      setSelectedObjectIds,
    ],
  )

  const recordSnapshot = useCallback(() => {
    const manager = managerRef.current
    if (manager.transactionBase) {
      return
    }
    manager.pushUndo(createCurrentSnapshot())
    logHistoryPush({
      undoDepth: manager.undoStack.length,
      redoDepth: manager.redoStack.length,
    })
    bumpHistory()
  }, [bumpHistory, createCurrentSnapshot])

  const beginTransaction = useCallback(() => {
    const manager = managerRef.current
    manager.beginTransaction(createCurrentSnapshot())
    logHistoryTransactionStart()
  }, [createCurrentSnapshot])

  const commitTransaction = useCallback(() => {
    const manager = managerRef.current
    const committed = manager.commitTransaction(createCurrentSnapshot())
    if (committed) {
      logHistoryTransactionCommit({ undoDepth: manager.undoStack.length })
      bumpHistory()
    }
    return committed
  }, [bumpHistory, createCurrentSnapshot])

  const commitTransactionWithSnapshot = useCallback(
    (snapshot, { objectId = null } = {}) => {
      const manager = managerRef.current
      const committed = manager.commitTransaction(snapshot)
      logHistoryTransformCommit({
        objectId,
        changed: committed,
        historyIndex: manager.undoStack.length,
      })
      if (committed) {
        logHistoryTransactionCommit({ undoDepth: manager.undoStack.length })
        bumpHistory()
      }
      return committed
    },
    [bumpHistory],
  )

  const cancelTransaction = useCallback(() => {
    managerRef.current.cancelTransaction()
  }, [])

  const clearHistory = useCallback(() => {
    managerRef.current.clearHistory()
    bumpHistory()
  }, [bumpHistory])

  const undo = useCallback(() => {
    const manager = managerRef.current
    const previous = manager.undo(createCurrentSnapshot())
    if (!previous) {
      return false
    }
    applySnapshot(previous, { direction: 'undo' })
    logHistoryUndo({
      undoDepth: manager.undoStack.length,
      redoDepth: manager.redoStack.length,
    })
    bumpHistory()
    return true
  }, [applySnapshot, bumpHistory, createCurrentSnapshot])

  const redo = useCallback(() => {
    const manager = managerRef.current
    const next = manager.redo(createCurrentSnapshot())
    if (!next) {
      return false
    }
    applySnapshot(next, { direction: 'redo' })
    logHistoryRedo({
      undoDepth: manager.undoStack.length,
      redoDepth: manager.redoStack.length,
    })
    bumpHistory()
    return true
  }, [applySnapshot, bumpHistory, createCurrentSnapshot])

  const canUndo = managerRef.current.canUndo
  const canRedo = managerRef.current.canRedo

  useEffect(() => {
    void historyRevision
  }, [historyRevision])

  return useMemo(
    () => ({
      undo,
      redo,
      canUndo,
      canRedo,
      clearHistory,
      beginTransaction,
      commitTransaction,
      commitTransactionWithSnapshot,
      cancelTransaction,
      recordSnapshot,
    }),
    [
      undo,
      redo,
      canUndo,
      canRedo,
      clearHistory,
      beginTransaction,
      commitTransaction,
      commitTransactionWithSnapshot,
      cancelTransaction,
      recordSnapshot,
      historyRevision,
    ],
  )
}
