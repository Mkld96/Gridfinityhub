import { useEffect, useId, useState } from 'react'
import {
  GRID_CELL_MAX,
  GRID_CELL_MIN,
  commitGridCellDraft,
} from '../../lib/gridfinity/gridCellCount.js'
import { formatMillimeters } from '../../lib/gridfinity/formatMillimeters.js'
import './GridfinitySettings.css'

function clampMm(value, min = 1) {
  const parsed = Number.parseFloat(String(value))
  if (Number.isNaN(parsed) || parsed < min) {
    return min
  }
  return parsed
}

const CLEARANCE_HELP_TEXT =
  'Extra space around the object. The preview is approximate; precise clearance will be generated during final export.'

function ClearanceLabelWithHelp({ disabled }) {
  const helpId = useId()
  const [helpOpen, setHelpOpen] = useState(false)

  return (
    <span className="gridfinity-settings__label-with-help">
      <span className="gridfinity-settings__label">Clearance</span>
      <span className="gridfinity-settings__info-wrap">
        <button
          type="button"
          className="gridfinity-settings__info-btn"
          disabled={disabled}
          aria-label="About clearance preview"
          aria-expanded={helpOpen}
          aria-describedby={helpOpen ? helpId : undefined}
          title={CLEARANCE_HELP_TEXT}
          onClick={() => setHelpOpen((open) => !open)}
          onBlur={() => setHelpOpen(false)}
        >
          i
        </button>
        {helpOpen ? (
          <span className="gridfinity-settings__info-tip" id={helpId} role="tooltip">
            {CLEARANCE_HELP_TEXT}
          </span>
        ) : null}
      </span>
    </span>
  )
}

function GridCellInput({ label, committedValue, disabled, onCommit }) {
  const [draft, setDraft] = useState(String(committedValue))

  useEffect(() => {
    setDraft(String(committedValue))
  }, [committedValue])

  function commitDraft() {
    onCommit(commitGridCellDraft(draft, committedValue))
  }

  return (
    <label className="gridfinity-settings__grid-field">
      <span className="gridfinity-settings__label">{label}</span>
      <input
        className="gridfinity-settings__input gridfinity-settings__input--grid"
        type="number"
        min={GRID_CELL_MIN}
        max={GRID_CELL_MAX}
        step={1}
        inputMode="numeric"
        disabled={disabled}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          }
        }}
      />
    </label>
  )
}

export default function GridfinitySettings({
  disabled,
  settings,
  onChange,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
  onUseRecommendedGridSize,
}) {
  function update(field, rawValue) {
    onChange({
      ...settings,
      [field]: rawValue,
    })
  }

  const wallMin = settings.previewWallHeightMinMm ?? 8
  const wallMax = settings.previewWallHeightMaxMm ?? 70
  const recessMin = settings.previewObjectRecessMinMm ?? 0
  const recessMax = settings.previewObjectRecessMaxMm ?? 0

  function clampRecess(value) {
    return Math.min(
      recessMax,
      Math.max(recessMin, Number.parseFloat(String(value)) || recessMin),
    )
  }

  const clearanceMin = settings.previewClearanceMinMm ?? 0
  const clearanceMax = settings.previewClearanceMaxMm ?? 12

  function clampClearance(value) {
    return Math.min(
      clearanceMax,
      Math.max(
        clearanceMin,
        Number.parseFloat(String(value)) || clearanceMin,
      ),
    )
  }

  const suggestedGridX = settings.suggestedGridX ?? settings.gridX
  const suggestedGridY = settings.suggestedGridY ?? settings.gridY

  return (
    <div className="gridfinity-settings">
      <div className="gridfinity-settings__grid-size">
        <span className="gridfinity-settings__group-label">Grid size</span>
        <div className="gridfinity-settings__grid-row">
          <GridCellInput
            label="Grid X"
            committedValue={settings.gridX}
            disabled={disabled}
            onCommit={(value) => update('gridX', value)}
          />
          <span className="gridfinity-settings__grid-sep" aria-hidden>
            ×
          </span>
          <GridCellInput
            label="Grid Y"
            committedValue={settings.gridY}
            disabled={disabled}
            onCommit={(value) => update('gridY', value)}
          />
        </div>
        <p className="gridfinity-settings__helper-text">
          Recommended: {suggestedGridX} × {suggestedGridY}
        </p>
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onUseRecommendedGridSize}
        >
          Use recommended size
        </button>
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <span className="gridfinity-settings__label">Bin height</span>
          <span className="gridfinity-settings__value">
            {settings.previewWallHeightMm} mm
          </span>
        </div>
        <input
          className="gridfinity-settings__slider"
          type="range"
          min={wallMin}
          max={wallMax}
          step={0.5}
          disabled={disabled}
          value={settings.previewWallHeightMm}
          onChange={(event) =>
            update(
              'previewWallHeightMm',
              Math.min(
                wallMax,
                Math.max(
                  wallMin,
                  Number.parseFloat(event.target.value) || wallMin,
                ),
              ),
            )
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewWallHeight}
        >
          Suggested {formatMillimeters(settings.suggestedWallHeightMm)} mm
        </button>
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <span className="gridfinity-settings__label">Object recess</span>
          <span className="gridfinity-settings__value">
            {settings.previewObjectRecessMm} mm
          </span>
        </div>
        <input
          className="gridfinity-settings__slider"
          type="range"
          min={recessMin}
          max={Math.max(recessMin, recessMax)}
          step={0.5}
          disabled={disabled || recessMax <= recessMin}
          value={clampRecess(settings.previewObjectRecessMm)}
          onChange={(event) =>
            update('previewObjectRecessMm', clampRecess(event.target.value))
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewObjectRecess}
        >
          Suggested {formatMillimeters(settings.suggestedObjectRecessMm)} mm
        </button>
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <ClearanceLabelWithHelp disabled={disabled} />
          <span className="gridfinity-settings__value">
            {settings.previewClearanceMm} mm
          </span>
        </div>
        <input
          className="gridfinity-settings__slider"
          type="range"
          min={clearanceMin}
          max={clearanceMax}
          step={0.1}
          disabled={disabled}
          value={settings.previewClearanceMm}
          onChange={(event) =>
            update('previewClearanceMm', clampClearance(event.target.value))
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewClearance}
        >
          Suggested {settings.suggestedPreviewClearanceMm} mm
        </button>
      </div>

      <details className="gridfinity-settings__advanced">
        <summary className="gridfinity-settings__advanced-summary">
          Export options
        </summary>
        <div className="gridfinity-settings__advanced-body">
          <label className="gridfinity-settings__field">
            <span className="gridfinity-settings__label">Bin height (mm)</span>
            <input
              className="gridfinity-settings__input"
              type="number"
              min={1}
              step={1}
              disabled={disabled}
              value={settings.heightMm}
              onChange={(event) =>
                update('heightMm', clampMm(event.target.value))
              }
            />
          </label>
          <label className="gridfinity-settings__field">
            <span className="gridfinity-settings__label">
              Finger clearance (mm)
            </span>
            <input
              className="gridfinity-settings__input"
              type="number"
              min={0}
              step={0.5}
              disabled={disabled}
              value={settings.fingerClearanceMm}
              onChange={(event) =>
                update('fingerClearanceMm', clampMm(event.target.value, 0))
              }
            />
          </label>
        </div>
      </details>
    </div>
  )
}
