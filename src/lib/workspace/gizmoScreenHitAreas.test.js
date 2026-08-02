import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  GIZMO_SCREEN_HIT_PADDING_PX,
  gizmoScreenHitAreasRef,
  hitTestGizmoScreenZone,
} from './gizmoScreenHitAreas.js'
import { getGizmoInteractionRevision } from './transformControlsRegistry.js'

describe('gizmoScreenHitAreas', () => {
  it('uses centralized padding within 6–12 CSS pixels', () => {
    assert.ok(GIZMO_SCREEN_HIT_PADDING_PX >= 6)
    assert.ok(GIZMO_SCREEN_HIT_PADDING_PX <= 12)
  })

  it('hit-tests padded screen regions independent of depth', () => {
    const revision = getGizmoInteractionRevision()
    gizmoScreenHitAreasRef.current = {
      regions: [
        {
          axis: 'X',
          selectedObjectId: 'object-b',
          revision,
          minX: 100 - GIZMO_SCREEN_HIT_PADDING_PX,
          minY: 100 - GIZMO_SCREEN_HIT_PADDING_PX,
          maxX: 120 + GIZMO_SCREEN_HIT_PADDING_PX,
          maxY: 130 + GIZMO_SCREEN_HIT_PADDING_PX,
        },
      ],
      selectedObjectId: 'object-b',
      revision,
      updatedAt: 0,
    }

    const inside = hitTestGizmoScreenZone(110, 115, 'object-b')
    assert.equal(inside.hit, true)
    assert.equal(inside.axis, 'X')

    const wrongObject = hitTestGizmoScreenZone(110, 115, 'object-a')
    assert.equal(wrongObject.hit, false)
    assert.equal(wrongObject.stale, true)

    const outside = hitTestGizmoScreenZone(200, 115, 'object-b')
    assert.equal(outside.hit, false)
  })
})
