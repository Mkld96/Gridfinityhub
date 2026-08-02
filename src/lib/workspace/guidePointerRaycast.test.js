import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const sourcePath = fileURLToPath(new URL('./guidePointerRaycast.js', import.meta.url))
const registryPath = fileURLToPath(
  new URL('./transformControlsRegistry.js', import.meta.url),
)
const gizmoDetectionPath = fileURLToPath(new URL('./gizmoPickerDetection.js', import.meta.url))
const uploadedModelPath = fileURLToPath(
  new URL('../../components/Workspace/UploadedModel.jsx', import.meta.url),
)
const routerPath = fileURLToPath(new URL('./pointerRouter.js', import.meta.url))
const routerComponentPath = fileURLToPath(
  new URL('../../components/Workspace/WorkspacePointerRouter.jsx', import.meta.url),
)

describe('guidePointerRaycast gizmo priority', () => {
  it('raycasts against TransformControls picker roots, not helper lines', () => {
    const registry = readFileSync(registryPath, 'utf8')
    const detection = readFileSync(gizmoDetectionPath, 'utf8')
    assert.ok(
      registry.includes('controls._gizmo ?? controls.gizmo'),
      'expected _gizmo picker lookup for Three.js r185',
    )
    assert.ok(
      detection.includes('pickerRoot.children'),
      'expected fallback raycast against invisible picker children',
    )
    assert.ok(
      !detection.includes('controls.traverse'),
      'must not traverse all TransformControls children (helper lines are huge)',
    )
  })

  it('tracks gizmoPointerActive separately from gizmo visibility', () => {
    const registry = readFileSync(registryPath, 'utf8')
    assert.ok(registry.includes('setGizmoPointerActive'))
    assert.ok(registry.includes('isGizmoPointerActive'))
  })

  it('refreshes TransformControls.axis before guide routing', () => {
    const router = readFileSync(routerPath, 'utf8')
    const detection = readFileSync(gizmoDetectionPath, 'utf8')
    assert.ok(detection.includes('pointerHover'))
    assert.ok(router.includes('refreshTransformControlsAxis'))
    assert.ok(router.includes("gizmoSource = 'transformControls.axis'"))
  })

  it('does not select objects from guide onPointerDown handlers', () => {
    const uploadedModel = readFileSync(uploadedModelPath, 'utf8')
    assert.ok(
      !uploadedModel.includes('onSelect?.()'),
      'selection must be routed centrally, not in guide handlers',
    )
    assert.ok(uploadedModel.includes('getPointerRouting'))
  })

  it('routes pointer ownership in canvas capture phase before R3F', () => {
    const router = readFileSync(routerPath, 'utf8')
    const routerComponent = readFileSync(routerComponentPath, 'utf8')
    const screenAreas = readFileSync(
      fileURLToPath(new URL('./gizmoScreenHitAreas.js', import.meta.url)),
      'utf8',
    )
    assert.ok(router.includes('resolvePointerOwnership'))
    assert.ok(router.includes("gizmoSource: 'screenZone'"))
    assert.ok(screenAreas.includes('GIZMO_SCREEN_HIT_PADDING_PX'))
    assert.ok(routerComponent.includes('capture: true'))
  })
})
