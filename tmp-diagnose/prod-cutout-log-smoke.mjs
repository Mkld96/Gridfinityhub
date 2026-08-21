/**
 * Capture [prod-cutout-*] logs from production preview after Hammer upload.
 * Usage: node tmp-diagnose/prod-cutout-log-smoke.mjs [previewUrl]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const previewUrl = process.argv[2] ?? 'http://127.0.0.1:4180/'
const stlPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'hammer.stl')
const prodTags = [
  '[prod-cutout-request-posted]',
  '[prod-cutout-worker-received]',
  '[prod-cutout-worker-result]',
  '[prod-cutout-result-received]',
  '[prod-cutout-failed]',
]

async function main() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const prodLogs = []
  const allLogs = []

  page.on('console', (msg) => {
    const text = msg.text()
    allLogs.push({ type: msg.type(), text })
    if (prodTags.some((tag) => text.includes(tag))) {
      prodLogs.push({ type: msg.type(), text, at: Date.now() })
    }
  })

  await page.goto(previewUrl, { waitUntil: 'networkidle' })
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('input[type="file"][accept*="stl"]').first().setInputFiles(stlPath)

  // Simulate editor interaction end in case cutout was deferred.
  await page.waitForTimeout(2000)
  const canvas = page.locator('[role="main"]').first()
  if (await canvas.count()) {
    const box = await canvas.boundingBox()
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.up()
    }
  }

  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    const seen = new Set(prodLogs.map((entry) => entry.text))
    if (seen.has('[prod-cutout-failed]')) {
      break
    }
    if (
      seen.has('[prod-cutout-request-posted]') &&
      seen.has('[prod-cutout-worker-received]') &&
      seen.has('[prod-cutout-worker-result]') &&
      seen.has('[prod-cutout-result-received]')
    ) {
      break
    }
    await page.waitForTimeout(500)
  }

  const exportEnabled = await page.evaluate(() =>
    [...document.querySelectorAll('button')].some(
      (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
    ),
  )

  const ordered = prodTags.filter((tag) =>
    prodLogs.some((entry) => entry.text.includes(tag)),
  )

  console.log(
    JSON.stringify(
      {
        previewUrl,
        exportEnabled,
        prodLogsInOrder: ordered,
        prodLogs,
        blankWorkerLogs: allLogs.filter((entry) =>
          entry.text.includes('[gridfinity-blank-worker'),
        ),
        perfLogs: allLogs.filter((entry) => entry.text.includes('[perf] scheduleCutout')),
        statusText: await page.evaluate(() =>
          [...document.querySelectorAll('[role="status"]')].map((el) =>
            el.textContent?.trim(),
          ),
        ),
      },
      null,
      2,
    ),
  )

  await browser.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
