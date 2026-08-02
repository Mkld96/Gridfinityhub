export const TRANSFORM_HISTORY_EPSILON = 1e-6

function closeEnough(a, b, epsilon = TRANSFORM_HISTORY_EPSILON) {
  return Math.abs((a ?? 0) - (b ?? 0)) <= epsilon
}

function quaternionToPlainArray(quaternion) {
  return [
    quaternion?.x ?? 0,
    quaternion?.y ?? 0,
    quaternion?.z ?? 0,
    quaternion?.w ?? 1,
  ]
}

export function extractObjectTransformFields(object) {
  if (!object) {
    return null
  }

  return {
    objectId: object.id,
    position: [
      object.position?.x ?? 0,
      object.position?.y ?? 0,
      object.position?.z ?? 0,
    ],
    scale: [
      object.scale?.x ?? 1,
      object.scale?.y ?? 1,
      object.scale?.z ?? 1,
    ],
    recessMm: object.recessMm ?? 0,
    autoOrientation: quaternionToPlainArray(object.autoOrientation),
    userRotation: quaternionToPlainArray(object.userRotation),
  }
}

function arraysCloseEnough(a, b, epsilon) {
  if (!a || !b || a.length !== b.length) {
    return false
  }
  for (let index = 0; index < a.length; index += 1) {
    if (!closeEnough(a[index], b[index], epsilon)) {
      return false
    }
  }
  return true
}

export function objectTransformFieldsEqual(
  left,
  right,
  epsilon = TRANSFORM_HISTORY_EPSILON,
) {
  if (!left || !right) {
    return false
  }
  if (left.objectId !== right.objectId) {
    return false
  }
  if (!arraysCloseEnough(left.position, right.position, epsilon)) {
    return false
  }
  if (!arraysCloseEnough(left.scale, right.scale, epsilon)) {
    return false
  }
  if (!closeEnough(left.recessMm, right.recessMm, epsilon)) {
    return false
  }
  if (!arraysCloseEnough(left.autoOrientation, right.autoOrientation, epsilon)) {
    return false
  }
  if (!arraysCloseEnough(left.userRotation, right.userRotation, epsilon)) {
    return false
  }
  return true
}

export function applyPositionPatchToObjects(objects, positionById) {
  return objects.map((object) => {
    const nextPosition = positionById[object.id]
    if (!nextPosition) {
      return object
    }
    return {
      ...object,
      position: {
        ...object.position,
        x: nextPosition.x ?? object.position?.x ?? 0,
        z: nextPosition.z ?? object.position?.z ?? 0,
      },
    }
  })
}

export function applySinglePositionPatchToObjects(objects, objectId, offset) {
  return objects.map((object) =>
    object.id === objectId
      ? {
          ...object,
          position: {
            ...object.position,
            x: offset.x ?? 0,
            z: offset.z ?? 0,
          },
        }
      : object,
  )
}

export function applyRecessPatchToObjects(objects, objectId, recessMm) {
  return objects.map((object) =>
    object.id === objectId ? { ...object, recessMm } : object,
  )
}
