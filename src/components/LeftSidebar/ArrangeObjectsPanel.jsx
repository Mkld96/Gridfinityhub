import { useMemo, useState } from 'react'
import { formatMm } from '../../lib/gridfinity/formatMillimeters.js'
import { ALIGN_FEATURE } from '../../lib/cutoutObjects/arrangeObjects.js'
import './ArrangeObjectsPanel.css'

function CompactButton({ children, disabled, onClick, title }) {
  return (
    <button
      type="button"
      className="arrange-objects__btn"
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export default function ArrangeObjectsPanel({
  disabled = false,
  selectedCount = 0,
  measurements = null,
  snapAlignmentEnabled = true,
  onSnapAlignmentEnabledChange,
  moveSelectionTogether = false,
  onMoveSelectionTogetherChange,
  onAlign,
  onDistributeEqualCenters,
  onDistributeEqualGaps,
  onApplyExactGap,
}) {
  const [gapAxis, setGapAxis] = useState('x')
  const [gapMm, setGapMm] = useState('10')

  const show = selectedCount >= 2
  const canDistribute = selectedCount >= 3

  const measurementLines = useMemo(() => {
    if (!measurements || measurements.count !== 2 || !measurements.delta) {
      return []
    }
    const lines = [
      `ΔX: ${formatMm(Math.abs(measurements.delta.x))} mm`,
      `ΔY: ${formatMm(Math.abs(measurements.delta.y))} mm`,
      `ΔZ: ${formatMm(Math.abs(measurements.delta.z))} mm`,
    ]
    if (measurements.shortestGap) {
      lines.push(
        `${measurements.shortestGap.axis.toUpperCase()} gap: ${formatMm(measurements.shortestGap.value)} mm`,
      )
    }
    return lines
  }, [measurements])

  if (!show) {
    return null
  }

  return (
    <div className="arrange-objects">
      <div className="arrange-objects__header">
        <span className="arrange-objects__title">Arrange</span>
        <span className="arrange-objects__count">{selectedCount} selected</span>
      </div>

      <div className="arrange-objects__group">
        <span className="arrange-objects__label">Align centers</span>
        <div className="arrange-objects__row">
          <CompactButton
            disabled={disabled}
            onClick={() => onAlign?.('x', ALIGN_FEATURE.CENTER)}
          >
            X
          </CompactButton>
          <CompactButton
            disabled={disabled}
            onClick={() => onAlign?.('y', ALIGN_FEATURE.CENTER)}
          >
            Y
          </CompactButton>
          <CompactButton
            disabled={disabled}
            onClick={() => onAlign?.('z', ALIGN_FEATURE.CENTER)}
          >
            Z
          </CompactButton>
        </div>
      </div>

      <div className="arrange-objects__group">
        <span className="arrange-objects__label">Align edges</span>
        {['x', 'y', 'z'].map((axis) => (
          <div key={axis} className="arrange-objects__edge-row">
            <span className="arrange-objects__axis">{axis.toUpperCase()}</span>
            <CompactButton
              disabled={disabled}
              onClick={() => onAlign?.(axis, ALIGN_FEATURE.MIN)}
            >
              Min
            </CompactButton>
            <CompactButton
              disabled={disabled}
              onClick={() => onAlign?.(axis, ALIGN_FEATURE.CENTER)}
            >
              Center
            </CompactButton>
            <CompactButton
              disabled={disabled}
              onClick={() => onAlign?.(axis, ALIGN_FEATURE.MAX)}
            >
              Max
            </CompactButton>
          </div>
        ))}
      </div>

      <div className="arrange-objects__group">
        <span className="arrange-objects__label">Distribute evenly</span>
        <p className="arrange-objects__hint">
          {canDistribute
            ? 'Equal centers keeps ends fixed. Equal gaps uses surface spacing.'
            : 'Select three or more objects to distribute.'}
        </p>
        <div className="arrange-objects__row">
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal centers along X"
            onClick={() => onDistributeEqualCenters?.('x')}
          >
            Along X
          </CompactButton>
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal centers along Y"
            onClick={() => onDistributeEqualCenters?.('y')}
          >
            Along Y
          </CompactButton>
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal centers along Z"
            onClick={() => onDistributeEqualCenters?.('z')}
          >
            Along Z
          </CompactButton>
        </div>
        <div className="arrange-objects__row">
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal gaps along X"
            onClick={() => onDistributeEqualGaps?.('x')}
          >
            Equal gaps X
          </CompactButton>
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal gaps along Y"
            onClick={() => onDistributeEqualGaps?.('y')}
          >
            Equal gaps Y
          </CompactButton>
          <CompactButton
            disabled={disabled || !canDistribute}
            title="Equal gaps along Z"
            onClick={() => onDistributeEqualGaps?.('z')}
          >
            Equal gaps Z
          </CompactButton>
        </div>
      </div>

      <div className="arrange-objects__group">
        <span className="arrange-objects__label">Exact gap</span>
        <div className="arrange-objects__gap-row">
          <label className="arrange-objects__field">
            <span>Axis</span>
            <select
              value={gapAxis}
              disabled={disabled}
              onChange={(event) => setGapAxis(event.target.value)}
            >
              <option value="x">X</option>
              <option value="y">Y</option>
              <option value="z">Z</option>
            </select>
          </label>
          <label className="arrange-objects__field">
            <span>Gap</span>
            <input
              type="number"
              min={0}
              step={0.1}
              disabled={disabled}
              value={gapMm}
              onChange={(event) => setGapMm(event.target.value)}
            />
            <span className="arrange-objects__unit">mm</span>
          </label>
          <CompactButton
            disabled={disabled}
            onClick={() => onApplyExactGap?.(gapAxis, gapMm)}
          >
            Apply gap
          </CompactButton>
        </div>
      </div>

      <div className="arrange-objects__toggles">
        <label className="arrange-objects__toggle">
          <input
            type="checkbox"
            checked={snapAlignmentEnabled}
            disabled={disabled}
            onChange={(event) =>
              onSnapAlignmentEnabledChange?.(event.target.checked)
            }
          />
          <span>Snap alignment</span>
        </label>
        <label className="arrange-objects__toggle">
          <input
            type="checkbox"
            checked={moveSelectionTogether}
            disabled={disabled}
            onChange={(event) =>
              onMoveSelectionTogetherChange?.(event.target.checked)
            }
          />
          <span>Move selection together</span>
        </label>
      </div>

      {measurementLines.length > 0 ? (
        <div className="arrange-objects__measurements">
          {measurementLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}
    </div>
  )
}
