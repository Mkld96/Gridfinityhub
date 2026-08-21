/**
 * Production preview cutout smoke test (no app code changes).
 * Usage: node tmp-diagnose/preview-cutout-smoke.mjs
 * Requires: npm run preview on http://127.0.0.1:4173
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const previewUrl = 'http://127.0.0.1:4173/'
const stlPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'hammer.stl')

async function main() {
  const { chromium } = await import('playwright')

  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const logs = []
  const workerMessages = []

  await page.addInitScript(() => {
    const OriginalWorker = globalThis.Worker
    globalThis.__capturedWorkerMessages = []
    globalThis.Worker = function WorkerProxy(url, options) {
      const worker = new OriginalWorker(url, options)
      worker.addEventListener('message', (event) => {
        globalThis.__capturedWorkerMessages.push(event.data)
      })
      worker.addEventListener('error', (event) => {
        globalThis.__capturedWorkerMessages.push({
          workerError: event.message ?? 'worker error',
        })
      })
      return worker
    }
    globalThis.Worker.prototype = OriginalWorker.prototype
  })

  page.on('console', (msg) => {
    const text = msg.text()
    logs.push({ type: msg.type(), text })
  })

  await page.goto(previewUrl, { waitUntil: 'networkidle' })

  const workerStatus = await page.evaluate(async () => {
    const workerUrl = new URL(
      '/assets/booleanCutout.worker-C5ixBR0U.js',
      location.href,
    ).href
    const wasmUrl = new URL('/assets/manifold-BE4c7gO-.wasm', location.href).href
    const [workerRes, wasmRes] = await Promise.all([
      fetch(workerUrl),
      fetch(wasmUrl),
    ])
    return {
      workerUrl,
      wasmUrl,
      workerStatus: workerRes.status,
      wasmStatus: wasmRes.status,
      wasmType: wasmRes.headers.get('content-type'),
    }
  })

  const stlInput = page.locator('input[type="file"][accept*="stl"]').first()
  await stlInput.setInputFiles(stlPath)

  const deadline = Date.now() + 120000
  let result = { previewCutoutWorks: false, reason: 'pending' }

  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const statuses = [...document.querySelectorAll('[role="status"]')].map((el) =>
        el.textContent?.trim(),
      )
      const exportEnabled = [...document.querySelectorAll('button')].some(
        (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
      )
      const bodyText = document.body.innerText
      return {
        statuses,
        exportEnabled,
        hasGeneratingText: bodyText.includes('Generating exact model'),
        hasExactCutoutText: bodyText.includes('exact cutout'),
        hasBooleanFailedText: bodyText.includes('Boolean cutout'),
      }
    })

    const captured = await page.evaluate(() => globalThis.__capturedWorkerMessages ?? [])
    workerMessages.splice(0, workerMessages.length, ...captured)

    const failed =
      logs.some((entry) => entry.text.includes('[boolean-job-failed]')) ||
      workerMessages.some((entry) => entry?.ok === false)
    const subtractionComplete =
      logs.some((entry) => entry.text.includes('subtraction-complete')) ||
      workerMessages.some((entry) => entry?.subtractionInspection)
    const responsePosted =
      logs.some((entry) => entry.text.includes('response-posted')) ||
      workerMessages.some((entry) => entry?.ok === true && entry?.mesh)

    if (failed) {
      result = {
        previewCutoutWorks: false,
        reason: 'boolean-job-failed',
        ...state,
        logs,
        workerMessages,
        workerStatus,
      }
      break
    }

    if ((subtractionComplete || responsePosted) && (state.exportEnabled || responsePosted)) {
      result = {
        previewCutoutWorks: true,
        reason: 'subtraction-complete-and-export-enabled',
        ...state,
        logs,
        workerMessages,
        workerStatus,
      }
      break
    }

    await page.waitForTimeout(500)
  }

  if (result.reason === 'pending') {
    const state = await page.evaluate(() => ({
      statuses: [...document.querySelectorAll('[role="status"]')].map((el) =>
        el.textContent?.trim(),
      ),
      exportEnabled: [...document.querySelectorAll('button')].some(
        (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
      ),
    }))
    result = {
      previewCutoutWorks: false,
      reason: 'timeout',
      ...state,
      logs,
      workerStatus,
    }
  }

  console.log(JSON.stringify(result, null, 2))
  await browser.close()
  process.exit(result.previewCutoutWorks ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
