/**
 * Reproduce blank-only worker failure in production preview.
 */
import { buildGridfinityBlankJobInput } from '../src/lib/booleanCutout/buildGridfinityBlankJobInput.js'

const previewOrigin = 'http://127.0.0.1:4173'

async function main() {
  const jobInput = buildGridfinityBlankJobInput({
    gridfinitySettings: {
      gridX: 2,
      gridY: 2,
      previewWallHeightMm: 8,
      previewClearanceMm: 1.5,
      previewObjectRecessMm: 0,
    },
    devToolsEnabled: false,
  })

  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()

  const consoleLogs = []
  page.on('console', (msg) => consoleLogs.push({ type: msg.type(), text: msg.text() }))

  await page.goto(`${previewOrigin}/`, { waitUntil: 'domcontentloaded' })

  const workerUrl = await page.evaluate(() => {
    return new URL('/assets/booleanCutout.worker-C5ixBR0U.js', location.href).href
  })

  const result = await page.evaluate(
    async ({ block, workerUrl }) => {
      const logs = []
      const worker = new Worker(workerUrl, { type: 'module' })

      return await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          worker.terminate()
          resolve({ ok: false, stage: 'timeout', logs })
        }, 120000)

        worker.onmessage = (event) => {
          logs.push({ kind: 'message', data: event.data })
          if (event.data?.jobKind === 'blank-only') {
            clearTimeout(timeout)
            worker.terminate()
            resolve({
              ok: Boolean(event.data?.ok),
              cancelled: Boolean(event.data?.cancelled),
              failure: event.data?.failure ?? null,
              logs,
            })
          }
        }

        worker.onerror = (event) => {
          clearTimeout(timeout)
          worker.terminate()
          resolve({
            ok: false,
            stage: 'worker-error-event',
            message: event.message ?? null,
            filename: event.filename ?? null,
            lineno: event.lineno ?? null,
            colno: event.colno ?? null,
            errorName: event.error?.name ?? null,
            errorMessage: event.error?.message ?? null,
            stackTop: event.error?.stack?.split('\n')?.[1]?.trim() ?? null,
            logs,
          })
        }

        worker.postMessage({ id: 1, mode: 'blank-only', block })
      })
    },
    { block: jobInput.block, workerUrl },
  )

  console.log(JSON.stringify({ workerUrl, result, consoleLogs }, null, 2))
  await browser.close()
  process.exit(result.ok ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
