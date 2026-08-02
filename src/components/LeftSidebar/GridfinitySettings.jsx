import { useEffect, useId, useMemo, useState } from 'react'
import {
  GRID_CELL_MAX,
  GRID_CELL_MIN,
  commitGridCellDraft,
} from '../../lib/gridfinity/gridCellCount.js'
import { formatMm } from '../../lib/gridfinity/formatMillimeters.js'
import CutoutObjectsPanel from './CutoutObjectsPanel.jsx'
import { setSliderAdjusting } from '../../lib/workspace/editorInteraction.js'
import './GridfinitySettings.css'

function bindSliderInteractionHandlers({ onStart, onEnd }) {
  return {
    onPointerDown: () => {
      setSliderAdjusting(true)
      onStart?.()
    },
    onPointerUp: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
    onPointerLeave: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
    onBlur: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
  }
}

function clampMm(value, min = 1) {
  const parsed = Number.parseFloat(String(value))
  if (Number.isNaN(parsed) || parsed < min) {
    return min
  }
  return parsed
}

const CLEARANCE_HELP_TEXT =
  'Extra space around the object. Clearance is applied during cutout generation and export.'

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
          aria-label="About clearance"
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
  onSettingsTransactionStart,
  onSettingsTransactionCommit,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
  onUseRecommendedGridSize,
  cutoutObjects = [],
  selectedObjectId,
  selectedObjectIds = [],
  onSelectObject,
  onSelectAllObjects,
  onClearSelection,
  onToggleObjectVisible,
  onToggleObjectEnabled,
  onDeleteObject,
  onAddModel,
  onCopySelectedModel,
  onPasteModel,
  canCopySelectedModel = false,
  canPasteModel = false,
  modelCopyPasteEnabled = false,
  onMultipleObjectsPanelOpenChange,
  arrangeMeasurements = null,
  snapAlignmentEnabled = true,
  onSnapAlignmentEnabledChange,
  moveSelectionTogether = false,
  onMoveSelectionTogetherChange,
  onAlignObjects,
  onDistributeEqualCenters,
  onDistributeEqualGaps,
  onApplyExactGap,
  placementWarnings = [],
  highlightManualGridControls = false,
  accurateBackgroundModel = true,
  onAccurateBackgroundModelChange,
  showInstantCutouts = true,
  onShowInstantCutoutsChange,
  instantPreviewStatusByObjectId = {},
}) {
  const sliderInteractionHandlers = useMemo(
    () =>
      bindSliderInteractionHandlers({
        onStart: onSettingsTransactionStart,
        onEnd: onSettingsTransactionCommit,
      }),
    [onSettingsTransactionCommit, onSettingsTransactionStart],
  )

  function update(field, rawValue, { debounceKind = 'default' } = {}) {
    onChange(
      {
        ...settings,
        [field]: rawValue,
      },
      { debounceKind },
    )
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
  const showSuggestedMinimum =
    suggestedGridX !== settings.gridX || suggestedGridY !== settings.gridY

  return (
    <div className="gridfinity-settings">
      <div
        className={
          highlightManualGridControls
            ? 'gridfinity-settings__grid-size gridfinity-settings__grid-size--manual'
            : 'gridfinity-settings__grid-size'
        }
      >
        <span className="gridfinity-settings__group-label">Grid size</span>
        <div className="gridfinity-settings__grid-row">
          <GridCellInput
            label="Grid X"
            committedValue={settings.gridX}
            disabled={disabled}
            onCommit={(value) => update('gridX', value, { debounceKind: 'discrete' })}
          />
          <span className="gridfinity-settings__grid-sep" aria-hidden>
            ×
          </span>
          <GridCellInput
            label="Grid Y"
            committedValue={settings.gridY}
            disabled={disabled}
            onCommit={(value) => update('gridY', value, { debounceKind: 'discrete' })}
          />
        </div>
        {highlightManualGridControls ? (
          <p className="gridfinity-settings__manual-hint">
            Multiple models: choose the grid size manually.
          </p>
        ) : null}
        {showSuggestedMinimum ? (
          <p className="gridfinity-settings__helper-text">
            Suggested minimum: {suggestedGridX} × {suggestedGridY}
          </p>
        ) : (
          <p className="gridfinity-settings__helper-text">
            Recommended: {suggestedGridX} × {suggestedGridY}
          </p>
        )}
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onUseRecommendedGridSize}
        >
          Use recommended size
        </button>
        {placementWarnings.length > 0 ? (
          <div className="gridfinity-settings__warnings" role="status">
            <p className="gridfinity-settings__warnings-title">
              Placement checks (not final topology validation)
            </p>
            {placementWarnings.map((warning) => (
              <p key={warning.id} className="gridfinity-settings__warning">
                {warning.message}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <span className="gridfinity-settings__label">Bin height</span>
          <span className="gridfinity-settings__value">
            {formatMm(settings.previewWallHeightMm)} mm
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
          {...sliderInteractionHandlers}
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
              { debounceKind: 'slider' },
            )
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewWallHeight}
        >
          Suggested {formatMm(settings.suggestedWallHeightMm)} mm
        </button>
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <span className="gridfinity-settings__label">Object recess</span>
          <span className="gridfinity-settings__value">
            {formatMm(settings.previewObjectRecessMm)} mm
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
          {...sliderInteractionHandlers}
          onChange={(event) =>
            update('previewObjectRecessMm', clampRecess(event.target.value), {
              debounceKind: 'slider',
            })
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewObjectRecess}
        >
          Suggested {formatMm(settings.suggestedObjectRecessMm)} mm
        </button>
      </div>

      <div className="gridfinity-settings__control">
        <div className="gridfinity-settings__control-header">
          <ClearanceLabelWithHelp disabled={disabled} />
          <span className="gridfinity-settings__value">
            {formatMm(settings.previewClearanceMm)} mm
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
          {...sliderInteractionHandlers}
          onChange={(event) =>
            update('previewClearanceMm', clampClearance(event.target.value), {
              debounceKind: 'slider',
            })
          }
        />
        <button
          type="button"
          className="gridfinity-settings__helper-link"
          disabled={disabled}
          onClick={onResetPreviewClearance}
        >
          Suggested {formatMm(settings.suggestedPreviewClearanceMm)} mm
        </button>
      </div>

      <details
        className="gridfinity-settings__advanced"
        onToggle={(event) => {
          onMultipleObjectsPanelOpenChange?.(event.currentTarget.open)
        }}
      >
        <summary className="gridfinity-settings__advanced-summary">
          Advanced settings
        </summary>
        <div className="gridfinity-settings__advanced-body">
          <CutoutObjectsPanel
            disabled={disabled}
            objects={cutoutObjects}
            selectedObjectId={selectedObjectId}
            selectedObjectIds={selectedObjectIds}
            instantPreviewStatusByObjectId={instantPreviewStatusByObjectId}
            onSelectObject={onSelectObject}
            onSelectAllObjects={onSelectAllObjects}
            onClearSelection={onClearSelection}
            onToggleVisible={onToggleObjectVisible}
            onToggleEnabled={onToggleObjectEnabled}
            onDeleteObject={onDeleteObject}
            onAddModel={onAddModel}
            onCopySelectedModel={onCopySelectedModel}
            onPasteModel={onPasteModel}
            canCopySelectedModel={canCopySelectedModel}
            canPasteModel={canPasteModel}
            modelCopyPasteEnabled={modelCopyPasteEnabled}
            arrangeMeasurements={arrangeMeasurements}
            snapAlignmentEnabled={snapAlignmentEnabled}
            onSnapAlignmentEnabledChange={onSnapAlignmentEnabledChange}
            moveSelectionTogether={moveSelectionTogether}
            onMoveSelectionTogetherChange={onMoveSelectionTogetherChange}
            onAlignObjects={onAlignObjects}
            onDistributeEqualCenters={onDistributeEqualCenters}
            onDistributeEqualGaps={onDistributeEqualGaps}
            onApplyExactGap={onApplyExactGap}
          />
          <label className="gridfinity-settings__toggle-field">
            <input
              type="checkbox"
              checked={accurateBackgroundModel}
              disabled={disabled}
              onChange={(event) =>
                onAccurateBackgroundModelChange?.(event.target.checked)
              }
            />
            <span>Accurate background model</span>
          </label>
          <p className="gridfinity-settings__helper-text">
            After you stop editing, an exact cutout model may appear in the
            background. Export always uses the latest exact geometry.
          </p>
          <label className="gridfinity-settings__toggle-field">
            <input
              type="checkbox"
              checked={showInstantCutouts}
              disabled={disabled}
              onChange={(event) =>
                onShowInstantCutoutsChange?.(event.target.checked)
              }
            />
            <span>Show instant cutouts</span>
          </label>
          <p className="gridfinity-settings__helper-text">
            Preview cutout holes in the editor while arranging multiple objects.
            Export still uses exact geometry.
          </p>
        </div>
      </details>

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
