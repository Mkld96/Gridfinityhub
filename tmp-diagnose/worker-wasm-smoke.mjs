/**
 * Direct production worker + WASM smoke test against vite preview.
 * Usage (preview must be running): node tmp-diagnose/worker-wasm-smoke.mjs
 */
const previewOrigin = 'http://127.0.0.1:4173'
const workerUrl = `${previewOrigin}/assets/booleanCutout.worker-C5ixBR0U.js`
const wasmUrl = `${previewOrigin}/assets/manifold-BE4c7gO-.wasm`

async function fetchStatus(url) {
  const res = await fetch(url)
  return {
    url,
    status: res.status,
    contentType: res.headers.get('content-type'),
  }
}

async function runInPlaywright() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()

  const assetStatus = await Promise.all([
    fetchStatus(workerUrl),
    fetchStatus(wasmUrl),
  ])

  await page.goto(`${previewOrigin}/`, { waitUntil: 'domcontentloaded' })

  const workerResult = await page.evaluate(`(async () => {
    const worker = new Worker(new URL('/assets/booleanCutout.worker-C5ixBR0U.js', location.href), { type: 'module' })
    const block = { type: 'gridfinity', blankGenerator: 'simple', widthMm: 84, depthMm: 84, heightMm: 20, gridX: 2, gridY: 2, baseHeightMm: 5, wallHeightMm: 15 }
    const cutters = [{ numProp: 3, vertProperties: new Float32Array([-10,0,-5,10,0,-5,0,20,5,-10,0,5,10,0,5,0,20,-5]), triVerts: new Uint32Array([0,1,2,3,4,5]), objectName: 'hammer-like-proxy' }]
    return await new Promise((resolve) => {
      const timeout = setTimeout(() => { worker.terminate(); resolve({ ok: false, stage: 'timeout' }) }, 30000)
      worker.onmessage = (event) => { clearTimeout(timeout); worker.terminate(); resolve({ ok: Boolean(event.data?.ok), cancelled: Boolean(event.data?.cancelled), jobKind: event.data?.jobKind ?? null, hasMesh: Boolean(event.data?.mesh), hasSubtractionInspection: Boolean(event.data?.subtractionInspection), failure: event.data?.failure ?? null, workerTimings: event.data?.workerTimings ?? null }) }
      worker.onerror = (event) => { clearTimeout(timeout); worker.terminate(); resolve({ ok: false, stage: 'worker-runtime', message: event.message ?? String(event) }) }
      worker.postMessage({ id: 1, block, cutters, skipNonIntersectingCutters: false, trace: { requestId: 1, trigger: 'worker-wasm-smoke' } })
    })
  })()`)

  await browser.close()
  return { assetStatus, workerResult }
}

async function main() {
  const result = await runInPlaywright()
  console.log(JSON.stringify(result, null, 2))
  const works =
    result.workerResult?.ok === true &&
    result.workerResult?.hasMesh === true &&
    result.workerResult?.hasSubtractionInspection === true
  process.exit(works ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
