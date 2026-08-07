import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { matchesBooleanWorkerResponse } from './generateBooleanCutout.js'

const generateBooleanCutoutSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'generateBooleanCutout.js'),
  'utf8',
)

describe('generateBooleanCutout worker response routing', () => {
  it('uses one shared worker job id counter for blank-only and cutout jobs', () => {
    assert.match(generateBooleanCutoutSource, /let workerJobId = 0/)
    assert.doesNotMatch(generateBooleanCutoutSource, /\bblankJobId\b/)
    assert.doesNotMatch(generateBooleanCutoutSource, /\bjobId \+= 1\b/)
    assert.match(generateBooleanCutoutSource, /function allocateWorkerJobId/)
  })

  it('matches worker responses by id and jobKind', () => {
    const blankResponse = {
      id: 1,
      jobKind: 'blank-only',
      ok: true,
      mesh: {},
    }
    const cutoutResponse = {
      id: 2,
      jobKind: 'cutout',
      ok: true,
      mesh: {},
      subtractionInspection: { removedVolume: 10 },
    }

    assert.equal(matchesBooleanWorkerResponse(blankResponse, 1, 'blank-only'), true)
    assert.equal(matchesBooleanWorkerResponse(blankResponse, 1, 'cutout'), false)
    assert.equal(matchesBooleanWorkerResponse(cutoutResponse, 2, 'cutout'), true)
    assert.equal(matchesBooleanWorkerResponse(cutoutResponse, 1, 'cutout'), false)
    assert.equal(
      matchesBooleanWorkerResponse(cutoutResponse, 2, 'blank-only'),
      false,
    )
  })

  it('prevents a blank-only response from satisfying a cutout listener with the same id', () => {
    const sharedId = 1
    const blankFirstResponse = {
      id: sharedId,
      jobKind: 'blank-only',
      ok: true,
      mesh: {},
    }

    assert.equal(matchesBooleanWorkerResponse(blankFirstResponse, sharedId, 'cutout'), false)
  })
})
