/**
 * Verify production preview cutout works without temporary prod debug logs.
 * Usage: node tmp-diagnose/upload-sequence-smoke.mjs <url>
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const previewUrl = process.argv[2] ?? 'http://127.0.0.1:4173/'
const stlPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'hammer.stl')

const REMOVED_TAGS = [
  '[prod-upload-file-selected]',
  '[prod-upload-parse-complete]',
  '[prod-upload-object-committed]',
  '[prod-upload-init-complete]',
  '[prod-cutout-schedule-check]',
  '[prod-cutout-schedule-skipped]',
  '[prod-cutout-request-posted]',
  '[prod-cutout-worker-received]',
  '[prod-cutout-worker-result]',
  '[prod-cutout-result-received]',
]

async function main() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const logs = []

  page.on('console', (msg) => {
    logs.push({ type: msg.type(), text: msg.text() })
  })

  await page.goto(previewUrl, { waitUntil: 'networkidle' })
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('input[type="file"][accept*="stl"]').first().setInputFiles(stlPath)

  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    const exportEnabled = await page.evaluate(() =>
      [...document.querySelectorAll('button')].some(
        (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
      ),
    )
    const removedSpam = logs.filter((entry) =>
      REMOVED_TAGS.some((tag) => entry.text.includes(tag)),
    )
    const failures = logs.filter((entry) => entry.text.includes('[prod-cutout-failed]'))
    if (removedSpam.length > 0) {
      break
    }
    if (exportEnabled && logs.some((entry) => entry.text.includes('[gridfinity-blank-worker-wasm-ready]'))) {
      await page.waitForTimeout(3000)
      break
    }
    await page.waitForTimeout(500)
  }

  const removedSpam = logs.filter((entry) =>
    REMOVED_TAGS.some((tag) => entry.text.includes(tag)),
  )
  const keptErrors = logs.filter(
    (entry) =>
      entry.text.includes('[prod-cutout-failed]') ||
      entry.text.includes('[boolean-job-failed]') ||
      entry.text.includes('[gridfinity-blank-worker-onerror]') ||
      entry.text.includes('[gridfinity-blank-worker-internal-error]'),
  )
  const exportEnabled = await page.evaluate(() =>
    [...document.querySelectorAll('button')].some(
      (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
    ),
  )

  const result = {
    previewUrl,
    exportEnabled,
    removedDebugLogCount: removedSpam.length,
    removedDebugSamples: removedSpam.slice(0, 5).map((entry) => entry.text),
    keptErrorLogCount: keptErrors.length,
    workerReady: logs.some((entry) => entry.text.includes('[gridfinity-blank-worker-wasm-ready]')),
    pass: removedSpam.length === 0 && exportEnabled,
  }

  console.log(JSON.stringify(result, null, 2))
  await browser.close()
  process.exit(result.pass ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
