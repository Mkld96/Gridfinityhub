import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { formatMm } from './formatMillimeters.js'

function expectedFormat(value) {
  const rounded = Math.round(Number(value) * 10) / 10
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(rounded)
}

describe('formatMm', () => {
  it('formats floating-point artifacts and rounding as expected', () => {
    assert.equal(formatMm(10.000000000000014), expectedFormat(10.000000000000014))
    assert.equal(formatMm(10.249999999999998), expectedFormat(10.249999999999998))
    assert.equal(formatMm(10.25), expectedFormat(10.25))
    assert.equal(formatMm(8), expectedFormat(8))
    assert.equal(formatMm(8.5), expectedFormat(8.5))
    assert.equal(formatMm(Number.NaN), '—')
  })

  it('rounds half-up to one decimal before formatting', () => {
    assert.equal(expectedFormat(10.25), formatMm(10.25))
  })

  it('matches spec examples when formatted with en-US', () => {
    function enFormat(value) {
      const rounded = Math.round(Number(value) * 10) / 10
      return new Intl.NumberFormat('en-US', {
        maximumFractionDigits: 1,
        minimumFractionDigits: 0,
      }).format(rounded)
    }

    assert.equal(enFormat(10.000000000000014), '10')
    assert.equal(enFormat(10.249999999999998), '10.2')
    assert.equal(enFormat(10.25), '10.3')
    assert.equal(enFormat(8), '8')
    assert.equal(enFormat(8.5), '8.5')
  })

  it('returns em dash for null and undefined', () => {
    assert.equal(formatMm(null), '—')
    assert.equal(formatMm(undefined), '—')
  })
})
