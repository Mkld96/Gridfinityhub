import './GridfinitySettings.css'
import './PreviewWallHeightControl.css'

function clampGrid(value) {
  const parsed = Number.parseInt(String(value), 10)
  if (Number.isNaN(parsed) || parsed < 1) {
    return 1
  }
  return parsed
}

function clampMm(value, min = 1) {
  const parsed = Number.parseFloat(String(value))
  if (Number.isNaN(parsed) || parsed < min) {
    return min
  }
  return parsed
}

export default function GridfinitySettings({
  disabled,
  settings,
  onChange,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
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

  return (
    <div className="gridfinity-settings">
      <label className="gridfinity-settings__field">
        <span className="gridfinity-settings__label">Grid X</span>
        <input
          className="gridfinity-settings__input"
          type="number"
          min={1}
          step={1}
          disabled={disabled}
          value={settings.gridX}
          onChange={(event) =>
            update('gridX', clampGrid(event.target.value))
          }
        />
      </label>
      <label className="gridfinity-settings__field">
        <span className="gridfinity-settings__label">Grid Y</span>
        <input
          className="gridfinity-settings__input"
          type="number"
          min={1}
          step={1}
          disabled={disabled}
          value={settings.gridY}
          onChange={(event) =>
            update('gridY', clampGrid(event.target.value))
          }
        />
      </label>
      <div className="preview-wall-height">
        <div className="preview-wall-height__header">
          <span className="gridfinity-settings__label">Preview wall height</span>
          <span className="preview-wall-height__value">
            {settings.previewWallHeightMm} mm
          </span>
        </div>
        <input
          className="preview-wall-height__slider"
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
                Math.max(wallMin, Number.parseFloat(event.target.value) || wallMin),
              ),
            )
          }
        />
        <label className="gridfinity-settings__field">
          <span className="gridfinity-settings__label">Wall height (mm)</span>
          <input
            className="gridfinity-settings__input"
            type="number"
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
        </label>
        <p className="preview-wall-height__hint">
          Suggested: {settings.suggestedWallHeightMm} mm (about 50% of object
          height)
        </p>
        <button
          type="button"
          className="preview-wall-height__reset"
          disabled={disabled}
          onClick={onResetPreviewWallHeight}
        >
          Reset to suggested height
        </button>
      </div>
      <div className="preview-wall-height">
        <div className="preview-wall-height__header">
          <span className="gridfinity-settings__label">Cutout depth</span>
          <span className="preview-wall-height__value">
            {settings.previewObjectRecessMm} mm
          </span>
        </div>
        <input
          className="preview-wall-height__slider"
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
        <label className="gridfinity-settings__field">
          <span className="gridfinity-settings__label">Object recess (mm)</span>
          <input
            className="gridfinity-settings__input"
            type="number"
            min={recessMin}
            max={Math.max(recessMin, recessMax)}
            step={0.5}
            disabled={disabled || recessMax <= recessMin}
            value={settings.previewObjectRecessMm}
            onChange={(event) =>
              update('previewObjectRecessMm', clampRecess(event.target.value))
            }
          />
        </label>
        <p className="preview-wall-height__hint">
          Suggested: {settings.suggestedObjectRecessMm} mm (about 50% of object
          height below the bin top)
        </p>
        <button
          type="button"
          className="preview-wall-height__reset"
          disabled={disabled}
          onClick={onResetPreviewObjectRecess}
        >
          Reset to suggested depth
        </button>
      </div>
      <div className="preview-wall-height">
        <div className="preview-wall-height__header">
          <span className="gridfinity-settings__label">Clearance</span>
          <span className="preview-wall-height__value">
            {settings.previewClearanceMm} mm
          </span>
        </div>
        <input
          className="preview-wall-height__slider"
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
        <label className="gridfinity-settings__field">
          <span className="gridfinity-settings__label">Clearance (mm)</span>
          <input
            className="gridfinity-settings__input"
            type="number"
            min={clearanceMin}
            max={clearanceMax}
            step={0.1}
            disabled={disabled}
            value={settings.previewClearanceMm}
            onChange={(event) =>
              update('previewClearanceMm', clampClearance(event.target.value))
            }
          />
        </label>
        <p className="preview-wall-height__hint">
          Suggested: {settings.suggestedPreviewClearanceMm} mm from the model
          surface (normal-offset preview shell)
        </p>
        <button
          type="button"
          className="preview-wall-height__reset"
          disabled={disabled}
          onClick={onResetPreviewClearance}
        >
          Reset to suggested clearance
        </button>
      </div>
      <label className="gridfinity-settings__field">
        <span className="gridfinity-settings__label">Height (mm)</span>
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
        <span className="gridfinity-settings__label">Finger clearance (mm)</span>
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
  )
}
