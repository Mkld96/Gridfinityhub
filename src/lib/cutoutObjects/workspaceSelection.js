/**
 * Authoritative workspace object selection mutation.
 * Used by the left UI and 3D pointer router.
 */
export function applyWorkspaceSelection({
  objectId,
  toggle = false,
  cutoutObjects,
  selectedObjectId,
  selectedObjectIds,
}) {
  if (!objectId) {
    return {
      selectedObjectId: null,
      selectedObjectIds: [],
      primaryObject: null,
    }
  }

  const object = cutoutObjects.find((entry) => entry.id === objectId)
  if (!object) {
    return null
  }

  if (toggle) {
    if (selectedObjectIds.includes(objectId)) {
      const nextIds = selectedObjectIds.filter((id) => id !== objectId)
      if (nextIds.length === 0) {
        return {
          selectedObjectId: null,
          selectedObjectIds: [],
          primaryObject: null,
        }
      }

      const nextPrimary =
        selectedObjectId === objectId
          ? nextIds[nextIds.length - 1]
          : selectedObjectId
      const primaryObject =
        cutoutObjects.find((entry) => entry.id === nextPrimary) ?? null

      return {
        selectedObjectId: nextPrimary,
        selectedObjectIds: nextIds,
        primaryObject,
      }
    }

    return {
      selectedObjectId: objectId,
      selectedObjectIds: [...selectedObjectIds, objectId],
      primaryObject: object,
    }
  }

  return {
    selectedObjectId: objectId,
    selectedObjectIds: [objectId],
    primaryObject: object,
  }
}
