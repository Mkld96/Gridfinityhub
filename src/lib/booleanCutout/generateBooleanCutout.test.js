import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const generateBooleanCutoutSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'generateBooleanCutout.js'),
  'utf8',
)

function matchesBooleanWorkerResponse(eventData, expectedId, expectedJobKind) {
  return eventData?.id === expectedId && eventData?.jobKind === expectedJobKind
}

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

  it('does not terminate the shared worker while a blank-only job is active', () => {
    const cancelFnMatch = generateBooleanCutoutSource.match(
      /export function cancelActiveBooleanCutout[\s\S]*?\n}/,
    )
    assert.ok(cancelFnMatch)
    assert.match(
      cancelFnMatch[0],
      /if \(!activeBlankJob\)[\s\S]*worker\?\.terminate\(\)/,
    )
    assert.doesNotMatch(cancelFnMatch[0], /terminateBooleanCutoutWorker\(\)/)
  })

  it('creates the worker with a direct Vite-detectable new URL argument', () => {
    assert.match(
      generateBooleanCutoutSource,
      /new Worker\(\s*new URL\('\.\.\/\.\.\/workers\/booleanCutout\.worker\.js', import\.meta\.url\),\s*\{ type: 'module' \},?\s*\)/,
    )
    assert.doesNotMatch(
      generateBooleanCutoutSource,
      /new Worker\(\s*workerUrl,/,
    )
  })
})
