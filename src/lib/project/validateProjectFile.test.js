import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinity/gridfinitySettingsState.js'
import {
  buildProjectDirtyFingerprint,
  isProjectDirty,
} from './projectDirtyFingerprint.js'
import { PROJECT_FORMAT_ID, PROJECT_FORMAT_VERSION } from './projectFormat.js'
import { arrayBufferToBase64 } from './base64.js'
import { parseProjectJsonText } from './validateProjectFile.js'

function blankSettings() {
  return {
    gridX: 2,
    gridY: 1,
    heightMm: 42,
    clearanceMm: 1,
    fingerClearanceMm: 8,
    previewWallHeightMm: 20,
    previewObjectRecessMm: 0,
    previewClearanceMm: 1.5,
  }
}

function minimalProjectJson(overrides = {}) {
  const payload = {
    format: PROJECT_FORMAT_ID,
    version: PROJECT_FORMAT_VERSION,
    savedAt: '2026-08-02T10:00:00.000Z',
    blankSettings: blankSettings(),
    objects: [
      {
        id: 'obj-1',
        name: 'Cube',
        enabled: true,
        visible: true,
        sourceGeometry: {
          encoding: 'base64-arraybuffer',
          fileType: 'stl',
          originalFileName: 'cube.stl',
          data: arrayBufferToBase64(new Uint8Array([1, 2, 3]).buffer),
        },
        position: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
        userRotation: { x: 0, y: 0, z: 0, w: 1 },
        clearanceMm: 1.5,
        recessMm: 0,
      },
    ],
    uiState: {
      autoGridSizeEnabled: true,
      selectedObjectId: 'obj-1',
      selectedObjectIds: ['obj-1'],
    },
    ...overrides,
  }
  return JSON.stringify(payload)
}

describe('validateProjectFile', () => {
  it('rejects unsupported format', () => {
    assert.throws(
      () => parseProjectJsonText(minimalProjectJson({ format: 'other' })),
      /Unsupported project format/,
    )
  })

  it('rejects unsupported version', () => {
    assert.throws(
      () => parseProjectJsonText(minimalProjectJson({ version: 99 })),
      /Unsupported project version/,
    )
  })

  it('rejects duplicate object ids', () => {
    const duplicateObjects = [
      {
        id: 'same',
        name: 'A',
        sourceGeometry: {
          encoding: 'base64-arraybuffer',
          fileType: 'stl',
          originalFileName: 'a.stl',
          data: arrayBufferToBase64(new Uint8Array([1]).buffer),
        },
        position: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
        userRotation: { x: 0, y: 0, z: 0, w: 1 },
        clearanceMm: 1,
        recessMm: 0,
      },
      {
        id: 'same',
        name: 'B',
        sourceGeometry: {
          encoding: 'base64-arraybuffer',
          fileType: 'stl',
          originalFileName: 'b.stl',
          data: arrayBufferToBase64(new Uint8Array([2]).buffer),
        },
        position: { x: 1, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
        userRotation: { x: 0, y: 0, z: 0, w: 1 },
        clearanceMm: 1,
        recessMm: 0,
      },
    ]

    assert.throws(
      () =>
        parseProjectJsonText(
          minimalProjectJson({
            objects: duplicateObjects,
          }),
        ),
      /Duplicate object id/,
    )
  })

  it('parses a valid project document', () => {
    const parsed = parseProjectJsonText(minimalProjectJson())
    assert.equal(parsed.objects.length, 1)
    assert.equal(parsed.blankSettings.gridX, 2)
    assert.equal(parsed.projectName, 'Untitled project')
    assert.ok(parsed.objects[0].decodedArrayBuffer)
  })

  it('loads saved project names and defaults missing names', () => {
    const withName = parseProjectJsonText(
      minimalProjectJson({ projectName: 'Phone Holder' }),
    )
    assert.equal(withName.projectName, 'Phone Holder')

    const withoutName = parseProjectJsonText(minimalProjectJson())
    assert.equal(withoutName.projectName, 'Untitled project')
  })
})

describe('projectDirtyFingerprint', () => {
  it('marks dirty when blank settings change', () => {
    const saved = buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      autoGridSizeEnabled: true,
      projectName: 'Untitled project',
    })
    const current = buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: {
        ...DEFAULT_GRIDFINITY_SETTINGS,
        gridX: 3,
      },
      autoGridSizeEnabled: true,
      projectName: 'Untitled project',
    })

    assert.equal(isProjectDirty(current, saved), true)
    assert.equal(isProjectDirty(saved, saved), false)
  })

  it('marks dirty when project name changes', () => {
    const saved = buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      autoGridSizeEnabled: true,
      projectName: 'Untitled project',
    })
    const renamed = buildProjectDirtyFingerprint({
      cutoutObjects: [],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
      autoGridSizeEnabled: true,
      projectName: 'Phone Holder',
    })

    assert.equal(isProjectDirty(renamed, saved), true)
  })
})
