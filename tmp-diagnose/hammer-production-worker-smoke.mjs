import { buildGridfinityBlankBodyParams } from '../src/lib/gridfinity/blankBody/buildGridfinityBlankBody.js'
import { computePreviewBinSpec } from '../src/lib/gridfinity/previewBinDimensions.js'
import { buildCutterTriangleMesh } from '../src/lib/booleanCutout/buildCutterTriangleMesh.js'
import * as THREE from 'three'

const previewOrigin = 'http://127.0.0.1:4173'

async function buildPayload() {
  const geometry = new THREE.BoxGeometry(30, 60, 20)
  geometry.computeBoundingBox()
  const quaternion = new THREE.Quaternion()

  const spec = computePreviewBinSpec(
    { width: 30, height: 60, depth: 20 },
    { gridX: 2, gridY: 2 },
    {
      gridX: 2,
      gridY: 2,
      previewClearanceMm: 1.5,
      previewWallHeightMm: 8,
      previewObjectRecessMm: 0,
      geometry,
      orientationQuaternion: quaternion,
    },
  )

  const block = buildGridfinityBlankBodyParams(spec)
  const binPreview = {
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    objectRecessMm: spec.objectRecessMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  }

  const cutter = buildCutterTriangleMesh(
    geometry,
    quaternion,
    { x: 0, y: 0, z: 0 },
    binPreview,
    { modelId: 'hammer-smoke', viewRevision: 0, objectName: 'hammer.stl' },
  )

  return {
    block,
    cutters: [
      {
        numProp: 3,
        vertProperties: cutter.vertProperties,
        triVerts: cutter.triVerts,
        diagnostics: cutter.diagnostics,
        objectName: 'hammer.stl',
      },
    ],
  }
}

async function main() {
  const payload = await buildPayload()
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  await page.goto(`${previewOrigin}/`, { waitUntil: 'domcontentloaded' })

  const result = await page.evaluate(async ({ block, cutters }) => {
    const worker = new Worker(
      new URL('/assets/booleanCutout.worker-C5ixBR0U.js', location.href),
      { type: 'module' },
    )

    return await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        worker.terminate()
        resolve({ ok: false, stage: 'timeout' })
      }, 120000)

      worker.onmessage = (event) => {
        if (event.data?.jobKind === 'blank-only') {
          return
        }
        clearTimeout(timeout)
        worker.terminate()
        resolve({
          ok: Boolean(event.data?.ok),
          jobKind: event.data?.jobKind ?? null,
          hasSubtractionInspection: Boolean(event.data?.subtractionInspection),
          removedVolume: event.data?.subtractionInspection?.removedVolume ?? null,
          failure: event.data?.failure ?? null,
          workerTimings: event.data?.workerTimings ?? null,
        })
      }

      worker.onerror = (event) => {
        clearTimeout(timeout)
        worker.terminate()
        resolve({
          ok: false,
          stage: 'worker-runtime',
          message: event.message ?? String(event),
        })
      }

      worker.postMessage({
        id: 99,
        block,
        cutters,
        skipNonIntersectingCutters: false,
        trace: { requestId: 99, trigger: 'hammer-production-smoke' },
      })
    })
  }, payload)

  console.log(JSON.stringify(result, null, 2))
  await browser.close()
  process.exit(result.ok && result.hasSubtractionInspection ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
