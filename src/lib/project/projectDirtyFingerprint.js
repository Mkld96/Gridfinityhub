import { PROJECT_PERSISTED_GRIDFINITY_KEYS } from './projectFormat.js'

function serializeQuaternion(quaternion) {
  if (!quaternion) {
    return null
  }
  return {
    x: quaternion.x ?? 0,
    y: quaternion.y ?? 0,
    z: quaternion.z ?? 0,
    w: quaternion.w ?? 1,
  }
}

function serializeObjectForDirtyState(object) {
  return {
    id: object.id,
    name: object.name,
    enabled: object.enabled !== false,
    visible: object.visible !== false,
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
    recessMm: object.recessMm ?? 0,
    clearanceMm: object.clearanceMm ?? 0,
    viewRevision: object.viewRevision ?? 0,
    meshRevision: object.meshRevision ?? 0,
    autoOrientation: serializeQuaternion(object.autoOrientation),
    userRotation: serializeQuaternion(object.userRotation),
  }
}

export function buildProjectDirtyFingerprint({
  cutoutObjects,
  gridfinitySettings,
  autoGridSizeEnabled,
  projectName = null,
}) {
  const blankSettings = {}
  for (const key of PROJECT_PERSISTED_GRIDFINITY_KEYS) {
    blankSettings[key] = gridfinitySettings?.[key]
  }

  const objects = (cutoutObjects ?? [])
    .map(serializeObjectForDirtyState)
    .sort((a, b) => a.id.localeCompare(b.id))

  return JSON.stringify({
    blankSettings,
    autoGridSizeEnabled: autoGridSizeEnabled !== false,
    projectName: projectName ?? null,
    objects,
  })
}

export function isProjectDirty(currentFingerprint, savedFingerprint) {
  if (!savedFingerprint) {
    return false
  }
  return currentFingerprint !== savedFingerprint
}
