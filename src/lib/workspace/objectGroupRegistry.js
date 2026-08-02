import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'

/** @type {Map<string, import('three').Object3D>} */
const objectGroupRefs = new Map()

function logObjectGroupRegistryChange({
  action,
  objectId,
  groupUuid = null,
  previousGroupUuid = null,
  reason = 'unknown',
}) {
  if (!diagnosticsEnabled) {
    return
  }

  console.info(`[object-group-registry] ${action}`, {
    objectId,
    groupUuid,
    previousGroupUuid,
    registeredGroupCount: objectGroupRefs.size,
    reason,
  })
}

export function registerObjectGroup(objectId, group, { reason = 'register' } = {}) {
  if (!objectId || !group) {
    return false
  }

  const previous = objectGroupRefs.get(objectId)
  if (previous === group) {
    return false
  }

  objectGroupRefs.set(objectId, group)
  logObjectGroupRegistryChange({
    action: previous ? 'replaced' : 'registered',
    objectId,
    groupUuid: group.uuid,
    previousGroupUuid: previous?.uuid ?? null,
    reason,
  })
  return true
}

export function unregisterObjectGroup(objectId, group, { reason = 'unregister' } = {}) {
  if (!objectId || !group) {
    return false
  }

  const current = objectGroupRefs.get(objectId)
  if (current !== group) {
    return false
  }

  objectGroupRefs.delete(objectId)
  logObjectGroupRegistryChange({
    action: 'unregistered',
    objectId,
    groupUuid: group.uuid,
    previousGroupUuid: group.uuid,
    reason,
  })
  return true
}

export function getObjectGroup(id) {
  return objectGroupRefs.get(id) ?? null
}

export function getObjectGroupRegistrySnapshot() {
  return [...objectGroupRefs.entries()].map(([objectId, group]) => ({
    objectId,
    groupUuid: group?.uuid ?? null,
    groupName: group?.name ?? null,
  }))
}

export function findObjectIdForGroup(group) {
  if (!group) {
    return null
  }
  for (const [objectId, registeredGroup] of objectGroupRefs) {
    if (registeredGroup === group) {
      return objectId
    }
  }
  return null
}

export function clearObjectGroupRegistry() {
  objectGroupRefs.clear()
}

export function getRegisteredObjectGroupCount() {
  return objectGroupRefs.size
}
