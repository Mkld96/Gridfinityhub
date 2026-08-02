import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  Mesh,
  BoxGeometry,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
} from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import {
  getGizmoRaycastHit,
  refreshTransformControlsAxis,
} from './gizmoPickerDetection.js'
import { getActiveGizmoPickerRoot, setActiveTransformControls } from './transformControlsRegistry.js'

describe('gizmoPickerDetection integration', () => {
  it('resolves real Three.js r185 picker via _gizmo, not controls.gizmo', () => {
    const scene = new Scene()
    const camera = new PerspectiveCamera(45, 1, 0.1, 200)
    camera.position.set(4, 3.5, 4)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()

    const mesh = new Mesh(
      new BoxGeometry(20, 20, 20),
      new MeshBasicMaterial(),
    )
    scene.add(mesh)

    const controls = new TransformControls(camera, null)
    controls.attach(mesh)
    scene.add(controls.getHelper())
    scene.updateMatrixWorld(true)

    setActiveTransformControls(controls)

    assert.equal(controls.gizmo, undefined)
    assert.ok(controls._gizmo?.picker?.translate)

    const pickerRoot = getActiveGizmoPickerRoot()
    assert.ok(pickerRoot, 'picker root must resolve through _gizmo.picker[mode]')

    const pickerNames = pickerRoot.children.map((child) => child.name)
    assert.ok(pickerNames.includes('X'))
    assert.ok(pickerNames.includes('Y'))
    assert.ok(pickerNames.includes('Z'))

    let foundAxis = null
    outer: for (let x = -0.9; x <= 0.9; x += 0.15) {
      for (let y = -0.9; y <= 0.9; y += 0.15) {
        const pointer = { x, y, button: 0 }
        const raycaster = new Raycaster()
        raycaster.setFromCamera(pointer, camera)

        const axis = refreshTransformControlsAxis(controls, pointer)
        const hit = getGizmoRaycastHit(raycaster, controls)
        if (axis != null || hit != null) {
          foundAxis = axis ?? hit?.axis ?? null
          break outer
        }
      }
    }

    assert.ok(
      foundAxis,
      'expected hover or picker raycast to hit a translate handle somewhere on screen',
    )
  })
})
