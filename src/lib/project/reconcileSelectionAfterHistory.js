export function reconcileSelectionAfterHistory({
  cutoutObjects,
  selectedObjectId,
  selectedObjectIds,
}) {
  const validIds = new Set(cutoutObjects.map((object) => object.id))
  const filteredSelection = (selectedObjectIds ?? []).filter((id) =>
    validIds.has(id),
  )

  let nextPrimary = selectedObjectId
  if (!nextPrimary || !validIds.has(nextPrimary)) {
    nextPrimary =
      filteredSelection[0] ?? cutoutObjects[0]?.id ?? null
  }

  const nextSelection =
    filteredSelection.length > 0
      ? filteredSelection
      : nextPrimary
        ? [nextPrimary]
        : []

  if (nextPrimary && !nextSelection.includes(nextPrimary)) {
    nextSelection.unshift(nextPrimary)
  }

  return {
    selectedObjectId: nextPrimary,
    selectedObjectIds: nextSelection,
  }
}
