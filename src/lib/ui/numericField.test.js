import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clampNumericValue,
  decimalPlacesForStep,
  formatNumericFieldValue,
  parseNumericFieldInput,
  roundToDecimalPlaces,
  snapToStep,
  valuesEqualForStep,
} from './numericField.js'

describe('numericField', () => {
  it('derives decimal precision from step', () => {
    assert.equal(decimalPlacesForStep(1), 0)
    assert.equal(decimalPlacesForStep(0.5), 1)
    assert.equal(decimalPlacesForStep(0.1), 1)
    assert.equal(decimalPlacesForStep(0.01), 2)
  })

  it('formats values without floating-point noise', () => {
    assert.equal(formatNumericFieldValue(10.000000000000014, 0.1), '10')
    assert.equal(formatNumericFieldValue(10.249999999999998, 0.1), '10.2')
    assert.equal(formatNumericFieldValue(8.5, 0.5), '8.5')
    assert.equal(formatNumericFieldValue(12, 1), '12')
  })

  it('clamps and snaps to step from min', () => {
    assert.equal(clampNumericValue(100, 8, 70, 0.5), 70)
    assert.equal(clampNumericValue(3, 8, 70, 0.5), 8)
    assert.equal(clampNumericValue(10.2, 8, 70, 0.5), 10)
    assert.equal(clampNumericValue(10.3, 8, 70, 0.5), 10.5)
    assert.equal(clampNumericValue(12.04, 0, 12, 0.1), 12)
    assert.equal(clampNumericValue(-1, 0, 12, 0.1), 0)
  })

  it('rejects empty and invalid text without producing numbers', () => {
    assert.deepEqual(parseNumericFieldInput('', { min: 0, max: 12, step: 0.1 }), {
      ok: false,
      reason: 'empty',
    })
    assert.deepEqual(parseNumericFieldInput('abc', { min: 0, max: 12, step: 0.1 }), {
      ok: false,
      reason: 'invalid',
    })
    assert.deepEqual(parseNumericFieldInput('Infinity', { min: 0, max: 12, step: 0.1 }), {
      ok: false,
      reason: 'invalid',
    })
  })

  it('parses valid integers and decimals', () => {
    assert.deepEqual(parseNumericFieldInput('12', { min: 0, max: 70, step: 0.5 }), {
      ok: true,
      value: 12,
    })
    assert.deepEqual(parseNumericFieldInput('  1.2 ', { min: 0, max: 12, step: 0.1 }), {
      ok: true,
      value: 1.2,
    })
  })

  it('snaps parsed values to configured bounds and step', () => {
    assert.equal(
      parseNumericFieldInput('999', { min: 8, max: 70, step: 0.5 }).value,
      70,
    )
    assert.equal(
      parseNumericFieldInput('1', { min: 8, max: 70, step: 0.5 }).value,
      8,
    )
    assert.equal(
      parseNumericFieldInput('10.24', { min: 8, max: 70, step: 0.5 }).value,
      10,
    )
  })

  it('compares values at step precision for no-op detection', () => {
    assert.equal(valuesEqualForStep(10, 10.000000000000014, 0.5), true)
    assert.equal(valuesEqualForStep(10, 10.5, 0.5), false)
  })

  it('rounds to explicit decimal places', () => {
    assert.equal(roundToDecimalPlaces(10.249999999999998, 1), 10.2)
    assert.equal(snapToStep(10.24, 0.5, 8), 10)
  })
})

describe('numericField slider inventory constraints', () => {
  const sliders = [
    {
      name: 'Bin height',
      field: 'previewWallHeightMm',
      min: 8,
      max: 70,
      step: 0.5,
      unit: 'mm',
      affectsBlank: true,
      affectsCutout: true,
    },
    {
      name: 'Object recess',
      field: 'previewObjectRecessMm',
      min: 0,
      max: 40,
      step: 0.5,
      unit: 'mm',
      affectsBlank: false,
      affectsCutout: true,
    },
    {
      name: 'Clearance',
      field: 'previewClearanceMm',
      min: 0,
      max: 12,
      step: 0.1,
      unit: 'mm',
      affectsBlank: false,
      affectsCutout: true,
    },
  ]

  for (const slider of sliders) {
    it(`${slider.name}: accepts valid in-range decimal input`, () => {
      const mid = slider.min + (slider.max - slider.min) / 3
      const parsed = parseNumericFieldInput(String(mid), {
        min: slider.min,
        max: slider.max,
        step: slider.step,
      })
      assert.equal(parsed.ok, true)
      assert.ok(parsed.value >= slider.min)
      assert.ok(parsed.value <= slider.max)
    })

    it(`${slider.name}: clamps below minimum and above maximum`, () => {
      assert.equal(
        parseNumericFieldInput(String(slider.min - 10), {
          min: slider.min,
          max: slider.max,
          step: slider.step,
        }).value,
        slider.min,
      )
      assert.equal(
        parseNumericFieldInput(String(slider.max + 10), {
          min: slider.min,
          max: slider.max,
          step: slider.step,
        }).value,
        slider.max,
      )
    })
  }
})
