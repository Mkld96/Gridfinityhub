import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Object3D, Raycaster, BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three'
import { resolvePointerOwnership } from './pointerRouter.js'
import { pointerRoutingRef } from './pointerRoutingState.js'
import { registerGuideMesh, unregisterGuideMesh } from './guideMeshRegistry.js'
import { setActiveTransformControls } from './transformControlsRegistry.js'
import { gizmoScreenHitAreasRef } from './gizmoScreenHitAreas.js'

const registryPath = fileURLToPath(
  new URL('./transformControlsRegistry.js', import.meta.url),
)
const gizmoDetectionPath = fileURLToPath(
  new URL('./gizmoPickerDetection.js', import.meta.url),
)

function createMockControls({ axisAfterHover = null, pickerHitAxis = null } = {}) {
  const pickerRoot = new Object3D()
  pickerRoot.visible = false

  if (pickerHitAxis) {
    const pickerMesh = new Object3D()
    pickerMesh.name = pickerHitAxis
    pickerMesh.visible = true
    pickerMesh.raycast = (_raycaster, intersects) => {
      intersects.push({ distance: 0.5, object: pickerMesh })
    }
    pickerRoot.add(pickerMesh)
  }

  const gizmo = {
    picker: { translate: pickerRoot },
    updateMatrixWorld() {},
  }

  return {
    enabled: true,
    mode: 'translate',
    axis: null,
    object: {},
    dragging: false,
    _root: { visible: true },
    _gizmo: gizmo,
    camera: { layers: { mask: 1, test: () => true } },
    pointerHover() {
      this.axis = axisAfterHover
    },
  }
}

describe('pointerRouter ownership', () => {
  it('uses screen-space gizmo zone before guide selection', () => {
    pointerRoutingRef.current = null
    gizmoScreenHitAreasRef.current = {
      regions: [
        {
          axis: 'Y',
          selectedObjectId: 'object-a',
          revision: 1,
          minX: 90,
          minY: 90,
          maxX: 110,
          maxY: 110,
        },
      ],
      selectedObjectId: 'object-a',
      revision: 1,
      updatedAt: 0,
    }

    const controls = createMockControls({ axisAfterHover: null, pickerHitAxis: null })
    setActiveTransformControls(controls, 'object-a')

    const guideMesh = {
      visible: true,
      isMesh: true,
      uuid: 'mock-guide-b',
      layers: { mask: 1, test: () => true },
      raycast(_raycaster, intersects) {
        intersects.push({ distance: 0.1, object: this })
      },
    }
    registerGuideMesh('object-b', guideMesh)

    let selectedId = 'object-a'
    const result = resolvePointerOwnership({
      pointerId: 9,
      raycaster: new Raycaster(),
      selectedObjectId: selectedId,
      nativeClientX: 100,
      nativeClientY: 100,
      calculatedNdc: { x: 0, y: 0 },
      controls,
      onSelectObject: (id) => {
        selectedId = id
      },
    })

    unregisterGuideMesh('object-b', guideMesh)
    gizmoScreenHitAreasRef.current = { regions: [], selectedObjectId: null, revision: 0, updatedAt: 0 }

    assert.equal(result.owner, 'gizmo')
    assert.equal(result.gizmoAxis, 'Y')
    assert.equal(result.gizmoSource, 'screenZone')
    assert.equal(result.selectedObjectIdAfter, 'object-a')
    assert.equal(selectedId, 'object-a')
  })

  it('uses TransformControls.axis before guide selection', () => {
    pointerRoutingRef.current = null
    const controls = createMockControls({ axisAfterHover: 'X' })
    setActiveTransformControls(controls, 'object-a')

    const result = resolvePointerOwnership({
      pointerId: 1,
      raycaster: new Raycaster(),
      selectedObjectId: 'object-a',
      calculatedNdc: { x: 0, y: 0 },
      controls,
    })

    assert.equal(result.owner, 'gizmo')
    assert.equal(result.gizmoAxis, 'X')
    assert.equal(result.selectedObjectIdAfter, 'object-a')
    assert.equal(pointerRoutingRef.current?.owner, 'gizmo')
  })

  it('falls back to picker raycast when axis is null', () => {
    pointerRoutingRef.current = null
    const controls = createMockControls({ axisAfterHover: null, pickerHitAxis: 'Z' })
    setActiveTransformControls(controls, 'object-a')

    const raycaster = new Raycaster()

    const result = resolvePointerOwnership({
      pointerId: 2,
      raycaster,
      selectedObjectId: 'object-a',
      calculatedNdc: { x: 0, y: 0 },
      controls,
    })

    assert.equal(result.owner, 'gizmo')
    assert.equal(result.gizmoAxis, 'Z')
    assert.equal(result.selectedObjectIdAfter, 'object-a')
  })

  it('selects nearest guide only when axis and picker miss', () => {
    pointerRoutingRef.current = null
    const controls = createMockControls({ axisAfterHover: null, pickerHitAxis: null })
    setActiveTransformControls(controls, 'object-a')

    const geometry = new BoxGeometry(10, 10, 10)
    const guideMesh = new Mesh(geometry, new MeshBasicMaterial())
    guideMesh.position.set(0, 5, 0)
    guideMesh.updateMatrixWorld(true)
    registerGuideMesh('object-b', guideMesh)

    const camera = new PerspectiveCamera(75, 1, 0.1, 100)
    camera.position.set(0, 5, 20)
    camera.lookAt(0, 5, 0)
    camera.updateMatrixWorld(true)

    const raycaster = new Raycaster()
    raycaster.setFromCamera({ x: 0, y: 0 }, camera)
    let selectedId = 'object-a'
    const result = resolvePointerOwnership({
      pointerId: 3,
      raycaster,
      selectedObjectId: selectedId,
      calculatedNdc: { x: 0, y: 0 },
      controls,
      resolveCutoutObject: (objectId) =>
        objectId === 'object-b'
          ? { id: 'object-b', name: 'object-b', enabled: true, visible: true }
          : null,
      onSelectObject: (id) => {
        selectedId = id
      },
    })

    unregisterGuideMesh('object-b', guideMesh)

    assert.equal(result.owner, 'guide')
    assert.equal(result.guideObjectId, 'object-b')
    assert.equal(result.selectedObjectIdAfter, 'object-b')
    assert.equal(selectedId, 'object-b')
  })
})

describe('gizmo picker detection wiring', () => {
  it('reads picker from _gizmo.picker[mode], not controls.gizmo', () => {
    const registry = readFileSync(registryPath, 'utf8')
    const detection = readFileSync(gizmoDetectionPath, 'utf8')
    assert.ok(registry.includes('controls._gizmo ?? controls.gizmo'))
    assert.ok(detection.includes('controls.pointerHover'))
    assert.ok(detection.includes('pickerRoot.children'))
  })
})
