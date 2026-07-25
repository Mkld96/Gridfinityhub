import './GridfinitySettings.css'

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
}) {
  function update(field, rawValue) {
    onChange({
      ...settings,
      [field]: rawValue,
    })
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
        <span className="gridfinity-settings__label">Clearance (mm)</span>
        <input
          className="gridfinity-settings__input"
          type="number"
          min={0}
          step={0.1}
          disabled={disabled}
          value={settings.clearanceMm}
          onChange={(event) =>
            update('clearanceMm', clampMm(event.target.value, 0))
          }
        />
      </label>
    </div>
  )
}
