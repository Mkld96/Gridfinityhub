import * as THREE from 'three'
import { createModelId } from '../modelOrientation/modelView.js'
import {
  getCutoutAsset,
  releaseCutoutAsset,
  retainCutoutAsset,
} from './cutoutAssetRegistry.js'
import {
  DEFAULT_OBJECT_POSITION,
  DEFAULT_OBJECT_SCALE,
  sanitizeCutoutObjectName,
} from './cutoutObjectState.js'

export const PASTE_OFFSET_MM = 10

/** @type {null | {
 *   assetId: string,
 *   meshRevision: number,
 *   sourceName: string,
 *   sourceFileName: string | null,
 *   autoOrientation: { x: number, y: number, z: number, w: number },
 *   userRotation: { x: number, y: number, z: number, w: number },
 *   scale: { x: number, y: number, z: number },
 *   clearance: number,
 *   recess: number,
 *   enabled: boolean,
 *   visible: boolean,
 *   dimensionsMm: unknown,
 *   dimensionsNumeric: unknown,
 *   gridfinityRecommendation: unknown,
 *   lastPastePosition: { x: number, y: number, z: number },
 * }} */
let clipboard = null

/** @type {Set<() => void>} */
const listeners = new Set()

function notifyClipboardListeners() {
  for (const listener of listeners) {
    listener()
  }
}

export function onCutoutModelClipboardChange(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getCutoutModelClipboard() {
  return clipboard
}

export function hasCutoutModelClipboard() {
  return Boolean(clipboard && getCutoutAsset(clipboard.assetId))
}

export function isCutoutModelCopyPasteEnabled({
  multipleObjectsPanelOpen = false,
  objectCount = 0,
} = {}) {
  return Boolean(multipleObjectsPanelOpen) || objectCount >= 2
}

export function isTextEditingElement(element) {
  if (!element || typeof element !== 'object') {
    return false
  }

  const node =
    'nodeType' in element && element.nodeType === 3
      ? element.parentElement
      : element

  if (!node || typeof node.closest !== 'function') {
    return false
  }

  if (node.isContentEditable) {
    return true
  }

  const tag = node.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true
  }

  return Boolean(
    node.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'),
  )
}

function serializeQuaternion(quaternion) {
  if (!quaternion) {
    return { x: 0, y: 0, z: 0, w: 1 }
  }
  return {
    x: quaternion.x ?? 0,
    y: quaternion.y ?? 0,
    z: quaternion.z ?? 0,
    w: quaternion.w ?? 1,
  }
}

function deserializeQuaternion(value) {
  return new THREE.Quaternion(
    value?.x ?? 0,
    value?.y ?? 0,
    value?.z ?? 0,
    value?.w ?? 1,
  )
}

export function getDuplicateBaseName(name) {
  const sanitized = sanitizeCutoutObjectName(name)
  return sanitized.replace(/\s+copy(?:\s+\d+)?$/i, '').trim() || 'Model'
}

export function nextDuplicateCutoutName(sourceName, existingObjects = []) {
  const baseName = getDuplicateBaseName(sourceName)
  const existingNames = new Set(
    (existingObjects ?? []).map((object) => object.name),
  )

  const first = `${baseName} copy`
  if (!existingNames.has(first)) {
    return first
  }

  let index = 2
  while (existingNames.has(`${baseName} copy ${index}`)) {
    index += 1
  }
  return `${baseName} copy ${index}`
}

export function computePastePosition(lastPastePosition) {
  return {
    x: (lastPastePosition?.x ?? 0) + PASTE_OFFSET_MM,
    y: 0,
    z: (lastPastePosition?.z ?? 0) + PASTE_OFFSET_MM,
  }
}

/**
 * Copy selected cutout into the internal model clipboard (not OS clipboard).
 */
export function copyCutoutObjectToClipboard(object) {
  if (!object?.geometry || !object.assetId) {
    return false
  }

  const asset = getCutoutAsset(object.assetId)
  if (!asset) {
    return false
  }

  if (clipboard?.assetId) {
    releaseCutoutAsset(clipboard.assetId)
  }

  retainCutoutAsset(object.assetId)

  clipboard = {
    assetId: object.assetId,
    meshRevision: object.meshRevision ?? asset.meshRevision ?? 0,
    sourceName: object.name ?? sanitizeCutoutObjectName(object.sourceFileName),
    sourceFileName: object.sourceFileName ?? null,
    autoOrientation: serializeQuaternion(object.autoOrientation),
    userRotation: serializeQuaternion(object.userRotation),
    scale: {
      x: object.scale?.x ?? DEFAULT_OBJECT_SCALE.x,
      y: object.scale?.y ?? DEFAULT_OBJECT_SCALE.y,
      z: object.scale?.z ?? DEFAULT_OBJECT_SCALE.z,
    },
    clearance: object.clearanceMm ?? 0,
    recess: object.recessMm ?? 0,
    enabled: object.enabled !== false,
    visible: object.visible !== false,
    dimensionsMm: object.dimensionsMm ?? null,
    dimensionsNumeric: object.dimensionsNumeric
      ? { ...object.dimensionsNumeric }
      : null,
    gridfinityRecommendation: object.gridfinityRecommendation
      ? { ...object.gridfinityRecommendation }
      : null,
    lastPastePosition: {
      x: object.position?.x ?? DEFAULT_OBJECT_POSITION.x,
      y: 0,
      z: object.position?.z ?? DEFAULT_OBJECT_POSITION.z,
    },
  }

  notifyClipboardListeners()
  return true
}

export function clearCutoutModelClipboard() {
  if (clipboard?.assetId) {
    releaseCutoutAsset(clipboard.assetId)
  }
  clipboard = null
  notifyClipboardListeners()
}

/**
 * Create a new cutout object from the internal clipboard.
 * Reuses immutable source geometry via the shared asset registry.
 */
export function createCutoutObjectFromClipboard(existingObjects = []) {
  if (!clipboard) {
    return null
  }

  const asset = retainCutoutAsset(clipboard.assetId)
  if (!asset?.geometry) {
    if (asset) {
      releaseCutoutAsset(clipboard.assetId)
    }
    clearCutoutModelClipboard()
    return null
  }

  const position = computePastePosition(clipboard.lastPastePosition)
  clipboard = {
    ...clipboard,
    lastPastePosition: position,
  }

  const object = {
    id: createModelId(),
    assetId: asset.assetId,
    name: nextDuplicateCutoutName(clipboard.sourceName, existingObjects),
    sourceFileName: clipboard.sourceFileName,
    sourceObjectUrl: asset.sourceObjectUrl,
    geometry: asset.geometry,
    autoOrientation: deserializeQuaternion(clipboard.autoOrientation),
    userRotation: deserializeQuaternion(clipboard.userRotation),
    dimensionsMm: clipboard.dimensionsMm,
    dimensionsNumeric: clipboard.dimensionsNumeric
      ? { ...clipboard.dimensionsNumeric }
      : null,
    gridfinityRecommendation: clipboard.gridfinityRecommendation
      ? { ...clipboard.gridfinityRecommendation }
      : null,
    viewRevision: 0,
    meshRevision: clipboard.meshRevision ?? asset.meshRevision ?? 0,
    position,
    scale: { ...clipboard.scale },
    recessMm: clipboard.recess,
    clearanceMm: clipboard.clearance,
    visible: clipboard.visible,
    enabled: clipboard.enabled,
  }

  notifyClipboardListeners()
  return object
}
