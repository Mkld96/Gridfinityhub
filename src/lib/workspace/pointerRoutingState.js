/** @type {{ pointerId: number, owner: 'gizmo' | 'guide' | 'background', gizmoAxis: string | null, guideObjectId: string | null } | null} */
export const pointerRoutingRef = { current: null }

export function getPointerRouting(pointerId) {
  const routing = pointerRoutingRef.current
  if (!routing) {
    return null
  }
  if (pointerId != null && routing.pointerId !== pointerId) {
    return null
  }
  return routing
}

export function clearPointerRouting(_reason = 'unknown') {
  pointerRoutingRef.current = null
}
