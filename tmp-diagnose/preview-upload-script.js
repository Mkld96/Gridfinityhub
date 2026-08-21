async function runPreviewCutoutTest(stlText) {
  window.__previewCutoutTest = { logs: [], network: [], done: false, result: null }

  const push = (kind, payload) => {
    window.__previewCutoutTest.logs.push({ t: Date.now(), kind, payload })
  }

  const origInfo = console.info
  const origError = console.error
  console.info = (...args) => {
    const first = args[0]
    if (
      typeof first === 'string' &&
      (first.includes('[boolean-') ||
        first.includes('[boolean-worker-stage]'))
    ) {
      push('console.info', args.map(String))
    }
    origInfo.apply(console, args)
  }
  console.error = (...args) => {
    const first = args[0]
    if (typeof first === 'string' && first.includes('[boolean-')) {
      push('console.error', args.map(String))
    }
    origError.apply(console, args)
  }

  const stlInput =
    document.querySelector('input[type=file][accept*="stl"]:not([hidden])') ||
    [...document.querySelectorAll('input[type=file]')].find((el) =>
      (el.accept || '').includes('stl'),
    )

  if (!stlInput) {
    return { ok: false, reason: 'no-stl-input' }
  }

  const file = new File([stlText], 'hammer.stl', { type: 'model/stl' })
  const dt = new DataTransfer()
  dt.items.add(file)
  stlInput.files = dt.files
  stlInput.dispatchEvent(new Event('change', { bubbles: true }))
  push('upload', 'hammer.stl dispatched')

  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    const statusEl = document.querySelector('[role="status"]')
    const statuses = [...document.querySelectorAll('[role="status"]')].map(
      (el) => el.textContent?.trim(),
    )
    const failed = window.__previewCutoutTest.logs.some((entry) =>
      entry.payload?.some?.((line) => line.includes('[boolean-job-failed]')),
    )
    const workerStages = window.__previewCutoutTest.logs.filter((entry) =>
      entry.payload?.some?.((line) => line.includes('[boolean-worker-stage]')),
    )
    const subtractionComplete = workerStages.some((entry) =>
      JSON.stringify(entry.payload).includes('subtraction-complete'),
    )
    const responsePosted = workerStages.some((entry) =>
      JSON.stringify(entry.payload).includes('response-posted'),
    )
    const exportEnabled = [...document.querySelectorAll('button')].some(
      (btn) => btn.textContent?.includes('Export STL') && !btn.disabled,
    )

    if (failed) {
      window.__previewCutoutTest.done = true
      window.__previewCutoutTest.result = {
        previewCutoutWorks: false,
        reason: 'boolean-job-failed',
        statuses,
        logs: window.__previewCutoutTest.logs,
      }
      return window.__previewCutoutTest.result
    }

    if ((subtractionComplete || responsePosted) && exportEnabled) {
      window.__previewCutoutTest.done = true
      window.__previewCutoutTest.result = {
        previewCutoutWorks: true,
        reason: 'subtraction-complete-and-export-enabled',
        statuses,
        logs: window.__previewCutoutTest.logs,
      }
      return window.__previewCutoutTest.result
    }

    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  const statuses = [...document.querySelectorAll('[role="status"]')].map((el) =>
    el.textContent?.trim(),
  )
  window.__previewCutoutTest.done = true
  window.__previewCutoutTest.result = {
    previewCutoutWorks: false,
    reason: 'timeout',
    statuses,
    logs: window.__previewCutoutTest.logs,
  }
  return window.__previewCutoutTest.result
}
