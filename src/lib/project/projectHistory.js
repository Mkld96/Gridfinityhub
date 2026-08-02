import * as THREE from 'three'
import {
  retainCutoutAsset,
  getCutoutAsset,
  releaseCutoutAsset,
} from '../cutoutObjects/cutoutAssetRegistry.js'
import { buildProjectDirtyFingerprint } from './projectDirtyFingerprint.js'
import { PROJECT_PERSISTED_GRIDFINITY_KEYS } from './projectFormat.js'
import {
  extractObjectTransformFields,
  objectTransformFieldsEqual,
  TRANSFORM_HISTORY_EPSILON,
} from './transformHistory.js'

export const DEFAULT_HISTORY_LIMIT = 75

function cloneQuaternion(quaternion) {
  if (!quaternion) {
    return new THREE.Quaternion()
  }
  if (typeof quaternion.clone === 'function') {
    return quaternion.clone()
  }
  return new THREE.Quaternion(
    quaternion.x ?? 0,
    quaternion.y ?? 0,
    quaternion.z ?? 0,
    quaternion.w ?? 1,
  )
}

export function cloneCutoutObjectForHistory(object) {
  return {
    ...object,
    position: {
      x: object.position?.x ?? 0,
      y: object.position?.y ?? 0,
      z: object.position?.z ?? 0,
    },
    scale: {
      x: object.scale?.x ?? 1,
      y: object.scale?.y ?? 1,
      z: object.scale?.z ?? 1,
    },
    autoOrientation: cloneQuaternion(object.autoOrientation),
    userRotation: cloneQuaternion(object.userRotation),
    dimensionsNumeric: object.dimensionsNumeric
      ? { ...object.dimensionsNumeric }
      : null,
    dimensionsMm: object.dimensionsMm ? { ...object.dimensionsMm } : null,
    gridfinityRecommendation: object.gridfinityRecommendation
      ? { ...object.gridfinityRecommendation }
      : null,
  }
}

export function createProjectHistorySnapshot({
  cutoutObjects,
  gridfinitySettings,
  autoGridSizeEnabled,
}) {
  return {
    cutoutObjects: (cutoutObjects ?? []).map(cloneCutoutObjectForHistory),
    gridfinitySettings: { ...(gridfinitySettings ?? {}) },
    autoGridSizeEnabled: autoGridSizeEnabled !== false,
  }
}

export function snapshotFingerprint(snapshot) {
  return buildProjectDirtyFingerprint({
    cutoutObjects: snapshot.cutoutObjects,
    gridfinitySettings: snapshot.gridfinitySettings,
    autoGridSizeEnabled: snapshot.autoGridSizeEnabled,
  })
}

function closeEnough(a, b, epsilon) {
  return Math.abs((a ?? 0) - (b ?? 0)) <= epsilon
}

function blankSettingsEqualWithinEpsilon(left, right, epsilon) {
  for (const key of PROJECT_PERSISTED_GRIDFINITY_KEYS) {
    const leftValue = left?.[key]
    const rightValue = right?.[key]
    if (typeof leftValue === 'number' && typeof rightValue === 'number') {
      if (!closeEnough(leftValue, rightValue, epsilon)) {
        return false
      }
      continue
    }
    if (leftValue !== rightValue) {
      return false
    }
  }
  return true
}

export function snapshotsHaveMeaningfulChange(
  base,
  current,
  epsilon = TRANSFORM_HISTORY_EPSILON,
) {
  if (snapshotFingerprint(base) === snapshotFingerprint(current)) {
    return false
  }

  const baseObjects = new Map(
    (base?.cutoutObjects ?? []).map((object) => [object.id, object]),
  )
  const currentObjects = current?.cutoutObjects ?? []

  if (baseObjects.size !== currentObjects.length) {
    return true
  }

  for (const object of currentObjects) {
    const previous = baseObjects.get(object.id)
    if (!previous) {
      return true
    }
    if (
      !objectTransformFieldsEqual(
        extractObjectTransformFields(previous),
        extractObjectTransformFields(object),
        epsilon,
      )
    ) {
      return true
    }
  }

  if ((base?.autoGridSizeEnabled !== false) !== (current?.autoGridSizeEnabled !== false)) {
    return true
  }

  if (
    !blankSettingsEqualWithinEpsilon(
      base?.gridfinitySettings,
      current?.gridfinitySettings,
      epsilon,
    )
  ) {
    return true
  }

  return false
}

function collectAssetIds(snapshot) {
  const ids = new Set()
  for (const object of snapshot.cutoutObjects ?? []) {
    if (object.assetId) {
      ids.add(object.assetId)
    }
  }
  return [...ids]
}

export class ProjectHistoryManager {
  constructor(limit = DEFAULT_HISTORY_LIMIT) {
    this.limit = limit
    this.undoStack = []
    this.redoStack = []
    this.transactionBase = null
    this.snapshotAssetIds = new WeakMap()
  }

  retainSnapshotAssets(snapshot) {
    const assetIds = collectAssetIds(snapshot)
    this.snapshotAssetIds.set(snapshot, assetIds)
    for (const assetId of assetIds) {
      if (getCutoutAsset(assetId)) {
        retainCutoutAsset(assetId)
      }
    }
  }

  releaseSnapshotAssets(snapshot) {
    const assetIds = this.snapshotAssetIds.get(snapshot) ?? []
    for (const assetId of assetIds) {
      if (getCutoutAsset(assetId)) {
        releaseCutoutAsset(assetId)
      }
    }
    this.snapshotAssetIds.delete(snapshot)
  }

  pushUndo(snapshot) {
    this.retainSnapshotAssets(snapshot)
    this.undoStack.push(snapshot)
    while (this.undoStack.length > this.limit) {
      const evicted = this.undoStack.shift()
      this.releaseSnapshotAssets(evicted)
    }
    this.clearRedo()
  }

  clearRedo() {
    for (const snapshot of this.redoStack) {
      this.releaseSnapshotAssets(snapshot)
    }
    this.redoStack = []
  }

  clearHistory() {
    for (const snapshot of this.undoStack) {
      this.releaseSnapshotAssets(snapshot)
    }
    for (const snapshot of this.redoStack) {
      this.releaseSnapshotAssets(snapshot)
    }
    this.undoStack = []
    this.redoStack = []
    this.transactionBase = null
  }

  get canUndo() {
    return this.undoStack.length > 0
  }

  get canRedo() {
    return this.redoStack.length > 0
  }

  beginTransaction(snapshot) {
    if (!this.transactionBase) {
      this.transactionBase = snapshot
    }
  }

  commitTransaction(currentSnapshot, epsilon = TRANSFORM_HISTORY_EPSILON) {
    const base = this.transactionBase
    this.transactionBase = null
    if (!base) {
      return false
    }
    if (!snapshotsHaveMeaningfulChange(base, currentSnapshot, epsilon)) {
      return false
    }
    this.pushUndo(base)
    return true
  }

  cancelTransaction() {
    this.transactionBase = null
  }

  undo(currentSnapshot) {
    if (!this.canUndo) {
      return null
    }
    this.retainSnapshotAssets(currentSnapshot)
    const previous = this.undoStack.pop()
    this.releaseSnapshotAssets(previous)
    this.redoStack.push(currentSnapshot)
    return previous
  }

  redo(currentSnapshot) {
    if (!this.canRedo) {
      return null
    }
    this.retainSnapshotAssets(currentSnapshot)
    const next = this.redoStack.pop()
    this.releaseSnapshotAssets(next)
    this.undoStack.push(currentSnapshot)
    return next
  }
}
