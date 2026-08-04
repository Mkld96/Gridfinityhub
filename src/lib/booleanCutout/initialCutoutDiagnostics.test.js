import assert from 'node:assert/strict'
import * as THREE from 'three'
import { describe, it } from 'node:test'
import {
  buildInitialVsMovedBooleanInputPayload,
  diffInitialVsMovedCutoutPayloads,
} from './initialCutoutDiagnostics.js'

describe('initialCutoutDiagnostics', () => {
  it('reports recess and cutter bounds differences between initial and moved payloads', () => {
    const geometry = new THREE.BoxGeometry(10, 40, 10)
    geometry.computeBoundingBox()
    const object = {
      id: 'obj-a',
      assetId: 'asset-a',
      geometry,
      recessMm: 0,
      clearanceMm: 1.5,
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      autoOrientation: new THREE.Quaternion(),
      userRotation: new THREE.Quaternion(),
      viewRevision: 0,
      meshRevision: 0,
      enabled: true,
    }

    const jobInput = {
      block: {
        gridX: 2,
        gridY: 2,
        widthMm: 84,
        depthMm: 84,
        baseHeightMm: 7,
        wallHeightMm: 35,
        lipHeightMm: 4,
      },
      cutters: [
        {
          vertProperties: new Float32Array([
            -5, 40, -5,
            5, 50, 5,
          ]),
        },
      ],
    }

    const initialPayload = buildInitialVsMovedBooleanInputPayload({
      phase: 'initial',
      requestId: 1,
      cutoutObjects: [object],
      trigger: 'upload-init-complete',
      fingerprint: 'fp-initial',
      jobInput,
    })

    const movedPayload = buildInitialVsMovedBooleanInputPayload({
      phase: 'after-move',
      requestId: 2,
      cutoutObjects: [
        {
          ...object,
          recessMm: 28,
          position: { x: 1, y: 0, z: -0.5 },
        },
      ],
      trigger: 'fingerprint-change',
      fingerprint: 'fp-moved',
      jobInput: {
        ...jobInput,
        cutters: [
          {
            vertProperties: new Float32Array([
              -4, 14, -5.5,
              6, 24, 4.5,
            ]),
          },
        ],
      },
    })

    const diff = diffInitialVsMovedCutoutPayloads(initialPayload, movedPayload)
    const fields = diff.map((entry) => entry.field)

    assert.ok(fields.includes('recessMm'))
    assert.ok(fields.includes('offsetX'))
    assert.ok(fields.includes('offsetZ'))
    assert.ok(fields.includes('cutterBounds'))
    assert.equal(initialPayload.recessMm, 0)
    assert.equal(movedPayload.recessMm, 28)
  })
})
