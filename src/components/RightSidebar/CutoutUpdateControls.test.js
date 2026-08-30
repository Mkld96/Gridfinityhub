import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveCutoutUpdateHelperText } from './cutoutUpdateControlsText.js'

const rightSidebarPath = fileURLToPath(
  new URL('./RightSidebar.jsx', import.meta.url),
)
const cutoutControlsPath = fileURLToPath(
  new URL('./CutoutUpdateControls.jsx', import.meta.url),
)

describe('RightSidebar cutout controls visibility', () => {
  it('always renders the cutout section without requiring an uploaded model', () => {
    const source = readFileSync(rightSidebarPath, 'utf8')
    assert.ok(
      source.includes('<section className="sidebar__section">'),
      'expected cutout section markup',
    )
    assert.ok(
      !source.includes('hasModel && !multiModelEditing'),
      'cutout controls must not be gated on model presence',
    )
    assert.ok(
      !source.includes('showCutoutControls'),
      'cutout controls must not use a model-gated visibility flag',
    )
  })

  it('keeps Update cutout visible but disabled before upload or while auto update is on', () => {
    const source = readFileSync(cutoutControlsPath, 'utf8')
    assert.ok(
      source.includes('!hasModel'),
      'expected Update cutout disabled when no model is loaded',
    )
    assert.ok(
      source.includes('autoCutoutUpdate'),
      'expected Update cutout disabled while auto update is enabled',
    )
    assert.ok(
      source.includes('!cutoutRequired'),
      'expected Update cutout disabled when no subtraction is required',
    )
    assert.ok(
      !source.includes('!autoCutoutUpdate ?'),
      'Update cutout must stay visible instead of being hidden in auto mode',
    )
    assert.ok(
      source.includes('Ignore internal cavities'),
      'expected outer-shell cutout toggle label',
    )
    assert.ok(
      source.includes("Uses the model&apos;s outer shape for the cutout."),
      'expected outer-shell helper text',
    )
  })

  it('shows a spinner and generating helper text from authoritative cutout state', () => {
    const source = readFileSync(cutoutControlsPath, 'utf8')
    assert.ok(
      source.includes('cutout-update-controls__spinner'),
      'expected animated spinner markup',
    )
    assert.ok(
      source.includes('cutoutGenerating'),
      'expected spinner tied to authoritative generation state',
    )
    assert.equal(
      resolveCutoutUpdateHelperText({
        autoCutoutUpdate: false,
        hasModel: true,
        cutoutGenerating: true,
      }),
      'Generating cutout…',
    )
    assert.equal(
      resolveCutoutUpdateHelperText({
        autoCutoutUpdate: false,
        hasModel: true,
        cutoutGenerating: false,
        cutoutRequired: false,
      }),
      'Model is outside the bin — no cutout needed.',
    )
    assert.equal(
      resolveCutoutUpdateHelperText({
        autoCutoutUpdate: false,
        hasModel: true,
        cutoutGenerating: false,
      }),
      'Position first, then update the cutout.',
    )
  })
})
